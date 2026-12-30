import './style.css';
import { analyseAudio, Player } from './player';
import { nextQuality, type Quality } from './quality';
import { createScene } from './scene';
import { frameAt, LOOP_BEATS } from './timeline';
import { createUi } from './ui';

const get = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

// ?beat=8 holds the loop there, for pictures and checks
const asked = new URLSearchParams(location.search).get('beat');
const frozen = asked === null || !Number.isFinite(Number(asked)) ? null : Number(asked);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

const player = new Player(get<HTMLAudioElement>('audio'), analyseAudio, calm ? { moving: false, beat: 8 } : {});
let quality: Quality = 'medium', automatic = true;
let scene: Awaited<ReturnType<typeof createScene>> | null = null;
let speed = { since: 0, frames: 0 };
const ui = createUi(document.body, player, (q) => {
  automatic = q === 'auto';
  quality = q === 'auto' ? 'medium' : q;
  scene?.setQuality(quality);
  speed = { since: 0, frames: 0 };
});

scene = await createScene(get<HTMLCanvasElement>('scene'), quality).catch((e: unknown) => {
  console.info('The 3D scene could not start:', e);
  get('scene').hidden = true;
  get<HTMLImageElement>('still').src = './still.jpg';
  get('still').hidden = get('unsupported').hidden = false;
  return null;
});
scene?.setQuality(quality);              // it may have been changed while loading
const resize = () => scene?.resize(window.innerWidth, window.innerHeight);
window.addEventListener('resize', resize);
resize();

/** Steps the quality down when the picture stays slow. Gaps from a hidden tab do not count. */
function watchSpeed(now: number, gap: number) {
  if (!automatic || !scene || gap > 0.5 || speed.since === 0) {
    speed = { since: now, frames: 0 };
    return;
  }
  speed.frames++;
  const seconds = now - speed.since;
  if (seconds < 3) return;
  const next = nextQuality(quality, speed.frames / seconds);
  if (next !== quality) scene.setQuality((quality = next));
  speed = { since: now, frames: 0 };
}

let last = 0, lift = -1;
function step(ms: number) {
  const now = ms / 1000, gap = now - last;
  last = now;
  const position = frozen ?? player.position(now);
  const beat = ((position % LOOP_BEATS) + LOOP_BEATS) % LOOP_BEATS;
  ui.beat(position);
  if (scene) {
    // make room for the bar, and drift back to the middle when it fades
    const room = ui.covered() * (window.innerHeight > window.innerWidth ? 0.5 : 0.2);
    lift = lift < 0 || calm ? room : lift + (room - lift) * (1 - Math.exp(-Math.min(gap, 0.1) * 4));
    scene.lift(lift);
    scene.draw(frameAt(beat), (beat / LOOP_BEATS) * Math.PI * 2);
    watchSpeed(now, gap);
  }
  document.documentElement.dataset.ready = '1';
  requestAnimationFrame(step);
}
requestAnimationFrame(step);
