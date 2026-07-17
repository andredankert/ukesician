/** Ukesician song format (.uke.json) */

export type StringIndex = 0 | 1 | 2 | 3; // G C E A (high-G tuning default)

export type StrumDirection = 'down' | 'up' | 'mute' | 'tap';

export type Technique =
  | 'none'
  | 'hammer-on'
  | 'pull-off'
  | 'slide'
  | 'tap'
  | 'ghost';

export interface SongSection {
  id: string;
  name: string;
  /** Absolute start time in the song */
  startMs: number;
}

/** Timed lyric line for on-screen singing along */
export interface LyricLine {
  /** Same timeline as events — appears under the chord/note at this time */
  startMs: number;
  /** Optional; defaults to next line's start (or song end) */
  endMs?: number;
  text: string;
  sectionId?: string;
}

export interface StrumHit {
  /** Offset from the parent chord's startMs */
  offsetMs: number;
  direction: StrumDirection;
}

/** Whole-chord block (spans all strings visually). */
export interface ChordEvent {
  type: 'chord';
  startMs: number;
  durationMs: number;
  label: string;
  /** Optional hex color; assigned automatically if omitted */
  color?: string;
  /**
   * Frets for strings G,C,E,A (indexes 0–3).
   * Use -1 for muted, null/omit string if unused.
   */
  frets?: (number | null)[];
  /** Strum / tap hits inside this chord window */
  strums?: StrumHit[];
  /** Optional short lyric fragment shown on this chord in the roll */
  lyric?: string;
  sectionId?: string;
}

/** Single-string note (tablature pill). */
export interface NoteEvent {
  type: 'note';
  startMs: number;
  durationMs: number;
  string: StringIndex;
  fret: number;
  color?: string;
  technique?: Technique;
  /** Left-hand finger 1–4, optional */
  finger?: 1 | 2 | 3 | 4;
  /** Optional lyric syllable/word shown with this note in the roll */
  lyric?: string;
  sectionId?: string;
}

export type SongEvent = ChordEvent | NoteEvent;

export interface Song {
  version: 1;
  id: string;
  /** Bumped when bundled chart timing is regenerated so stale local edits are dropped */
  revision?: number;
  title: string;
  artist?: string;
  /** Open-string note names, top→bottom (default GCEA) */
  tuning?: [string, string, string, string];
  /** Beats per minute (tempo / takt) */
  bpm: number;
  /** [beatsPerBar, beatUnit] e.g. [4, 4] */
  timeSignature: [number, number];
  /** Total song length */
  durationMs: number;
  /**
   * Empty lead-in before the first note/chord so the player can get ready.
   * Applied when loading the song (events are shifted forward).
   * Default: 2 bars if omitted.
   */
  prerollMs?: number;
  /**
   * Optional backing-track file. When set, the Music toggle can play it
   * alongside (or instead of relying only on the synthesized guide).
   * Speed control uses playbackRate; seek/loop stay synced to the timeline.
   */
  audio?: {
    /** URL under public/, e.g. "/audio/my-song.mp3" */
    src: string;
    /** Shift audio vs tab zero (negative = audio starts earlier) */
    offsetMs?: number;
    /** 0–1, default 0.85 */
    volume?: number;
  };
  sections?: SongSection[];
  /**
   * Timed lyrics drawn inside the scrolling roll, aligned to the same
   * timeline as chords/notes (`startMs` / `endMs`).
   */
  lyrics?: LyricLine[];
  events: SongEvent[];
}

export interface SongMeta {
  id: string;
  title: string;
  artist?: string;
  bpm: number;
  durationMs: number;
}
