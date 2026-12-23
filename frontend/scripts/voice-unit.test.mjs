import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
function processor(rate, maxFrames = 16000) {
  let Type; const messages = [];
  class Base { constructor() { this.port = { postMessage(message) { messages.push(message); } }; } }
  runInNewContext(readFileSync("public/audio/pcm-recorder.js", "utf8"), { AudioWorkletProcessor: Base, sampleRate: rate, registerProcessor(_name, ctor) { Type = ctor; } });
  const instance = new Type({ processorOptions: { maxFrames } });
  return { instance, messages, frames: () => messages.filter((m) => m.pcm).flatMap((m) => [...new Int16Array(m.pcm)]) };
}
test("actual worklet produces bounded 16k mono duration from common microphone sample rates", () => {
  for (const rate of [16000, 44100, 48000]) {
    const p = processor(rate); let running = true;
    for (let i = 0; i < Math.ceil(rate / 128) && running; i++) running = p.instance.process([[new Float32Array(128).fill(.25)]], []);
    assert.equal(p.frames().length, 16000); assert.ok(p.frames().every((v) => v === 8192)); assert.equal(p.messages.filter((m) => m.done).length, 1);
    assert.equal(p.instance.process([[new Float32Array(128)]], []), false); assert.equal(p.frames().length, 16000);
  }
});
test("worklet mixes stereo, clamps samples, flushes once on stop and handles silence", () => {
  const p = processor(16000); p.instance.process([[new Float32Array(128).fill(2), new Float32Array(128).fill(2)]], []); p.instance.port.onmessage({ data: "stop" }); p.instance.port.onmessage({ data: "stop" }); assert.equal(p.frames().length, 128); assert.ok(p.frames().every((v) => v === 32767)); assert.equal(p.messages.filter((m) => m.done).length, 1);
  const silence = processor(48000); silence.instance.process([[new Float32Array(128)]], []); silence.instance.port.onmessage({ data: "stop" }); assert.ok(silence.frames().every((v) => v === 0));
  const mixed = processor(16000); mixed.instance.process([[new Float32Array(128).fill(.25), new Float32Array(128).fill(-.25)]], []); mixed.instance.port.onmessage({ data: "stop" }); assert.ok(mixed.frames().every((v) => v === 0));
});
test("voice catalog preserves actual Hindi text and matching interface keys", () => {
  const en = JSON.parse(readFileSync("messages/saathi/en.json", "utf8")).voice, hi = JSON.parse(readFileSync("messages/saathi/hi.json", "utf8")).voice;
  assert.deepEqual(Object.keys(en).sort(), Object.keys(hi).sort()); for (const value of Object.values(hi)) assert.ok(/[\u0900-\u097f]/.test(value), "Hindi voice messages must contain real Devanagari, not encoding replacements");
});
