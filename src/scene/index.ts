/** Draws one Frame of the loop. */
import * as THREE from 'three';
import type { Frame } from '../timeline';
import { SETTINGS, type Quality } from '../quality';
import { createGrains } from './grains';
import { createPistol } from './pistol';
import { createShore } from './shore';
import { createSky } from './sky';

const FOV = 38, TARGET_Y = 2.12;
/** half the width that must stay in view on a narrow screen */
const HALF_WIDTH = 1.95;

/** A small sky for the metal to mirror: blue above, sunset at the right, sand below. */
function mirrorSky(renderer: THREE.WebGLRenderer): THREE.Texture {
  const ball = new THREE.Mesh(new THREE.SphereGeometry(50, 48, 32), new THREE.ShaderMaterial({
    side: THREE.BackSide,
    vertexShader: 'varying vec3 v; void main() { v = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: /* glsl */ `varying vec3 v; void main() {
      vec3 d = normalize(v);
      vec3 c = mix(vec3(1.05, .62, .36), vec3(.20, .38, .72), smoothstep(0., .55, d.y));
      c = mix(c, vec3(.34, .19, .11), smoothstep(.03, -.12, d.y));
      c += vec3(16., 8.2, 2.8) * smoothstep(.90, .995, dot(d, normalize(vec3(.62, .16, -.60))));
      c += vec3(4.2, 4.5, 5.0) * smoothstep(.72, .95, dot(d, normalize(vec3(-.45, .75, .55))));
      gl_FragColor = vec4(c, 1.); }`,
  }));
  const maker = new THREE.PMREMGenerator(renderer);
  const texture = maker.fromScene(new THREE.Scene().add(ball), 0.02).texture;
  maker.dispose();
  ball.geometry.dispose();
  ball.material.dispose();
  return texture;
}

function glow(color: string, size: number): THREE.Sprite {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!, r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, color);
  r.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 128, 128);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  s.scale.setScalar(size);
  return s;
}

/** The white canopy at the back of the beach. */
function createCanopy() {
  const group = new THREE.Group(), cloth = new THREE.MeshStandardMaterial({ color: 0xf4efe8, roughness: 0.9, side: THREE.DoubleSide, emissive: 0xffa040, emissiveIntensity: 0 });
  const pole = new THREE.MeshStandardMaterial({ color: 0xcfcac2, roughness: 0.6 });
  const roof = new THREE.Mesh(new THREE.ConeGeometry(2.6, 1.05, 4, 1, true).rotateY(Math.PI / 4), cloth);
  roof.position.y = 2.75;
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.6, 0.3, 4, 1, true).rotateY(Math.PI / 4), cloth);
  brim.position.y = 2.1;
  group.add(roof, brim);
  for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.2, 8), pole);
    p.position.set(x * 1.75, 1.1, z * 1.75);
    group.add(p);
  }
  const light = glow('rgba(255,176,72,0.95)', 9);
  light.position.y = 1.5;
  group.add(light);
  return { group, update(on: number) { cloth.emissiveIntensity = 0.75 * on; light.material.opacity = on; light.visible = on > 0; } };
}

export async function createScene(canvas: HTMLCanvasElement, quality: Quality) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(FOV, 1, 0.5, 90000);
  scene.environment = mirrorSky(renderer);
  const sky = await createSky(quality === 'low'), shore = createShore(renderer, sky.texture);
  const pistol = createPistol(), grains = createGrains(pistol.pieces, pistol.group.matrixWorld), canopy = createCanopy();
  const sun = new THREE.DirectionalLight(0xffb469, 3.4), fill = new THREE.DirectionalLight(0xc4d6ff, 2.0);
  sun.position.set(6, 2.4, -4.6);
  fill.position.set(-4, 5, 7);
  // a little heap where the muzzle goes in
  const heap = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x8a5c3c, roughness: 1, envMapIntensity: 0.7 }));
  const bumpy = heap.geometry.getAttribute('position');
  for (let i = 0; i < bumpy.count; i++) {
    const x = bumpy.getX(i), z = bumpy.getZ(i), k = 1 + 0.10 * Math.sin(x * 9 + z * 4) * Math.cos(z * 11);
    bumpy.setXYZ(i, x * k, Math.max(0, bumpy.getY(i) * k) ** 1.7, z * k);
  }
  heap.geometry.computeVertexNormals();
  heap.position.set(-1.4, 0, 0);
  scene.add(sky.mesh, shore.mesh, pistol.group, canopy.group, heap, sun, fill, ...grains.objects);

  let now = quality, width = 1, height = 1, squeeze = 1;
  function fit() {
    const s = SETTINGS[now], device = window.devicePixelRatio || 1;
    renderer.setPixelRatio(now === 'high' ? Math.min(device, s.pixelRatio) : Math.min(device, 1.5) * s.pixelRatio);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
  }
  function setQuality(q: Quality) {
    now = q;
    grains.setCount(SETTINGS[q].grains);
    shore.uniforms.uSoft.value = SETTINGS[q].reflections ? 1 : 0;
    fit();
  }
  setQuality(quality);

  return {
    /** `turn` is the place in the loop as an angle, 0 to 2 pi, so moving water has no seam either. */
    draw(f: Frame, turn: number) {
      const { azimuth, elevation, distance } = f.camera;
      const tan = Math.max(Math.tan((FOV * Math.PI) / 360), HALF_WIDTH / (distance * camera.aspect));
      camera.fov = (Math.atan(tan) * 360) / Math.PI;
      // on a narrow screen the background is pressed together, so mountains and sun both stay in view
      squeeze = Math.min(2.1, Math.max(1, 0.5 / (tan * camera.aspect)));
      camera.position.set(Math.sin(azimuth) * Math.cos(elevation) * distance, TARGET_Y + Math.sin(elevation) * distance, Math.cos(azimuth) * Math.cos(elevation) * distance);
      camera.lookAt(0, TARGET_Y, 0);
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();

      pistol.update(f);
      grains.update(f, turn, renderer.domElement.height / 2 / tan);
      canopy.group.position.set(-25 / squeeze, 0, -56);
      canopy.update(f.canopy);
      sky.update(camera, squeeze, f.sky);
      const [x, y] = f.pistol.position, stuck = Math.max(0, 1 - (y - 0.74) / 0.8);
      heap.visible = stuck > 0;
      heap.scale.set(0.52, 0.20 * stuck, 0.42);
      const u = shore.uniforms;
      u.uSqueeze.value = squeeze; u.uBright.value = f.sky; u.uWave.value = f.wave; u.uCanopy.value = f.canopy; u.uTurn.value = turn;
      u.uTent.value.copy(canopy.group.position);
      u.uShadow.value.set(x - 0.35 - 0.12 * y, 0.35 + 0.1 * y, 1.25 + 0.25 * y, (0.95 / (0.75 + 0.35 * y)) * (1 - 0.75 * f.dissolve));
      renderer.render(scene, camera);
    },
    /** Moves the picture up by this many CSS pixels, to keep clear of the music bar. */
    lift(pixels: number) { camera.setViewOffset(width, height, 0, pixels, width, height); },
    resize(w: number, h: number) { width = Math.max(1, w); height = Math.max(1, h); fit(); },
    setQuality,
    dispose() { sky.dispose(); shore.dispose(); pistol.dispose(); grains.dispose(); renderer.dispose(); },
  };
}
