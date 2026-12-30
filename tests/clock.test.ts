import { expect, test } from 'vitest';
import { positionAt, realign } from '../src/clock';

test('song time becomes beats, counted from the first beat', () => {
  expect(positionAt(2.25, { bpm: 60, offset: 0.25 })).toBeCloseTo(2);
  expect(positionAt(0, { bpm: 60, offset: 0.25 })).toBeCloseTo(-0.25);
});

test.each([[130.2, 0.1], [3, 70.9], [5, 5]])('going from beat %d to %d moves the scene half a beat at most, on the beat', (from, to) => {
  const add = realign(from, to);
  expect(Number.isInteger(add)).toBe(true);
  expect(Math.abs(to + add - from)).toBeLessThanOrEqual(0.5);
});
