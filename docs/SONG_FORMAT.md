# Ukesician song format (`.uke.json`)

Songs are JSON files with `version: 1`. Times are milliseconds from song start.

## Top-level fields

| Field | Type | Description |
|---|---|---|
| `version` | `1` | Format version |
| `id` | string | Stable id |
| `title` | string | Display title |
| `artist` | string? | Optional |
| `tuning` | `[G,C,E,A]` | String names top→bottom (default high-G) |
| `bpm` | number | Tempo (takt) |
| `timeSignature` | `[beats, unit]` | e.g. `[4, 4]` |
| `durationMs` | number | Total length |
| `prerollMs` | number? | Empty lead-in before first note (default: 2 bars) |
| `audio` | object? | Optional backing track (see below) |
| `sections` | array? | Named sections for labels |
| `lyrics` | array? | Timed lyric lines (see below) |
| `events` | array | Notes and chords (see below) |

### Chord-aligned lyrics (recommended)

Put a `lyric` string on each chord so the roll shows **which words belong to which chord**:

```json
{ "type": "chord", "startMs": 52000, "durationMs": 2000, "label": "Am", "lyric": "We keep this love in a" },
{ "type": "chord", "startMs": 54000, "durationMs": 2000, "label": "F", "lyric": "photograph" }
```

The app draws each fragment for the **full chord duration**, so the text stays visible until the next chord change.

You can also use a top-level `lyrics` array with `startMs` / `endMs` (same timeline). If chords have `lyric`, those take priority for the roll.

### Optional `audio` (music overlay)

```json
{
  "audio": {
    "src": "/audio/my-song.mp3",
    "offsetMs": 0,
    "volume": 0.85
  }
}
```

- `src`: URL to an audio file (put files in `public/audio/`)
- `offsetMs`: shift audio vs tab zero (negative if the file starts earlier)
- `volume`: 0–1

In the player, **Music** toggles the overlay. It follows play/pause, timeline seek, loop window, and speed.

- With `audio.src`: plays that file (`playbackRate` matches speed)
- Without `audio`: synthesizes plucks from notes/strums (pitch stays correct at any speed)

## Events

### Chord (`type: "chord"`)

Whole-chord block spanning the fretboard.

```json
{
  "type": "chord",
  "startMs": 0,
  "durationMs": 4000,
  "label": "C",
  "color": "#3D9B6E",
  "frets": [0, 0, 0, 3],
  "strums": [
    { "offsetMs": 0, "direction": "down" },
    { "offsetMs": 1000, "direction": "up" },
    { "offsetMs": 2000, "direction": "mute" },
    { "offsetMs": 3000, "direction": "tap" }
  ]
}
```

- `frets`: G,C,E,A frets (`-1` = muted)
- `strums[].direction`: `down` | `up` | `mute` | `tap`
- `strums[].offsetMs`: relative to chord `startMs`

### Note (`type: "note"`)

Single-string tablature pill.

```json
{
  "type": "note",
  "startMs": 2000,
  "durationMs": 500,
  "string": 2,
  "fret": 3,
  "color": "#5BA3E0",
  "technique": "hammer-on",
  "finger": 2
}
```

- `string`: `0`–`3` (G,C,E,A)
- `technique`: `none` | `hammer-on` | `pull-off` | `slide` | `tap` | `ghost`
- `finger`: optional left-hand `1`–`4`

## Timing ball

The bouncing timing dot lands on chord starts, note starts, and each strum/tap offset so the player can follow rhythm closely.

## Bundled examples

See `src/songs/examples.ts` and `public/songs/*.uke.json`.

**Photograph** (`photograph.uke.json`) was extracted from
[MunsonCovers’ ukulele lesson](https://www.youtube.com/watch?v=1IKkHFTvc_E).
See [EXTRACT.md](./EXTRACT.md) for the general YouTube → `.uke.json` tool:

```bash
python3 scripts/extract_uke.py --preset photograph
# or any lesson URL:
python3 scripts/extract_uke.py "https://youtube.com/watch?v=…" --title "…" --install-app
```
