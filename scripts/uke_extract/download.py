from __future__ import annotations

import json
import re
import subprocess
from pathlib import Path


def run(cmd: list[str], **kwargs) -> subprocess.CompletedProcess:
    return subprocess.run(cmd, check=True, **kwargs)


def download_youtube(url: str, work: Path) -> dict:
    """
    Download video + wav audio into work/.
    Returns yt-dlp metadata dict (title, duration, id, …).
    """
    work.mkdir(parents=True, exist_ok=True)
    meta_path = work / "meta.json"
    video = work / "video.mp4"
    audio = work / "audio.wav"

    if not meta_path.exists():
        run(
            [
                "yt-dlp",
                "--no-playlist",
                "-j",
                url,
            ],
            capture_output=True,
            text=True,
        ).stdout
        # re-fetch cleanly to file
        raw = subprocess.check_output(["yt-dlp", "--no-playlist", "-j", url], text=True)
        meta_path.write_text(raw)
    meta = json.loads(meta_path.read_text())

    if not video.exists():
        print("Downloading video…")
        run(
            [
                "yt-dlp",
                "--no-playlist",
                "-f",
                "bv*[ext=mp4]+ba[ext=m4a]/b[ext=mp4]/b",
                "--merge-output-format",
                "mp4",
                "-o",
                str(video),
                url,
            ]
        )

    if not audio.exists():
        print("Extracting audio…")
        run(
            [
                "yt-dlp",
                "--no-playlist",
                "-x",
                "--audio-format",
                "wav",
                "-o",
                str(work / "audio.%(ext)s"),
                url,
            ]
        )
        # yt-dlp may name oddly; normalize
        candidates = list(work.glob("audio*.wav")) + list(work.glob("*.wav"))
        for c in candidates:
            if c.name != "audio.wav":
                c.rename(audio)
                break

    if not audio.exists():
        # fallback via ffmpeg from video
        print("Extracting wav via ffmpeg…")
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

    return meta


def export_mp3(wav: Path, mp3: Path) -> None:
    mp3.parent.mkdir(parents=True, exist_ok=True)
    run(
        [
            "ffmpeg",
            "-y",
            "-i",
            str(wav),
            "-codec:a",
            "libmp3lame",
            "-qscale:a",
            "4",
            str(mp3),
        ],
        capture_output=True,
    )


def slugify(text: str) -> str:
    s = text.lower().strip()
    s = re.sub(r"[^a-z0-9]+", "-", s)
    return s.strip("-")[:48] or "song"
