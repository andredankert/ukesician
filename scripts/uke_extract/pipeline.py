from __future__ import annotations

import json
from pathlib import Path

from .align import (
    align_chart_to_whisper,
    align_section,
    fill_word_times_with_interpolation,
    interpolate_missing,
    place_on_grid,
)
from .build_song import build_song_dict, write_song
from .chart import ChartChord, load_chart_json
from .download import download_youtube, export_mp3, slugify
from .ocr import (
    build_chart_from_ocr,
    build_fallback_chart_from_whisper,
    sample_ocr_timeline,
)
from .whisper_job import load_whisper, transcribe


def align_photograph_special(
    chart: list[ChartChord],
    whisper,
    duration_s: float,
    bpm: float,
    windows: dict[str, tuple[float, float]],
) -> tuple[int, int]:
    """Photograph-specific windows + chorus3 grid (Whisper missed necklace verse)."""
    bar_s = (60.0 / bpm) * 4
    total_m = total_t = 0

    first_sing = next((w.start for w in whisper if w.start >= 16.5), 17.3)
    intro = [c for c in chart if c.section_id == "intro"]
    if intro:
        place_on_grid(intro, 0.0, first_sing)

    by_section: dict[str, list[ChartChord]] = {}
    for ch in chart:
        by_section.setdefault(ch.section_id, []).append(ch)

    for sid, chords in by_section.items():
        if sid == "intro":
            continue
        if sid == "chorus3":
            split = next(
                (i for i, c in enumerate(chords) if c.words[:3] == ["And", "if", "you"]),
                len(chords),
            )
            place_on_grid(chords[:split], 186.0, 200.35)
            print(f"  {sid:8} opening grid {split} chords")
            rest = chords[split:]
            if rest:
                m, t = align_section(rest, whisper, 200.0, 237.0)
                total_m += m
                total_t += t
                print(f"  {sid:8} rest aligned {m}/{t}")
                for ch in rest:
                    fill_word_times_with_interpolation(ch)
            continue

        t0, t1 = windows.get(sid, (0.0, duration_s))
        m, t = align_section(chords, whisper, t0, t1)
        total_m += m
        total_t += t
        print(f"  {sid:8} aligned {m}/{t}")
        for ch in chords:
            fill_word_times_with_interpolation(ch)

    interpolate_missing(chart, bar_s)
    last = 0.0
    for ch in chart:
        assert ch.start_s is not None
        if ch.start_s < last:
            ch.start_s = last + 0.05
        last = ch.start_s
    return total_m, total_t


def extract_uke(
    *,
    url: str | None = None,
    work_dir: Path,
    out_json: Path | None = None,
    out_mp3: Path | None = None,
    title: str | None = None,
    artist: str | None = None,
    song_id: str | None = None,
    bpm: float = 110.0,
    chart_path: Path | None = None,
    preset: str | None = None,
    skip_ocr: bool = False,
    whisper_model: str = "base.en",
    audio_url_path: str | None = None,
    also_copy: list[Path] | None = None,
    revision: int = 1,
    install_app: bool = False,
    repo_root: Path | None = None,
) -> dict:
    """
    Full pipeline: download → whisper → (ocr|chart|preset) → align → write .uke.json (+ mp3).
    """
    work_dir.mkdir(parents=True, exist_ok=True)
    video = work_dir / "video.mp4"
    audio = work_dir / "audio.wav"
    whisper_path = work_dir / "whisper.json"

    meta: dict = {}
    if url:
        meta = download_youtube(url, work_dir)
    elif not audio.exists() and not video.exists():
        raise SystemExit(f"No url given and no audio/video in {work_dir}")

    if not audio.exists() and video.exists():
        from .download import run

        run(
            [
                "ffmpeg",
                "-y",
                "-i",
                str(video),
                "-vn",
                "-acodec",
                "pcm_s16le",
                "-ar",
                "16000",
                "-ac",
                "1",
                str(audio),
            ],
            capture_output=True,
        )

    duration_s, whisper = transcribe(audio, whisper_path, model_size=whisper_model)

    # Chart source
    chart: list[ChartChord]
    if preset == "photograph":
        from .presets.photograph import (
            PHOTOGRAPH_WINDOWS,
            build_photograph_chart,
        )

        chart = build_photograph_chart()
        print("Using curated Photograph chart")
        print("Aligning…")
        align_photograph_special(chart, whisper, duration_s, bpm, PHOTOGRAPH_WINDOWS)
    elif chart_path:
        chart = load_chart_json(chart_path)
        print(f"Loaded chart ({len(chart)} chords) from {chart_path}")
        print("Aligning…")
        align_chart_to_whisper(chart, whisper, duration_s, bpm)
    else:
        if skip_ocr:
            chart = build_fallback_chart_from_whisper(whisper, bpm)
            print(f"Whisper fallback chart ({len(chart)} bars)")
        else:
            if not video.exists():
                raise SystemExit("OCR needs video.mp4 — pass a YouTube URL or place video in work dir")
            print("OCR sampling (chord overlays)…")
            timeline = sample_ocr_timeline(video, duration_s, work_dir)
            chart = build_chart_from_ocr(timeline)
            if len(chart) < 4:
                print("OCR chart too thin — falling back to Whisper bars")
                chart = build_fallback_chart_from_whisper(whisper, bpm)
            else:
                print(f"OCR chart: {len(chart)} chords")
                (work_dir / "chart_auto.json").write_text(
                    json.dumps(
                        [
                            {
                                "label": c.label,
                                "lyric": " ".join(c.words),
                                "section": c.section_id,
                            }
                            for c in chart
                        ],
                        indent=2,
                    )
                )
        print("Aligning…")
        align_chart_to_whisper(chart, whisper, duration_s, bpm)

    yt_title = (meta.get("title") or title or "Untitled").strip()
    final_title = title or yt_title
    final_id = song_id or slugify(final_title)
    final_artist = artist or (meta.get("uploader") if meta else None)

    root = repo_root
    paths: list[Path] = []
    if install_app and root is not None:
        paths = [
            root / "src" / "songs" / f"{final_id}.uke.json",
            root / "public" / "songs" / f"{final_id}.uke.json",
        ]
        out_json = paths[0]
        if out_mp3 is None:
            out_mp3 = root / "public" / "audio" / f"{final_id}.mp3"
        if audio_url_path is None:
            audio_url_path = f"/audio/{final_id}.mp3"
    elif out_json is None:
        out_json = work_dir / f"{final_id}.uke.json"

    if out_mp3 is None:
        if out_json.parent.name == "songs":
            out_mp3 = out_json.parent.parent / "audio" / f"{final_id}.mp3"
        else:
            out_mp3 = out_json.with_suffix(".mp3")

    if audio_url_path is None:
        audio_url_path = f"/audio/{final_id}.mp3"

    print(f"Encoding mp3 → {out_mp3}")
    export_mp3(audio, out_mp3)

    song = build_song_dict(
        chart=chart,
        duration_s=duration_s,
        bpm=bpm,
        song_id=final_id,
        title=final_title,
        artist=final_artist,
        audio_src=audio_url_path,
        revision=revision,
    )

    write_paths = [out_json]
    if also_copy:
        write_paths.extend(also_copy)
    if install_app and root is not None:
        for p in paths:
            if p not in write_paths:
                write_paths.append(p)
    write_song(song, *write_paths)

    print(
        f"Done: {len(song['events'])} chords, {len(song['lyrics'])} words, "
        f"{song['durationMs']} ms"
    )
    return song
