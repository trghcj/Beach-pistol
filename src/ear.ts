/** Follows the beat of sound as it arrives, without letting single odd guesses through. */
import { detectTempo, type Tempo } from './tempo';

export type Heard = Tempo | 'silent' | 'unclear';

/** seconds of sound looked at, before the first look, and between looks */
const WINDOW = 15, FIRST = 5, EVERY = 2;
const QUIET = 0.0005;

const near = (a: number, b: number) => Math.abs(a / b - 1) < 0.04;

export class Ear {
  private readonly kept: Float32Array;
  private filled = 0;
  private total = 0;                     // samples heard so far
  private next: number;
  private now: Tempo | null = null;
  private doubt: Tempo | null = null;    // a beat that was heard only once so far

  constructor(private readonly rate: number) {
    this.kept = new Float32Array(WINDOW * rate);
    this.next = FIRST * rate;
  }

  /** Takes the next piece of sound; now and then says what it makes of it. Offsets count from the first sample. */
  hear(sound: Float32Array): Heard | null {
    const { kept } = this, over = this.filled + sound.length - kept.length;
    if (over > 0) {
      kept.copyWithin(0, over, this.filled);
      this.filled -= over;
    }
    kept.set(sound, this.filled);
    this.filled += sound.length;
    this.total += sound.length;
    if (this.total < this.next) return null;
    this.next = this.total + EVERY * this.rate;

    let peak = 0;
    for (let i = Math.max(0, this.filled - EVERY * this.rate); i < this.filled; i++) peak = Math.max(peak, Math.abs(kept[i]));
    if (peak < QUIET) {
      this.filled = 0;                   // what follows may be another song
      this.next = this.total + FIRST * this.rate;
      this.now = this.doubt = null;
      return 'silent';
    }
    const found = detectTempo(kept.subarray(0, this.filled), this.rate);
    if (found) this.weigh({ bpm: found.bpm, offset: found.offset + (this.total - this.filled) / this.rate });
    if (this.now) return this.now;
    return found && this.total < 2 * FIRST * this.rate ? null : 'unclear';
  }

  /** Small corrections are taken at once; a beat that is new only when it is heard twice in a row. */
  weigh(found: Tempo): Tempo | null {
    let heard = found;
    // near 66 and 132 the same music can be counted at half or double speed
    if (this.now && near(found.bpm, 2 * this.now.bpm)) {
      heard = { bpm: found.bpm / 2, offset: found.offset };
      if (!this.agrees(heard, this.now)) heard.offset += 60 / found.bpm;      // the other half of the beats
    } else if (this.now && near(2 * found.bpm, this.now.bpm)) heard = { bpm: found.bpm * 2, offset: found.offset };
    if ((this.now && this.agrees(heard, this.now)) || (this.doubt && this.agrees(heard, this.doubt))) {
      this.now = heard;
      this.doubt = null;
    } else this.doubt = heard;
    return this.now;
  }

  private agrees(a: Tempo, b: Tempo): boolean {
    const beats = ((a.offset - b.offset) * a.bpm) / 60;
    // offsets lie seconds apart, so a tiny difference in tempo adds up: only a clear miss counts
    return near(a.bpm, b.bpm) && Math.abs(beats - Math.round(beats)) < 0.3;
  }
}
