/** Shared roll geometry */
export const PX_PER_MS = 0.12;
export const PLAYHEAD_X = 96;
export const EDGE_PX = 14;

export type HitTarget =
  | { kind: 'chord'; index: number; mode: 'move' | 'resize-left' | 'resize-right' }
  | { kind: 'lyric'; index: number; mode: 'move' | 'resize-left' | 'resize-right' }
  | { kind: 'scrub' }
  | { kind: 'none' };

export interface LayoutBands {
  waveTop: number;
  waveBottom: number;
  trackTop: number;
  trackBottom: number;
  lyricTop: number;
  lyricBottom: number;
}
