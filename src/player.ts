/** Plays a song and says where in the loop the scene should be. */
import { positionAt, realign } from './clock';
import { detectTempo, TapTempo, type Tempo } from './tempo';

export type TempoState = 'none' | 'finding' | 'found' | 'blocked' | 'unclear' | 'tapped';
export type Analyse = (source: string | File, signal: AbortSignal) => Promise<Tempo | null | 'blocked'>;

export interface PlayerState {
  name: string | null;
  /** the song is playing */
  playing: boolean;
  /** the silent loop is running; only matters while no song has started */
  moving: boolean;
  loadError: boolean;
  tempo: Tempo;
  tempoState: TempoState;
  start: number;
  volume: number;
  duration: number;
}

const SILENT: Tempo = { bpm: 66, offset: 0 };
/** longest gap between two reports of the audio clock that is filled in, in seconds */
const FILL = 0.25;

export class Player {
  readonly state: PlayerState;
  onChange: () => void = () => {};

  private readonly taps = new TapTempo();
  private pending: AbortController | null = null;
  private objectUrl: string | null = null;
  private started = false;                 // this song has been played at least once
  private shown: number;                   // last position handed out
  private added = 0;                       // keeps the position continuous when the clock changes
  private moved = true;                    // the clock changed since the last position
  private silentSince: number | null = null;
  private heard = { time: -1, at: 0 };     // last report of the audio clock, and when it came
  private lastTime = 0;

  constructor(private readonly audio: HTMLAudioElement, private readonly analyse: Analyse, options: { moving?: boolean; beat?: number } = {}) {
    this.shown = options.beat ?? 0;
    this.state = { name: null, playing: false, moving: options.moving ?? true, loadError: false, tempo: SILENT, tempoState: 'none', start: 0, volume: 0.8, duration: NaN };
    audio.volume = this.state.volume;
    audio.addEventListener('play', () => { this.started = this.moved = true; this.set({ playing: true }); });
    audio.addEventListener('pause', () => this.set({ playing: false }));
    audio.addEventListener('ended', () => { this.seek(this.state.start); void this.play(); });
    audio.addEventListener('loadedmetadata', () => {
      this.set({ duration: audio.duration });
      this.setStart(this.state.start);
    });
    audio.addEventListener('error', () => {
      if (this.state.name === null) return;
      this.pending?.abort();
      this.pending = null;
      this.leaveSong();
      this.set({ name: null, playing: false, moving: true, loadError: true, tempo: SILENT, tempoState: 'none' });
    });
  }

  async load(source: { url: string; name: string } | File): Promise<void> {
    this.pending?.abort();
    const job = (this.pending = new AbortController());
    this.audio.pause();
    this.leaveSong();
    this.taps.clear();
    if (this.objectUrl) URL.revokeObjectURL(this.objectUrl);
    this.objectUrl = source instanceof File ? URL.createObjectURL(source) : null;
    this.audio.src = source instanceof File ? this.objectUrl! : source.url;
    this.set({ name: source.name, playing: false, loadError: false, tempo: SILENT, tempoState: 'finding', duration: NaN });
    this.audio.load();

    const found = await this.analyse(source instanceof File ? source : source.url, job.signal).catch(() => null);
    if (this.pending !== job || this.state.tempoState !== 'finding') return;
    this.moved = true;
    if (found === 'blocked') this.set({ tempoState: 'blocked' });
    else if (found === null) this.set({ tempoState: 'unclear' });
    else this.set({ tempo: found, tempoState: 'found' });
  }

  /** Plays or pauses the song; without a song, the silent loop. */
  async toggle(): Promise<void> {
    if (this.state.name === null) {
      this.moved = true;
      this.set({ moving: !this.state.moving });
    } else if (this.state.playing) this.audio.pause();
    else await this.play();
  }

  setStart(seconds: number): void {
    const { duration } = this.state;
    const start = Math.max(0, Number.isFinite(duration) ? Math.min(seconds, duration - 1) : seconds);
    this.set({ start });
    if (this.state.name !== null) this.seek(start);
  }

  setVolume(volume: number): void {
    this.audio.volume = Math.min(1, Math.max(0, volume));
    this.set({ volume: this.audio.volume });
  }

  tap(): void {
    if (this.state.name === null) return;
    const tempo = this.taps.tap(this.audio.currentTime);
    if (!tempo) return;
    this.moved = true;
    this.set({ tempo, tempoState: 'tapped' });
  }

  /** Beats since the scene began. `now` is any steady clock in seconds. */
  position(now: number): number {
    const song = this.started && this.state.name !== null;
    if (!song && !this.state.moving) return this.shown;
    if (song) {
      const raw = positionAt(this.songTime(now), this.state.tempo);
      if (this.moved) this.added = realign(this.shown, raw);
      this.shown = raw + this.added;
    } else {
      if (this.moved || this.silentSince === null) {
        this.silentSince = now;
        this.added = this.shown;
      }
      this.shown = positionAt(now - this.silentSince, SILENT) + this.added;
    }
    this.moved = false;
    return this.shown;
  }

  /** The audio clock moves in small steps; this fills in between them. */
  private songTime(now: number): number {
    const time = this.audio.currentTime;
    if (time !== this.heard.time) this.heard = { time, at: now };
    const smooth = time + (this.state.playing ? Math.min(FILL, now - this.heard.at) : 0);
    const back = this.lastTime - smooth;
    if (!(back > 0 && back <= FILL)) this.lastTime = smooth;
    return this.lastTime;
  }

  private seek(seconds: number): void {
    this.audio.currentTime = seconds;
    this.lastTime = seconds;
    this.moved = true;
  }

  private async play(): Promise<void> {
    try {
      await this.audio.play();
    } catch {
      this.set({ playing: !this.audio.paused });      // refused, or replaced by another song meanwhile
    }
  }

  private leaveSong(): void {
    this.started = false;
    this.moved = true;
  }

  private set(change: Partial<PlayerState>): void {
    Object.assign(this.state, change);
    this.onChange();
  }
}

const MAX_BYTES = 50 * (1 << 20), MAX_WAIT = 15_000, RATE = 22_050;

/** Downloads a song a second time to look at its samples. Most sites do not allow that; the song still plays then. */
async function download(url: string, signal: AbortSignal): Promise<ArrayBuffer | 'blocked'> {
  const stop = new AbortController(), quit = () => stop.abort(new Error('stopped'));
  const timer = setTimeout(quit, MAX_WAIT);
  signal.addEventListener('abort', quit);
  try {
    const answer = await fetch(url, { signal: stop.signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
    if (!answer.ok || !answer.body) return 'blocked';
    const reader = answer.body.getReader(), chunks: Uint8Array<ArrayBuffer>[] = [];
    for (let size = 0; ;) {
      const { done, value } = await reader.read();
      if (done) return await new Blob(chunks).arrayBuffer();
      chunks.push(value);
      size += value.length;
      if (size > MAX_BYTES) {
        await reader.cancel();
        return 'blocked';
      }
    }
  } catch {
    return 'blocked';
  } finally {
    clearTimeout(timer);
    signal.removeEventListener('abort', quit);
  }
}

export async function analyseAudio(source: string | File, signal: AbortSignal): Promise<Tempo | null | 'blocked'> {
  if (source instanceof File && source.size > MAX_BYTES) return null;
  const bytes = source instanceof File ? await source.arrayBuffer() : await download(source, signal);
  if (bytes === 'blocked') return 'blocked';
  if (signal.aborted) return null;
  const sound = await new OfflineAudioContext(1, 1, RATE).decodeAudioData(bytes);
  const mono = new Float32Array(Math.min(sound.length, RATE * 90));
  for (let c = 0; c < sound.numberOfChannels; c++) {
    const channel = sound.getChannelData(c);
    for (let i = 0; i < mono.length; i++) mono[i] += channel[i] / sound.numberOfChannels;
  }
  return detectTempo(mono, sound.sampleRate);
}
