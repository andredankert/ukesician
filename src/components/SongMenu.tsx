import type { Song } from '../types/song';
import { formatTime } from '../lib/songUtils';

interface SongMenuProps {
  songs: Song[];
  onSelect: (song: Song) => void;
}

export function SongMenu({ songs, onSelect }: SongMenuProps) {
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
            onClick={() => onSelect(song)}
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
      </section>
    </div>
  );
}
