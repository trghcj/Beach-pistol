// Runs beside the page and hands over the sound it is given, in pieces, mixed to one channel.
registerProcessor('listen', class extends AudioWorkletProcessor {
  constructor() { super(); this.piece = new Float32Array(2048); this.at = 0; }
  process([input]) {
    // without a source there are no channels; the gap still counts as time
    for (let i = 0; i < 128; i++) {
      let v = 0;
      for (const channel of input) v += channel[i] / input.length;
      this.piece[this.at++] = v;
    }
    if (this.at === this.piece.length) {
      this.port.postMessage({ sound: this.piece, end: (currentFrame + 128) / sampleRate });
      this.at = 0;
    }
    return true;
  }
});
