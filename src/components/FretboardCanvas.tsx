import { useEffect, useRef } from 'react';
import type { Song, SongEvent } from '../types/song';
import {
  eventColor,
  insertBreakAfterChord,
  patchEvent,
  patchLyric,
  sectionAt,
  timingPoints,
} from '../lib/songUtils';
import { EDGE_PX, PLAYHEAD_X, PX_PER_MS, type HitTarget, type LayoutBands } from '../lib/rollLayout';

const STRING_LABELS = ['G', 'C', 'E', 'A'];

export interface FretboardCanvasProps {
  song: Song;
  timeMs: number;
  playing: boolean;
  editMode: boolean;
  waveform: Float32Array | null;
  selected: { kind: 'chord' | 'lyric'; index: number } | null;
  onSelect: (sel: { kind: 'chord' | 'lyric'; index: number } | null) => void;
  onSongChange: (song: Song) => void;
  onSeek: (ms: number) => void;
  onPause: () => void;
}

function techniqueBadge(technique?: string): string | null {
  switch (technique) {
    case 'hammer-on':
      return 'H';
    case 'pull-off':
      return 'P';
    case 'slide':
      return 'S';
    case 'tap':
      return 'T';
    case 'ghost':
      return '·';
    default:
      return null;
  }
}

function strumGlyph(direction: string): string {
  switch (direction) {
    case 'up':
      return '∧';
    case 'mute':
      return '×';
    case 'tap':
      return '•';
    default:
      return '∨';
  }
}

function ballY(progress: number, baseY: number, amplitude: number): number {
  const t = Math.min(1, Math.max(0, progress));
  return baseY - Math.sin(t * Math.PI) * amplitude;
}

function lyricFragments(song: Song) {
  return (song.lyrics ?? []).map((line) => ({
    startMs: line.startMs,
    endMs: line.endMs ?? song.durationMs,
    text: line.text,
  }));
}

export function FretboardCanvas({
  song,
  timeMs,
  playing,
  editMode,
  waveform,
  selected,
  onSelect,
  onSongChange,
  onSeek,
  onPause,
}: FretboardCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const points = useRef(timingPoints(song));
  const layoutRef = useRef<LayoutBands | null>(null);
  const songRef = useRef(song);
  const timeRef = useRef(timeMs);
  const editRef = useRef(editMode);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originTime: number;
    moved: boolean;
    target: HitTarget;
    originStart: number;
    originEnd: number;
  } | null>(null);

  useEffect(() => {
    points.current = timingPoints(song);
    songRef.current = song;
  }, [song]);
  useEffect(() => {
    timeRef.current = timeMs;
  }, [timeMs]);
  useEffect(() => {
    editRef.current = editMode;
  }, [editMode]);

  // Draw
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const parent = canvas.parentElement;
    if (!parent) return;

    let raf = 0;
    const draw = () => {
      const dpr = window.devicePixelRatio || 1;
      const width = parent.clientWidth;
      const height = parent.clientHeight;
      if (width < 2 || height < 2) return;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;

      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const fragments = lyricFragments(song);
      const hasLyrics = fragments.length > 0;
      const hasWave = Boolean(waveform?.length);
      const waveH = hasWave ? Math.min(56, height * 0.14) : 0;
      const lyricsBand = hasLyrics ? Math.min(78, height * 0.18) : 0;

      const waveTop = 10;
      const waveBottom = waveTop + waveH;
      const trackTop = (hasWave ? waveBottom + 8 : height * 0.12) + (hasWave ? 0 : 8);
      const trackBottom = height - 14 - lyricsBand - (hasLyrics ? 6 : 0);
      const trackHeight = Math.max(72, trackBottom - trackTop);
      const lyricTop = trackBottom + 6;
      const lyricBottom = lyricTop + lyricsBand;

      layoutRef.current = {
        waveTop,
        waveBottom,
        trackTop,
        trackBottom: trackTop + trackHeight,
        lyricTop,
        lyricBottom,
      };

      const stringYs = [0, 1, 2, 3].map(
        (i) => trackTop + (trackHeight * (i + 0.5)) / 4,
      );

      // Atmosphere
      const bg = ctx.createLinearGradient(0, 0, 0, height);
      bg.addColorStop(0, '#1a3d2e');
      bg.addColorStop(0.45, '#245c42');
      bg.addColorStop(1, '#1e4a35');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, width, height);

      const beatMs = 60000 / song.bpm;
      const barMs = beatMs * song.timeSignature[0];
      const scrollX = PLAYHEAD_X - timeMs * PX_PER_MS;

      // Waveform above chords
      if (hasWave && waveform) {
        drawWaveform(ctx, song, waveform, scrollX, waveTop, waveH, width, timeMs);
      }

      ctx.save();
      ctx.beginPath();
      ctx.rect(0, trackTop - 6, width, trackHeight + lyricsBand + 20);
      ctx.clip();

      ctx.fillStyle = 'rgba(8, 18, 14, 0.72)';
      ctx.fillRect(0, trackTop, width, trackHeight);

      const firstBeat = Math.floor(-scrollX / (beatMs * PX_PER_MS)) - 1;
      const lastBeat = Math.ceil((width - scrollX) / (beatMs * PX_PER_MS)) + 1;
      for (let b = firstBeat; b <= lastBeat; b++) {
        const t = b * beatMs;
        const x = scrollX + t * PX_PER_MS;
        const isBar =
          Math.abs((b * beatMs) % barMs) < 0.001 || b % song.timeSignature[0] === 0;
        ctx.strokeStyle = isBar ? 'rgba(255,255,255,0.18)' : 'rgba(255,255,255,0.06)';
        ctx.lineWidth = isBar ? 2 : 1;
        ctx.beginPath();
        ctx.moveTo(x, trackTop);
        ctx.lineTo(x, lyricBottom || trackTop + trackHeight);
        ctx.stroke();
      }

      for (let i = 0; i < 4; i++) {
        ctx.strokeStyle = 'rgba(240, 235, 220, 0.55)';
        ctx.lineWidth = 1.5 + i * 0.35;
        ctx.beginPath();
        ctx.moveTo(0, stringYs[i]);
        ctx.lineTo(width, stringYs[i]);
        ctx.stroke();
      }

      song.events.forEach((event, index) => {
        const isSel = selected?.kind === 'chord' && selected.index === index;
        drawEvent(ctx, event, index, scrollX, stringYs, trackTop, trackHeight, editMode, isSel);
      });

      if (hasLyrics) {
        drawLyricLane(ctx, fragments, timeMs, scrollX, lyricTop, lyricsBand, width, editMode, selected);
      }

      ctx.strokeStyle = 'rgba(255,255,255,0.4)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(PLAYHEAD_X, hasWave ? waveTop : trackTop - 10);
      ctx.lineTo(PLAYHEAD_X, lyricBottom || trackTop + trackHeight + 10);
      ctx.stroke();

      ctx.restore();

      // String rail
      ctx.fillStyle = 'rgba(8, 18, 14, 0.85)';
      ctx.fillRect(0, trackTop, 52, trackHeight);
      ctx.font = '600 13px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let i = 0; i < 4; i++) {
        ctx.fillStyle = 'rgba(240,235,220,0.85)';
        ctx.fillText(song.tuning?.[i] ?? STRING_LABELS[i], 26, stringYs[i]);
      }

      const preroll = song.prerollMs ?? 0;
      ctx.font = '600 14px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'left';
      if (preroll > 0 && timeMs < preroll) {
        const beatsLeft = Math.max(1, Math.ceil(((preroll - timeMs) / 60000) * song.bpm));
        ctx.fillStyle = 'rgba(232,168,56,0.95)';
        ctx.fillText(`Get ready · ${beatsLeft}`, 64, Math.max(16, trackTop - 14));
      } else {
        const section = sectionAt(song, timeMs);
        if (section) {
          ctx.fillStyle = 'rgba(255,255,255,0.75)';
          ctx.fillText(section, 64, Math.max(16, trackTop - 14));
        }
      }

      if (editMode) {
        ctx.fillStyle = 'rgba(232,168,56,0.9)';
        ctx.font = '600 12px "Segoe UI", system-ui, sans-serif';
        ctx.textAlign = 'right';
        ctx.fillText('EDIT — drag blocks · edges resize · empty drag scrolls', width - 12, 14);
      }

      drawTimingBall(ctx, timeMs, points.current, trackTop - 2);
      void playing;
    };

    draw();
    const ro = new ResizeObserver(() => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(draw);
    });
    ro.observe(parent);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [song, timeMs, editMode, waveform, selected, playing]);

  // Pointer interactions: scrub / edit / tap-to-pause
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const hitTest = (clientX: number, clientY: number): HitTarget => {
      const rect = canvas.getBoundingClientRect();
      const x = clientX - rect.left;
      const y = clientY - rect.top;
      const layout = layoutRef.current;
      const s = songRef.current;
      if (!layout) return { kind: 'scrub' };

      const scrollX = PLAYHEAD_X - timeRef.current * PX_PER_MS;
      const editing = editRef.current;

      if (editing && y >= layout.trackTop && y <= layout.trackBottom) {
        for (let i = s.events.length - 1; i >= 0; i--) {
          const ev = s.events[i];
          const left = scrollX + ev.startMs * PX_PER_MS;
          const right = left + Math.max(28, ev.durationMs * PX_PER_MS);
          if (x >= left && x <= right) {
            if (x <= left + EDGE_PX) return { kind: 'chord', index: i, mode: 'resize-left' };
            if (x >= right - EDGE_PX) return { kind: 'chord', index: i, mode: 'resize-right' };
            return { kind: 'chord', index: i, mode: 'move' };
          }
        }
      }

      if (editing && y >= layout.lyricTop && y <= layout.lyricBottom) {
        const lyrics = s.lyrics ?? [];
        for (let i = lyrics.length - 1; i >= 0; i--) {
          const line = lyrics[i];
          const end = line.endMs ?? s.durationMs;
          const left = scrollX + line.startMs * PX_PER_MS;
          const right = left + Math.max(24, (end - line.startMs) * PX_PER_MS);
          if (x >= left && x <= right) {
            if (x <= left + EDGE_PX) return { kind: 'lyric', index: i, mode: 'resize-left' };
            if (x >= right - EDGE_PX) return { kind: 'lyric', index: i, mode: 'resize-right' };
            return { kind: 'lyric', index: i, mode: 'move' };
          }
        }
      }

      return { kind: 'scrub' };
    };

    const onDown = (e: PointerEvent) => {
      const target = hitTest(e.clientX, e.clientY);
      const s = songRef.current;
      let originStart = 0;
      let originEnd = 0;
      if (target.kind === 'chord') {
        const ev = s.events[target.index];
        originStart = ev.startMs;
        originEnd = ev.startMs + ev.durationMs;
        onSelect({ kind: 'chord', index: target.index });
      } else if (target.kind === 'lyric') {
        const line = s.lyrics?.[target.index];
        if (line) {
          originStart = line.startMs;
          originEnd = line.endMs ?? line.startMs + 200;
          onSelect({ kind: 'lyric', index: target.index });
        }
      } else if (editRef.current) {
        onSelect(null);
      }

      dragRef.current = {
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        originTime: timeRef.current,
        moved: false,
        target,
        originStart,
        originEnd,
      };
      canvas.setPointerCapture(e.pointerId);
    };

    const onMove = (e: PointerEvent) => {
      const drag = dragRef.current;
      if (!drag || drag.pointerId !== e.pointerId) return;
      const dx = e.clientX - drag.startX;
      const dy = e.clientY - drag.startY;
      if (!drag.moved && Math.hypot(dx, dy) > 6) drag.moved = true;
      if (!drag.moved) return;

      const s = songRef.current;

      // Scrub: drag content like a grab (finger right → earlier time).
      // Edit move/resize: block follows the pointer (finger right → later time).
      if (drag.target.kind === 'scrub' || !editRef.current) {
        const dMs = -dx / PX_PER_MS;
        onSeek(drag.originTime + dMs);
        return;
      }

      const dMs = dx / PX_PER_MS;

      if (drag.target.kind === 'chord') {
        const { index, mode } = drag.target;
        if (mode === 'move') {
          const span = drag.originEnd - drag.originStart;
          const startMs = drag.originStart + dMs;
          onSongChange(patchEvent(s, index, { startMs, durationMs: span }));
        } else if (mode === 'resize-left') {
          const end = drag.originEnd;
          const startMs = Math.min(drag.originStart + dMs, end - 80);
          onSongChange(patchEvent(s, index, { startMs, durationMs: end - startMs }));
        } else {
          const start = drag.originStart;
          const durationMs = Math.max(80, drag.originEnd + dMs - start);
          onSongChange(patchEvent(s, index, { startMs: start, durationMs }));
        }
      }

      if (drag.target.kind === 'lyric') {
        const { index, mode } = drag.target;
        if (mode === 'move') {
          const span = drag.originEnd - drag.originStart;
          const startMs = drag.originStart + dMs;
          onSongChange(patchLyric(s, index, { startMs, endMs: startMs + span }));
        } else if (mode === 'resize-left') {
          const endMs = drag.originEnd;
          const startMs = Math.min(drag.originStart + dMs, endMs - 40);
          onSongChange(patchLyric(s, index, { startMs, endMs }));
        } else {
          const startMs = drag.originStart;
          const endMs = Math.max(startMs + 40, drag.originEnd + dMs);
          onSongChange(patchLyric(s, index, { startMs, endMs }));
        }
      }
    };

    const onUp = (e: PointerEvent) => {
      const drag = dragRef.current;
      if (!drag || drag.pointerId !== e.pointerId) return;
      dragRef.current = null;
      try {
        canvas.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      if (!drag.moved) {
        // Tap → pause (and keep selection if we tapped a block)
        onPause();
      }
    };

    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointercancel', onUp);
    return () => {
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onUp);
    };
  }, [onSeek, onPause, onSongChange, onSelect]);

  return (
    <canvas
      ref={canvasRef}
      className={`fretboard-canvas ${editMode ? 'editing' : ''}`}
      style={{ touchAction: 'none' }}
    />
  );
}

export function useInsertBreak(
  song: Song,
  selected: { kind: 'chord' | 'lyric'; index: number } | null,
  onSongChange: (s: Song) => void,
) {
  return () => {
    if (!selected || selected.kind !== 'chord') return;
    onSongChange(insertBreakAfterChord(song, selected.index, 500));
  };
}

function drawWaveform(
  ctx: CanvasRenderingContext2D,
  song: Song,
  peaks: Float32Array,
  scrollX: number,
  top: number,
  height: number,
  width: number,
  timeMs: number,
) {
  const audioOffset = song.audio?.offsetMs ?? 0;
  // Audio sample 0 maps to timeline time = -audioOffset
  const audioStartMs = -audioOffset;
  const audioDurMs = song.durationMs - audioStartMs;
  const mid = top + height / 2;

  ctx.fillStyle = 'rgba(8, 18, 14, 0.55)';
  ctx.fillRect(0, top, width, height);

  const first = Math.max(0, Math.floor((-scrollX - audioStartMs * PX_PER_MS) / (audioDurMs * PX_PER_MS) * peaks.length));
  const last = Math.min(
    peaks.length,
    Math.ceil((width - scrollX - audioStartMs * PX_PER_MS) / (audioDurMs * PX_PER_MS) * peaks.length) + 1,
  );

  ctx.strokeStyle = 'rgba(232, 168, 56, 0.75)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = first; i < last; i++) {
    const t = audioStartMs + (i / peaks.length) * audioDurMs;
    const x = scrollX + t * PX_PER_MS;
    const amp = peaks[i] * (height * 0.45);
    ctx.moveTo(x, mid - amp);
    ctx.lineTo(x, mid + amp);
  }
  ctx.stroke();

  // Playhead glow on wave
  ctx.fillStyle = 'rgba(255,255,255,0.15)';
  ctx.fillRect(PLAYHEAD_X - 1, top, 2, height);
  void timeMs;
}

function drawLyricLane(
  ctx: CanvasRenderingContext2D,
  fragments: { startMs: number; endMs: number; text: string }[],
  timeMs: number,
  scrollX: number,
  lyricY: number,
  bandH: number,
  width: number,
  editMode: boolean,
  selected: { kind: 'chord' | 'lyric'; index: number } | null,
) {
  ctx.fillStyle = 'rgba(8, 18, 14, 0.55)';
  ctx.fillRect(0, lyricY - 4, width, bandH + 8);

  fragments.forEach((frag, index) => {
    const x = scrollX + frag.startMs * PX_PER_MS;
    const w = Math.max(28, (frag.endMs - frag.startMs) * PX_PER_MS - 2);
    if (x > width + 40 || x + w < -40) return;

    const active = timeMs >= frag.startMs && timeMs < frag.endMs;
    const isSel = selected?.kind === 'lyric' && selected.index === index;

    ctx.fillStyle = isSel
      ? 'rgba(232,168,56,0.35)'
      : active
        ? 'rgba(232,168,56,0.2)'
        : 'rgba(255,255,255,0.08)';
    roundRect(ctx, x, lyricY, w, bandH - 4, 6);
    ctx.fill();

    if (editMode || isSel) {
      ctx.strokeStyle = isSel ? 'rgba(232,168,56,0.95)' : 'rgba(255,255,255,0.25)';
      ctx.lineWidth = isSel ? 2 : 1;
      roundRect(ctx, x, lyricY, w, bandH - 4, 6);
      ctx.stroke();
      // Edge handles
      if (editMode) {
        ctx.fillStyle = 'rgba(255,255,255,0.45)';
        ctx.fillRect(x, lyricY, 4, bandH - 4);
        ctx.fillRect(x + w - 4, lyricY, 4, bandH - 4);
      }
    }

    ctx.fillStyle = active || isSel ? 'rgba(255,255,255,0.98)' : 'rgba(243,239,228,0.7)';
    const fontSize = Math.max(11, Math.min(14, w * 0.35));
    ctx.font = `600 ${fontSize}px "Trebuchet MS", "Segoe UI", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(frag.text, x + w / 2, lyricY + (bandH - 4) / 2, w - 6);
  });
}

function drawEvent(
  ctx: CanvasRenderingContext2D,
  event: SongEvent,
  index: number,
  scrollX: number,
  stringYs: number[],
  trackTop: number,
  trackHeight: number,
  editMode: boolean,
  selected: boolean,
) {
  const color = eventColor(event, index);
  const x = scrollX + event.startMs * PX_PER_MS;
  const w = Math.max(28, event.durationMs * PX_PER_MS);

  if (event.type === 'chord') {
    ctx.fillStyle = hexAlpha(color, selected ? 0.98 : 0.88);
    roundRect(ctx, x, trackTop + 6, w - 4, trackHeight - 12, 10);
    ctx.fill();

    ctx.strokeStyle = selected ? 'rgba(255,255,255,0.95)' : hexAlpha('#ffffff', 0.2);
    ctx.lineWidth = selected ? 2.5 : 1;
    roundRect(ctx, x, trackTop + 6, w - 4, trackHeight - 12, 10);
    ctx.stroke();

    if (editMode) {
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.fillRect(x, trackTop + 6, 5, trackHeight - 12);
      ctx.fillRect(x + w - 9, trackTop + 6, 5, trackHeight - 12);
    }

    ctx.fillStyle = '#fff';
    ctx.font = `700 ${Math.min(26, Math.max(15, w * 0.2))}px "Trebuchet MS", "Segoe UI", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(event.label, x + (w - 4) / 2, trackTop + trackHeight * 0.32);

    if (event.frets) {
      ctx.font = '600 11px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = 'rgba(255,255,255,0.7)';
      event.frets.forEach((fret, i) => {
        if (fret == null || fret < 0) return;
        ctx.fillText(String(fret), x + 16, stringYs[i]);
      });
    }

    if (event.strums?.length) {
      ctx.font = '700 17px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      for (const strum of event.strums) {
        const sx = scrollX + (event.startMs + strum.offsetMs) * PX_PER_MS;
        ctx.fillText(strumGlyph(strum.direction), sx, trackTop + trackHeight * 0.62);
      }
    }
  } else {
    const y = stringYs[event.string];
    const pillH = 34;
    const pillW = Math.max(36, Math.min(w, 56));
    ctx.fillStyle = hexAlpha(color, 0.95);
    roundRect(ctx, x, y - pillH / 2, pillW, pillH, 10);
    ctx.fill();
    if (selected) {
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2;
      roundRect(ctx, x, y - pillH / 2, pillW, pillH, 10);
      ctx.stroke();
    }
    ctx.fillStyle = '#fff';
    ctx.font = '700 16px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(event.fret), x + pillW / 2, y);

    const badge = techniqueBadge(event.technique);
    if (badge) {
      ctx.beginPath();
      ctx.fillStyle = 'rgba(20,20,20,0.75)';
      ctx.arc(x + pillW - 2, y - pillH / 2 + 2, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.font = '700 9px "Segoe UI", system-ui, sans-serif';
      ctx.fillText(badge, x + pillW - 2, y - pillH / 2 + 2);
    }
  }
}

function drawTimingBall(
  ctx: CanvasRenderingContext2D,
  timeMs: number,
  points: number[],
  baseY: number,
) {
  let i = 0;
  while (i < points.length - 1 && points[i + 1] <= timeMs) i++;
  const a = points[i] ?? 0;
  const b = points[i + 1] ?? a + 1;
  const progress = (timeMs - a) / Math.max(1, b - a);
  const y = ballY(progress, baseY, 28);

  const g = ctx.createRadialGradient(PLAYHEAD_X, y, 2, PLAYHEAD_X, y, 16);
  g.addColorStop(0, 'rgba(255,255,255,0.95)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(PLAYHEAD_X, y, 16, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.fillStyle = '#fff';
  ctx.arc(PLAYHEAD_X, y, 7, 0, Math.PI * 2);
  ctx.fill();
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function hexAlpha(hex: string, alpha: number): string {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}
