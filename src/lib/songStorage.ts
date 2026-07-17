import type { Song } from '../types/song';

const PREFIX = 'ukesician:song-edit:v1:';

function storageKey(songId: string): string {
  return `${PREFIX}${songId}`;
}

export function loadSongEdit(songId: string, revision?: number): Song | null {
  try {
    const raw = localStorage.getItem(storageKey(songId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Song;
    if (!parsed || parsed.id !== songId || !Array.isArray(parsed.events)) return null;
    // Bundled chart revision must match. Old saves without revision are stale.
    if (revision != null && parsed.revision !== revision) {
      localStorage.removeItem(storageKey(songId));
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveSongEdit(song: Song): void {
  try {
    localStorage.setItem(storageKey(song.id), JSON.stringify(song));
  } catch {
    // Quota / private mode — ignore; edits stay in-session only.
  }
}

export function clearSongEdit(songId: string): void {
  try {
    localStorage.removeItem(storageKey(songId));
  } catch {
    // ignore
  }
}

export function hasSongEdit(songId: string): boolean {
  try {
    return localStorage.getItem(storageKey(songId)) != null;
  } catch {
    return false;
  }
}
