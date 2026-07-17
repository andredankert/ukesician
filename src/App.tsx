import { useState } from 'react';
import type { Song } from './types/song';
import { songs } from './songs/examples';
import { SongMenu } from './components/SongMenu';
import { PlayerView } from './components/PlayerView';
import './App.css';

export default function App() {
  const [active, setActive] = useState<Song | null>(null);

  if (active) {
    return <PlayerView song={active} onExit={() => setActive(null)} />;
  }

  return <SongMenu songs={songs} onSelect={setActive} />;
}
