/** The music bar: connects the page's controls to the player. */
import { checkLink } from './link';
import type { Player } from './player';
import type { Quality } from './quality';
import { LOOP_BEATS } from './timeline';

const HELP = 'Use a link straight to an audio file, or choose one from your device.';
const INVALID = "That doesn't look like a link. Paste the full address, starting with https://";
const INSECURE = 'This site can only play https links. Try the same link with https:// or choose a file.';
const LOAD_ERROR = "That link didn't play. It may not be an audio file, or the site may not allow it.";
const FILE_ERROR = "That file didn't play. Your browser may not support its format.";
const TEMPO = {
  none: HELP,
  finding: 'Listening for the beat…',
  found: 'Found the beat. The scene moves with it.',
  tapped: 'Following your taps. Keep tapping to adjust.',
  blocked: "Playing. This site doesn't let us find the beat, so tap along with Tap tempo.",
  unclear: "We couldn't find a steady beat. Tap along with Tap tempo.",
};
/** beats on which something snaps together */
const SNAPS = [4, 6, 8];
const REST_AFTER = 4000;

export interface Ui {
  /** shows where the loop is */
  beat(position: number): void;
  /** height in CSS pixels that the bar covers at the bottom; 0 while it is faded */
  covered(): number;
}

export function createUi(root: HTMLElement, player: Player, onQuality: (q: Quality | 'auto') => void): Ui {
  const get = <T extends HTMLElement>(id: string) => root.querySelector<T>(`#${id}`)!;
  const bar = get('music'), play = get<HTMLButtonElement>('play'), more = get<HTMLButtonElement>('more');
  const link = get<HTMLInputElement>('link'), file = get<HTMLInputElement>('file'), tap = get<HTMLButtonElement>('tap');
  const start = get<HTMLInputElement>('start'), volume = get<HTMLInputElement>('volume'), message = get('message'), strip = get('beats');
  let linkProblem = '', fromFile = false;

  const bars = Array.from({ length: LOOP_BEATS }, (_, i) => {
    const e = document.createElement('i');
    if (SNAPS.includes(i)) e.className = 'snap';
    strip.append(e);
    return e;
  });

  // names come from strangers' links and files, so everything goes in as plain text
  const put = (e: HTMLElement, text: string) => { if (e.textContent !== text) e.textContent = text; };
  function show() {
    const s = player.state, running = s.name === null ? s.moving : s.playing;
    play.classList.toggle('on', running);
    play.setAttribute('aria-label', running ? 'Pause' : 'Play');
    put(get('song'), s.name ?? 'No music yet');
    put(get('bpm'), `${Math.round(s.tempo.bpm)} BPM`);
    tap.disabled = s.name === null;
    const problem = linkProblem || (s.loadError ? (fromFile ? FILE_ERROR : LOAD_ERROR) : '');
    put(message, problem || TEMPO[s.tempoState]);
    message.classList.toggle('problem', problem !== '');
    start.max = String(Number.isFinite(s.duration) ? Math.max(1, Math.floor(s.duration) - 1) : 240);
    start.value = String(Math.round(s.start));
    put(get('start-text'), `${Math.floor(s.start / 60)}:${String(Math.floor(s.start % 60)).padStart(2, '0')}`);
    volume.value = String(Math.round(s.volume * 100));
    put(get('volume-text'), volume.value);
    wake();
  }

  // the bar rests while someone watches
  let timer = 0;
  function wake() {
    root.classList.remove('resting');
    clearTimeout(timer);
    timer = window.setTimeout(() => {
      if (player.state.playing && document.activeElement !== link) root.classList.add('resting');
    }, REST_AFTER);
  }
  for (const e of ['pointermove', 'pointerdown', 'keydown', 'focusin', 'input']) window.addEventListener(e, wake, { passive: true });

  function open(on: boolean) {
    bar.classList.toggle('closed', !on);
    more.setAttribute('aria-expanded', String(on));
    put(more, on ? 'Hide' : 'Music');
  }
  more.addEventListener('click', () => open(bar.classList.contains('closed')));

  function add(source: { url: string; name: string } | File) {
    linkProblem = '';
    fromFile = source instanceof File;
    link.value = '';
    link.blur();
    void player.load(source);
    void player.toggle();            // right away: browsers only allow sound during a click or key press
  }
  get('add').addEventListener('submit', (e) => {
    e.preventDefault();
    const check = checkLink(link.value);
    if (check.ok) add(check);
    else {
      linkProblem = check.reason === 'insecure' ? INSECURE : INVALID;
      show();
    }
  });
  link.addEventListener('input', () => { if (linkProblem) { linkProblem = ''; show(); } });
  file.addEventListener('change', () => {
    const chosen = file.files?.[0];
    file.value = '';                 // so the same file can be chosen again
    if (chosen) add(chosen);
  });
  play.addEventListener('click', () => void player.toggle());
  tap.addEventListener('click', () => player.tap());
  start.addEventListener('input', () => player.setStart(Number(start.value)));
  volume.addEventListener('input', () => player.setVolume(Number(volume.value) / 100));
  get<HTMLSelectElement>('quality').addEventListener('change', (e) => onQuality((e.target as HTMLSelectElement).value as Quality | 'auto'));

  open(window.innerHeight >= 520);
  player.onChange = show;
  show();

  let last = -1;
  return {
    beat(position) {
      const now = Math.floor(((position % LOOP_BEATS) + LOOP_BEATS) % LOOP_BEATS);
      if (now === last) return;
      last = now;
      strip.dataset.beat = String(now);
      bars.forEach((e, i) => { e.classList.toggle('past', i < now); e.classList.toggle('now', i === now); });
    },
    covered: () => (root.classList.contains('resting') ? 0 : window.innerHeight - bar.getBoundingClientRect().top),
  };
}
