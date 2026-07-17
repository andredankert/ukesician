# Ukesician

Ukulele practice app in the spirit of Yousician: pick a song, follow notes and chords on a scrolling roll with a bouncing timing ball, change speed, scrub the timeline, and loop a practice window.

No microphone scoring — visual play-along only.

Repo: https://github.com/andredankert/ukesician

## Stack

- **Web:** Vite, React, TypeScript
- **Android:** Capacitor (`npm run apk`)

## Features

- Song menu + import from disk
- Scrolling fretboard with chord blocks + single-string notes
- Strum / mute / tap markers inside chords
- Technique badges (H / P / S / T)
- Timing ball synced to notes and strums
- Speed: 0.5× → 1.5×
- Timeline seek + green practice loop window
- Optional **Music** overlay (backing track file, or synthesized guide from the tab)
- Android APK via Capacitor

## Develop (browser)

```bash
npm install
npm run dev
```

## Build debug APK

Requires JDK 21+ and Android SDK (`ANDROID_HOME`). Uses `scripts/build-apk.sh`.

```bash
export JAVA_HOME=/opt/homebrew/opt/openjdk@21/libexec/openjdk.jdk/Contents/Home
export ANDROID_HOME=$HOME/Library/Android/sdk
export PATH="$JAVA_HOME/bin:$ANDROID_HOME/platform-tools:$PATH"

npm run apk
```

APK output:

`android/app/build/outputs/apk/debug/app-debug.apk`

Install on a connected device:

```bash
npm run apk:install
```

## Song format

See [docs/SONG_FORMAT.md](docs/SONG_FORMAT.md). Example files live in `public/songs/*.uke.json` and are also bundled in `src/songs/examples.ts`.

## Import a song

On the start page, choose **Import song** and pick a `.uke.json` (or `.json`) file from disk. The song is validated lightly and opens in the player for that session (it is not written into the bundled song list).

## Extract songs from YouTube

`scripts/extract_uke.py` turns a ukulele lesson video into `.uke.json` + backing mp3. Full details: [docs/EXTRACT.md](docs/EXTRACT.md).

System tools:

```bash
brew install yt-dlp ffmpeg tesseract
```

Python deps (once):

```bash
python3 -m venv tmp/extract-venv
source tmp/extract-venv/bin/activate
pip install -r scripts/requirements-extract.txt
```

Automatic extract (OCR overlays + Whisper timing):

```bash
python3 scripts/extract_uke.py "https://www.youtube.com/watch?v=VIDEO_ID" \
  --title "Song Title" \
  --artist "Artist · Lesson channel" \
  --bpm 110 \
  --id my-song \
  --install-app
```

`--install-app` writes into `src/songs/`, `public/songs/`, and `public/audio/`. Then register the song in `src/songs/examples.ts` if you want it in the menu.

For better timing, pass a chart JSON (`--chart`) mapping chord labels to lyric words under them. Photograph uses a curated preset:

```bash
python3 scripts/extract_uke.py --preset photograph
```
