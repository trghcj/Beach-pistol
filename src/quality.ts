export type Quality = 'low' | 'medium' | 'high';

export const SETTINGS: Record<Quality, { pixelRatio: number; grains: number; reflections: boolean }> = {
  low: { pixelRatio: 0.75, grains: 20_000, reflections: false },
  medium: { pixelRatio: 1, grains: 80_000, reflections: true },
  high: { pixelRatio: 2, grains: 250_000, reflections: true },
};

/** One step down when the scene is slow. Never up by itself, so it cannot flicker between two levels. */
export function nextQuality(now: Quality, averageFps: number): Quality {
  if (averageFps >= 28) return now;
  return now === 'high' ? 'medium' : 'low';
}
