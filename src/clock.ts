import type { Tempo } from './tempo';

/** Beats since the song's first beat; can be negative and is not wrapped to the loop. */
export function positionAt(songTime: number, tempo: Tempo): number {
  return ((songTime - tempo.offset) * tempo.bpm) / 60;
}

/** Whole beats to add to `next` so that the scene carries on from `previous` without a visible jump. */
export function realign(previous: number, next: number): number {
  return Math.round(previous - next);
}
