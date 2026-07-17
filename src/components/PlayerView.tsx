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
  return loadSongEdit(rawSong.id, rawSong.revision) ?? prepareEditableSong(rawSong);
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
  const autoStarted = useRef(false);
  const editMode = settingsOpen;

  useEffect(() => {
    setSong(resolveSong(rawSong));
    setSelected(null);
    setSettingsOpen(false);
    setUndoSong(null);
    setSavedHint(hasSongEdit(rawSong.id));
    loopTouched.current = false;
    autoStarted.current = false;
  }, [rawSong]);

  const persistSong = useCallback(
    (next: Song, recordUndo = true) => {
      const withRevision =
        rawSong.revision != null ? { ...next, revision: rawSong.revision } : next;
      setSong((prev) => {
        if (recordUndo) setUndoSong(prev);
        return withRevision;
      });
      if (saveTimer.current != null) window.clearTimeout(saveTimer.current);
      saveTimer.current = window.setTimeout(() => {
        saveSongEdit(withRevision);
        setSavedHint(true);
      }, 200);
    },
    [rawSong.revision],
  );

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

  // Auto-start playback when opening a song (music unlock happens on menu click).
  useEffect(() => {
    if (autoStarted.current) return;
    autoStarted.current = true;
    playback.setPlaying(true);
    if (music.hasFile && !music.enabled) void music.setEnabled(true);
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

  /** Chord under/before the playhead, or selected chord if any. */
  const breakChordIndex = (() => {
    if (selected?.kind === 'chord') return selected.index;
    const t = playback.timeMs;
    let best = -1;
    for (let i = 0; i < song.events.length; i++) {
      const e = song.events[i];
      if (e.startMs <= t) best = i;
      else break;
    }
    return best >= 0 ? best : song.events.length > 0 ? 0 : -1;
  })();

  const toggleSettings = () => {
    setSettingsOpen((open) => {
      const next = !open;
      if (!next) setSelected(null);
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
          onSongChange={(next, recordUndo = true) => persistSong(next, recordUndo)}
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
              disabled={breakChordIndex < 0}
              onClick={() => {
                if (breakChordIndex < 0) return;
                persistSong(insertBreakAfterChord(song, breakChordIndex, 500), true);
              }}
              title={
                selected?.kind === 'chord'
                  ? 'Insert a 0.5s break after the selected chord'
                  : 'Insert a 0.5s break after the chord at the playhead'
              }
            >
              + Break
            </button>

            <button
              type="button"
              className="chip-btn"
              onClick={undo}
              disabled={!undoSong}
              title="Undo last edit"
            >
              ↶ Undo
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
