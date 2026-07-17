# Extracting songs from YouTube

Ukesician can turn a **ukulele lesson video** (chords + lyrics on screen, like MunsonCovers) into a playable `.uke.json` plus backing mp3.

## One-shot CLI

```bash
# System tools
brew install yt-dlp ffmpeg tesseract

# Python deps (once)
python3 -m venv tmp/extract-venv
source tmp/extract-venv/bin/activate
pip install -r scripts/requirements-extract.txt

# Automatic extract (OCR overlays + Whisper timing)
python3 scripts/extract_uke.py "https://www.youtube.com/watch?v=VIDEO_ID" \
  --title "Song Title" \
  --artist "Artist · Lesson channel" \
  --bpm 110 \
  --id my-song \
  --install-app
```

`--install-app` writes:

- `src/songs/my-song.uke.json`
- `public/songs/my-song.uke.json`
- `public/audio/my-song.mp3`

Scratch files land in `tmp/extract/` (or `--work …`).

Then register the song in `src/songs/examples.ts` if you want it in the menu.

## Chart file (recommended for quality)

Automatic OCR is best-effort. For practice-ready timing, provide a chart JSON where each chord lists the lyric words that sit under it in the video:

```json
[
  {"label": "C", "lyric": "Loving can hurt", "section": "verse1"},
  {"label": "Am", "lyric": "sometimes", "section": "verse1"},
  {"label": "G", "lyric": "But it's the only thing", "section": "verse1"},
  {"label": "F", "lyric": "", "section": "verse1"}
]
```

```bash
python3 scripts/extract_uke.py "https://..." \
  --chart my_chart.json \
  --title "…" --bpm 110 --id my-song --install-app
```

Whisper aligns those lyric words to real speech times; singing pauses become gaps on the timeline.

## Photograph preset

Photograph uses a curated chart (OCR alone is not enough for that lesson):

```bash
python3 scripts/extract_uke.py --preset photograph
```

(Same as the old `scripts/align_photograph.py` flow.)

## What the pipeline does

1. **yt-dlp** — download video + wav  
2. **faster-whisper** — word timestamps (`whisper.json`)  
3. **Tesseract OCR** — sample frames for chord/lyric overlays (unless `--chart` / `--preset` / `--skip-ocr`)  
4. **Align** — map chart lyrics → Whisper times; insert breaks on long pauses  
5. **Build** — island strum pattern, frets, `.uke.json` + mp3  

## Limits

- Works best on lessons with **on-screen chords above lyrics** (Munson-style).  
- Pure performance videos (no overlay) fall back to Whisper bars under a single chord — edit in the app afterward.  
- OCR misreads single letters (`C`↔noise); a hand chart fixes that.  
- Always spot-check in the player and use edit mode for fine timing.
