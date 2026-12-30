import { describe, expect, test } from 'vitest';
import { frameAt, LOOP_BEATS, type Frame, type Vec3 } from '../src/timeline';

const PARTS = ['slide', 'barrel', 'spring', 'frame', 'magazine'] as const;
const dist = (v: Vec3) => Math.hypot(...v);

/** Every value that is always visible. splash and wave are left out: they are progress, unseen at both 0 and 1. */
function flatten(f: Frame): number[] {
  return [...f.pistol.position, ...f.pistol.rotation, ...PARTS.flatMap((p) => f.parts[p]),
    f.dissolve, f.sky, f.canopy, f.camera.azimuth, f.camera.elevation, f.camera.distance];
}

describe('the loop', () => {
  test('is 18 beats and wraps any number', () => {
    expect(LOOP_BEATS).toBe(18);
    expect(frameAt(18)).toEqual(frameAt(0));
    expect(frameAt(-1)).toEqual(frameAt(17));
  });
  test('has no seam', () => {
    const before = frameAt(17.9999), start = frameAt(0), a = flatten(before), b = flatten(start);
    a.forEach((v, i) => expect(Math.abs(v - b[i])).toBeLessThan(0.01));
    expect([before.splash, before.wave]).toEqual([start.splash, start.wave]);
  });
  test('never jumps', () => {
    for (let b = 0; b < 18; b += 0.01) {
      const p = flatten(frameAt(b)), q = flatten(frameAt(b + 0.01));
      p.forEach((v, i) => expect(Math.abs(q[i] - v), `value ${i} at beat ${b.toFixed(2)}`).toBeLessThan(0.15));
    }
  });
});

describe('the parts', () => {
  test('float apart by beat 3', () => {
    for (const p of ['slide', 'barrel', 'spring', 'magazine'] as const) expect(dist(frameAt(3).parts[p])).toBeGreaterThan(0.3);
  });
  test('barrel and spring join the slide on beat 4', () => {
    const { slide, barrel, spring } = frameAt(4).parts;
    expect(barrel).toEqual(slide);
    expect(spring).toEqual(slide);
    expect(dist(slide)).toBeGreaterThan(0.3);
  });
  test('slide locks on beat 6 and magazine on beat 8', () => {
    expect(dist(frameAt(5).parts.slide)).toBeGreaterThan(0.1);
    expect(dist(frameAt(6).parts.slide)).toBeCloseTo(0, 5);
    expect(dist(frameAt(7).parts.magazine)).toBeGreaterThan(0.1);
    expect(dist(frameAt(8).parts.magazine)).toBeCloseTo(0, 5);
  });
});

test('wave, sky and canopy start on their beats', () => {
  expect(frameAt(3.9).wave).toBe(0);
  expect(frameAt(4.5).wave).toBeGreaterThan(0);
  expect(frameAt(5.9).sky).toBe(0);
  expect(frameAt(7).sky).toBeGreaterThan(0.8);
  expect(frameAt(7.9).canopy).toBe(0);
  expect(frameAt(8.5).canopy).toBeGreaterThan(0.8);
});

test('turns to sand and back between beats 11 and 16', () => {
  expect(frameAt(9).dissolve).toBe(0);
  expect(frameAt(13).dissolve).toBeGreaterThan(0.6);
  expect(frameAt(16).dissolve).toBeCloseTo(0, 5);
});
