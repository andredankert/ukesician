import { useEffect, useState } from 'react';

/**
 * Downsample an audio file into peak magnitudes for waveform drawing.
 * Peaks are aligned to song timeline after `offsetMs` (negative = audio later).
 */
export function useWaveform(src: string | undefined, buckets = 2400) {
  const [peaks, setPeaks] = useState<Float32Array | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!src) {
      setPeaks(null);
      return;
    }

    let cancelled = false;
    const ctx = new AudioContext();
    setLoading(true);

    (async () => {
      try {
        const res = await fetch(src);
        const buf = await res.arrayBuffer();
        const audio = await ctx.decodeAudioData(buf.slice(0));
        if (cancelled) return;

        const channel = audio.getChannelData(0);
        const block = Math.max(1, Math.floor(channel.length / buckets));
        const out = new Float32Array(buckets);
        for (let i = 0; i < buckets; i++) {
          const start = i * block;
          const end = Math.min(channel.length, start + block);
          let peak = 0;
          for (let j = start; j < end; j++) {
            const v = Math.abs(channel[j]);
            if (v > peak) peak = v;
          }
          out[i] = peak;
        }
        // Normalize
        let max = 0;
        for (let i = 0; i < out.length; i++) if (out[i] > max) max = out[i];
        if (max > 0) {
          for (let i = 0; i < out.length; i++) out[i] /= max;
        }
        setPeaks(out);
      } catch {
        if (!cancelled) setPeaks(null);
      } finally {
        if (!cancelled) setLoading(false);
        void ctx.close();
      }
    })();

    return () => {
      cancelled = true;
      void ctx.close();
    };
  }, [src, buckets]);

  return { peaks, loading };
}
