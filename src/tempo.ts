/** Finding the beat: from samples, or from taps. */
export interface Tempo {
  bpm: number;
  /** a moment, in song seconds, when a beat lands */
  offset: number;
}

const HOPS_PER_SECOND = 100;
const MAX_SECONDS = 90, MIN_SECONDS = 4;
/** how much the sound must repeat itself, compared with a perfect repeat */
const CONFIDENCE = 0.15;

/** Doubles or halves a tempo until the 18-beat loop runs at a comfortable speed. */
export function foldBpm(bpm: number): number {
  while (bpm >= 100) bpm /= 2;
  while (bpm < 50) bpm *= 2;
  return bpm;
}

/** How sharply the sound gets louder, 100 times a second, with the average removed. */
function rises(samples: Float32Array, hop: number): Float32Array {
  const n = Math.floor(samples.length / hop), energy = new Float32Array(n);
  let total = 0;
  for (let i = 0; i < n; i++) {
    let e = 0;
    for (let j = i * hop; j < (i + 1) * hop; j++) e += samples[j] * samples[j];
    energy[i] = e;
    total += e;
  }
  const out = new Float32Array(n);
  if (total === 0) return out;
  let mean = 0, last = Math.log1p((10 * energy[0] * n) / total);
  for (let i = 1; i < n; i++) {
    const now = Math.log1p((10 * energy[i] * n) / total);
    out[i] = Math.max(0, now - last);
    mean += out[i] / n;
    last = now;
  }
  return out.map((v) => v - mean);
}

function repeats(r: Float32Array, lag: number): number {
  let sum = 0;
  for (let i = 0; i + lag < r.length; i++) sum += r[i] * r[i + lag];
  return sum / (r.length - lag);
}

/** How strongly the rises follow a steady wave of this period, and where its crests are. */
function wave(r: Float32Array, period: number): { power: number; phase: number } {
  const w = (2 * Math.PI) / period;
  // turning a vector step by step is much faster than a sine and cosine for each value
  const turnRe = Math.cos(w), turnIm = Math.sin(w);
  let re = 0, im = 0, c = 1, s = 0;
  for (let i = 0; i < r.length; i++) {
    re += r[i] * c;
    im += r[i] * s;
    [c, s] = [c * turnRe - s * turnIm, s * turnRe + c * turnIm];
  }
  return { power: re * re + im * im, phase: Math.atan2(im, re) / w };
}

export function detectTempo(samples: Float32Array, rate: number): Tempo | null {
  const hop = Math.round(rate / HOPS_PER_SECOND), hops = rate / hop;
  if (samples.length < MIN_SECONDS * rate) return null;
  const r = rises(samples.subarray(0, Math.floor(MAX_SECONDS * rate)), hop);
  const whole = repeats(r, 0);
  if (whole <= 0) return null;

  // a rough period: strong repeats, with a mild preference for everyday tempos
  let lag = 0, best = 0, strength = 0;
  for (let l = Math.floor((hops * 60) / 200); l <= Math.ceil((hops * 60) / 50); l++) {
    const once = Math.max(repeats(r, l - 1), repeats(r, l), repeats(r, l + 1));
    const twice = Math.max(repeats(r, 2 * l - 1), repeats(r, 2 * l), repeats(r, 2 * l + 1));
    const octaves = Math.log2((hops * 60) / l / 110);
    const score = (once + 0.5 * twice) * Math.exp(-0.5 * octaves * octaves);
    if (score > best) [best, lag, strength] = [score, l, once];
  }
  if (strength < CONFIDENCE * whole) return null;
  // the search above accepts neighbors, so step to the one that really repeats best before refining
  lag = [lag - 1, lag, lag + 1].reduce((x, y) => (repeats(r, y) > repeats(r, x) ? y : x));

  // The exact period: the wave that fits the whole excerpt best. A small error here would let the
  // scene drift away from the song. The rough period may span two beats, so half of it counts too.
  let period = lag, phase = 0, spacing = lag, power = 0;
  for (let k = -150; k <= 150; k++) {
    const p = lag * (1 + k * 0.0002), one = wave(r, p), two = wave(r, p / 2);
    if (one.power + two.power <= power) continue;
    power = one.power + two.power;
    period = p;
    [phase, spacing] = one.power >= two.power ? [one.phase, p] : [two.phase, p / 2];
  }

  // several moments can be the beat then: keep the strongest
  const raw = (hops * 60) / period, bpm = foldBpm(raw), step = period * (raw / bpm);
  let offset = phase, comb = -Infinity;
  for (let first = phase; first < phase + step - spacing / 2; first += spacing) {
    let sum = 0;
    for (let i = first; i < r.length; i += step) {
      const at = Math.round(i);
      sum += Math.max(r[at - 1] ?? 0, r[at] ?? 0, r[at + 1] ?? 0);
    }
    if (sum > comb) [comb, offset] = [sum, first];
  }
  return { bpm, offset: offset / hops };
}

/** Four or more taps in time with the song. */
export class TapTempo {
  private taps: number[] = [];

  clear(): void {
    this.taps = [];
  }

  tap(seconds: number): Tempo | null {
    const last = this.taps.at(-1);
    if (last !== undefined && (seconds - last > 2 || seconds <= last)) this.taps = [];
    this.taps = [...this.taps, seconds].slice(-8);
    if (this.taps.length < 4) return null;
    const beat = (seconds - this.taps[0]) / (this.taps.length - 1);
    return { bpm: foldBpm(60 / beat), offset: seconds };
  }
}
