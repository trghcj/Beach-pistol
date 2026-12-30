/** The loop: 18 beats, described as pure functions of the position in it. */
export const LOOP_BEATS = 18;

export type Vec3 = [number, number, number];
export type PartName = 'slide' | 'barrel' | 'spring' | 'frame' | 'magazine';

export interface Frame {
  /** center of the pistol; the sand is at y = 0. Rotation in radians. */
  pistol: { position: Vec3; rotation: Vec3 };
  /** offset of each part from its assembled place */
  parts: Record<PartName, Vec3>;
  /** 0 solid, 1 all sand */
  dissolve: number;
  /** progress of the impact sand, unseen at 0 and at 1 */
  splash: number;
  /** progress of the gold wave along the shore, unseen at 0 and at 1 */
  wave: number;
  sky: number;
  canopy: number;
  camera: { azimuth: number; elevation: number; distance: number };
}

const IMPACT = 0.4;
const DROP = 17.2;
const REST_Y = 0.74, HOVER_Y = 2.35, HANG_Y = 3.3;
const TILT = 1.02;                                   // muzzle down

const clamp = (x: number) => Math.min(1, Math.max(0, x));
const ease = (a: number, b: number, x: number) => {
  const k = clamp((x - a) / (b - a));
  return k * k * (3 - 2 * k);
};
/** starts slowly and arrives hard, for the snaps */
const snap = (a: number, b: number, x: number) => clamp((x - a) / (b - a)) ** 2.5;
/** exact at both ends, unlike a + (b - a) * k */
const mix = (a: number, b: number, k: number) => a * (1 - k) + b * k;
const mix3 = (a: Vec3, b: Vec3, k: number): Vec3 => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];

const HOME: Vec3 = [0, 0, 0];
const APART: Record<'slide' | 'barrel' | 'spring' | 'magazine', Vec3> = {
  slide: [0, 1.16, 0], barrel: [0.1, 0.70, 0.25], spring: [0.05, 0.36, 0.25], magazine: [0.32, -1.25, 0],
};

export function frameAt(beat: number): Frame {
  const b = ((beat % LOOP_BEATS) + LOOP_BEATS) % LOOP_BEATS;
  const turn = (2 * Math.PI * b) / LOOP_BEATS;

  // up from the sand, hovering, then hanging and falling again across the seam
  const lift = ease(0.9, 2.7, b), hang = ease(12.4, 14.6, b);
  const fall = clamp(((b < 9 ? b + LOOP_BEATS : b) - DROP) / (LOOP_BEATS + IMPACT - DROP)) ** 2;
  const early = mix(REST_Y, HOVER_Y, lift);
  const late = mix(HOVER_Y, HANG_Y, hang);
  const y = b < IMPACT ? mix(HANG_Y, REST_Y, fall) : b < 9 ? early : mix(late, REST_Y, fall);
  const tilt = b < 9 ? mix(TILT, 0, lift) : mix(0, TILT, hang);
  const glide = ease(8.8, 10.4, b) * (1 - ease(11, 13.4, b));

  const open = ease(1.3, 2.8, b);
  const join = snap(3.4, 4, b), lock = snap(5.3, 6, b), click = snap(7.2, 8, b);
  const slide = mix3(HOME, APART.slide, open * (1 - lock));
  const riding = (from: Vec3): Vec3 => (b < 4 ? mix3(mix3(HOME, from, open), slide, join) : [...slide]);

  return {
    pistol: { position: [0, y + 0.05 * Math.sin(turn * 4) * lift * (1 - hang), 0], rotation: [0, 0.16 * Math.sin(turn * 2) * lift * (1 - hang), tilt] },
    parts: {
      slide, barrel: riding(APART.barrel), spring: riding(APART.spring),
      frame: [...HOME], magazine: mix3(HOME, APART.magazine, open * (1 - click)),
    },
    dissolve: ease(11, 13.2, b) * (1 - ease(13.6, 16, b)),
    splash: b > IMPACT && b < 3 ? (b - IMPACT) / (3 - IMPACT) : 0,
    wave: b > 4 && b < 7 ? (b - 4) / 3 : 0,
    sky: ease(6, 7.2, b) * (1 - ease(11, 14, b)),
    canopy: ease(8, 8.6, b) * (1 - ease(11.5, 14.5, b)),
    camera: {
      azimuth: 0.1 * Math.sin(turn) - 0.3 * glide,
      elevation: -0.045 - 0.04 * glide,
      distance: 8.4 - 1.3 * glide,
    },
  };
}
