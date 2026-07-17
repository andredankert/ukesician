#!/usr/bin/env python3
"""
Extract a Ukesician `.uke.json` (+ mp3) from a YouTube uke lesson video.

Examples:
  python3 scripts/extract_uke.py "https://www.youtube.com/watch?v=VIDEO_ID" \\
    --title "My Song" --bpm 100 --install-app

  python3 scripts/extract_uke.py "https://..." --chart my_chart.json --bpm 110

  python3 scripts/extract_uke.py --preset photograph

See docs/EXTRACT.md for details.
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(Path(__file__).resolve().parent))

from uke_extract.pipeline import extract_uke  # noqa: E402
from uke_extract.presets.photograph import PHOTOGRAPH_URL  # noqa: E402


def main() -> None:
    p = argparse.ArgumentParser(description="YouTube → Ukesician .uke.json extractor")
    p.add_argument("url", nargs="?", help="YouTube URL")
    p.add_argument("--work", type=Path, help="Scratch directory (default tmp/<slug>)")
    p.add_argument("--out", type=Path, help="Output .uke.json path")
    p.add_argument("--mp3", type=Path, help="Output mp3 path")
    p.add_argument("--title", type=str, help="Song title")
    p.add_argument("--artist", type=str, help="Artist / lesson credit")
    p.add_argument("--id", dest="song_id", type=str, help="Song id (slug)")
    p.add_argument("--bpm", type=float, default=110.0, help="Tempo (default 110)")
    p.add_argument("--chart", type=Path, help="JSON chart of {label, lyric, section}")
    p.add_argument("--preset", choices=["photograph"], help="Curated known song")
    p.add_argument("--skip-ocr", action="store_true", help="Whisper bar grid only")
    p.add_argument("--whisper-model", default="base.en", help="faster-whisper model")
    p.add_argument(
        "--install-app",
        action="store_true",
        help="Write into src/songs, public/songs, public/audio",
    )
    p.add_argument("--revision", type=int, default=1)
    args = p.parse_args()

    url = args.url
    work = args.work
    out = args.out
    mp3 = args.mp3
    song_id = args.song_id
    title = args.title
    artist = args.artist
    revision = args.revision
    audio_url = None
    also = None
    preset = args.preset
    install = args.install_app

    if preset == "photograph":
        url = url or PHOTOGRAPH_URL
        work = work or (ROOT / "tmp" / "photograph")
        out = out or (ROOT / "src" / "songs" / "photograph.uke.json")
        also = [ROOT / "public" / "songs" / "photograph.uke.json"]
        mp3 = mp3 or (ROOT / "public" / "audio" / "photograph.mp3")
        song_id = song_id or "photograph-uke-c"
        title = title or "Photograph"
        artist = artist or "Ed Sheeran · MunsonCovers uke lesson (C)"
        revision = 2 if revision == 1 else revision
        audio_url = "/audio/photograph.mp3"
        install = False  # paths already set
    elif not url and not work:
        p.error("Provide a YouTube URL, --work with media, or --preset")
    else:
        work = work or (ROOT / "tmp" / "extract")

    extract_uke(
        url=url,
        work_dir=work,
        out_json=out,
        out_mp3=mp3,
        title=title,
        artist=artist,
        song_id=song_id,
        bpm=args.bpm,
        chart_path=args.chart,
        preset=preset,
        skip_ocr=args.skip_ocr,
        whisper_model=args.whisper_model,
        audio_url_path=audio_url,
        also_copy=also,
        revision=revision,
        install_app=install,
        repo_root=ROOT,
    )


if __name__ == "__main__":
    main()
