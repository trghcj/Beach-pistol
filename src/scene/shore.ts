/** Sand, waterline and sea: one large plane that decides per pixel what it is. */
import * as THREE from 'three';
import { NOISE, PANORAMA } from './glsl';

const FULL = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`;

/** A repeating tile of trampled sand: slope in xy, height in z. */
const TILE = /* glsl */ `
varying vec2 vUv;
${NOISE}
float wrapNoise(vec2 p, float n) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(mod(i, n)), hash(mod(i + vec2(1, 0), n)), f.x), mix(hash(mod(i + vec2(0, 1), n)), hash(mod(i + 1., n)), f.x), f.y);
}
float height(vec2 u) {
  float h = .5 * wrapNoise(u * 6., 6.) + .22 * wrapNoise(u * 17., 17.) + .05 * wrapNoise(u * 60., 60.) + .025 * wrapNoise(u * 190., 190.);
  vec2 g = u * 15., c = floor(g);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 id = mod(c + vec2(x, y), 15.);
    vec2 at = c + vec2(x, y) + .5 + .75 * (vec2(hash(id), hash(id + 31.)) - .5);
    float a = 6.283 * hash(id + 57.), s = .75 + .5 * hash(id + 83.);
    vec2 d = mat2(cos(a), -sin(a), sin(a), cos(a)) * (g - at + .16 * (vec2(wrapNoise(u * 45., 45.), wrapNoise(u * 45. + 9., 45.)) - .5)) / s;
    float r = length(d * vec2(1.9, 3.2));
    h += .16 * smoothstep(.75, 1.15, r) * smoothstep(1.9, 1.15, r) - .62 * smoothstep(1.1, .25, r) * step(.16, hash(id + 11.));
  }
  return h;
}
void main() {
  float e = 1. / 1024., h = height(vUv);
  gl_FragColor = vec4((h - height(vUv + vec2(e, 0))) * 7. + .5, (h - height(vUv + vec2(0, e))) * 7. + .5, h * .5 + .4, 1.);
}
`;

const VERT = /* glsl */ `void main() { gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }`;

const FRAG = /* glsl */ `
uniform sampler2D uPano, uSand;
uniform float uSqueeze, uBright, uWave, uCanopy, uTurn, uSoft;
uniform vec4 uShadow;          // x, z, half length, strength
uniform vec3 uTent, uCorner[4];
uniform vec2 uSize;
${NOISE}${PANORAMA}
vec3 mirror(float az, float el, float lod) {
  vec3 c = textureLod(uPano, panorama(az, el, uSqueeze), lod).rgb;
  if (uSoft > .5) {            // smear upward, like a long exposure
    c += textureLod(uPano, panorama(az, el * 1.5 + .012, uSqueeze), lod).rgb;
    c += textureLod(uPano, panorama(az, el * 2.1 + .03, uSqueeze), lod + .5).rgb;
    c /= 3.;
  }
  return c;
}
void main() {
  // Follow the view down to the ground. Positions handed over from the corners of so large a plane are
  // centimetres off, differently in every frame, which makes the whole beach swim.
  vec2 at = gl_FragCoord.xy / uSize;
  vec3 v = mix(mix(uCorner[0], uCorner[1], at.x), mix(uCorner[2], uCorner[3], at.x), at.y);
  v *= cameraPosition.y / max(-v.y, 1e-5);
  vec3 ground = vec3(cameraPosition.x + v.x, 0., cameraPosition.z + v.z); float far = length(v.xz); v = normalize(v);
  float az = atan(v.x, -v.z), el = asin(-v.y);
  float z = ground.z;
  // distance to the waterline: negative on the sand. Its small bends fade out far away, where they would look like teeth
  float line = 1.25 + .34 * z / uSqueeze + .55 * sin(z * .11 + .6) * smoothstep(60., 0., -z) + .10 * sin(z * .9 + 1.) * exp(-far * .07) + .05 * sin(uTurn * 2. + z * .3);
  float d = ground.x - line, thin = 1. + far * .035;

  // sea
  float swell = fbm(vec2(ground.x * .10 + .3 * sin(uTurn), z * .55 + .35 * cos(uTurn)) , 3) - .45;
  float tilt = swell * .045 * smoothstep(0., .25, el);
  vec3 seen = mirror(az, max(0., el * .85 + tilt) + .004, 3.2);
  float facing = pow(1. - clamp(el * 1.35, 0., 1.), 3.);
  vec3 deep = mix(vec3(.30, .55, .63), vec3(.55, .67, .72), smoothstep(6., .3, d));
  vec3 sea = mix(deep, seen, .42 + .52 * facing);
  float off = (az * uSqueeze - SUN_AZ) / uSqueeze;
  float path = exp(-pow(off / (.013 + .075 * el), 2.)) + .30 * exp(-pow(off / (.06 + .22 * el), 2.));
  sea += vec3(1., .60, .20) * path * (.58 + .5 * uBright) * (.72 + 1.1 * swell) * smoothstep(.62, .02, el);
  sea *= 1. + .55 * swell * smoothstep(.02, .2, el);

  // sand
  vec2 q = ground.xz;
  vec3 s1 = texture2D(uSand, q / 6.4).xyz, s2 = texture2D(uSand, mat2(.8, .6, -.6, .8) * q / 10.7 + .37).xyz;
  float fade = exp(-far / 34.), damp = smoothstep(-1.5 * thin, -.25, d);
  vec2 slope = ((s1.xy - .5) * .72 + (s2.xy - .5) * .46) * 2. * fade * (1. - .93 * damp);
  vec3 n = normalize(vec3(slope.x, .62, slope.y));
  float sun = clamp(dot(n, normalize(vec3(.72, .42, -.55))), 0., 1.);
  float hollow = mix(.72, clamp(.35 + .9 * mix(s1.z, s2.z, .4), 0., 1.1), fade * (1. - damp));
  vec3 grain = mix(vec3(.80, .60, .44), vec3(.91, .735, .565), fbm(q * .35, 3) * .8 + .25 * (hash(floor(q * 90.)) - .5) * fade);
  vec3 sand = grain * (vec3(.47, .45, .51) + vec3(.72, .61, .49) * sun * 1.12) * (.66 + .46 * hollow);
  sand = mix(sand, vec3(.93, .74, .60), .30 * (1. - exp(-far / 90.)));
  vec3 wet = mix(sand * vec3(.76, .71, .72), mirror(az, el * .9 + .01, 4.), .30 + .30 * facing);
  sand = mix(sand, wet, damp * .9);
  float tent = exp(-dot(ground - uTent, ground - uTent) / 26.);
  sand += vec3(1., .62, .22) * tent * uCanopy * .55;
  vec2 sh = (ground.xz - uShadow.xy) / vec2(uShadow.z, uShadow.z * .42);
  float shade = uShadow.w * exp(-dot(sh, sh) * 1.5);
  sand *= 1. - shade * vec3(.62, .60, .50);
  sea *= 1. - .45 * shade;

  // milky foam at the edge
  float lace = fbm(vec2(d * .9, z * .45) + vec2(0., .5 * sin(uTurn)), 4);
  vec3 c = mix(sand, sea, smoothstep(-.10 * thin, .22 * thin, d));
  float foam = exp(-pow((d - .16) / (.20 * thin), 2.)) * (.62 + .6 * lace)
    + .42 * exp(-pow((d - 1.25 - .5 * lace) / (.55 * thin), 2.)) + .22 * exp(-pow((d - 3.2 - lace) / (.8 * thin), 2.));
  c = mix(c, vec3(.985, .925, .885), clamp(foam, 0., .92) * smoothstep(-.35 * thin, .05, d) * exp(-far / 260.));

  // the gold wave runs from the front of the beach to the mountains
  if (uWave > 0.) {
    float s = log(max(1., 8. - z)) / log(170.), head = .30 + uWave * 1.0, tail = head - s;
    float run = smoothstep(-.03, .02, tail) * exp(-max(tail, 0.) * 2.6) * smoothstep(1., .72, uWave);
    c += vec3(1., .66, .20) * run * (1.05 * exp(-pow((d - .2) / (.24 * thin), 2.)) + .42 * exp(-pow((d - .2) / (1.15 * thin), 2.)));
  }
  vec3 air = textureLod(uPano, panorama(az, .002, uSqueeze), 1.).rgb;
  c = mix(c, air, .55 * smoothstep(250., 3500., far) * smoothstep(-.35, -.30, az * uSqueeze));
  c = finish(c, uBright);
  gl_FragColor = vec4(c + (hash(gl_FragCoord.xy) - .5) / 255., 1.);
}
`;

function sandTile(renderer: THREE.WebGLRenderer): THREE.WebGLRenderTarget {
  const target = new THREE.WebGLRenderTarget(1024, 1024, {
    generateMipmaps: true, depthBuffer: false, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping,
    minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: 8,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ vertexShader: FULL, fragmentShader: TILE, depthTest: false }));
  quad.frustumCulled = false;
  renderer.setRenderTarget(target);
  renderer.render(new THREE.Scene().add(quad), new THREE.Camera());
  renderer.setRenderTarget(null);
  quad.geometry.dispose();
  quad.material.dispose();
  return target;
}

export function createShore(renderer: THREE.WebGLRenderer, panorama: THREE.Texture, corners: THREE.Vector3[]) {
  const tile = sandTile(renderer);
  const uniforms = {
    uPano: { value: panorama }, uSand: { value: tile.texture }, uSqueeze: { value: 1 }, uBright: { value: 0 }, uWave: { value: 0 },
    uCanopy: { value: 0 }, uTurn: { value: 0 }, uSoft: { value: 1 }, uShadow: { value: new THREE.Vector4() }, uTent: { value: new THREE.Vector3() },
    uCorner: { value: corners }, uSize: { value: new THREE.Vector2() },
  };
  const plane = new THREE.PlaneGeometry(120000, 60100).rotateX(-Math.PI / 2).translate(0, 0, -30000);
  const mesh = new THREE.Mesh(plane, new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms }));
  mesh.frustumCulled = false;
  return { mesh, uniforms, dispose() { tile.dispose(); plane.dispose(); mesh.material.dispose(); } };
}
