import { useCallback, useEffect, useRef, useState } from 'react';
import { clamp } from '../lib/songUtils';

export interface PlaybackState {
  timeMs: number;
  playing: boolean;
  speed: number;
  loopEnabled: boolean;
  loopStartMs: number;
  loopEndMs: number;
}

export interface UsePlaybackOptions {
  durationMs: number;
  initialLoopEndMs?: number;
}

export function usePlayback({ durationMs, initialLoopEndMs }: UsePlaybackOptions) {
  const [timeMs, setTimeMs] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [loopEnabled, setLoopEnabled] = useState(false);
  const [loopStartMs, setLoopStartMs] = useState(0);
  const [loopEndMs, setLoopEndMs] = useState(initialLoopEndMs ?? durationMs);

  const timeRef = useRef(0);
  const playingRef = useRef(false);
  const speedRef = useRef(1);
  const loopRef = useRef({ enabled: false, start: 0, end: durationMs });
  const rafRef = useRef<number | null>(null);
  const lastTsRef = useRef<number | null>(null);

  useEffect(() => {
    timeRef.current = timeMs;
  }, [timeMs]);

  useEffect(() => {
    playingRef.current = playing;
  }, [playing]);

  useEffect(() => {
    speedRef.current = speed;
  }, [speed]);

  useEffect(() => {
    loopRef.current = {
      enabled: loopEnabled,
      start: loopStartMs,
      end: Math.max(loopStartMs + 200, loopEndMs),
    };
  }, [loopEnabled, loopStartMs, loopEndMs]);

  useEffect(() => {
    setLoopEndMs((end) => Math.min(end, durationMs));
  }, [durationMs]);

  const tick = useCallback((ts: number) => {
    if (!playingRef.current) {
      lastTsRef.current = null;
      rafRef.current = null;
      return;
    }

    if (lastTsRef.current == null) {
      lastTsRef.current = ts;
    }

    const delta = (ts - lastTsRef.current) * speedRef.current;
    lastTsRef.current = ts;

    let next = timeRef.current + delta;
    const loop = loopRef.current;

    if (loop.enabled && next >= loop.end) {
      next = loop.start;
    } else if (next >= durationMs) {
      next = durationMs;
      playingRef.current = false;
      setPlaying(false);
    }

    timeRef.current = next;
    setTimeMs(next);
    rafRef.current = requestAnimationFrame(tick);
  }, [durationMs]);

  useEffect(() => {
    if (playing) {
      lastTsRef.current = null;
      rafRef.current = requestAnimationFrame(tick);
    } else if (rafRef.current != null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
      lastTsRef.current = null;
    }
    return () => {
      if (rafRef.current != null) cancelAnimationFrame(rafRef.current);
    };
  }, [playing, tick]);

  const seek = useCallback(
    (ms: number) => {
      const next = clamp(ms, 0, durationMs);
      timeRef.current = next;
      setTimeMs(next);
    },
    [durationMs],
  );

  const togglePlay = useCallback(() => {
    setPlaying((p) => {
      if (!p && timeRef.current >= durationMs) {
        const loop = loopRef.current;
        timeRef.current = loop.enabled ? loop.start : 0;
        setTimeMs(timeRef.current);
      }
      return !p;
    });
  }, [durationMs]);

  const restart = useCallback(() => {
    const loop = loopRef.current;
    const next = loop.enabled ? loop.start : 0;
    timeRef.current = next;
    setTimeMs(next);
  }, []);

  return {
    timeMs,
    playing,
    speed,
    loopEnabled,
    loopStartMs,
    loopEndMs,
    setSpeed,
    setLoopEnabled,
    setLoopStartMs: (ms: number) => setLoopStartMs(clamp(ms, 0, durationMs)),
    setLoopEndMs: (ms: number) => setLoopEndMs(clamp(ms, 0, durationMs)),
    seek,
    togglePlay,
    restart,
    setPlaying,
  };
}
