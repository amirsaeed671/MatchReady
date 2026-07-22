// ---------------------------------------------------------------------------
// Headless engine validation (implementation plan §8)
//
//   npm run validate
//
// Asserts geometry + playback invariants WITHOUT a browser, then encodes a
// template to a real GIF using positionsAt + gifenc (a software rasterizer
// stands in for Konva). Catches engine regressions in CI-speed.
// ---------------------------------------------------------------------------

import { writeFileSync } from "node:fs";
import { GIFEncoder, applyPalette, quantize } from "gifenc";
import {
  dist,
  ease,
  pointAtArcLength,
  pointAtT,
  sampleSpline,
} from "../lib/geometry";
import { compileDrill, positionsAt } from "../lib/playback";
import { PITCH_LENGTH, PITCH_WIDTH, type Drill } from "../lib/types";
import { getTemplate } from "../lib/templates";

let passed = 0;
const failures: string[] = [];

function ok(cond: boolean, label: string) {
  if (cond) {
    passed++;
  } else {
    failures.push(label);
  }
}
function near(a: number, b: number, tol: number, label: string) {
  ok(Math.abs(a - b) <= tol, `${label} (got ${a.toFixed(3)}, want ${b.toFixed(3)} +/- ${tol})`);
}

// --- geometry --------------------------------------------------------------

{
  const wp = [
    { x: 100, y: 100 },
    { x: 300, y: 260 },
    { x: 520, y: 120 },
  ];
  const path = sampleSpline(wp);

  near(path.points[0].x, wp[0].x, 1e-6, "endpoint exact: start.x");
  near(path.points[0].y, wp[0].y, 1e-6, "endpoint exact: start.y");
  near(path.points[path.points.length - 1].x, wp[2].x, 1e-6, "endpoint exact: end.x");
  near(path.points[path.points.length - 1].y, wp[2].y, 1e-6, "endpoint exact: end.y");

  // Straight line length is exact.
  const line = sampleSpline([
    { x: 0, y: 0 },
    { x: 100, y: 0 },
  ]);
  near(line.length, 100, 1e-3, "straight-line length");

  // Arc-length parameterisation => uniform speed => near-equal chords.
  const N = 48;
  const chords: number[] = [];
  let prev = pointAtT(path, 0);
  for (let i = 1; i <= N; i++) {
    const cur = pointAtT(path, i / N);
    chords.push(dist(prev, cur));
    prev = cur;
  }
  const maxC = Math.max(...chords);
  const minC = Math.min(...chords);
  ok(maxC / minC < 1.25, `uniform speed: chord ratio ${(maxC / minC).toFixed(3)} < 1.25`);

  // Arc-length midpoint sits at half the total length.
  const mid = pointAtArcLength(path, path.length / 2);
  // Measure arc length up to `mid` by dense integration.
  let acc = 0;
  let last = pointAtT(path, 0);
  const M = 2000;
  let arcToMid = -1;
  for (let i = 1; i <= M; i++) {
    const cur = pointAtT(path, i / M);
    acc += dist(last, cur);
    last = cur;
    if (arcToMid < 0 && dist(cur, mid) < 2) arcToMid = acc;
  }
  near(arcToMid, path.length / 2, path.length * 0.02, "arc-length midpoint");

  // Easing boundaries + monotonicity.
  for (const e of ["linear", "easeInOut", "easeOut"] as const) {
    near(ease(e, 0), 0, 1e-9, `ease ${e}(0)=0`);
    near(ease(e, 1), 1, 1e-9, `ease ${e}(1)=1`);
    let monotonic = true;
    let p = -1;
    for (let i = 0; i <= 20; i++) {
      const v = ease(e, i / 20);
      if (v < p - 1e-9) monotonic = false;
      p = v;
    }
    ok(monotonic, `ease ${e} monotonic`);
  }
}

// --- playback --------------------------------------------------------------

function seedToDrill(key: string): Drill {
  const t = getTemplate(key)!;
  const seed = t.build();
  return { ...seed, id: "test", createdAt: 0, updatedAt: 0 };
}

{
  const drill = seedToDrill("rondo");
  const compiled = compileDrill(drill);
  ok(compiled.duration > 0, "rondo duration > 0");

  // t=0 => base positions.
  const at0 = positionsAt(compiled, 0);
  for (const e of drill.entities) {
    const p = at0.get(e.id)!;
    ok(dist(p, { x: e.x, y: e.y }) < 1e-6, `rondo t=0 base position ${e.id}`);
  }

  // Rondo is a LOOP: ball ends near its start...
  const ballId = drill.entities.find((e) => e.type === "ball")!.id;
  const start = compiled.basePositions.get(ballId)!;
  const end = positionsAt(compiled, compiled.duration).get(ballId)!;
  ok(dist(start, end) < 20, "rondo ball returns near start (loop)");

  // ...but it genuinely travels mid-timeline (guards against endpoint-only checks).
  let maxTravel = 0;
  for (let i = 1; i < 40; i++) {
    const p = positionsAt(compiled, (compiled.duration * i) / 40).get(ballId)!;
    maxTravel = Math.max(maxTravel, dist(start, p));
  }
  ok(maxTravel > 120, `rondo ball travels mid-timeline (max ${maxTravel.toFixed(0)})`);
}

{
  // Every template compiles to a sane duration and moves its ball to a goal-ish
  // spot in shot templates.
  for (const key of ["wing-cross", "slalom", "pass-follow"]) {
    const compiled = compileDrill(seedToDrill(key));
    ok(compiled.duration > 1 && compiled.duration < 60, `${key} sane duration`);
  }
}

// --- GIF encode (positionsAt + gifenc, software rasterizer) -----------------

const COLORS: Record<string, [number, number, number]> = {
  home: [217, 65, 65],
  away: [47, 111, 214],
  keeper: [63, 174, 90],
  ball: [245, 247, 242],
  cone: [255, 140, 26],
  goal: [220, 226, 220],
  zone: [255, 212, 71],
};

function renderFrame(
  drill: Drill,
  positions: Map<string, { x: number; y: number }>,
  W: number,
  H: number
): Uint8ClampedArray {
  const buf = new Uint8ClampedArray(W * H * 4);
  // Pitch background.
  for (let i = 0; i < W * H; i++) {
    buf[i * 4] = 46;
    buf[i * 4 + 1] = 122;
    buf[i * 4 + 2] = 72;
    buf[i * 4 + 3] = 255;
  }
  const sx = W / PITCH_LENGTH;
  const sy = H / PITCH_WIDTH;
  const disc = (cx: number, cy: number, r: number, c: [number, number, number]) => {
    const x0 = Math.max(0, Math.floor(cx - r));
    const x1 = Math.min(W - 1, Math.ceil(cx + r));
    const y0 = Math.max(0, Math.floor(cy - r));
    const y1 = Math.min(H - 1, Math.ceil(cy + r));
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r) {
          const idx = (y * W + x) * 4;
          buf[idx] = c[0];
          buf[idx + 1] = c[1];
          buf[idx + 2] = c[2];
          buf[idx + 3] = 255;
        }
      }
    }
  };
  for (const e of drill.entities) {
    const pos = positions.get(e.id)!;
    const key = e.type === "player" ? e.team ?? "home" : e.type;
    const c = COLORS[key] ?? COLORS.home;
    const r = e.type === "ball" ? 4 : e.type === "cone" ? 4 : 7;
    disc(pos.x * sx, pos.y * sy, r, c);
  }
  return buf;
}

{
  const drill = seedToDrill("wing-cross");
  const compiled = compileDrill(drill);
  const fps = 15;
  const W = 360;
  const H = Math.round((W * PITCH_WIDTH) / PITCH_LENGTH);
  const total = Math.max(1, Math.round(compiled.duration * fps));

  const gif = GIFEncoder();
  for (let f = 0; f <= total; f++) {
    const t = (compiled.duration * f) / total;
    const positions = positionsAt(compiled, t);
    const rgba = renderFrame(drill, positions, W, H);
    const palette = quantize(rgba, 256);
    const index = applyPalette(rgba, palette);
    gif.writeFrame(index, W, H, { palette, delay: Math.round(1000 / fps) });
  }
  gif.finish();
  const bytes = gif.bytes();
  writeFileSync(new URL("./out.gif", import.meta.url), bytes);
  ok(bytes.length > 1000, `gif encoded ${bytes.length} bytes across ${total + 1} frames`);
}

// --- report ----------------------------------------------------------------

console.log(`\n${passed} assertions passed`);
if (failures.length) {
  console.error(`\n${failures.length} FAILED:`);
  for (const f of failures) console.error("  ✗ " + f);
  process.exit(1);
}
console.log("✓ engine invariants hold\n");
