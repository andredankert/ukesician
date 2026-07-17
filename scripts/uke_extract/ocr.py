from __future__ import annotations

import json
import re
import subprocess
from pathlib import Path

from .chart import ChartChord

CHORD_TOKEN = re.compile(
    r"\b("
    r"[A-G](?:#|b)?"
    r"(?:maj|min|m|dim|aug|sus\d?|add\d+|M)?"
    r"\d*"
    r")\b"
)

SECTION_RE = re.compile(
    r"\b(INTRO|VERSE|PRE-?CHORUS|PRECHORUS|CHORUS|BRIDGE|OUTRO|INSTRUMENTAL)\b",
    re.I,
)

STOP = {
    "OVIBERESON",
    "COVENS",
    "THE",
    "AND",
    "FOR",
    "YOU",
    "CAN",
    "ME",
    "TO",
    "OF",
    "IN",
    "A",
    "IS",
    "IT",
}


def _tesseract(image: Path) -> str:
    r = subprocess.run(
        ["tesseract", str(image), "stdout", "--psm", "6"],
        capture_output=True,
        text=True,
    )
    return r.stdout or ""


def _grab_frame(video: Path, t: float, out: Path, crop_top: float = 0.55) -> None:
    out.parent.mkdir(parents=True, exist_ok=True)
    vf = f"crop=iw:ih*{crop_top}:0:0"
    subprocess.run(
        [
            "ffmpeg",
            "-y",
            "-ss",
            f"{t:.3f}",
            "-i",
            str(video),
            "-frames:v",
            "1",
            "-vf",
            vf,
            "-q:v",
            "2",
            str(out),
        ],
        capture_output=True,
        check=True,
    )


def normalize_chord(c: str) -> str | None:
    c = c.strip()
    c = c.replace("С", "C").replace("А", "A")  # cyrillic lookalikes
    if not CHORD_TOKEN.fullmatch(c):
        # try loose
        m = CHORD_TOKEN.search(c)
        if not m:
            return None
        c = m.group(1)
    # Prefer Am over A m
    if c.endswith("M") and len(c) > 1:
        c = c[:-1] + "maj"
    # OCR often reads C as Cc / Cie — handled by token regex mostly
    if c.upper() in STOP:
        return None
    # Canonical: Am not AM for minor if written as am
    if len(c) >= 2 and c[1:].lower() == "m":
        return c[0].upper() + "m"
    if len(c) == 1:
        return c.upper()
    return c[0].upper() + c[1:]


def is_chord_line(line: str) -> bool:
    tokens = line.split()
    if not tokens:
        return False
    chords = [normalize_chord(t) for t in tokens]
    good = [c for c in chords if c]
    # mostly chords, few words
    return len(good) >= 1 and len(good) >= len(tokens) * 0.5


def is_lyric_line(line: str) -> bool:
    if is_chord_line(line):
        return False
    letters = sum(ch.isalpha() for ch in line)
    return letters >= 4 and not SECTION_RE.search(line)


def split_lyric_chunks(lyric: str, n: int) -> list[str]:
    """Split a lyric line into n chunks (by dash / ellipsis / even words)."""
    if n <= 0:
        return []
    if n == 1:
        return [lyric.strip()]

    parts = re.split(r"\s*[-–—]+\s*|\.{3,}|…+", lyric)
    parts = [p.strip(" .,;:") for p in parts if p.strip(" .,;:")]

    # If one short (e.g. "sometimes" glued to previous), peel trailing short tokens
    # when we still need more chunks.
    def peel(parts: list[str], need: int) -> list[str]:
        parts = list(parts)
        guard = 0
        while len(parts) < need and guard < 20:
            guard += 1
            candidates = [i for i, p in enumerate(parts) if len(p.split()) >= 2]
            if not candidates:
                break
            idx = max(candidates, key=lambda i: len(parts[i].split()))
            words = parts[idx].split()
            # Prefer peeling a short last word ("sometimes") when previous is a phrase
            if len(words) >= 3 and len(words[-1]) >= 4:
                parts[idx] = " ".join(words[:-1])
                parts.insert(idx + 1, words[-1])
            else:
                mid = max(1, len(words) // 2)
                parts[idx] = " ".join(words[:mid])
                parts.insert(idx + 1, " ".join(words[mid:]))
        return parts

    if parts:
        parts = peel(parts, n)

    if len(parts) == n:
        return parts
    if len(parts) > n:
        # merge extras into last buckets
        extra = len(parts) - n
        merged = parts[: n - 1]
        merged.append(" ".join(parts[n - 1 :]))
        return merged

    words = [w for w in re.split(r"\s+", lyric.strip()) if w]
    if not words:
        return [""] * n
    out = []
    for i in range(n):
        a = int(round(i * len(words) / n))
        b = int(round((i + 1) * len(words) / n))
        out.append(" ".join(words[a:b]))
    return out


def parse_overlay_text(text: str, section_id: str) -> list[ChartChord]:
    """Parse Munson-style chord-above-lyric overlay into chart chords."""
    lines = [ln.strip() for ln in text.splitlines() if ln.strip()]
    chords_out: list[ChartChord] = []

    section = section_id
    i = 0
    while i < len(lines):
        line = lines[i]
        sec = SECTION_RE.search(line)
        if sec and len(line.split()) <= 3:
            name = sec.group(1).lower().replace("-", "")
            section = name
            i += 1
            continue

        if is_chord_line(line):
            labels = [normalize_chord(t) for t in line.split()]
            labels = [c for c in labels if c]
            lyric = ""
            if i + 1 < len(lines) and is_lyric_line(lines[i + 1]):
                lyric = lines[i + 1]
                i += 2
            else:
                i += 1
            chunks = split_lyric_chunks(lyric, len(labels)) if labels else []
            for j, lab in enumerate(labels):
                words = [w for w in (chunks[j] if j < len(chunks) else "").split() if w]
                chords_out.append(ChartChord(lab, words, section))
            continue
        i += 1

    return chords_out


def sample_ocr_timeline(
    video: Path,
    duration_s: float,
    work: Path,
    step_s: float = 2.0,
) -> list[dict]:
    """OCR cropped frames every step_s; cache ocr_timeline.json."""
    out_path = work / "ocr_timeline.json"
    crop_dir = work / "ocr_crops"
    if out_path.exists():
        return json.loads(out_path.read_text())

    entries = []
    t = 0.0
    idx = 0
    while t < duration_s:
        img = crop_dir / f"crop_{idx:04d}.jpg"
        try:
            _grab_frame(video, t, img)
            text = _tesseract(img)
        except Exception as e:
            text = ""
            print(f"  OCR skip t={t:.1f}: {e}")
        chords = []
        for m in CHORD_TOKEN.finditer(text):
            c = normalize_chord(m.group(1))
            if c:
                chords.append(c)
        sec_m = SECTION_RE.search(text)
        entries.append(
            {
                "t": round(t, 2),
                "section": sec_m.group(1).upper() if sec_m else None,
                "chords": chords,
                "text": text,
            }
        )
        idx += 1
        t += step_s
        if idx % 20 == 0:
            print(f"  OCR {t:.0f}s / {duration_s:.0f}s")

    out_path.write_text(json.dumps(entries, indent=2))
    return entries


def build_chart_from_ocr(timeline: list[dict]) -> list[ChartChord]:
    """
    Pick the richest OCR frame per section and parse chord/lyric pairs.
    Deduplicate consecutive identical section parses.
    """
    # Group by section label when present
    best: dict[str, dict] = {}
    untitled: list[dict] = []
    for e in timeline:
        sec = (e.get("section") or "").upper() or None
        score = len(e.get("chords") or []) + len((e.get("text") or "").split())
        if not sec:
            untitled.append(e)
            continue
        prev = best.get(sec)
        if prev is None or score > prev["_score"]:
            best[sec] = {**e, "_score": score}

    # Also keep high-scoring untitled frames (prechorus often missing header)
    untitled.sort(key=lambda e: len(e.get("chords") or []), reverse=True)

    chart: list[ChartChord] = []
    seen_sig: set[str] = set()

    def add_from(entry: dict, section_fallback: str) -> None:
        parsed = parse_overlay_text(entry.get("text") or "", section_fallback)
        if not parsed:
            return
        sig = "|".join(f"{c.label}:{(' '.join(c.words))}" for c in parsed)
        if sig in seen_sig:
            return
        seen_sig.add(sig)
        chart.extend(parsed)

    # Prefer ordered musical sections
    order = ["INTRO", "VERSE", "PRECHORUS", "PRE-CHORUS", "CHORUS", "BRIDGE", "OUTRO"]
    used_secs = set()
    for name in order:
        key = name.replace("-", "")
        # timeline stores PRECHORUS etc
        match = None
        for k, v in best.items():
            if k.replace("-", "") == key or k == name:
                match = v
                used_secs.add(k)
                break
        if match:
            sid = key.lower().replace("prechorus", "pre")
            if sid == "verse":
                sid = f"verse{sum(1 for c in chart if c.section_id.startswith('verse')) + 1}"
            elif sid == "chorus":
                sid = f"chorus{sum(1 for c in chart if c.section_id.startswith('chorus')) + 1}"
            elif sid == "pre":
                sid = f"pre{sum(1 for c in chart if c.section_id.startswith('pre')) + 1}"
            add_from(match, sid)

    for e in untitled[:5]:
        add_from(e, "main")

    return chart


def build_fallback_chart_from_whisper(
    words: list,
    bpm: float,
) -> list[ChartChord]:
    """Last resort: group whisper words into ~1-bar lyric chunks under C."""
    if not words:
        return [ChartChord("C", [], "intro")]
    bar_s = (60.0 / bpm) * 4
    chart: list[ChartChord] = []
    bucket: list = []
    bucket_start = words[0].start
    for w in words:
        if bucket and (w.start - bucket_start) >= bar_s:
            chart.append(
                ChartChord("C", [x.raw.strip(".,!?") for x in bucket], "main")
            )
            bucket = []
            bucket_start = w.start
        bucket.append(w)
    if bucket:
        chart.append(ChartChord("C", [x.raw.strip(".,!?") for x in bucket], "main"))
    return chart
