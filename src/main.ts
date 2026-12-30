import './style.css';
import { createScene } from './scene';
import { frameAt, LOOP_BEATS } from './timeline';

const canvas = document.querySelector<HTMLCanvasElement>('#scene')!;
const asked = new URLSearchParams(location.search).get('beat');
const frozen = asked === null || Number.isNaN(Number(asked)) ? null : Number(asked);
const scene = await createScene(canvas, 'medium');

const resize = () => scene.resize(window.innerWidth, window.innerHeight);
window.addEventListener('resize', resize);
resize();

function step(ms: number) {
  const beat = frozen ?? (((ms / 1000) * 66) / 60) % LOOP_BEATS;
  scene.draw(frameAt(beat), (beat / LOOP_BEATS) * Math.PI * 2);
  document.documentElement.dataset.ready = '1';
  requestAnimationFrame(step);
}
requestAnimationFrame(step);
