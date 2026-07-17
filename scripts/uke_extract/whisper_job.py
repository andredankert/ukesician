from __future__ import annotations

import json
from pathlib import Path

from .chart import WhisperWord
from .music import norm_token


def transcribe(audio: Path, out_json: Path, model_size: str = "base.en") -> tuple[float, list[WhisperWord]]:
    """Run faster-whisper and cache whisper.json."""
    if out_json.exists():
        return load_whisper(out_json)

    print(f"Transcribing with faster-whisper ({model_size})…")
    try:
        from faster_whisper import WhisperModel
    except ImportError as e:
        raise SystemExit(
            "faster-whisper is required. Create a venv and pip install -r scripts/requirements-extract.txt"
        ) from e

    model = WhisperModel(model_size, device="cpu", compute_type="int8")
    segments, info = model.transcribe(str(audio), word_timestamps=True, language="en")

    out_segments = []
    for seg in segments:
        words = []
        for w in seg.words or []:
            words.append({"w": w.word, "start": float(w.start), "end": float(w.end)})
        out_segments.append(
            {
                "start": float(seg.start),
                "end": float(seg.end),
                "text": seg.text,
                "words": words,
            }
        )

    payload = {"duration": float(info.duration), "segments": out_segments}
    out_json.write_text(json.dumps(payload, indent=2))
    return load_whisper(out_json)


def load_whisper(path: Path) -> tuple[float, list[WhisperWord]]:
    data = json.loads(path.read_text())
    words: list[WhisperWord] = []
    for seg in data["segments"]:
        for w in seg.get("words") or []:
            raw = str(w["w"]).strip()
            token = norm_token(raw)
            if not token:
                continue
            start, end = float(w["start"]), float(w["end"])
            if end < start:
                end = start
            if words and abs(start - words[-1].start) < 1e-6 and abs(end - words[-1].end) < 1e-6:
                continue
            words.append(WhisperWord(start, end, raw, token))
    return float(data["duration"]), words
