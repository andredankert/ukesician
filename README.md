# Ukesician

Simple Yousician-style ukulele practice app: pick a song, follow notes/chords with a bouncing timing ball, change speed, scrub the timeline, and loop a practice window.

No microphone scoring — visual play-along only.

## Features

- Song menu
- Scrolling fretboard with chord blocks + single-string notes
- Strum / mute / tap markers inside chords
- Technique badges (H / P / S / T)
- Timing ball synced to notes and strums
- Speed: 0.5× → 1.5×
- Timeline seek + green practice loop window
- Optional **Music** overlay (backing track file, or synthesized guide from the tab)
- Android APK via Capacitor

## Song format

See [docs/SONG_FORMAT.md](docs/SONG_FORMAT.md). Example files live in `public/songs/*.uke.json` and are also bundled in `src/songs/examples.ts`.

## Develop (browser)

```bash
npm install
npm run dev
```

## Build debug APK

Requires JDK 21+ and Android SDK (`ANDROID_HOME`).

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
