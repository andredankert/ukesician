import { useRef, useState } from 'react';
import type { Song } from '../types/song';
import { formatTime } from '../lib/songUtils';
import { parseSongJson } from '../lib/parseSong';
import { unlockAudioPlayback } from '../lib/audioUnlock';

interface SongMenuProps {
  songs: Song[];
  onSelect: (song: Song) => void;
  onImport: (song: Song) => void;
}

export function SongMenu({ songs, onSelect, onImport }: SongMenuProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [importError, setImportError] = useState<string | null>(null);

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setImportError(null);
    try {
      const text = await file.text();
      const song = parseSongJson(text);
      await unlockAudioPlayback().finally(() => onImport(song));
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Could not import song';
      setImportError(message);
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  return (
    <div className="menu">
      <header className="menu-hero">
        <p className="menu-kicker">Ukulele practice</p>
        <h1 className="menu-brand">Ukesician</h1>
        <p className="menu-tagline">Follow the notes. Catch the bounce. Loop until it sticks.</p>
      </header>

      <section className="menu-list" aria-label="Songs">
        {songs.map((song) => (
          <button
            key={song.id}
            type="button"
            className="song-row"
            onClick={() => {
              void unlockAudioPlayback().finally(() => onSelect(song));
            }}
          >
            <div className="song-row-main">
              <span className="song-title">{song.title}</span>
              <span className="song-artist">{song.artist ?? 'Unknown'}</span>
            </div>
            <div className="song-row-meta">
              <span>{song.bpm} BPM</span>
              <span>{formatTime(song.durationMs)}</span>
              <span className="song-play">Play</span>
            </div>
          </button>
        ))}

        <button
          type="button"
          className="song-row menu-import"
          onClick={() => fileRef.current?.click()}
        >
          <div className="song-row-main">
            <span className="song-title">Import song</span>
            <span className="song-artist">Load a .uke.json or .json chart from disk</span>
          </div>
          <div className="song-row-meta">
            <span className="song-play">Import</span>
          </div>
        </button>

        <input
          ref={fileRef}
          type="file"
          accept=".json,.uke.json,application/json"
          className="menu-file-input"
          aria-label="Import song file"
          onChange={(e) => {
            void handleFile(e.target.files?.[0]);
          }}
        />

        {importError && (
          <p className="menu-import-error" role="alert">
            {importError}
          </p>
        )}
      </section>
    </div>
  );
}
