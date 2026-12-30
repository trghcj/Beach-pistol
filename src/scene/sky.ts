/** Sky, clouds, mountains and trees. They are one wide picture, painted by tools/paint-sky.ts. */
import * as THREE from 'three';
import { NOISE, PANORAMA } from './glsl';

const FULL = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 1., 1.); }`;

const DRAW = /* glsl */ `
uniform sampler2D uPano; uniform float uSqueeze, uBright; uniform vec3 uCorner[4]; varying vec2 vUv;
${NOISE}${PANORAMA}
void main() {
  vec3 v = normalize(mix(mix(uCorner[0], uCorner[1], vUv.x), mix(uCorner[2], uCorner[3], vUv.x), vUv.y));
  float az = atan(v.x, -v.z), el = asin(v.y);
  // detail level from the width alone: the height is a square root, whose slope blows up at the horizon
  vec4 p = textureLod(uPano, panorama(az, el, uSqueeze), max(0., log2(fwidth(az) * uSqueeze / WIDE * float(textureSize(uPano, 0).x))));
  vec2 s = vec2((az * uSqueeze - SUN_AZ) / uSqueeze, el - SUN_EL);
  float r = length(s);
  float open = p.a * 2. - 1.;                      // 1 in the free sky, 0 on land
  vec3 c = p.rgb;
  c += vec3(1., .62, .22) * (.40 + .24 * uBright) * exp(-r * r / .007) * mix(.35, 1., open);
  c += vec3(1., .52, .20) * (.08 + .10 * uBright) * exp(-r * r / .09);
  c = mix(c, vec3(1.7, 1.6, 1.25), open * smoothstep(.0185, .0160, r));
  c = finish(c, uBright);
  gl_FragColor = vec4(c + (hash(gl_FragCoord.xy) - .5) / 255., 1.);
}
`;

export async function createSky(small: boolean) {
  const image = await new THREE.ImageBitmapLoader()
    .setOptions({ imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none', ...(small ? { resizeWidth: 2048, resizeHeight: 768, resizeQuality: 'high' } : {}) })
    .loadAsync('./panorama.webp');
  const picture = new THREE.Texture(image);
  Object.assign(picture, { flipY: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 4, needsUpdate: true });
  const corners = [0, 1, 2, 3].map(() => new THREE.Vector3());
  const uniforms = { uPano: { value: picture }, uSqueeze: { value: 1 }, uBright: { value: 0 }, uCorner: { value: corners } };
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ vertexShader: FULL, fragmentShader: DRAW, uniforms, depthTest: false, depthWrite: false }));
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  return {
    mesh, texture: picture as THREE.Texture,
    /** from the camera to the corners of the picture */
    corners,
    update(camera: THREE.PerspectiveCamera, squeeze: number, bright: number) {
      corners.forEach((c, i) => c.set(i % 2 ? 1 : -1, i < 2 ? -1 : 1, 0.5).unproject(camera).sub(camera.position));
      uniforms.uSqueeze.value = squeeze;
      uniforms.uBright.value = bright;
    },
    dispose() { picture.dispose(); mesh.geometry.dispose(); mesh.material.dispose(); },
  };
}
