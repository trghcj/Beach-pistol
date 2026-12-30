/** Listens to the sound of another browser tab, to find its beat. Nothing is recorded or sent anywhere. */
import type { Heard } from './ear';
import type { Live } from './player';

const RATE = 22_050;

/** Sharing a tab with its sound works in Chrome, Edge and their relatives on computers. */
export const canListen = () => !!navigator.mediaDevices && 'getDisplayMedia' in navigator.mediaDevices
  && 'suppressLocalAudioPlayback' in navigator.mediaDevices.getSupportedConstraints() && !/Android/i.test(navigator.userAgent);

export type Refusal = 'cancelled' | 'no-sound' | 'failed';

/** Asks which tab to listen to. Call it during a click. */
export async function listenToTab(name: string, onHeard: (h: Heard) => void, onEnd: () => void): Promise<Live | Refusal> {
  const context = new AudioContext({ sampleRate: RATE });
  let stream: MediaStream;
  try {
    const asked: Record<string, unknown> = {
      // Browsers insist on a picture; it is not used. Asking for few frames of it slows this page down as well, in Edge.
      video: { displaySurface: 'browser' },
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, suppressLocalAudioPlayback: false },
      selfBrowserSurface: 'exclude', systemAudio: 'include', surfaceSwitching: 'include',
    };
    const Controller = (window as { CaptureController?: new () => { setFocusBehavior(b: string): void } }).CaptureController;
    if (Controller) {
      const controller = new Controller();
      controller.setFocusBehavior('no-focus-change');                     // stay here, with the scene
      asked.controller = controller;
    }
    stream = await navigator.mediaDevices.getDisplayMedia(asked);
  } catch (e) {
    void context.close();
    return (e as DOMException).name === 'NotAllowedError' ? 'cancelled' : 'failed';
  }

  let over = false, worker: Worker | null = null;
  const stop = () => {
    if (over) return;
    over = true;
    stream.getTracks().forEach((t) => t.stop());
    void context.close();
    worker?.terminate();
  };
  const sound = stream.getAudioTracks()[0];
  if (!sound) {
    stop();
    return 'no-sound';
  }
  try {
    await context.audioWorklet.addModule('./listen.js');
    await context.resume();
    const node = new AudioWorkletNode(context, 'listen');
    const ear = (worker = new Worker(new URL('./beat.worker.ts', import.meta.url), { type: 'module' }));
    ear.postMessage({ listen: true, rate: context.sampleRate });
    ear.onmessage = ({ data }: MessageEvent<Heard>) => { if (!over) onHeard(data); };
    let begin: number | null = null;
    node.port.onmessage = ({ data }: MessageEvent<{ sound: Float32Array; end: number }>) => {
      if (over) return;
      begin ??= data.end - data.sound.length / context.sampleRate;
      ear.postMessage(data.sound);
    };
    context.createMediaStreamSource(new MediaStream([sound])).connect(node).connect(context.destination);   // silent, but keeps it running
    for (const track of stream.getTracks()) track.addEventListener('ended', () => { if (!over) { stop(); onEnd(); } });
    if (stream.getTracks().some((t) => t.readyState === 'ended')) throw new Error('sharing already ended');
    return { name, stop, time: () => (begin === null ? 0 : context.currentTime - begin) };
  } catch (e) {
    console.info('Could not listen to the tab:', e);
    stop();
    return 'failed';
  }
}
