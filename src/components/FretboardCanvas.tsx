import { useEffect, useRef } from 'react';
import type { LyricLine, Song, SongEvent } from '../types/song';
import { eventColor, sectionAt, timingPoints } from '../lib/songUtils';

const PX_PER_MS = 0.12;
const PLAYHEAD_X = 96;
const STRING_LABELS = ['G', 'C', 'E', 'A'];

interface FretboardCanvasProps {
  song: Song;
  timeMs: number;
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

function lyricEnd(song: Song, line: LyricLine, index: number): number {
  return line.endMs ?? song.lyrics?.[index + 1]?.startMs ?? song.durationMs;
}

/** Prefer per-chord lyrics so word changes line up with chord changes. */
function lyricFragments(song: Song): { startMs: number; endMs: number; text: string }[] {
  const fromChords = song.events
    .filter((e): e is Extract<SongEvent, { type: 'chord' }> => e.type === 'chord' && Boolean(e.lyric))
    .map((e) => ({
      startMs: e.startMs,
      endMs: e.startMs + e.durationMs,
      text: e.lyric!,
    }));
  if (fromChords.length) return fromChords;

  return (song.lyrics ?? []).map((line, index) => ({
    startMs: line.startMs,
    endMs: lyricEnd(song, line, index),
    text: line.text,
  }));
}

export function FretboardCanvas({ song, timeMs }: FretboardCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const points = useRef(timingPoints(song));

  useEffect(() => {
    points.current = timingPoints(song);
  }, [song]);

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
      const lyricsBand = hasLyrics ? Math.min(88, height * 0.2) : 0;

      // Atmosphere
      const bg = ctx.createLinearGradient(0, 0, 0, height);
      bg.addColorStop(0, '#1a3d2e');
      bg.addColorStop(0.45, '#245c42');
      bg.addColorStop(1, '#1e4a35');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, width, height);

      const glow = ctx.createRadialGradient(
        width * 0.35,
        height * 0.4,
        20,
        width * 0.5,
        height * 0.5,
        width * 0.7,
      );
      glow.addColorStop(0, 'rgba(255,255,255,0.06)');
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, width, height);

      const trackTop = height * (hasLyrics ? 0.16 : 0.2);
      const trackBottom = height - 18 - lyricsBand - (hasLyrics ? 8 : 0);
      const trackHeight = Math.max(80, trackBottom - trackTop);
      const stringYs = [0, 1, 2, 3].map(
        (i) => trackTop + (trackHeight * (i + 0.5)) / 4,
      );
      const lyricY = trackBottom + 10;

      const beatMs = 60000 / song.bpm;
      const barMs = beatMs * song.timeSignature[0];
      const scrollX = PLAYHEAD_X - timeMs * PX_PER_MS;

      ctx.save();
      ctx.beginPath();
      ctx.rect(0, trackTop - 8, width, trackHeight + 16 + lyricsBand + 12);
      ctx.clip();

      // Track background
      ctx.fillStyle = 'rgba(8, 18, 14, 0.72)';
      roundRect(ctx, 0, trackTop, width, trackHeight, 0);
      ctx.fill();

      // Beat / bar grid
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
        ctx.lineTo(x, trackBottom + (hasLyrics ? lyricsBand + 8 : 0));
        ctx.stroke();
      }

      // Strings
      for (let i = 0; i < 4; i++) {
        const y = stringYs[i];
        ctx.strokeStyle = 'rgba(240, 235, 220, 0.55)';
        ctx.lineWidth = 1.5 + i * 0.35;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.stroke();
      }

      // Events (chords / notes)
      song.events.forEach((event, index) => {
        drawEvent(ctx, event, index, scrollX, stringYs, trackTop, trackHeight);
      });

      // Lyrics in the roll — one cell per chord, full chord duration
      if (hasLyrics) {
        drawLyricLane(ctx, fragments, timeMs, scrollX, lyricY, lyricsBand, width);
      }

      // Playhead
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(PLAYHEAD_X, trackTop - 12);
      ctx.lineTo(PLAYHEAD_X, trackBottom + (hasLyrics ? lyricsBand + 8 : 12));
      ctx.stroke();

      ctx.restore();

      // String labels (left rail)
      ctx.fillStyle = 'rgba(8, 18, 14, 0.85)';
      roundRect(ctx, 0, trackTop, 52, trackHeight, 0);
      ctx.fill();
      ctx.font = '600 13px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let i = 0; i < 4; i++) {
        const label = song.tuning?.[i] ?? STRING_LABELS[i];
        ctx.fillStyle = 'rgba(240,235,220,0.85)';
        ctx.fillText(label, 26, stringYs[i]);
      }

      // Section / preroll label
      const preroll = song.prerollMs ?? 0;
      ctx.font = '600 15px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'left';
      if (preroll > 0 && timeMs < preroll) {
        const beatsLeft = Math.max(1, Math.ceil(((preroll - timeMs) / 60000) * song.bpm));
        ctx.fillStyle = 'rgba(232,168,56,0.95)';
        ctx.fillText(`Get ready · ${beatsLeft}`, 64, trackTop - 18);
      } else {
        const section = sectionAt(song, timeMs);
        if (section) {
          ctx.fillStyle = 'rgba(255,255,255,0.75)';
          ctx.fillText(section, 64, trackTop - 18);
        }
      }

      drawTimingBall(ctx, timeMs, points.current, trackTop - 4);
      void barMs;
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
  }, [song, timeMs]);

  return <canvas ref={canvasRef} className="fretboard-canvas" />;
}

function drawLyricLane(
  ctx: CanvasRenderingContext2D,
  fragments: { startMs: number; endMs: number; text: string }[],
  timeMs: number,
  scrollX: number,
  lyricY: number,
  bandH: number,
  width: number,
) {
  ctx.fillStyle = 'rgba(8, 18, 14, 0.55)';
  ctx.fillRect(0, lyricY - 4, width, bandH + 8);

  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';

  fragments.forEach((frag) => {
    const start = frag.startMs;
    const end = frag.endMs;
    const x = scrollX + start * PX_PER_MS;
    // Keep a small gap between cells so chord changes read clearly
    const w = Math.max(48, (end - start) * PX_PER_MS - 3);
    if (x > width + 60 || x + w < -60) return;

    const active = timeMs >= start && timeMs < end;
    const upcoming = start > timeMs && start < timeMs + 10000;

    ctx.save();
    // Clip to this chord's time window so the next chord's words take over
    ctx.beginPath();
    ctx.rect(x, lyricY - 2, w, bandH);
    ctx.clip();

    if (active) {
      ctx.fillStyle = 'rgba(232, 168, 56, 0.22)';
      roundRect(ctx, x + 1, lyricY, w - 2, bandH - 4, 8);
      ctx.fill();
    }

    const fontSize = Math.max(11, Math.min(15, w * 0.085));
    ctx.font = active
      ? `700 ${fontSize}px "Trebuchet MS", "Segoe UI", sans-serif`
      : `600 ${fontSize}px "Trebuchet MS", "Segoe UI", sans-serif`;
    ctx.fillStyle = active
      ? 'rgba(255,255,255,0.98)'
      : upcoming
        ? 'rgba(243,239,228,0.78)'
        : 'rgba(243,239,228,0.42)';

    wrapText(ctx, frag.text, x + 6, lyricY + bandH * 0.5, w - 10, fontSize + 3, 3);
    ctx.restore();

    // Chord-change marker
    ctx.strokeStyle = active ? 'rgba(232,168,56,0.9)' : 'rgba(255,255,255,0.22)';
    ctx.lineWidth = active ? 2.5 : 1;
    ctx.beginPath();
    ctx.moveTo(x, lyricY);
    ctx.lineTo(x, lyricY + bandH - 4);
    ctx.stroke();
  });
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  maxLines = 3,
) {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);

  let shown = lines.slice(0, maxLines);
  if (lines.length > maxLines) {
    const last = shown[maxLines - 1];
    shown = [...shown.slice(0, maxLines - 1), `${last}…`];
  }

  const align = ctx.textAlign;
  const startY = y - ((shown.length - 1) * lineHeight) / 2;
  shown.forEach((line, i) => {
    if (align === 'center') {
      ctx.fillText(line, x + maxWidth / 2, startY + i * lineHeight);
    } else {
      ctx.fillText(line, x, startY + i * lineHeight);
    }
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
) {
  const color = eventColor(event, index);
  const x = scrollX + event.startMs * PX_PER_MS;
  const w = Math.max(28, event.durationMs * PX_PER_MS);

  if (event.type === 'chord') {
    ctx.fillStyle = hexAlpha(color, 0.88);
    roundRect(ctx, x, trackTop + 6, w - 4, trackHeight - 12, 10);
    ctx.fill();

    ctx.strokeStyle = hexAlpha('#ffffff', 0.2);
    ctx.lineWidth = 1;
    roundRect(ctx, x, trackTop + 6, w - 4, trackHeight - 12, 10);
    ctx.stroke();

    ctx.fillStyle = '#fff';
    ctx.font = `700 ${Math.min(26, Math.max(15, w * 0.2))}px "Trebuchet MS", "Segoe UI", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(event.label, x + (w - 4) / 2, trackTop + trackHeight * 0.26);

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
      ctx.textAlign = 'center';
      for (const strum of event.strums) {
        const sx = scrollX + (event.startMs + strum.offsetMs) * PX_PER_MS;
        ctx.fillText(strumGlyph(strum.direction), sx, trackTop + trackHeight * 0.58);
        if (strum.direction === 'tap') {
          ctx.font = '600 10px "Segoe UI", system-ui, sans-serif';
          ctx.fillText('TAP', sx, trackTop + trackHeight * 0.72);
          ctx.font = '700 17px "Segoe UI", system-ui, sans-serif';
        }
      }
    }

    // Per-chord lyric — words sung while this chord is held
    if (event.lyric) {
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      const lyricSize = Math.max(10, Math.min(13, (w - 10) * 0.11));
      ctx.font = `600 ${lyricSize}px "Trebuchet MS", "Segoe UI", sans-serif`;
      ctx.textAlign = 'center';
      wrapText(
        ctx,
        event.lyric,
        x + 6,
        trackTop + trackHeight * 0.84,
        w - 14,
        lyricSize + 2,
        2,
      );
    }
  } else {
    const y = stringYs[event.string];
    const pillH = 34;
    const pillW = Math.max(36, Math.min(w, 56));
    ctx.fillStyle = hexAlpha(color, 0.95);
    roundRect(ctx, x, y - pillH / 2, pillW, pillH, 10);
    ctx.fill();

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

    if (event.lyric) {
      ctx.fillStyle = 'rgba(243,239,228,0.9)';
      ctx.font = '600 10px "Trebuchet MS", "Segoe UI", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(event.lyric, x + pillW + 4, y);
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
  const span = Math.max(1, b - a);
  const progress = (timeMs - a) / span;
  const y = ballY(progress, baseY, 28);

  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  for (let t = 0.15; t < 1; t += 0.15) {
    const ty = ballY(t, baseY, 28);
    ctx.beginPath();
    ctx.arc(PLAYHEAD_X + t * 40, ty, 2, 0, Math.PI * 2);
    ctx.fill();
  }

  const g = ctx.createRadialGradient(PLAYHEAD_X, y, 2, PLAYHEAD_X, y, 16);
  g.addColorStop(0, 'rgba(255,255,255,0.95)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(PLAYHEAD_X, y, 16, 0, Math.PI * 2);
  ctx.fill();

  ctx.beginPath();
  ctx.fillStyle = '#ffffff';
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
