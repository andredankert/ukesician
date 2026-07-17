import { useEffect, useMemo, useRef, useState } from 'react';
import type { Song, StrumDirection } from '../types/song';
import { chordFretsToHz, fretToHz } from '../lib/ukeTuning';
import { clamp } from '../lib/songUtils';

export interface MusicOverlayOptions {
  song: Song;
  timeMs: number;
  playing: boolean;
  speed: number;
}

interface Trigger {
  id: string;
  timeMs: number;
  freqs: number[];
  direction: StrumDirection | 'note';
  durationMs: number;
}

function buildTriggers(song: Song): Trigger[] {
  const triggers: Trigger[] = [];

  song.events.forEach((event, index) => {
    if (event.type === 'note') {
      triggers.push({
        id: `n-${index}-${event.startMs}`,
        timeMs: event.startMs,
        freqs: [fretToHz(event.string, event.fret)],
        direction: event.technique === 'tap' ? 'tap' : 'note',
        durationMs: Math.min(900, Math.max(180, event.durationMs)),
      });
      return;
    }

    const freqs = chordFretsToHz(event.frets);
    const strums = event.strums?.length
      ? event.strums
      : [{ offsetMs: 0, direction: 'down' as const }];

    strums.forEach((strum, sIdx) => {
      triggers.push({
        id: `c-${index}-${sIdx}-${event.startMs + strum.offsetMs}`,
        timeMs: event.startMs + strum.offsetMs,
        freqs,
        direction: strum.direction,
        durationMs: strum.direction === 'mute' || strum.direction === 'tap' ? 120 : 650,
      });
    });
  });

  return triggers.sort((a, b) => a.timeMs - b.timeMs);
}

function playPluck(
  ctx: AudioContext,
  master: GainNode,
  freqs: number[],
  direction: StrumDirection | 'note',
  durationMs: number,
) {
  const now = ctx.currentTime;
  const isMute = direction === 'mute';
  const isTap = direction === 'tap';
  const baseGain = isMute ? 0.04 : isTap ? 0.12 : direction === 'up' ? 0.14 : 0.18;

  freqs.forEach((freq, i) => {
    const stagger =
      direction === 'up'
        ? (freqs.length - 1 - i) * 0.012
        : direction === 'down'
          ? i * 0.014
          : i * 0.004;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const filter = ctx.createBiquadFilter();

    osc.type = isTap ? 'triangle' : 'sawtooth';
    osc.frequency.value = freq;

    filter.type = 'lowpass';
    filter.frequency.value = isMute ? 600 : isTap ? 2400 : 3200;
    filter.Q.value = 0.7;

    const peak = baseGain / Math.sqrt(Math.max(1, freqs.length));
    const attack = isTap ? 0.005 : 0.01;
    const release = durationMs / 1000;

    gain.gain.setValueAtTime(0.0001, now + stagger);
    gain.gain.exponentialRampToValueAtTime(peak, now + stagger + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + stagger + release);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(master);

    osc.start(now + stagger);
    osc.stop(now + stagger + release + 0.05);
  });

  if (isMute || isTap) {
    const length = Math.floor(ctx.sampleRate * 0.04);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (length * 0.25));
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    const ng = ctx.createGain();
    ng.gain.value = isMute ? 0.05 : 0.08;
    noise.connect(ng);
    ng.connect(master);
    noise.start(now);
  }
}

/**
 * Optional music overlay.
 * - No `song.audio`: synthesizes plucks from notes/strums (pitch stays correct at any speed).
 * - With `song.audio.src`: plays that file; seek/loop/speed stay synced to the timeline.
 */
export function useMusicOverlay({ song, timeMs, playing, speed }: MusicOverlayOptions) {
  const [enabled, setEnabled] = useState(true);

  const triggers = useMemo(() => buildTriggers(song), [song]);
  const triggersRef = useRef(triggers);
  const firedRef = useRef(new Set<string>());
  const prevTimeRef = useRef(timeMs);

  const ctxRef = useRef<AudioContext | null>(null);
  const masterRef = useRef<GainNode | null>(null);
  const fileRef = useRef<HTMLAudioElement | null>(null);

  const enabledRef = useRef(true);
  const playingRef = useRef(playing);
  const speedRef = useRef(speed);
  const timeRef = useRef(timeMs);

  const hasFile = Boolean(song.audio?.src);

  useEffect(() => {
    triggersRef.current = triggers;
    firedRef.current.clear();
  }, [triggers]);

  useEffect(() => {
    enabledRef.current = enabled;
  }, [enabled]);
  useEffect(() => {
    playingRef.current = playing;
  }, [playing]);
  useEffect(() => {
    speedRef.current = speed;
  }, [speed]);
  useEffect(() => {
    timeRef.current = timeMs;
  }, [timeMs]);

  const ensureContext = async () => {
    if (!ctxRef.current) {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new Ctx();
      const master = ctx.createGain();
      master.gain.value = 0.7;
      master.connect(ctx.destination);
      ctxRef.current = ctx;
      masterRef.current = master;
    }
    if (ctxRef.current.state === 'suspended') {
      await ctxRef.current.resume();
    }
    return ctxRef.current;
  };

  useEffect(() => {
    const src = song.audio?.src;
    if (!src) {
      fileRef.current?.pause();
      fileRef.current = null;
      return;
    }

    const audio = new Audio(src);
    audio.preload = 'auto';
    audio.loop = false;
    audio.volume = clamp(song.audio?.volume ?? 0.85, 0, 1);
    fileRef.current = audio;
    audio.load();

    return () => {
      audio.pause();
      if (fileRef.current === audio) fileRef.current = null;
    };
  }, [song]);

  const syncFile = async (ms: number, shouldPlay: boolean, forceSeek = false) => {
    const audio = fileRef.current;
    if (!audio || !enabledRef.current || !hasFile) return;

    const offset = song.audio?.offsetMs ?? 0;
    const rawTarget = (ms + offset) / 1000;

    // During preroll (negative audio time): stay silent at the start of the file
    if (rawTarget < 0) {
      try {
        audio.pause();
        audio.currentTime = 0;
      } catch {
        // ignore
      }
      return;
    }

    const duration = Number.isFinite(audio.duration) ? audio.duration : undefined;
    const target = clamp(rawTarget, 0, duration ?? rawTarget);

    const tryPlay = async () => {
      try {
        audio.playbackRate = clamp(speedRef.current, 0.25, 2);
        if (forceSeek || Math.abs(audio.currentTime - target) > 0.12) {
          audio.currentTime = target;
        }
        if (shouldPlay) {
          if (audio.paused) await audio.play();
        } else if (!audio.paused) {
          audio.pause();
        }
        return true;
      } catch {
        return false;
      }
    };

    if (await tryPlay()) return;

    // Not ready yet / autoplay blocked — retry once media can play.
    if (shouldPlay) {
      await new Promise<void>((resolve) => {
        const onReady = () => {
          audio.removeEventListener('canplay', onReady);
          void tryPlay().finally(resolve);
        };
        audio.addEventListener('canplay', onReady);
        window.setTimeout(() => {
          audio.removeEventListener('canplay', onReady);
          void tryPlay().finally(resolve);
        }, 800);
      });
    }
  };

  // File: play/pause/speed changes
  useEffect(() => {
    if (!hasFile) return;
    if (!enabled) {
      fileRef.current?.pause();
      return;
    }
    void syncFile(timeRef.current, playing, true);
  }, [enabled, playing, speed, hasFile, song]);

  // File: while paused, keep audio parked on the timeline (seeks)
  useEffect(() => {
    if (!enabled || !hasFile || playing) return;
    void syncFile(timeMs, false, true);
  }, [timeMs, enabled, hasFile, playing, song]);

  // Soft drift correction — also kick-start play if we are supposed to be playing
  // but the element is still paused (common right after open / unlock).
  useEffect(() => {
    if (!enabled || !playing || !hasFile) return;
    const audio = fileRef.current;
    if (!audio) return;
    const offset = song.audio?.offsetMs ?? 0;
    const rawTarget = (timeMs + offset) / 1000;
    if (rawTarget < 0) {
      if (!audio.paused) audio.pause();
      if (audio.currentTime !== 0) audio.currentTime = 0;
      return;
    }
    if (audio.paused) {
      void syncFile(timeMs, true, true);
      return;
    }
    if (Math.abs(audio.currentTime - rawTarget) > 0.18) {
      audio.currentTime = rawTarget;
    }
  }, [timeMs, enabled, playing, hasFile, song.audio?.offsetMs]);

  // Synth guide from tab when there is no backing file
  useEffect(() => {
    const prev = prevTimeRef.current;
    const next = timeMs;

    if (next + 40 < prev) {
      firedRef.current.clear();
    }

    const shouldSynth = enabled && playing && !hasFile;
    if (!shouldSynth) {
      prevTimeRef.current = next;
      return;
    }

    const ctx = ctxRef.current;
    const master = masterRef.current;
    if (!ctx || !master) {
      prevTimeRef.current = next;
      return;
    }

    // Scrubbing far ahead — skip burst of notes
    if (next - prev > 350) {
      prevTimeRef.current = next;
      return;
    }

    for (const trigger of triggersRef.current) {
      if (trigger.timeMs <= prev || trigger.timeMs > next) continue;
      if (firedRef.current.has(trigger.id)) continue;
      firedRef.current.add(trigger.id);
      playPluck(ctx, master, trigger.freqs, trigger.direction, trigger.durationMs);
    }

    prevTimeRef.current = next;
  }, [timeMs, enabled, playing, hasFile]);

  const setMusicEnabled = async (next: boolean) => {
    if (next) {
      if (!hasFile) await ensureContext();
      firedRef.current.clear();
      prevTimeRef.current = timeRef.current;
      enabledRef.current = true;
      setEnabled(true);
      await syncFile(timeRef.current, playingRef.current, true);
    } else {
      enabledRef.current = false;
      setEnabled(false);
      fileRef.current?.pause();
    }
  };

  const toggle = async () => {
    await setMusicEnabled(!enabledRef.current);
  };

  useEffect(() => {
    return () => {
      fileRef.current?.pause();
      void ctxRef.current?.close();
      ctxRef.current = null;
      masterRef.current = null;
    };
  }, []);

  return {
    enabled,
    hasFile,
    toggle,
    setEnabled: setMusicEnabled,
  };
}
