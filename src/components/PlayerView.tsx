import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Song } from '../types/song';
import { insertBreakAfterChord, prepareEditableSong } from '../lib/songUtils';
import { clearSongEdit, hasSongEdit, loadSongEdit, saveSongEdit } from '../lib/songStorage';
import { usePlayback } from '../hooks/usePlayback';
import { useMusicOverlay } from '../hooks/useMusicOverlay';
import { useWaveform } from '../hooks/useWaveform';
import { FretboardCanvas } from './FretboardCanvas';
import { SpeedControl } from './SpeedControl';
import { Timeline } from './Timeline';

interface PlayerViewProps {
  song: Song;
  onExit: () => void;
}

function resolveSong(rawSong: Song): Song {
  return loadSongEdit(rawSong.id) ?? prepareEditableSong(rawSong);
}

export function PlayerView({ song: rawSong, onExit }: PlayerViewProps) {
  const [song, setSong] = useState(() => resolveSong(rawSong));
  const [editMode, setEditMode] = useState(false);
  const [selected, setSelected] = useState<{ kind: 'chord' | 'lyric'; index: number } | null>(
    null,
  );
  const [savedHint, setSavedHint] = useState(hasSongEdit(rawSong.id));
  const saveTimer = useRef<number | null>(null);

  useEffect(() => {
    setSong(resolveSong(rawSong));
    setSelected(null);
    setEditMode(false);
    setSavedHint(hasSongEdit(rawSong.id));
  }, [rawSong]);

  const persistSong = useCallback((next: Song) => {
    setSong(next);
    if (saveTimer.current != null) window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => {
      saveSongEdit(next);
      setSavedHint(true);
    }, 200);
  }, []);

  useEffect(() => {
    return () => {
      if (saveTimer.current != null) window.clearTimeout(saveTimer.current);
    };
  }, []);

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

  const { peaks } = useWaveform(song.audio?.src);

  const speedPct = Math.round(playback.speed * 100);

  const resetEdits = () => {
    clearSongEdit(rawSong.id);
    setSong(prepareEditableSong(rawSong));
    setSelected(null);
    setSavedHint(false);
    playback.setPlaying(false);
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
            {song.bpm} BPM · {song.timeSignature[0]}/{song.timeSignature[1]} · {speedPct}%
            {savedHint ? ' · saved' : ''}
          </p>
        </div>
        <button type="button" className="icon-btn" onClick={playback.restart} aria-label="Restart">
          ↻
        </button>
      </header>

      <div className="player-stage">
        <FretboardCanvas
          song={song}
          timeMs={playback.timeMs}
          playing={playback.playing}
          editMode={editMode}
          waveform={peaks}
          selected={selected}
          onSelect={setSelected}
          onSongChange={persistSong}
          onSeek={playback.seek}
          onPause={() => playback.setPlaying(false)}
        />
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

          <SpeedControl speed={playback.speed} onChange={playback.setSpeed} />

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

          <button
            type="button"
            className={`chip-btn ${editMode ? 'active' : ''}`}
            onClick={() => {
              setEditMode((v) => !v);
              setSelected(null);
              playback.setPlaying(false);
            }}
          >
            {editMode ? 'Done' : 'Edit'}
          </button>

          {editMode && (
            <button
              type="button"
              className="chip-btn"
              disabled={selected?.kind !== 'chord'}
              onClick={() => {
                if (selected?.kind !== 'chord') return;
                persistSong(insertBreakAfterChord(song, selected.index, 500));
              }}
              title="Insert a 0.5s break after the selected chord"
            >
              + Break
            </button>
          )}

          {editMode && savedHint && (
            <button
              type="button"
              className="chip-btn"
              onClick={resetEdits}
              title="Clear saved edits and restore the bundled song"
            >
              Reset
            </button>
          )}
        </div>

        {editMode && (
          <p className="loop-hint">
            Drag the roll to scroll. Tap to pause. Drag blocks to move, edges to stretch, + Break for
            a gap. Edits are saved on this device automatically.
          </p>
        )}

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

        {playback.loopEnabled && !editMode && (
          <p className="loop-hint">
            Drag the green window (or its edges) to set a practice range. Playback repeats inside it.
          </p>
        )}
      </footer>
    </div>
  );
}
