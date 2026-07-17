from __future__ import annotations

from dataclasses import dataclass, field


@dataclass
class WhisperWord:
    start: float
    end: float
    raw: str
    token: str


@dataclass
class ChartChord:
    """One chord event: label + lyric words that belong under it."""

    label: str
    words: list[str]
    section_id: str = "main"
    word_times: list[tuple[str, float, float]] = field(default_factory=list)
    start_s: float | None = None


def load_chart_json(path) -> list[ChartChord]:
    """
    Chart JSON format:
    [
      {"label": "C", "lyric": "Loving can hurt", "section": "verse1"},
      {"label": "Am", "lyric": "sometimes", "section": "verse1"},
      {"label": "F", "lyric": "", "section": "verse1"}
    ]
    """
    import json
    from pathlib import Path

    data = json.loads(Path(path).read_text())
    out: list[ChartChord] = []
    for row in data:
        lyric = (row.get("lyric") or "").strip()
        words = [w for w in lyric.split() if w] if lyric else []
        out.append(
            ChartChord(
                label=str(row["label"]).strip(),
                words=words,
                section_id=str(row.get("section") or row.get("sectionId") or "main"),
            )
        )
    return out
