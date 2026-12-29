"""Lossless source segmentation; semantic labels are assigned by the reasoning stage."""
import re
from dataclasses import dataclass
from .contracts import Source, Evidence

@dataclass(frozen=True)
class Chunk:
    id: str
    evidence: Evidence
    ordinal: int

def segment(source: Source, max_chars: int = 2400) -> tuple[Chunk, ...]:
    if max_chars < 128:
        raise ValueError("max_chars must be at least 128")
    chunks = []
    start = 0
    while start < len(source.text):
        end = min(start + max_chars, len(source.text))
        if end < len(source.text):
            window = source.text[start:end]
            boundaries = list(re.finditer(r"\n\s*\n|[.!?]\s+|\s+", window))
            preferred = [m.end() for m in boundaries if m.end() >= max_chars // 2]
            if preferred:
                end = start + preferred[-1]
        quote = source.text[start:end]
        if quote.strip():
            evidence = Evidence(source.checksum, start, end, quote)
            evidence.verify(source)
            chunks.append(Chunk(f"{source.checksum}:{start}:{end}", evidence, len(chunks)))
        start = end
    return tuple(chunks)
