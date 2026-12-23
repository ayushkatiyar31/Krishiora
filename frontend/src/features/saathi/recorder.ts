export type Recording = { stop: () => void; cancel: () => void };
export async function recordPcm(seconds: number, onDone: (audio: string) => void, onError: (reason?: "interrupted") => void, signal: AbortSignal): Promise<Recording> {
  if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia || !window.AudioContext || !window.AudioWorkletNode) throw Error("UNSUPPORTED");
  if (signal.aborted) throw Error("CANCELLED");
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true }, video: false });
  let context: AudioContext | undefined, source: MediaStreamAudioSourceNode | undefined, node: AudioWorkletNode | undefined, timer: ReturnType<typeof setTimeout> | undefined, closed = false;
  const chunks: Int16Array[] = []; let frames = 0;
  const interrupted = () => { if (!closed) { cancel(); onError("interrupted"); } };
  const cancel = () => { if (closed) return; closed = true; signal.removeEventListener("abort", cancel); clearTimeout(timer); stream.getTracks().forEach((t) => { t.removeEventListener("ended", interrupted); t.stop(); }); source?.disconnect(); node?.disconnect(); if (node) node.port.onmessage = null; if (context) void context.close().catch(() => undefined); chunks.forEach((c) => c.fill(0)); chunks.length = 0; };
  stream.getAudioTracks().forEach((track) => track.addEventListener("ended", interrupted, { once: true }));
  signal.addEventListener("abort", cancel, { once: true });
  try {
    if (signal.aborted) { cancel(); throw Error("CANCELLED"); }
    if (stream.getAudioTracks().some((track) => track.readyState === "ended")) { interrupted(); throw Error("CANCELLED"); }
    context = new AudioContext(); await context.resume(); if (closed) throw Error("CANCELLED"); if (context.sampleRate < 16000) throw Error("UNSUPPORTED");
    await context.audioWorklet.addModule("/audio/pcm-recorder.js");
    if (closed) throw Error("CANCELLED");
    node = new AudioWorkletNode(context, "krishiora-pcm", { processorOptions: { maxFrames: Math.floor(seconds * 16000) }, numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1] });
    node.onprocessorerror = () => { cancel(); onError(); };
    node.port.onmessage = (event: MessageEvent<{ pcm?: ArrayBuffer; done?: boolean }>) => {
      if (closed) return;
      if (event.data.pcm) { const pcm = new Int16Array(event.data.pcm); frames += pcm.length; if (frames > seconds * 16000 || frames > 960000) { cancel(); onError(); return; } chunks.push(pcm); }
      if (event.data.done) {
        if (frames < 4000) { cancel(); onError(); return; }
        const bytes = new Uint8Array(44 + frames * 2), view = new DataView(bytes.buffer);
        const word = (offset: number, value: string) => { for (let i = 0; i < value.length; i++) bytes[offset + i] = value.charCodeAt(i); };
        word(0, "RIFF"); view.setUint32(4, bytes.length - 8, true); word(8, "WAVEfmt "); view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true); view.setUint32(24, 16000, true); view.setUint32(28, 32000, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true); word(36, "data"); view.setUint32(40, frames * 2, true);
        let offset = 44; for (const chunk of chunks) for (const sample of chunk) { view.setInt16(offset, sample, true); offset += 2; }
        let binary = ""; for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
        const audio = "data:audio/wav;base64," + btoa(binary); bytes.fill(0); cancel(); onDone(audio);
      }
    };
    source = context.createMediaStreamSource(stream); source.connect(node); node.connect(context.destination);
    const stop = () => { node?.port.postMessage("stop"); clearTimeout(timer); timer = setTimeout(() => { if (!closed) { cancel(); onError(); } }, 2000); };
    timer = setTimeout(stop, seconds * 1000 + 100); return { stop, cancel };
  } catch (error) { cancel(); throw error; }
}
