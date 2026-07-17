/** Unlock HTMLAudio / AudioContext from a user gesture so autoplay works afterward. */

let unlocked = false;

const SILENT_WAV =
  'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQQAAAAAAA==';

export async function unlockAudioPlayback(): Promise<void> {
  if (unlocked) return;

  try {
    const audio = new Audio(SILENT_WAV);
    audio.volume = 0.001;
    await audio.play();
    audio.pause();
    audio.removeAttribute('src');
    audio.load();
  } catch {
    // Still try AudioContext below.
  }

  try {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (Ctx) {
      const ctx = new Ctx();
      if (ctx.state === 'suspended') await ctx.resume();
      await ctx.close();
    }
  } catch {
    // ignore
  }

  unlocked = true;
}
