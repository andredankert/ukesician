from __future__ import annotations

import json
from pathlib import Path

from .chart import ChartChord
from .music import frets_for

MIN_CHORD_MS = 400
BREAK_GAP_S = 0.85


def island_strums(duration_ms: int, bar_ms: float) -> list[dict]:
    if duration_ms < 500:
        return [{"offsetMs": 0, "direction": "down"}]
    pattern = [0.0, 0.25, 0.375, 0.625, 0.75, 0.875]
    dirs = ["down", "down", "up", "up", "down", "up"]
    if duration_ms < bar_ms * 0.65:
        pattern, dirs = pattern[:3], dirs[:3]
    out = []
    for p, d in zip(pattern, dirs):
        off = int(round(p * duration_ms))
        if off >= duration_ms - 40:
            break
        out.append({"offsetMs": off, "direction": d})
    return out or [{"offsetMs": 0, "direction": "down"}]


def section_display_name(section_id: str) -> str:
    mapping = {
        "intro": "Intro",
        "verse": "Verse",
        "verse1": "Verse 1",
        "verse2": "Verse 2",
        "pre": "Pre-Chorus",
        "pre1": "Pre-Chorus",
        "pre2": "Pre-Chorus",
        "chorus": "Chorus",
        "chorus1": "Chorus 1",
        "chorus2": "Chorus 2",
        "chorus3": "Chorus 3",
        "bridge": "Bridge",
        "outro": "Outro",
        "main": "Song",
    }
    if section_id in mapping:
        return mapping[section_id]
    return section_id.replace("_", " ").title()


def build_song_dict(
    *,
    chart: list[ChartChord],
    duration_s: float,
    bpm: float,
    song_id: str,
    title: str,
    artist: str | None,
    audio_src: str | None,
    revision: int = 1,
    preroll_bars: float = 2.0,
) -> dict:
    bar_ms = (60_000 / bpm) * 4
    preroll_ms = int(round(bar_ms * preroll_bars))

    events = []
    lyrics = []
    sections_meta = []
    seen: set[str] = set()

    for i, ch in enumerate(chart):
        start_s = float(ch.start_s or 0.0)
        if i + 1 < len(chart):
            next_start = float(chart[i + 1].start_s or start_s + bar_ms / 1000)
        else:
            next_start = min(duration_s - 1.0, start_s + bar_ms / 1000)

        last_word_end = ch.word_times[-1][2] if ch.word_times else None
        end_s = next_start
        if last_word_end is not None and (next_start - last_word_end) >= BREAK_GAP_S:
            end_s = min(
                next_start,
                last_word_end + max(0.3, min((next_start - last_word_end) * 0.3, 0.9)),
            )

        start_ms = int(round(start_s * 1000))
        if events:
            prev_end = events[-1]["startMs"] + events[-1]["durationMs"]
            if start_ms < prev_end:
                start_ms = prev_end

        end_ms = int(round(end_s * 1000))
        if i + 1 < len(chart):
            natural_next = int(round(float(chart[i + 1].start_s or 0) * 1000))
            if last_word_end is None or (float(chart[i + 1].start_s or 0) - last_word_end) < BREAK_GAP_S:
                end_ms = max(start_ms + MIN_CHORD_MS, natural_next)
            else:
                end_ms = max(start_ms + MIN_CHORD_MS, min(end_ms, natural_next))
        if end_ms <= start_ms:
            end_ms = start_ms + MIN_CHORD_MS

        duration_ms = max(MIN_CHORD_MS, end_ms - start_ms)
        lyric_phrase = " ".join(ch.words)
        ev: dict = {
            "type": "chord",
            "startMs": start_ms,
            "durationMs": duration_ms,
            "label": ch.label,
            "frets": frets_for(ch.label),
            "strums": island_strums(duration_ms, bar_ms),
            "sectionId": ch.section_id,
        }
        if lyric_phrase:
            ev["lyric"] = lyric_phrase
        events.append(ev)

        if ch.section_id not in seen:
            seen.add(ch.section_id)
            sections_meta.append(
                {
                    "id": ch.section_id,
                    "name": section_display_name(ch.section_id),
                    "startMs": start_ms,
                }
            )

        for word, ws, we in ch.word_times:
            lyrics.append(
                {
                    "startMs": int(round(ws * 1000)),
                    "endMs": int(round(max(we, ws + 0.08) * 1000)),
                    "text": word,
                    "sectionId": ch.section_id,
                }
            )

    lyrics.sort(key=lambda l: (l["startMs"], l["endMs"]))
    for i in range(len(lyrics) - 1):
        if lyrics[i]["endMs"] > lyrics[i + 1]["startMs"]:
            lyrics[i]["endMs"] = max(lyrics[i]["startMs"] + 40, lyrics[i + 1]["startMs"])

    song: dict = {
        "version": 1,
        "id": song_id,
        "revision": revision,
        "title": title,
        "tuning": ["G", "C", "E", "A"],
        "bpm": bpm,
        "timeSignature": [4, 4],
        "durationMs": int(round(duration_s * 1000)),
        "prerollMs": preroll_ms,
        "sections": sections_meta,
        "lyrics": lyrics,
        "events": events,
    }
    if artist:
        song["artist"] = artist
    if audio_src:
        song["audio"] = {"src": audio_src, "offsetMs": 0, "volume": 0.9}
    return song


def write_song(song: dict, *paths: Path) -> None:
    text = json.dumps(song, indent=2, ensure_ascii=False) + "\n"
    for p in paths:
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(text)
        print(f"Wrote {p}")
