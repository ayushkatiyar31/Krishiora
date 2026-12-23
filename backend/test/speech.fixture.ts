// Original deterministic PCM fixtures, not recordings or an ASR accuracy benchmark.
export function wave(mode: "tone" | "silence" | "noise" | "clipped" = "tone", seconds = 0.5, rate = 16000) {
  const count = Math.round(seconds * rate), b = Buffer.alloc(44 + count * 2);
  b.write("RIFF"); b.writeUInt32LE(b.length - 8, 4); b.write("WAVEfmt ", 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write("data", 36); b.writeUInt32LE(count * 2, 40);
  for (let i = 0; i < count; i++) b.writeInt16LE(mode === "silence" ? 0 : mode === "clipped" ? 32767 : Math.round(mode === "noise" ? ((i * 7919 % 20001) - 10000) : Math.sin(i * 2 * Math.PI * 440 / rate) * 5000), 44 + i * 2);
  return b;
}
export const audioUri = (b = wave()) => "data:audio/wav;base64," + b.toString("base64");
