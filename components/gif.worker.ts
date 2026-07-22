/// <reference lib="webworker" />

// GIF encoding worker (implementation plan §5). Per-frame palette: slower, but
// color-safe. Keeps encoding off the main thread so the UI stays responsive.

import { GIFEncoder, applyPalette, quantize, type GIFEncoderStream } from "gifenc";

type InMsg =
  | { type: "init"; width: number; height: number; fps: number }
  | { type: "frame"; index: number; buffer: ArrayBuffer }
  | { type: "finish" };

let gif: GIFEncoderStream | null = null;
let width = 0;
let height = 0;
let delay = 66;

self.onmessage = (e: MessageEvent<InMsg>) => {
  const msg = e.data;
  if (msg.type === "init") {
    width = msg.width;
    height = msg.height;
    delay = Math.round(1000 / msg.fps);
    gif = GIFEncoder();
  } else if (msg.type === "frame") {
    if (!gif) return;
    const rgba = new Uint8Array(msg.buffer);
    const palette = quantize(rgba, 256);
    const index = applyPalette(rgba, palette);
    gif.writeFrame(index, width, height, { palette, delay });
    (self as unknown as Worker).postMessage({ type: "progress", index: msg.index });
  } else if (msg.type === "finish") {
    if (!gif) return;
    gif.finish();
    const bytes = gif.bytes();
    const buffer = bytes.buffer.slice(
      bytes.byteOffset,
      bytes.byteOffset + bytes.byteLength
    ) as ArrayBuffer;
    (self as unknown as Worker).postMessage({ type: "done", buffer }, [buffer]);
    gif = null;
  }
};
