"""Replacement engine orchestration. Providers must be configured by the caller."""
from dataclasses import dataclass
from typing import Protocol
from .contracts import Source, Evidence
from .segmentation import segment, Chunk
from .graph_retrieval import Graph, lexical, cosine, fuse

BUCKETS = frozenset(("patient", "history", "drug", "exposure", "occurrence",
    "diagnosis", "treatment", "outcome", "study_design", "population",
    "methodology", "investigation", "comparator", "results", "statistics",
    "limitations", "mechanism", "interaction", "temporal", "causality",
    "general_knowledge", "external_evidence", "interpretation", "uncertainty"))

@dataclass(frozen=True)
class SemanticSpan:
    evidence: Evidence
    buckets: tuple[str, ...]
    actor_ids: tuple[str, ...]
    scene_id: str
    chronology: str
    perspective: str

    def verify(self, source):
        self.evidence.verify(source)
        if not self.buckets or not set(self.buckets) <= BUCKETS:
            raise ValueError("Invalid semantic buckets")
        if not all((self.scene_id, self.chronology, self.perspective)):
            raise ValueError("Missing contextual attribution")

@dataclass(frozen=True)
class Assessment:
    spans: tuple[SemanticSpan, ...]
    graph: Graph
    rationale: str

    def verify(self, source, chunks):
        if not self.spans or not self.rationale.strip():
            raise ValueError("Empty reasoning output")
        for span in self.spans:
            span.verify(source)
        for chunk in chunks:
            if not any(s.evidence.start < chunk.evidence.end and
                       s.evidence.end > chunk.evidence.start for s in self.spans):
                raise ValueError("Unreviewed source chunk")
        self.graph.verify(source)

@dataclass(frozen=True)
class Answer:
    text: str
    evidence: tuple[Evidence, ...]
    sufficient: bool

    def verify(self, source):
        if not self.text.strip() or not self.evidence or not self.sufficient:
            raise ValueError("Insufficient answer evidence")
        for e in self.evidence:
            e.verify(source)

class Reasoner(Protocol):
    version: str
    def analyze(self, source: Source, chunks: tuple[Chunk, ...], feedback: str) -> Assessment: ...
    def answer(self, source: Source, query: str, assessment: Assessment,
               retrieved: tuple[Chunk, ...], feedback: str) -> Answer: ...

class Verifier(Protocol):
    version: str
    def assessment_errors(self, source: Source, assessment: Assessment) -> tuple[str, ...]: ...
    def answer_errors(self, source: Source, query: str, answer: Answer) -> tuple[str, ...]: ...

class Embedder(Protocol):
    version: str
    def embed(self, texts: tuple[str, ...]) -> tuple[tuple[float, ...], ...]: ...

class Audit(Protocol):
    def record(self, event: dict) -> None: ...

class Incomplete(RuntimeError):
    pass

class Engine:
    def __init__(self, reasoners: tuple[Reasoner, ...], verifier: Verifier,
                 embedder: Embedder, audit: Audit, attempts: int = 3):
        if not reasoners or not 1 <= attempts <= 5:
            raise ValueError("Invalid engine configuration")
        if any(r is verifier for r in reasoners):
            raise ValueError("Independent verifier required")
        self.reasoners, self.verifier = reasoners, verifier
        self.embedder, self.audit, self.attempts = embedder, audit, attempts

    def _log(self, source, stage, **details):
        self.audit.record(dict(tenant_id=source.tenant_id,
            workspace_id=source.workspace_id, record_id=source.record_id,
            checksum=source.checksum, source_version=source.version,
            stage=stage, **details))

    def analyze(self, source: Source) -> Assessment:
        chunks = segment(source)
        feedback = ""
        for attempt in range(self.attempts):
            provider = self.reasoners[attempt % len(self.reasoners)]
            try:
                result = provider.analyze(source, chunks, feedback)
                result.verify(source, chunks)
                errors = self.verifier.assessment_errors(source, result)
                if errors:
                    raise ValueError("; ".join(errors))
            except Exception as exc:
                feedback = type(exc).__name__ + ": " + str(exc)
                self._log(source, "assessment_rejected", attempt=attempt,
                          model=provider.version, reason=feedback)
                continue
            self._log(source, "assessment_verified", attempt=attempt,
                      model=provider.version, verifier=self.verifier.version,
                      rationale=result.rationale)
            return result
        raise Incomplete("Assessment verification exhausted")

    def retrieve(self, source, query, assessment, limit):
        chunks = segment(source)
        rankings = [lexical(query, chunks, limit)]
        try:
            vectors = self.embedder.embed((query,) + tuple(c.evidence.quote for c in chunks))
            if len(vectors) != len(chunks) + 1:
                raise ValueError("Embedding count mismatch")
            rankings.append(tuple(c for _, c in sorted(
                ((cosine(vectors[0], v), c) for v,c in zip(vectors[1:], chunks)),
                key=lambda pair: (-pair[0], pair[1].ordinal))[:limit]))
        except Exception as exc:
            self._log(source, "embedding_fallback", reason=type(exc).__name__)
        terms = query.casefold()
        entities = {e for a in assessment.graph.assertions
                    for e in (a.subject_id, a.object_id) if e.casefold() in terms}
        evidence = [e for entity in sorted(entities)
                    for a in assessment.graph.traverse(entity) for e in a.evidence]
        rankings.append(tuple(c for c in chunks if any(
            e.start < c.evidence.end and e.end > c.evidence.start for e in evidence)))
        return fuse(rankings, limit)

    def answer(self, source: Source, query: str, assessment: Assessment) -> Answer:
        if not query.strip():
            raise ValueError("Empty query")
        chunks = segment(source)
        assessment.verify(source, chunks)
        errors = self.verifier.assessment_errors(source, assessment)
        if errors:
            raise Incomplete("Assessment failed independent revalidation")
        feedback = ""
        for attempt in range(self.attempts):
            provider = self.reasoners[attempt % len(self.reasoners)]
            retrieved = (chunks if attempt == self.attempts - 1 else
                         self.retrieve(source, query, assessment, 8 * (attempt + 1)))
            try:
                result = provider.answer(source, query, assessment, retrieved, feedback)
                result.verify(source)
                errors = self.verifier.answer_errors(source, query, result)
                if errors:
                    raise ValueError("; ".join(errors))
            except Exception as exc:
                feedback = type(exc).__name__ + ": " + str(exc)
                self._log(source, "answer_rejected", attempt=attempt,
                          model=provider.version, reason=feedback)
                continue
            self._log(source, "answer_verified", attempt=attempt,
                      model=provider.version, verifier=self.verifier.version,
                      retrieved_ids=[c.id for c in retrieved])
            return result
        raise Incomplete("Answer verification exhausted")
