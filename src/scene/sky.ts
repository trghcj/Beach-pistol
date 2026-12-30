/** Sky, clouds, mountains and trees. They are one wide picture, painted by tools/paint-sky.ts. */
import * as THREE from 'three';
import { NOISE, PANORAMA } from './glsl';

const FULL = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 1., 1.); }`;

const DRAW = /* glsl */ `
uniform sampler2D uPano; uniform float uSqueeze, uBright, uTime, uPulse; uniform vec2 uBeat; uniform vec3 uCorner[4]; varying vec2 vUv;
${NOISE}${PANORAMA}
void main() {
  vec3 v = normalize(mix(mix(uCorner[0], uCorner[1], vUv.x), mix(uCorner[2], uCorner[3], vUv.x), vUv.y));
  float az = atan(v.x, -v.z), el = asin(v.y);
  // detail level from the width alone: the height is a square root, whose slope blows up at the horizon
  float lod = max(0., log2(fwidth(az) * uSqueeze / WIDE * float(textureSize(uPano, 0).x)));
  // the row of trees at the left sways, most at the top
  float sway = .0011 * smoothstep(-.30, -.40, az * uSqueeze) * smoothstep(0., .05, el) * smoothstep(.10, .06, el) * (sin(uTime * 1.1 + az * 40.) + .5 * sin(uTime * 2.3 + az * 95.));
  vec4 p = textureLod(uPano, panorama(az + sway, el, uSqueeze), lod);
  vec2 s = vec2((az * uSqueeze - SUN_AZ) / uSqueeze, el - SUN_EL);
  float r = length(s);
  float open = smoothstep(.93, 1., p.a);           // 1 in the free sky, 0 on land
  vec3 c = p.rgb;
  if (open > 0.) {                                 // clouds drift, but never across a ridge
    vec2 from = panorama(az + .035 * sin(uTime * .045) + .004 * sin(uTime * .21 + el * 30.), el, uSqueeze);
    // a coarser look at the land keeps clear of its edges, on both sides
    float clear = min(textureLod(uPano, panorama(az, el, uSqueeze), lod + 3.).a, textureLod(uPano, from, lod + 3.).a);
    c = mix(c, textureLod(uPano, from, lod).rgb, smoothstep(.985, 1., clear));
  }
  if (open < 1.) {
    float metres = metresOf(p.a), x = metres * sin(az * uSqueeze), y = metres * tan(max(el, 0.)), land = 1. - open;
    float hill = smoothstep(260., 420., metres);   // not the trees on the beach
    // shadows of clouds wander over the slopes
    float shadow = smoothstep(.36, .60, fbm(vec2(x, metres * 1.4) * .0030 + uTime * vec2(.026, .010), 3));
    c *= mix(1., mix(1.16, .66, shadow), land * hill);
    // mist rolls through the valleys, and thinly around the far peaks
    float puffs = fbm(vec2(x * .0085 - uTime * .035, y * .030 + metres * .004), 4);
    float low = exp(-pow((y - 20.) / 26., 2.)) * smoothstep(420., 900., metres), high = .55 * exp(-pow((y - 105.) / 24., 2.)) * smoothstep(900., 1500., metres);
    vec3 mist = mix(vec3(.70, .77, .86), vec3(1., .82, .64), smoothstep(-.35, .35, az * uSqueeze));
    c = mix(c, mist, .72 * land * (low + high) * smoothstep(.30, .66, puffs));
    // on every beat a band of gold light climbs from the shore to the peaks
    float rise = uBeat.x * 270. + 10., edge = (y + 22. * noise(vec2(x * .02, 4.)) - rise) / (9. + 26. * uBeat.x);
    float glow = uBeat.y * pow(1. - uBeat.x, 1.3) * exp(-edge * edge) * land * hill;
    c += vec3(1., .62, .20) * glow * (.26 + 1.1 * dot(c, vec3(.33)));
    c *= 1. + .10 * uPulse * land * hill;
  }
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
  const uniforms = { uPano: { value: picture }, uSqueeze: { value: 1 }, uBright: { value: 0 }, uTime: { value: 0 }, uPulse: { value: 0 }, uBeat: { value: new THREE.Vector2() }, uCorner: { value: corners } };
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ vertexShader: FULL, fragmentShader: DRAW, uniforms, depthTest: false, depthWrite: false }));
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  return {
    mesh, texture: picture as THREE.Texture,
    /** from the camera to the corners of the picture */
    corners,
    /** `beat` is the part of the current beat that has passed; `seconds` moves the weather, at its own pace. */
    update(camera: THREE.PerspectiveCamera, squeeze: number, bright: number, pulse: number, beat: number, push: number, seconds: number) {
      corners.forEach((c, i) => c.set(i % 2 ? 1 : -1, i < 2 ? -1 : 1, 0.5).unproject(camera).sub(camera.position));
      uniforms.uSqueeze.value = squeeze;
      uniforms.uBright.value = bright;
      uniforms.uPulse.value = pulse;
      uniforms.uBeat.value.set(beat, push);
      uniforms.uTime.value = seconds;
    },
    dispose() { picture.dispose(); mesh.geometry.dispose(); mesh.material.dispose(); },
  };
}
