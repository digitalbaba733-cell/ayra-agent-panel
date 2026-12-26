import type { Viseme } from "./frame";

/** Loudness of a slice of sound and how it splits across three bands. */
export type Sound = { rms: number; low: number; mid: number; high: number };

/** Quieter than this is a pause, and her lips shut. */
export const SILENCE = 0.015;

/**
 * Lip shape from real sound. The jaw follows loudness; the shape is guessed from where the energy
 * sits (roughly the vowel formants). An approximation: a voice engine that reports its own
 * phonemes will always be more accurate.
 */
export function shapeFromSound({ rms, low, mid, high }: Sound): { mouth: Viseme; open: number } {
  if (rms < SILENCE) return { mouth: "closed", open: 0 };
  const open = Math.min(1, Math.sqrt((rms - SILENCE) / 0.2));
  const total = low + mid + high || 1;
  const l = low / total;
  const h = high / total;
  const mouth: Viseme =
    h > 0.4 ? "ih" : h > 0.25 && l > mid / total ? "ee" : l > 0.7 ? "ou" : l > 0.5 ? "oh" : "aa";
  return { mouth, open };
}

/** Reads one slice from an analyser. */
export function listenTo(analyser: AnalyserNode): () => Sound {
  const wave = new Float32Array(analyser.fftSize);
  const bins = new Uint8Array(analyser.frequencyBinCount);
  const hz = analyser.context.sampleRate / analyser.fftSize;
  const band = (from: number, to: number) => {
    let sum = 0;
    let n = 0;
    for (let i = Math.floor(from / hz); i < Math.min(bins.length, Math.ceil(to / hz)); i++) {
      sum += bins[i] ?? 0;
      n += 1;
    }
    return n ? sum / n / 255 : 0;
  };
  return () => {
    analyser.getFloatTimeDomainData(wave);
    analyser.getByteFrequencyData(bins);
    let square = 0;
    for (const v of wave) square += v * v;
    return {
      rms: Math.sqrt(square / wave.length),
      low: band(150, 900),
      mid: band(900, 2300),
      high: band(2300, 5500),
    };
  };
}
