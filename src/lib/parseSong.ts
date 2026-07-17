import type { Song, SongEvent } from '../types/song';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isSongEvent(value: unknown): value is SongEvent {
  if (!isRecord(value)) return false;
  if (value.type !== 'chord' && value.type !== 'note') return false;
  if (typeof value.startMs !== 'number' || typeof value.durationMs !== 'number') return false;
  if (value.type === 'chord') return typeof value.label === 'string';
  return typeof value.string === 'number' && typeof value.fret === 'number';
}

/**
 * Parse and lightly validate a `.uke.json` / song JSON blob into a Song.
 * Missing timeSignature defaults to [4, 4]. Audio paths are left as-is
 * (missing bundled audio simply means silent music overlay).
 */
export function parseSongJson(raw: string): Song {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    throw new Error('File is not valid JSON');
  }

  if (!isRecord(data)) {
    throw new Error('Song file must be a JSON object');
  }

  if (data.version !== 1) {
    throw new Error('Unsupported song version (expected version: 1)');
  }
  if (typeof data.id !== 'string' || !data.id.trim()) {
    throw new Error('Song is missing a valid id');
  }
  if (typeof data.title !== 'string' || !data.title.trim()) {
    throw new Error('Song is missing a valid title');
  }
  if (typeof data.bpm !== 'number' || !(data.bpm > 0)) {
    throw new Error('Song is missing a valid bpm');
  }
  if (typeof data.durationMs !== 'number' || !(data.durationMs > 0)) {
    throw new Error('Song is missing a valid durationMs');
  }
  if (!Array.isArray(data.events) || !data.events.every(isSongEvent)) {
    throw new Error('Song events are missing or invalid');
  }

  let timeSignature: [number, number] = [4, 4];
  if (
    Array.isArray(data.timeSignature) &&
    data.timeSignature.length === 2 &&
    typeof data.timeSignature[0] === 'number' &&
    typeof data.timeSignature[1] === 'number'
  ) {
    timeSignature = [data.timeSignature[0], data.timeSignature[1]];
  }

  const song: Song = {
    version: 1,
    id: data.id.trim(),
    title: data.title.trim(),
    bpm: data.bpm,
    timeSignature,
    durationMs: data.durationMs,
    events: data.events as SongEvent[],
  };

  if (typeof data.revision === 'number') song.revision = data.revision;
  if (typeof data.artist === 'string') song.artist = data.artist;
  if (typeof data.prerollMs === 'number') song.prerollMs = data.prerollMs;
  if (
    Array.isArray(data.tuning) &&
    data.tuning.length === 4 &&
    data.tuning.every((t) => typeof t === 'string')
  ) {
    song.tuning = data.tuning as [string, string, string, string];
  }
  if (isRecord(data.audio) && typeof data.audio.src === 'string') {
    song.audio = {
      src: data.audio.src,
      ...(typeof data.audio.offsetMs === 'number' ? { offsetMs: data.audio.offsetMs } : {}),
      ...(typeof data.audio.volume === 'number' ? { volume: data.audio.volume } : {}),
    };
  }
  if (Array.isArray(data.sections)) {
    song.sections = data.sections as Song['sections'];
  }
  if (Array.isArray(data.lyrics)) {
    song.lyrics = data.lyrics as Song['lyrics'];
  }

  return song;
}
