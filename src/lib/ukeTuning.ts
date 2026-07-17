/** High-G ukulele open-string frequencies (Hz), top→bottom G C E A */
export const OPEN_STRING_HZ = [392.0, 261.63, 329.63, 440.0] as const;

export function fretToHz(stringIndex: number, fret: number): number {
  const open = OPEN_STRING_HZ[stringIndex] ?? OPEN_STRING_HZ[0];
  return open * 2 ** (Math.max(0, fret) / 12);
}

export function chordFretsToHz(frets?: (number | null)[]): number[] {
  if (!frets?.length) {
    // Default open C-ish voicing if frets omitted
    return [OPEN_STRING_HZ[0], OPEN_STRING_HZ[1], OPEN_STRING_HZ[2], OPEN_STRING_HZ[3]];
  }
  const freqs: number[] = [];
  frets.forEach((fret, i) => {
    if (fret == null || fret < 0) return;
    freqs.push(fretToHz(i, fret));
  });
  return freqs;
}
