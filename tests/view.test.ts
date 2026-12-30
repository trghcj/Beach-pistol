import { PerspectiveCamera } from 'three';
import { expect, test } from 'vitest';
import { aim } from '../src/scene/view';
import { frameAt, LOOP_BEATS } from '../src/timeline';

test.each([['wide', 16 / 9], ['square', 1], ['tablet', 0.75], ['phone', 390 / 844]])('on a %s screen the background keeps its shape while the camera moves', (_, aspect) => {
  const camera = new PerspectiveCamera(), start = aim(camera, frameAt(0).camera, aspect);
  for (let b = 0; b < LOOP_BEATS; b += 0.25) expect(aim(camera, frameAt(b).camera, aspect)).toEqual(start);
});
