/** Paints public/panorama.webp: sky, clouds, mountains and trees. Run with `npm run paint`. */
import * as THREE from 'three';
import { NOISE, PANORAMA } from '../src/scene/glsl';

const FULL = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 1., 1.); }`;

const PAINT = /* glsl */ `
varying vec2 vUv;
${NOISE}${PANORAMA}
const vec3 SUN = vec3(.58, .42, -.70);

// peaks: angle (rad), distance, height, radius
const int PEAKS = 15;
vec4 peak(int i) {
  if (i == 0) return vec4(-.200, 1000., 212., 430.);
  if (i == 1) return vec4(-.270, 930., 112., 330.);
  if (i == 2) return vec4(-.015, 1500., 232., 720.);
  if (i == 3) return vec4(-.430, 1300., 250., 620.);
  if (i == 4) return vec4(-.590, 1200., 190., 560.);
  if (i == 5) return vec4(-.120, 560., 47., 230.);
  if (i == 6) return vec4(.155, 1700., 168., 560.);
  if (i == 7) return vec4(.255, 1800., 118., 330.);
  if (i == 8) return vec4(.335, 1900., 62., 190.);
  if (i == 9) return vec4(-.840, 1250., 215., 640.);
  if (i == 10) return vec4(-1.12, 1150., 200., 640.);
  if (i == 11) return vec4(-1.36, 1150., 170., 640.);
  if (i == 12) return vec4(-.330, 600., 40., 260.);
  if (i == 13) return vec4(-.560, 640., 48., 300.);
  return vec4(-.900, 640., 52., 380.);
}
float ridged(vec2 p, int n) {
  float a = .5, s = 0., w = 1.;
  for (int i = 0; i < n; i++) {
    float r = 1. - abs(2. * noise(p) - 1.); r *= r * w; w = clamp(r * 1.6, 0., 1.);
    s += a * r; p = mat2(1.6, 1.2, -1.2, 1.6) * p + 3.1; a *= .5;
  }
  return s;
}
float ground(vec2 p, int n) {
  float h = 0.;
  vec2 warp = (vec2(noise(p * .006), noise(p * .006 + 40.)) - .5) * 90.;
  for (int i = 0; i < PEAKS; i++) {
    vec4 k = peak(i);
    float d = length(p + warp - k.y * vec2(sin(k.x), -cos(k.x))) / k.w;
    if (d < 1.) h = max(h, k.z * pow(1. - d, 1.12)) + .12 * min(h, k.z * (1. - d)) * (1. - d);
  }
  float r = ridged(p * .0052, n);
  return h * (.70 + .62 * r) - 3.;
}

vec3 sky(float az, float el) {
  float s = exp(-pow((az - SUN_AZ) / .62, 2.));
  vec3 low = mix(vec3(.965, .80, .70), vec3(1., .755, .47), s);
  vec3 mid = mix(vec3(.78, .84, .90), vec3(.97, .85, .72), s);
  vec3 c = mix(low, mid, smoothstep(0., .17, el));
  c = mix(c, vec3(.60, .765, .90), smoothstep(.12, .36, el));
  return mix(c, vec3(.36, .56, .80), smoothstep(.30, .95, el));
}
float blob(vec2 p, vec2 c, vec2 r) { p = (p - c) / r; return exp(-dot(p, p)); }
float cloud(vec2 p, int n) {
  float cover = .74 * blob(p, vec2(.36, .335), vec2(.20, .075)) + .66 * blob(p, vec2(-.30, .27), vec2(.24, .055))
    + .42 * blob(p, vec2(.24, .165), vec2(.17, .030)) + .42 * blob(p, vec2(.50, .105), vec2(.18, .020))
    + .34 * blob(p, vec2(.05, .20), vec2(.16, .03)) + .30 * blob(p, vec2(-.52, .40), vec2(.20, .05))
    + .42 * blob(p, vec2(.03, .43), vec2(.12, .030)) + .5 * blob(p, vec2(-.95, .3), vec2(.3, .1)) + .5 * blob(p, vec2(1., .25), vec2(.3, .1))
    + .34 * blob(p, vec2(.36, .062), vec2(.20, .011));
  vec2 q = vec2(p.x * 7.5, p.y * 17.);
  q += (vec2(fbm(q * .8, 3), fbm(q * .8 + 20., 3)) - .45) * 1.5;
  return cover + (fbm(q, n) - .5) * 1.25 - .23;
}

void main() {
  float az = (vUv.x - .5) * WIDE, el = vUv.y * vUv.y * HIGH;
  vec3 c = sky(az, el);

  vec2 p = vec2(az, el);
  float d = cloud(p, 6);
  float a = smoothstep(0., .34, d);
  if (a > 0.) {
    // light comes from the low sun: edges and undersides that face it are warm
    vec2 to = normalize(vec2(SUN_AZ + .1, -.12) - p);
    float lit = clamp((d - cloud(p + to * vec2(.030, .020), 4)) * 1.7 + .30, 0., 1.);
    float near = exp(-pow((az - SUN_AZ) / .55, 2.));
    vec3 shade = mix(vec3(.43, .53, .70), vec3(.56, .50, .66), near);
    vec3 warm = mix(vec3(.93, .80, .80), vec3(1., .70, .47), near);
    vec3 body = mix(shade, warm, smoothstep(.12, .82, lit));
    body = mix(warm * 1.03, body, smoothstep(.0, .45, d));          // thin edges glow
    c = mix(c, body, a * .93);
  }
  float open = 1.;                                                   // 1 where the sky is free, 0 on land

  vec3 dir = vec3(sin(az) * cos(el), sin(el), -cos(az) * cos(el));
  if (el < .30 && az < .45) {
    float t = 260., was = t; bool hit = false;
    for (int i = 0; i < 150; i++) {
      vec3 q = vec3(0, 2, 0) + dir * t;
      float gap = q.y - ground(q.xz, 3);
      if (gap < .0) { hit = true; break; }
      was = t; t += clamp(gap * .55, 3., 60.);
      if (t > 2300.) break;
    }
    if (hit) {
      for (int i = 0; i < 6; i++) { float m = .5 * (was + t); vec3 q = vec3(0, 2, 0) + dir * m; if (q.y < ground(q.xz, 3)) t = m; else was = m; }
      vec3 q = vec3(0, 2, 0) + dir * t;
      float e = 1.6 + t * .0014, h = ground(q.xz, 6);
      vec3 n = normalize(vec3(h - ground(q.xz + vec2(e, 0), 6), e, h - ground(q.xz + vec2(0, e), 6)));
      float tuft = fbm(q.xz * .16, 4), sun = clamp(dot(n, normalize(SUN)), 0., 1.);
      float hollow = smoothstep(.05, .55, ridged(q.xz * .0052, 4));
      vec3 leaf = mix(vec3(.09, .22, .14), vec3(.27, .44, .17), smoothstep(.25, .75, tuft));
      vec3 rock = mix(vec3(.24, .22, .29), vec3(.45, .38, .40), tuft);
      vec3 land = mix(rock, leaf, smoothstep(.40, .60, n.y + (tuft - .5) * .35));
      vec3 light = vec3(.50, .60, .72) * (.42 + .62 * hollow) + vec3(1.36, 1.0, .58) * pow(sun, 1.2) * 1.55;
      vec3 k = land * light * (.72 + .56 * tuft);
      vec3 haze = mix(vec3(.50, .60, .73), vec3(.90, .69, .58), smoothstep(-.25, .36, az));
      k = mix(k, haze, clamp(1. - exp(-pow(t / 1750., 1.55)), 0., 1.));
      k = mix(k, haze, .34 * exp(-q.y / 26.));
      c = k; open = 0.;
    }
  }
  // the row of trees behind the beach, tall on the left, ending where the water starts
  float reach = clamp((-.335 - az) / .55, 0., 1.);
  if (az < -.325) {
    float x = az * 260.;
    float crown = 0.;
    for (int i = -2; i <= 2; i++) {
      float id = floor(x * .5) + float(i), r = hash(vec2(id, 3.));
      float cx = (id + .5 + (r - .5) * .7) * 2., wide = .9 + .9 * r;
      crown = max(crown, (.75 + .5 * hash(vec2(id, 9.))) * sqrt(max(0., 1. - pow((x - cx) / wide, 2.))));
    }
    float tall = (.0075 + .060 * pow(reach, .8)) * (.45 + .6 * crown) + (fbm(vec2(x * 2.4, el * 900.), 3) - .45) * .008;
    if (el < tall) {
      float f = fbm(vec2(x * 1.6, el * 420.), 4), top = el / tall;
      c = mix(vec3(.05, .11, .08), vec3(.24, .33, .13), smoothstep(.25, .8, f * .8 + top * .35)) * (.75 + .5 * top);
      open = 0.;
    }
  }
  gl_FragColor = vec4(c, .5 + .5 * open);       // half, not zero: a browser drops the color of fully clear pixels
}
`;

const WIDTH = 4096, HEIGHT = 1536, STEP = 256;       // small tiles, so no single draw takes the driver too long
const renderer = new THREE.WebGLRenderer(), target = new THREE.WebGLRenderTarget(WIDTH, HEIGHT, { depthBuffer: false });
const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ vertexShader: FULL, fragmentShader: PAINT, depthTest: false }));
quad.frustumCulled = false;
const scene = new THREE.Scene().add(quad), camera = new THREE.Camera(), pixels = new Uint8Array(WIDTH * HEIGHT * 4);
target.scissorTest = true;
for (let y = 0; y < HEIGHT; y += STEP) for (let x = 0; x < WIDTH; x += STEP) {
  target.scissor.set(x, y, STEP, STEP);
  renderer.setRenderTarget(target);
  renderer.render(scene, camera);
}
renderer.readRenderTargetPixels(target, 0, 0, WIDTH, HEIGHT, pixels);
const canvas = document.createElement('canvas'), image = new ImageData(WIDTH, HEIGHT);
canvas.width = WIDTH;
canvas.height = HEIGHT;
for (let y = 0; y < HEIGHT; y++) image.data.set(pixels.subarray((HEIGHT - 1 - y) * WIDTH * 4, (HEIGHT - y) * WIDTH * 4), y * WIDTH * 4);
canvas.getContext('2d')!.putImageData(image, 0, 0);
(window as unknown as { picture: string }).picture = canvas.toDataURL('image/webp', 0.94);
