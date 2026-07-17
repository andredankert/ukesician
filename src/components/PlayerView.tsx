import { useMemo } from 'react';
import type { Song } from '../types/song';
import { prepareSong } from '../lib/songUtils';
import { usePlayback } from '../hooks/usePlayback';
import { useMusicOverlay } from '../hooks/useMusicOverlay';
import { FretboardCanvas } from './FretboardCanvas';
import { Timeline } from './Timeline';

interface PlayerViewProps {
  song: Song;
  onExit: () => void;
}

const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5];

export function PlayerView({ song: rawSong, onExit }: PlayerViewProps) {
  const song = useMemo(() => prepareSong(rawSong), [rawSong]);

  const defaultLoopEnd = useMemo(
    () => Math.min(song.durationMs, song.sections?.[1]?.startMs ?? song.durationMs * 0.35),
    [song],
  );

  const playback = usePlayback({
    durationMs: song.durationMs,
    initialLoopEndMs: defaultLoopEnd,
  });

  const music = useMusicOverlay({
    song,
    timeMs: playback.timeMs,
    playing: playback.playing,
    speed: playback.speed,
  });

  const cycleSpeed = () => {
    const idx = SPEEDS.indexOf(playback.speed);
    const next = SPEEDS[(idx + 1) % SPEEDS.length];
    playback.setSpeed(next);
  };

  return (
    <div className="player">
      <header className="player-top">
        <button type="button" className="icon-btn" onClick={onExit} aria-label="Exit">
          Exit
        </button>
        <div className="player-title-block">
          <h2>{song.title}</h2>
          <p>
            {song.bpm} BPM · {song.timeSignature[0]}/{song.timeSignature[1]} · {playback.speed}×
          </p>
        </div>
        <button type="button" className="icon-btn" onClick={playback.restart} aria-label="Restart">
          ↻
        </button>
      </header>

      <div className="player-stage">
        <FretboardCanvas song={song} timeMs={playback.timeMs} />
      </div>

      <footer className="player-controls">
        <div className="control-row">
          <button
            type="button"
            className="play-btn"
            onClick={playback.togglePlay}
            aria-label={playback.playing ? 'Pause' : 'Play'}
          >
            {playback.playing ? '❚❚' : '▶'}
          </button>

          <button type="button" className="chip-btn" onClick={cycleSpeed}>
            Speed {playback.speed}×
          </button>

          <button
            type="button"
            className={`chip-btn ${music.enabled ? 'active' : ''}`}
            onClick={() => void music.toggle()}
            title={
              music.hasFile
                ? 'Play backing track (follows speed, seek, and loop)'
                : 'Play synthesized guide from notes/strums (follows speed)'
            }
          >
            {music.enabled ? 'Music on' : 'Music'}
          </button>

          <button
            type="button"
            className={`chip-btn ${playback.loopEnabled ? 'active' : ''}`}
            onClick={() => playback.setLoopEnabled(!playback.loopEnabled)}
          >
            {playback.loopEnabled ? 'Loop on' : 'Loop off'}
          </button>
        </div>

        <Timeline
          song={song}
          timeMs={playback.timeMs}
          loopEnabled={playback.loopEnabled}
          loopStartMs={playback.loopStartMs}
          loopEndMs={playback.loopEndMs}
          onSeek={playback.seek}
          onLoopChange={(start, end) => {
            playback.setLoopStartMs(start);
            playback.setLoopEndMs(end);
          }}
        />

        {playback.loopEnabled && (
          <p className="loop-hint">
            Drag the green window (or its edges) to set a practice range. Playback repeats inside it.
          </p>
        )}
      </footer>
    </div>
  );
}
