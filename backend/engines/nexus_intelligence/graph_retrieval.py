"""Evidence-bound graph and retrieval primitives for Nexus literature."""
from dataclasses import dataclass
from collections import defaultdict, deque
from math import sqrt
import re
from .contracts import Source, Assertion, Revision
from .segmentation import Chunk

@dataclass(frozen=True)
class Graph:
    assertions: tuple[Assertion, ...]
    revisions: tuple[Revision, ...]

    def verify(self, source: Source) -> None:
        index = {a.id: a for a in self.assertions}
        if len(index) != len(self.assertions):
            raise ValueError("Duplicate assertion ID")
        for a in self.assertions:
            a.verify(source)
        edges = defaultdict(list)
        for r in self.revisions:
            r.verify(source, index)
            if r.relation == "supersedes":
                edges[r.earlier_id].append(r.later_id)
        visiting, visited = set(), set()
        def visit(node):
            if node in visiting:
                raise ValueError("Cyclic assessment revision")
            if node in visited:
                return
            visiting.add(node)
            for child in edges[node]:
                visit(child)
            visiting.remove(node)
            visited.add(node)
        for node in index:
            visit(node)

    def current(self) -> tuple[Assertion, ...]:
        retired = {r.earlier_id for r in self.revisions if r.relation == "supersedes"}
        return tuple(a for a in self.assertions if a.id not in retired)

    def traverse(self, entity: str, hops: int = 2) -> tuple[Assertion, ...]:
        if not 0 <= hops <= 8:
            raise ValueError("Invalid hop limit")
        queue = deque([(entity, 0)])
        seen, found = {entity}, {}
        while queue:
            node, depth = queue.popleft()
            if depth >= hops:
                continue
            for a in self.assertions:
                if node not in (a.subject_id, a.object_id):
                    continue
                found[a.id] = a
                for neighbor in (a.subject_id, a.object_id):
                    if neighbor not in seen:
                        seen.add(neighbor)
                        queue.append((neighbor, depth + 1))
        return tuple(found.values())

def tokens(text: str) -> set[str]:
    return set(re.findall(r"\w+", text.casefold()))

def lexical(query: str, chunks: tuple[Chunk, ...], limit: int = 8):
    q = tokens(query)
    scored = []
    for c in chunks:
        t = tokens(c.evidence.quote)
        score = len(q & t) / sqrt(max(1, len(q) * len(t)))
        if score:
            scored.append((score, c))
    return tuple(c for _, c in sorted(scored, key=lambda x: (-x[0], x[1].ordinal))[:limit])

def cosine(a, b):
    if not a or len(a) != len(b):
        raise ValueError("Embedding dimension mismatch")
    from math import isfinite
    if not all(isfinite(x) for x in (*a, *b)):
        raise ValueError("Nonfinite embedding")
    norm = sqrt(sum(x*x for x in a) * sum(x*x for x in b))
    if not norm:
        raise ValueError("Zero embedding")
    return sum(x*y for x,y in zip(a,b)) / norm

def fuse(rankings, limit=12):
    scores, items = defaultdict(float), {}
    for ranking in rankings:
        seen = set()
        for rank, chunk in enumerate(ranking, 1):
            if chunk.id in seen:
                continue
            seen.add(chunk.id)
            items[chunk.id] = chunk
            scores[chunk.id] += 1 / (60 + rank)
    return tuple(items[k] for k in sorted(scores, key=lambda k: (-scores[k], k))[:limit])
