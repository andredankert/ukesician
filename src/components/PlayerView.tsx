import { useCallback, useEffect, useRef, useState } from 'react';
import type { Song } from '../types/song';
import { insertBreakAfterChord, prepareEditableSong } from '../lib/songUtils';
import { hasSongEdit, loadSongEdit, saveSongEdit } from '../lib/songStorage';
import { usePlayback } from '../hooks/usePlayback';
import { useMusicOverlay } from '../hooks/useMusicOverlay';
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
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [selected, setSelected] = useState<{ kind: 'chord' | 'lyric'; index: number } | null>(
    null,
  );
  const [savedHint, setSavedHint] = useState(hasSongEdit(rawSong.id));
  const [undoSong, setUndoSong] = useState<Song | null>(null);
  const saveTimer = useRef<number | null>(null);
  const loopTouched = useRef(false);
  const musicPrimed = useRef<string | null>(null);
  const editMode = settingsOpen;

  useEffect(() => {
    setSong(resolveSong(rawSong));
    setSelected(null);
    setSettingsOpen(false);
    setUndoSong(null);
    setSavedHint(hasSongEdit(rawSong.id));
    loopTouched.current = false;
    musicPrimed.current = null;
  }, [rawSong]);

  const persistSong = useCallback((next: Song, recordUndo = true) => {
    setSong((prev) => {
      if (recordUndo) setUndoSong(prev);
      return next;
    });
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

  const playback = usePlayback({
    durationMs: song.durationMs,
    initialLoopEndMs: song.durationMs,
  });

  useEffect(() => {
    if (!loopTouched.current) {
      playback.setLoopStartMs(0);
      playback.setLoopEndMs(song.durationMs);
    }
    // intentionally only when duration changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [song.durationMs]);

  const music = useMusicOverlay({
    song,
    timeMs: playback.timeMs,
    playing: playback.playing,
    speed: playback.speed,
  });

  useEffect(() => {
    if (musicPrimed.current === song.id) return;
    musicPrimed.current = song.id;
    if (!music.enabled) void music.setEnabled(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [song.id]);

  const speedPct = Math.round(playback.speed * 100);

  const undo = () => {
    if (!undoSong) return;
    const prev = undoSong;
    setUndoSong(null);
    setSong(prev);
    saveSongEdit(prev);
    setSavedHint(true);
    setSelected(null);
  };

  const toggleSettings = () => {
    setSettingsOpen((open) => {
      const next = !open;
      setSelected(null);
      if (next) playback.setPlaying(false);
      return next;
    });
  };

  return (
    <div className={`player ${settingsOpen ? 'settings-open' : ''}`}>
      <header className="player-top">
        <button type="button" className="icon-btn" onClick={onExit} aria-label="Exit">
          Exit
        </button>
        <div className="player-title-block">
          <h2>{song.title}</h2>
          <p>
            {song.bpm} BPM · {speedPct}%
            {savedHint ? ' · saved' : ''}
            {settingsOpen ? ' · edit' : ''}
          </p>
        </div>
        <div className="player-top-actions">
          <button
            type="button"
            className={`icon-btn icon-only ${music.enabled ? 'active' : ''}`}
            onClick={() => void music.toggle()}
            aria-label={music.enabled ? 'Mute music' : 'Enable music'}
            title={music.enabled ? 'Music on' : 'Music off'}
          >
            {music.enabled ? '♪' : '⊘'}
          </button>
          <button
            type="button"
            className={`icon-btn icon-only ${settingsOpen ? 'active' : ''}`}
            onClick={toggleSettings}
            aria-label={settingsOpen ? 'Close settings' : 'Settings'}
            title="Settings & edit"
          >
            ⚙
          </button>
          <button
            type="button"
            className="icon-btn icon-only"
            onClick={undo}
            disabled={!undoSong}
            aria-label="Undo last edit"
            title="Undo last edit"
          >
            ↶
          </button>
          <button
            type="button"
            className="icon-btn icon-only"
            onClick={playback.restart}
            aria-label="Restart"
          >
            ↻
          </button>
        </div>
      </header>

      <div className="player-stage">
        <FretboardCanvas
          song={song}
          timeMs={playback.timeMs}
          playing={playback.playing}
          editMode={editMode}
          selected={selected}
          onSelect={setSelected}
          onSongChange={(next) => persistSong(next, true)}
          onSeek={playback.seek}
          onTap={() => {
            if (editMode) playback.setPlaying(false);
            else playback.togglePlay();
          }}
        />
      </div>

      <footer className="player-controls">
        {settingsOpen && (
          <div className="control-row settings-row">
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
              className="chip-btn"
              disabled={selected?.kind !== 'chord'}
              onClick={() => {
                if (selected?.kind !== 'chord') return;
                persistSong(insertBreakAfterChord(song, selected.index, 500), true);
              }}
              title="Insert a 0.5s break after the selected chord"
            >
              + Break
            </button>
          </div>
        )}

        <Timeline
          song={song}
          timeMs={playback.timeMs}
          loopEnabled
          loopStartMs={playback.loopStartMs}
          loopEndMs={playback.loopEndMs}
          onSeek={playback.seek}
          onLoopChange={(start, end) => {
            loopTouched.current = true;
            playback.setLoopStartMs(start);
            playback.setLoopEndMs(end);
          }}
        />
      </footer>
    </div>
  );
}
