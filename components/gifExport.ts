"use client";

// GIF export pipeline (implementation plan §5). Captures frames from the live
// Konva stage using positionsAt (same engine as preview), pushes RGBA buffers
// to the encoding worker as transferables, and downloads the result.

import type Konva from "konva";
import { compileDrill, positionsAt } from "@/lib/playback";
import type { Drill } from "@/lib/types";

const FPS = 15;
const TARGET_WIDTH = 720;

const raf = () => new Promise<void>((r) => requestAnimationFrame(() => r()));

function sanitize(name: string): string {
  return name.trim().replace(/[^\w\- ]+/g, "").replace(/\s+/g, "-").toLowerCase() || "drill";
}

function applyPositions(stage: Konva.Stage, compiled: ReturnType<typeof compileDrill>, t: number) {
  const positions = positionsAt(compiled, t);
  for (const [id, p] of positions) {
    const node = stage.findOne("#" + id);
    if (node) node.position(p);
  }
  stage.batchDraw();
}

export async function exportGif(
  stage: Konva.Stage,
  drill: Drill,
  onProgress?: (done: number, total: number) => void,
  hideMovementLines = false
): Promise<number> {
  const compiled = compileDrill(drill);
  const total = Math.max(1, Math.round(compiled.duration * FPS));
  const pixelRatio = TARGET_WIDTH / Math.max(1, stage.width());

  const worker = new Worker(new URL("./gif.worker.ts", import.meta.url));
  const done = new Promise<ArrayBuffer>((resolve) => {
    worker.onmessage = (e: MessageEvent) => {
      if (e.data?.type === "done") resolve(e.data.buffer as ArrayBuffer);
    };
  });

  // The paths still drive positionsAt; only their rendered Konva group is
  // hidden from captured frames. Preserve visibility so the editing view is
  // restored even if encoding fails.
  const movementLayers = stage.find(".movement-lines");
  const originalVisibility = movementLayers.map((node) => ({
    node,
    visible: node.visible(),
  }));
  if (hideMovementLines) {
    movementLayers.forEach((node) => node.visible(false));
    stage.batchDraw();
  }

  try {
    // Probe frame 0 to lock dimensions.
    applyPositions(stage, compiled, 0);
    await raf();
    const probe = stage.toCanvas({ pixelRatio });
    const W = Math.round(probe.width);
    const H = Math.round(probe.height);
    worker.postMessage({ type: "init", width: W, height: H, fps: FPS });

    const off = document.createElement("canvas");
    off.width = W;
    off.height = H;
    const ctx = off.getContext("2d", { willReadFrequently: true })!;

    for (let f = 0; f <= total; f++) {
      const t = (compiled.duration * f) / total;
      applyPositions(stage, compiled, t);
      await raf(); // let Konva flush before capture
      const canvas = stage.toCanvas({ pixelRatio });
      ctx.clearRect(0, 0, W, H);
      ctx.drawImage(canvas, 0, 0, W, H);
      const img = ctx.getImageData(0, 0, W, H);
      const buffer = img.data.buffer;
      worker.postMessage({ type: "frame", index: f, buffer }, [buffer]);
      onProgress?.(f + 1, total + 1);
    }

    worker.postMessage({ type: "finish" });
    const gifBuffer = await done;

    const blob = new Blob([gifBuffer], { type: "image/gif" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${sanitize(drill.name)}.gif`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    return blob.size;
  } finally {
    worker.terminate();
    originalVisibility.forEach(({ node, visible }) => node.visible(visible));
    applyPositions(stage, compiled, 0);
  }
}
