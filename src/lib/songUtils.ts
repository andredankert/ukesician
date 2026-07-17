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

export function eventColor(event: SongEvent, index: number): string {
  if (event.color) return event.color;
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
