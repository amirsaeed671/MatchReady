// ---------------------------------------------------------------------------
// Coaching notation (implementation plan §3)
//
// Line semantics:
//   pass    solid 3px + arrowhead          chalk white
//   run     sine-wave squiggle + arrowhead  yellow
//   dribble triangle-wave zigzag + arrow    orange
//   shot    heavy 7px + inner line + arrow  red
//
// Waves are built by offsetting sampled points PERPENDICULAR to the local path
// direction, with amplitude tapered to zero over the first/last ~24 units so
// ends and arrowheads stay clean. The arrowhead angle is taken by walking back
// along the path until the reference point is >= 6 units from the tip (adjacent
// samples give jittery angles).
// ---------------------------------------------------------------------------

import {
  dist,
  resampleByArcLength,
  sampleSpline,
  type SampledPath,
} from "./geometry";
import type { Action, ActionType, Point } from "./types";

export interface NotationStyle {
  color: string;
  width: number;
  innerColor?: string;
  innerWidth?: number;
  arrowSize: number;
  wave?: "sine" | "triangle";
  amplitude?: number;
  wavelength?: number;
}

export const NOTATION: Record<ActionType, NotationStyle> = {
  pass: { color: "#f5f7f2", width: 3, arrowSize: 13 },
  run: {
    color: "#ffd447",
    width: 3,
    arrowSize: 13,
    wave: "sine",
    amplitude: 6,
    wavelength: 26,
  },
  dribble: {
    color: "#ff9447",
    width: 3,
    arrowSize: 13,
    wave: "triangle",
    amplitude: 7,
    wavelength: 30,
  },
  shot: {
    color: "#ff5d5d",
    width: 7,
    innerColor: "#a83232",
    innerWidth: 2,
    arrowSize: 18,
  },
};

const TAPER = 24;

export interface ActionGeometry {
  type: ActionType;
  style: NotationStyle;
  /** Flattened [x,y,...] of the main stroke (waved for run/dribble). */
  linePoints: number[];
  arrow: { tip: Point; angle: number };
}

export function buildActionGeometry(action: Action): ActionGeometry {
  const sampled = sampleSpline(action.path);
  const style = NOTATION[action.type];

  const linePoints =
    style.wave && sampled.length > 0
      ? offsetWave(sampled, style.amplitude ?? 6, style.wavelength ?? 26, style.wave)
      : flatten(sampled.points);

  return {
    type: action.type,
    style,
    linePoints,
    arrow: arrowFromPath(sampled),
  };
}

function flatten(points: Point[]): number[] {
  const out: number[] = [];
  for (const p of points) out.push(p.x, p.y);
  return out;
}

function smoothstep(x: number): number {
  const t = Math.max(0, Math.min(1, x));
  return t * t * (3 - 2 * t);
}

/** Triangle wave in [-1, 1] with period 2π. */
function triangleWave(phase: number): number {
  return (2 / Math.PI) * Math.asin(Math.sin(phase));
}

function offsetWave(
  path: SampledPath,
  amplitude: number,
  wavelength: number,
  kind: "sine" | "triangle"
): number[] {
  const samples = resampleByArcLength(path, 3);
  const total = path.length;
  const out: number[] = [];
  let acc = 0;

  for (let i = 0; i < samples.length; i++) {
    if (i > 0) acc += dist(samples[i - 1], samples[i]);

    const prev = samples[Math.max(0, i - 1)];
    const next = samples[Math.min(samples.length - 1, i + 1)];
    let tx = next.x - prev.x;
    let ty = next.y - prev.y;
    const tl = Math.hypot(tx, ty) || 1;
    tx /= tl;
    ty /= tl;
    // Perpendicular (rotate tangent 90deg).
    const px = -ty;
    const py = tx;

    const phase = (acc / wavelength) * Math.PI * 2;
    const wave = kind === "sine" ? Math.sin(phase) : triangleWave(phase);
    const edge = Math.min(acc, total - acc);
    const taper = smoothstep(edge / TAPER);
    const off = amplitude * wave * taper;

    out.push(samples[i].x + px * off, samples[i].y + py * off);
  }
  return out;
}

/** Arrowhead tip + angle, using a reference point >= 6 units back along the path. */
export function arrowFromPath(path: SampledPath): { tip: Point; angle: number } {
  const pts = path.points;
  if (pts.length === 0) return { tip: { x: 0, y: 0 }, angle: 0 };
  const tip = pts[pts.length - 1];
  if (pts.length === 1) return { tip: { ...tip }, angle: 0 };

  let ref = pts[0];
  for (let i = pts.length - 2; i >= 0; i--) {
    ref = pts[i];
    if (dist(tip, ref) >= 6) break;
  }
  return { tip: { ...tip }, angle: Math.atan2(tip.y - ref.y, tip.x - ref.x) };
}

/** Closed-triangle points for an arrowhead pointing along `angle` at `tip`. */
export function arrowheadPoints(
  tip: Point,
  angle: number,
  size: number
): number[] {
  const spread = 0.42; // ~24 degrees
  const lx = tip.x - size * Math.cos(angle - spread);
  const ly = tip.y - size * Math.sin(angle - spread);
  const rx = tip.x - size * Math.cos(angle + spread);
  const ry = tip.y - size * Math.sin(angle + spread);
  return [tip.x, tip.y, lx, ly, rx, ry];
}
