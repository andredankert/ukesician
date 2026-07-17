import type { LyricLine, Song, SongEvent } from '../types/song';

const DEFAULT_COLORS = [
  '#3D9B6E',
  '#4A7BC8',
  '#E07A3D',
  '#C45C8A',
  '#E8A838',
  '#5BA3E0',
  '#7BC67E',
  '#C47AD0',
];

/**
 * Stable chord-label → color map (keys are normalizeChordLabel output).
 * Common uke chords share the palette used by bundled practice songs.
 */
const CHORD_COLORS: Record<string, string> = {
  c: '#3D9B6E',
  g: '#4A7BC8',
  am: '#C45C8A',
  f: '#E07A3D',
  em: '#E8A838',
  dm: '#5BA3E0',
  d: '#7BC67E',
  a: '#C47AD0',
  e: '#3D9B6E',
  bm: '#4A7BC8',
  b: '#E07A3D',
  gm: '#C45C8A',
  g7: '#4A7BC8',
  c7: '#3D9B6E',
  d7: '#7BC67E',
  a7: '#C47AD0',
  e7: '#E8A838',
  f7: '#E07A3D',
  bb: '#5BA3E0',
  'b♭': '#5BA3E0',
  cm: '#7BC67E',
  fm: '#C47AD0',
  'c#m': '#E8A838',
  'f#m': '#5BA3E0',
  'g#m': '#C45C8A',
};

/** Normalize chord labels so Am / am / AM map to the same color key. */
export function normalizeChordLabel(label: string): string {
  const trimmed = label.trim();
  if (!trimmed) return '';
  const match = trimmed.match(/^([A-Ga-g])([#b♯♭]?)(.*)$/u);
  if (!match) return trimmed.toLowerCase();
  const root = match[1].toUpperCase();
  const accidental = match[2].replace('♯', '#').replace('♭', 'b');
  const quality = match[3].toLowerCase();
  return `${root}${accidental}${quality}`.toLowerCase();
}

function hashChordKey(key: string): number {
  let h = 0;
  for (let i = 0; i < key.length; i++) {
    h = (h * 31 + key.charCodeAt(i)) | 0;
  }
  return Math.abs(h);
}

export function chordColor(label: string): string {
  const key = normalizeChordLabel(label);
  if (!key) return DEFAULT_COLORS[0];
  return CHORD_COLORS[key] ?? DEFAULT_COLORS[hashChordKey(key) % DEFAULT_COLORS.length];
}

export function eventColor(event: SongEvent, index: number): string {
  if (event.color) return event.color;
  if (event.type === 'chord') return chordColor(event.label);
  return DEFAULT_COLORS[index % DEFAULT_COLORS.length];
}

export function formatTime(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export function msPerBeat(bpm: number): number {
  return 60000 / bpm;
}

export function defaultPrerollMs(song: Pick<Song, 'bpm' | 'timeSignature' | 'prerollMs'>): number {
  if (song.prerollMs != null) return Math.max(0, song.prerollMs);
  // Two empty bars to get ready
  return Math.round(msPerBeat(song.bpm) * song.timeSignature[0] * 2);
}

/**
 * Pads an empty lead-in before the first event and shifts audio so the
 * backing track still lines up with the chart after the count-in.
 */
export function prepareSong(song: Song): Song {
  const preroll = defaultPrerollMs(song);
  if (preroll <= 0) return { ...song, prerollMs: 0 };

  const shift = (ms: number) => ms + preroll;

  return {
    ...song,
    prerollMs: preroll,
    durationMs: song.durationMs + preroll,
    audio: song.audio
      ? {
          ...song.audio,
          offsetMs: (song.audio.offsetMs ?? 0) - preroll,
        }
      : undefined,
    sections: song.sections?.map((section) => ({
      ...section,
      startMs: shift(section.startMs),
    })),
    lyrics: song.lyrics?.map((line) => ({
      ...line,
      startMs: shift(line.startMs),
      endMs: line.endMs != null ? shift(line.endMs) : undefined,
    })),
    events: song.events.map((event) => ({
      ...event,
      startMs: shift(event.startMs),
    })),
  };
}

export function beatAt(song: Song, timeMs: number): number {
  return timeMs / msPerBeat(song.bpm);
}

export function sectionAt(song: Song, timeMs: number): string | null {
  if (!song.sections?.length) return null;
  let current = song.sections[0];
  for (const section of song.sections) {
    if (section.startMs <= timeMs) current = section;
    else break;
  }
  return current.name;
}

export function lyricsAround(
  song: Song,
  timeMs: number,
): { current: LyricLine | null; next: LyricLine | null; prev: LyricLine | null } {
  const lines = song.lyrics ?? [];
  if (!lines.length) return { current: null, next: null, prev: null };

  let idx = -1;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const end =
      line.endMs ??
      lines[i + 1]?.startMs ??
      song.durationMs;
    if (timeMs >= line.startMs && timeMs < end) {
      idx = i;
      break;
    }
    if (timeMs >= line.startMs) idx = i;
  }

  if (idx < 0) {
    return { current: null, next: lines[0] ?? null, prev: null };
  }

  return {
    current: lines[idx] ?? null,
    next: lines[idx + 1] ?? null,
    prev: lines[idx - 1] ?? null,
  };
}

/** Timing landmarks for the bouncing ball (chord starts + note starts + strum hits). */
export function timingPoints(song: Song): number[] {
  const points = new Set<number>([0]);
  const preroll = song.prerollMs ?? 0;
  const beat = msPerBeat(song.bpm);

  // Count-in beats during empty preroll
  if (preroll > 0) {
    for (let t = beat; t < preroll; t += beat) {
      points.add(Math.round(t));
    }
    points.add(preroll);
  }

  for (const event of song.events) {
    points.add(event.startMs);
    if (event.type === 'chord' && event.strums) {
      for (const strum of event.strums) {
        points.add(event.startMs + strum.offsetMs);
      }
    }
  }
  points.add(song.durationMs);
  return [...points].sort((a, b) => a - b);
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * Expand phrase lyrics into one timed block per word so they can be
 * dragged independently in edit mode. Prefers chord.lyric phrases when present.
 */
export function expandToWordLyrics(song: Song): LyricLine[] {
  const existing = song.lyrics ?? [];
  const mostlyWords =
    existing.length > 0 &&
    existing.filter((l) => l.text.trim().split(/\s+/).length === 1).length >=
      existing.length * 0.7;

  if (mostlyWords) {
    return existing.map((l) => ({
      ...l,
      endMs: l.endMs ?? song.durationMs,
    }));
  }

  const words: LyricLine[] = [];

  const chordPhrases = song.events.filter(
    (e): e is Extract<SongEvent, { type: 'chord' }> => e.type === 'chord' && Boolean(e.lyric?.trim()),
  );

  if (chordPhrases.length) {
    for (const chord of chordPhrases) {
      const parts = chord.lyric!.trim().split(/\s+/).filter(Boolean);
      if (!parts.length) continue;
      const slice = chord.durationMs / parts.length;
      parts.forEach((text, i) => {
        const startMs = Math.round(chord.startMs + i * slice);
        words.push({
          startMs,
          endMs: Math.round(startMs + slice),
          text,
          sectionId: chord.sectionId,
        });
      });
    }
    return words;
  }

  for (const line of existing) {
    const parts = line.text.trim().split(/\s+/).filter(Boolean);
    if (!parts.length) continue;
    const end = line.endMs ?? song.durationMs;
    const span = Math.max(1, end - line.startMs);
    const slice = span / parts.length;
    parts.forEach((text, i) => {
      const startMs = Math.round(line.startMs + i * slice);
      words.push({
        startMs,
        endMs: Math.round(startMs + slice),
        text,
        sectionId: line.sectionId,
      });
    });
  }

  return words;
}

/** Strip in-chord lyric strings once words live in lyrics[] (avoids duplicate UI). */
export function stripChordLyrics(song: Song): Song {
  return {
    ...song,
    events: song.events.map((e) => {
      if (e.type !== 'chord' || !e.lyric) return e;
      const { lyric: _lyric, ...rest } = e;
      return rest;
    }),
  };
}

export function prepareEditableSong(raw: Song): Song {
  const prepared = prepareSong(raw);
  const words = expandToWordLyrics(prepared);
  return stripChordLyrics({
    ...prepared,
    lyrics: words,
  });
}

interface TimedBlock {
  /** Index in the source array */
  index: number;
  start: number;
  end: number;
}

const MIN_EVENT_MS = 80;
const MIN_LYRIC_MS = 40;

/**
 * After placing one block, cascade so nothing overlaps:
 * later blocks are pushed right, earlier blocks are pushed left.
 */
function cascadeNoOverlap(blocks: TimedBlock[], movedPos: number): TimedBlock[] {
  const next = blocks.map((b) => ({ ...b }));

  // Push forward (right)
  for (let i = movedPos + 1; i < next.length; i++) {
    if (next[i].start < next[i - 1].end) {
      const shift = next[i - 1].end - next[i].start;
      next[i].start += shift;
      next[i].end += shift;
    }
  }

  // Push backward (left)
  for (let i = movedPos - 1; i >= 0; i--) {
    if (next[i].end > next[i + 1].start) {
      const shift = next[i].end - next[i + 1].start;
      next[i].start -= shift;
      next[i].end -= shift;
    }
  }

  // Keep timeline non-negative: if anything went below 0, shift the whole chain right
  const minStart = Math.min(...next.map((b) => b.start));
  if (minStart < 0) {
    const fix = -minStart;
    for (const b of next) {
      b.start += fix;
      b.end += fix;
    }
  }

  return next;
}

function applyEventBlocks(song: Song, blocks: TimedBlock[]): Song {
  const byIndex = new Map(blocks.map((b) => [b.index, b]));
  let maxEnd = 0;
  const events = song.events.map((event, i) => {
    const b = byIndex.get(i);
    if (!b) return event;
    maxEnd = Math.max(maxEnd, b.end);
    return {
      ...event,
      startMs: Math.round(b.start),
      durationMs: Math.max(MIN_EVENT_MS, Math.round(b.end - b.start)),
    };
  });
  return {
    ...song,
    events,
    durationMs: Math.max(song.durationMs, Math.round(maxEnd) + 1),
  };
}

function applyLyricBlocks(song: Song, blocks: TimedBlock[]): Song {
  const byIndex = new Map(blocks.map((b) => [b.index, b]));
  let maxEnd = 0;
  const lyrics = (song.lyrics ?? []).map((line, i) => {
    const b = byIndex.get(i);
    if (!b) return line;
    maxEnd = Math.max(maxEnd, b.end);
    return {
      ...line,
      startMs: Math.round(b.start),
      endMs: Math.max(Math.round(b.start) + MIN_LYRIC_MS, Math.round(b.end)),
    };
  });
  return {
    ...song,
    lyrics,
    durationMs: Math.max(song.durationMs, Math.round(maxEnd) + 1),
  };
}

/**
 * Move/resize a chord/note. Neighbors are pushed on contact (no overlap, no jumping over).
 */
export function patchEvent(
  song: Song,
  index: number,
  patch: Partial<Pick<SongEvent, 'startMs' | 'durationMs'>>,
): Song {
  const event = song.events[index];
  if (!event) return song;

  const ordered: TimedBlock[] = song.events
    .map((e, i) => ({
      index: i,
      start: e.startMs,
      end: e.startMs + e.durationMs,
    }))
    .sort((a, b) => a.start - b.start || a.index - b.index);

  const movedPos = ordered.findIndex((b) => b.index === index);
  if (movedPos < 0) return song;

  const duration = Math.max(MIN_EVENT_MS, patch.durationMs ?? event.durationMs);
  let start = patch.startMs ?? event.startMs;
  let end = start + duration;

  // If only duration changed with start fixed (resize-right), keep start
  if (patch.startMs == null && patch.durationMs != null) {
    start = event.startMs;
    end = start + duration;
  }
  // If start moved with end implied by duration
  if (patch.startMs != null && patch.durationMs != null) {
    start = patch.startMs;
    end = start + duration;
  }

  ordered[movedPos] = { index, start, end };
  const resolved = cascadeNoOverlap(ordered, movedPos);
  return applyEventBlocks(song, resolved);
}

/**
 * Move/resize a lyric word. Neighbors are pushed on contact (no overlap, no jumping over).
 */
export function patchLyric(
  song: Song,
  index: number,
  patch: Partial<Pick<LyricLine, 'startMs' | 'endMs'>>,
): Song {
  const lyrics = song.lyrics ?? [];
  const line = lyrics[index];
  if (!line) return song;

  const ordered: TimedBlock[] = lyrics
    .map((l, i) => ({
      index: i,
      start: l.startMs,
      end: l.endMs ?? l.startMs + MIN_LYRIC_MS,
    }))
    .sort((a, b) => a.start - b.start || a.index - b.index);

  const movedPos = ordered.findIndex((b) => b.index === index);
  if (movedPos < 0) return song;

  const old = ordered[movedPos];
  let start = patch.startMs ?? old.start;
  let end = patch.endMs ?? old.end;
  if (end - start < MIN_LYRIC_MS) {
    if (patch.endMs == null && patch.startMs != null) {
      end = start + (old.end - old.start);
    } else if (patch.startMs == null && patch.endMs != null) {
      start = end - Math.max(MIN_LYRIC_MS, old.end - old.start);
    } else {
      end = start + MIN_LYRIC_MS;
    }
  }

  ordered[movedPos] = { index, start, end };
  const resolved = cascadeNoOverlap(ordered, movedPos);
  return applyLyricBlocks(song, resolved);
}

/** Insert a silent break after a chord by shifting later events/lyrics. */
export function insertBreakAfterChord(song: Song, chordIndex: number, breakMs: number): Song {
  const chord = song.events[chordIndex];
  if (!chord || breakMs <= 0) return song;
  const cut = chord.startMs + chord.durationMs;
  return {
    ...song,
    durationMs: song.durationMs + breakMs,
    events: song.events.map((e, i) =>
      i > chordIndex && e.startMs >= cut - 1 ? { ...e, startMs: e.startMs + breakMs } : e,
    ),
    lyrics: (song.lyrics ?? []).map((l) =>
      l.startMs >= cut - 1
        ? {
            ...l,
            startMs: l.startMs + breakMs,
            endMs: (l.endMs ?? l.startMs + 200) + breakMs,
          }
        : l,
    ),
    sections: song.sections?.map((s) =>
      s.startMs >= cut ? { ...s, startMs: s.startMs + breakMs } : s,
    ),
  };
}
