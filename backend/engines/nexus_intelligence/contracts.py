"""Source-grounded contracts for the replacement literature intelligence engine.

No legacy RAG dependencies. Source offsets refer to the exact supplied Unicode text.
Clinical interpretation must be provided by a validated reasoning implementation.
"""
from dataclasses import dataclass
from hashlib import sha256
from typing import Literal

Scope = Literal["patient", "cohort", "general", "external", "unknown"]

@dataclass(frozen=True)
class Source:
    tenant_id: str
    workspace_id: str
    record_id: str
    text: str
    scope: Literal["abstract", "full_text"]
    version: str

    def __post_init__(self):
        if not all((self.tenant_id, self.workspace_id, self.record_id,
                    self.text.strip(), self.version)):
            raise ValueError("Incomplete source identity or content")
        if self.scope not in ("abstract", "full_text"):
            raise ValueError("Invalid source scope")

    @property
    def checksum(self) -> str:
        return sha256(self.text.encode("utf-8")).hexdigest()

@dataclass(frozen=True)
class Evidence:
    source_checksum: str
    start: int
    end: int
    quote: str

    def verify(self, source: Source) -> None:
        if (self.source_checksum != source.checksum
                or not 0 <= self.start < self.end <= len(source.text)
                or not self.quote.strip()
                or source.text[self.start:self.end] != self.quote):
            raise ValueError("Evidence does not match original source")

@dataclass(frozen=True)
class Assertion:
    id: str
    subject_id: str
    assessor_id: str
    predicate: str
    object_id: str
    scope: Scope
    status: Literal["affirmed", "negated", "uncertain", "unknown"]
    origin: Literal["reported", "inferred"]
    evidence: tuple[Evidence, ...]
    rationale: str

    def verify(self, source: Source) -> None:
        if not all((self.id, self.subject_id, self.assessor_id,
                    self.predicate, self.object_id, self.rationale.strip(),
                    self.evidence)):
            raise ValueError("Incomplete assertion")
        if self.scope not in ("patient", "cohort", "general", "external", "unknown"):
            raise ValueError("Invalid assertion scope")
        if self.status not in ("affirmed", "negated", "uncertain", "unknown"):
            raise ValueError("Invalid assertion status")
        if self.origin not in ("reported", "inferred"):
            raise ValueError("Invalid assertion origin")
        for item in self.evidence:
            item.verify(source)

@dataclass(frozen=True)
class Revision:
    earlier_id: str
    later_id: str
    relation: Literal["supports", "refines", "supersedes", "contradicts"]
    evidence: tuple[Evidence, ...]
    rationale: str

    def verify(self, source: Source, assertions: dict[str, Assertion]) -> None:
        if self.earlier_id == self.later_id or not self.evidence or not self.rationale.strip():
            raise ValueError("Invalid revision")
        if self.relation not in ("supports", "refines", "supersedes", "contradicts"):
            raise ValueError("Invalid revision relation")
        earlier = assertions[self.earlier_id]
        later = assertions[self.later_id]
        if self.relation == "supersedes":
            key = lambda a: (a.subject_id, a.assessor_id, a.predicate, a.object_id, a.scope)
            if key(earlier) != key(later):
                raise ValueError("Cannot supersede a different assessment context")
        for item in self.evidence:
            item.verify(source)
