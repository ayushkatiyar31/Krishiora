// Original bounded mono PCM capture. No network, storage or speech interpretation.
class PcmRecorder extends AudioWorkletProcessor {
  constructor(options) {
    super(); this.limit = Math.min(960000, Math.max(16000, options.processorOptions.maxFrames));
    this.count = 0; this.phase = 0; this.sum = 0; this.samples = 0; this.chunk = []; this.done = false;
    this.port.onmessage = (event) => { if (event.data === "stop") this.finish(); };
  }
  flush() { if (this.chunk.length) { const data = new Int16Array(this.chunk); this.chunk = []; this.port.postMessage({ pcm: data.buffer }, [data.buffer]); } }
  finish() { if (!this.done) { this.done = true; this.flush(); this.port.postMessage({ done: true }); } }
  process(inputs) {
    if (this.done) return false;
    const channels = inputs[0]; if (!channels?.length) return true;
    for (let i = 0; i < channels[0].length; i++) {
      let sample = 0; for (const channel of channels) sample += channel[i] / channels.length;
      this.sum += sample; this.samples++; this.phase += 16000;
      if (this.phase >= sampleRate) { this.phase -= sampleRate; const v = Math.max(-1, Math.min(1, this.sum / this.samples)); this.chunk.push(Math.round(v * (v < 0 ? 32768 : 32767))); this.sum = 0; this.samples = 0; this.count++; }
      if (this.chunk.length >= 4096) this.flush();
      if (this.count >= this.limit) { this.finish(); return false; }
    }
    return true;
  }
}
registerProcessor("krishiora-pcm", PcmRecorder);
