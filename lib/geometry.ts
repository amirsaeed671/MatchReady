// ---------------------------------------------------------------------------
// Geometry engine (implementation plan §2)
//
// Waypoints -> centripetal Catmull-Rom spline -> arc-length parameterised
// sampling, so that motion along a curved path proceeds at UNIFORM speed.
// Naive t-parameterisation visibly speeds up / slows down on curves.
// ---------------------------------------------------------------------------

import type { Easing, Point } from "./types";

export interface SampledPath {
  /** Densely sampled points along the spline. First == first waypoint, last == last waypoint. */
  points: Point[];
  /** Cumulative arc length at each sampled point. cumulative[0] === 0. */
  cumulative: number[];
  /** Total arc length. */
  length: number;
}

const EPS = 1e-6;

export function dist(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function lerp(a: Point, b: Point, t: number): Point {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

/**
 * Sample a centripetal Catmull-Rom spline through the given waypoints.
 * The curve passes exactly through every waypoint (endpoint exactness).
 */
export function sampleSpline(
  waypoints: Point[],
  samplesPerSegment = 24
): SampledPath {
  const pts = dedupe(waypoints);

  if (pts.length === 0) {
    return { points: [], cumulative: [], length: 0 };
  }
  if (pts.length === 1) {
    return { points: [{ ...pts[0] }], cumulative: [0], length: 0 };
  }

  // Extend with phantom endpoints so the first/last real segments have tangents.
  const cp: Point[] = [
    reflect(pts[0], pts[1]),
    ...pts,
    reflect(pts[pts.length - 1], pts[pts.length - 2]),
  ];

  const out: Point[] = [{ ...pts[0] }];
  const alpha = 0.5; // centripetal

  for (let i = 1; i < cp.length - 2; i++) {
    const p0 = cp[i - 1];
    const p1 = cp[i];
    const p2 = cp[i + 1];
    const p3 = cp[i + 2];

    const t0 = 0;
    const t1 = t0 + Math.max(EPS, Math.pow(dist(p0, p1), alpha));
    const t2 = t1 + Math.max(EPS, Math.pow(dist(p1, p2), alpha));
    const t3 = t2 + Math.max(EPS, Math.pow(dist(p2, p3), alpha));

    for (let s = 1; s <= samplesPerSegment; s++) {
      const t = t1 + (t2 - t1) * (s / samplesPerSegment);

      const a1 = lerp(p0, p1, (t - t0) / (t1 - t0));
      const a2 = lerp(p1, p2, (t - t1) / (t2 - t1));
      const a3 = lerp(p2, p3, (t - t2) / (t3 - t2));
      const b1 = lerp(a1, a2, (t - t0) / (t2 - t0));
      const b2 = lerp(a2, a3, (t - t1) / (t3 - t1));
      const c = lerp(b1, b2, (t - t1) / (t2 - t1));

      out.push(c);
    }
  }

  // Snap the final sample onto the last waypoint exactly.
  out[out.length - 1] = { ...pts[pts.length - 1] };

  return withCumulative(out);
}

function reflect(anchor: Point, other: Point): Point {
  // Mirror `other` across `anchor` to synthesise a phantom control point.
  return { x: 2 * anchor.x - other.x, y: 2 * anchor.y - other.y };
}

function dedupe(pts: Point[]): Point[] {
  const out: Point[] = [];
  for (const p of pts) {
    const last = out[out.length - 1];
    if (!last || dist(last, p) > EPS) out.push({ x: p.x, y: p.y });
  }
  return out;
}

function withCumulative(points: Point[]): SampledPath {
  const cumulative = new Array<number>(points.length);
  cumulative[0] = 0;
  for (let i = 1; i < points.length; i++) {
    cumulative[i] = cumulative[i - 1] + dist(points[i - 1], points[i]);
  }
  return { points, cumulative, length: cumulative[cumulative.length - 1] ?? 0 };
}

/** Point at absolute arc length `s` (clamped to [0, length]). */
export function pointAtArcLength(path: SampledPath, s: number): Point {
  const { points, cumulative, length } = path;
  if (points.length === 0) return { x: 0, y: 0 };
  if (points.length === 1) return { ...points[0] };

  const target = Math.max(0, Math.min(length, s));

  // Binary search for the last index whose cumulative <= target.
  let lo = 0;
  let hi = cumulative.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (cumulative[mid] <= target) lo = mid;
    else hi = mid - 1;
  }
  if (lo >= points.length - 1) return { ...points[points.length - 1] };

  const segLen = cumulative[lo + 1] - cumulative[lo];
  const f = segLen > EPS ? (target - cumulative[lo]) / segLen : 0;
  return lerp(points[lo], points[lo + 1], f);
}

/** Point at normalised arc-length parameter t in [0, 1]. Uniform speed. */
export function pointAtT(path: SampledPath, t: number): Point {
  return pointAtArcLength(path, Math.max(0, Math.min(1, t)) * path.length);
}

/**
 * Resample the path at (roughly) even arc-length spacing, always including the
 * exact start and end points. Used to lay coaching-notation waves along a line.
 */
export function resampleByArcLength(path: SampledPath, spacing: number): Point[] {
  if (path.points.length <= 1 || path.length <= EPS) {
    return path.points.map((p) => ({ ...p }));
  }
  const step = Math.max(EPS, spacing);
  const n = Math.max(1, Math.round(path.length / step));
  const out: Point[] = [];
  for (let i = 0; i <= n; i++) {
    out.push(pointAtArcLength(path, (path.length * i) / n));
  }
  return out;
}

// --- easing ----------------------------------------------------------------

export function ease(kind: Easing, t: number): number {
  const x = Math.max(0, Math.min(1, t));
  switch (kind) {
    case "linear":
      return x;
    case "easeOut":
      // Decelerate to a stop (balls). Cubic.
      return 1 - Math.pow(1 - x, 3);
    case "easeInOut":
      // Accelerate then decelerate (players). Cubic.
      return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
    default:
      return x;
  }
}
