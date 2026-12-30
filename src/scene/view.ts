/** Places the camera for one frame of the loop. */
import type { PerspectiveCamera } from 'three';
import type { Frame } from '../timeline';

const FOV = 38, TARGET_Y = 2.12;
/** half the width that must stay in view on a narrow screen */
const HALF_WIDTH = 1.95;
/** where the camera rests. The angle of view is set for here and then kept, or the background would stretch as it moves in */
const REST = 8.4;

export interface View {
  /** how far the background is pressed together, so mountains and sun both stay in view on a narrow screen */
  squeeze: number;
  /** tangent of half the vertical angle of view */
  tan: number;
}

export function aim(camera: PerspectiveCamera, at: Frame['camera'], aspect: number): View {
  const { azimuth, elevation, distance } = at;
  const tan = Math.max(Math.tan((FOV * Math.PI) / 360), HALF_WIDTH / (REST * aspect));
  camera.fov = (Math.atan(tan) * 360) / Math.PI;
  camera.aspect = aspect;
  camera.position.set(Math.sin(azimuth) * Math.cos(elevation) * distance, TARGET_Y + Math.sin(elevation) * distance, Math.cos(azimuth) * Math.cos(elevation) * distance);
  camera.lookAt(0, TARGET_Y, 0);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  return { tan, squeeze: Math.min(2.1, Math.max(1, 0.5 / (tan * aspect))) };
}
