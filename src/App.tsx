import { useState } from 'react';
import type { Song } from './types/song';
import { songs as bundledSongs } from './songs/examples';
import { SongMenu } from './components/SongMenu';
import { PlayerView } from './components/PlayerView';
import './App.css';

export default function App() {
  const [songList, setSongList] = useState<Song[]>(bundledSongs);
  const [active, setActive] = useState<Song | null>(null);

  const handleImport = (song: Song) => {
    setSongList((prev) => {
      const without = prev.filter((s) => s.id !== song.id);
      return [...without, song];
    });
    setActive(song);
  };

  if (active) {
    return <PlayerView song={active} onExit={() => setActive(null)} />;
  }

  return <SongMenu songs={songList} onSelect={setActive} onImport={handleImport} />;
}
