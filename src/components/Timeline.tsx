import { useCallback, useRef } from 'react';
import type { Song } from '../types/song';
import { clamp, eventColor, formatTime } from '../lib/songUtils';

interface TimelineProps {
  song: Song;
  timeMs: number;
  loopEnabled: boolean;
  loopStartMs: number;
  loopEndMs: number;
  onSeek: (ms: number) => void;
  onLoopChange: (startMs: number, endMs: number) => void;
}

type DragMode = 'seek' | 'loop-start' | 'loop-end' | 'loop-move' | null;

export function Timeline({
  song,
  timeMs,
  loopEnabled,
  loopStartMs,
  loopEndMs,
  onSeek,
  onLoopChange,
}: TimelineProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ mode: DragMode; originX: number; originStart: number; originEnd: number }>({
    mode: null,
    originX: 0,
    originStart: 0,
    originEnd: 0,
  });

  const msFromClientX = useCallback(
    (clientX: number) => {
      const el = trackRef.current;
      if (!el) return 0;
      const rect = el.getBoundingClientRect();
      const ratio = clamp((clientX - rect.left) / rect.width, 0, 1);
      return ratio * song.durationMs;
    },
    [song.durationMs],
  );

  const onPointerDown = (e: React.PointerEvent, mode: DragMode) => {
    e.preventDefault();
    e.stopPropagation();
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
    dragRef.current = {
      mode,
      originX: e.clientX,
      originStart: loopStartMs,
      originEnd: loopEndMs,
    };
    if (mode === 'seek') onSeek(msFromClientX(e.clientX));
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const { mode, originX, originStart, originEnd } = dragRef.current;
    if (!mode) return;
    const el = trackRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const dxMs = ((e.clientX - originX) / rect.width) * song.durationMs;

    if (mode === 'seek') {
      onSeek(msFromClientX(e.clientX));
    } else if (mode === 'loop-start') {
      onLoopChange(clamp(msFromClientX(e.clientX), 0, loopEndMs - 200), loopEndMs);
    } else if (mode === 'loop-end') {
      onLoopChange(loopStartMs, clamp(msFromClientX(e.clientX), loopStartMs + 200, song.durationMs));
    } else if (mode === 'loop-move') {
      const span = originEnd - originStart;
      let nextStart = clamp(originStart + dxMs, 0, song.durationMs - span);
      onLoopChange(nextStart, nextStart + span);
    }
  };

  const onPointerUp = () => {
    dragRef.current.mode = null;
  };

  const playPct = (timeMs / song.durationMs) * 100;
  const loopLeft = (loopStartMs / song.durationMs) * 100;
  const loopWidth = ((loopEndMs - loopStartMs) / song.durationMs) * 100;

  return (
    <div className="timeline">
      <span className="timeline-time">{formatTime(timeMs)}</span>
      <div
        className="timeline-track"
        ref={trackRef}
        onPointerDown={(e) => onPointerDown(e, 'seek')}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        <div className="timeline-density">
          {song.events.map((event, i) => {
            const left = (event.startMs / song.durationMs) * 100;
            const width = Math.max(0.4, (event.durationMs / song.durationMs) * 100);
            return (
              <span
                key={`${event.type}-${event.startMs}-${i}`}
                className="timeline-mark"
                style={{
                  left: `${left}%`,
                  width: `${width}%`,
                  background: eventColor(event, i),
                }}
              />
            );
          })}
        </div>

        {loopEnabled && (
          <div
            className="timeline-loop"
            style={{ left: `${loopLeft}%`, width: `${loopWidth}%` }}
            onPointerDown={(e) => onPointerDown(e, 'loop-move')}
          >
            <button
              type="button"
              className="timeline-loop-handle start"
              aria-label="Loop start"
              onPointerDown={(e) => onPointerDown(e, 'loop-start')}
            />
            <button
              type="button"
              className="timeline-loop-handle end"
              aria-label="Loop end"
              onPointerDown={(e) => onPointerDown(e, 'loop-end')}
            />
          </div>
        )}

        <div className="timeline-playhead" style={{ left: `${playPct}%` }} />
      </div>
      <span className="timeline-time">{formatTime(song.durationMs)}</span>
    </div>
  );
}
