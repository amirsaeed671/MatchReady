import { describe, expect, it } from "vitest";
import {
  dist,
  ease,
  pointAtArcLength,
  pointAtT,
  resampleByArcLength,
  sampleSpline,
} from "../lib/geometry";

const curve = [
  { x: 100, y: 100 },
  { x: 300, y: 260 },
  { x: 520, y: 120 },
];

describe("dist", () => {
  it("computes euclidean distance", () => {
    expect(dist({ x: 0, y: 0 }, { x: 3, y: 4 })).toBe(5);
  });
});

describe("sampleSpline", () => {
  it("handles empty and single-point input", () => {
    expect(sampleSpline([])).toEqual({ points: [], cumulative: [], length: 0 });
    expect(sampleSpline([{ x: 5, y: 6 }])).toEqual({
      points: [{ x: 5, y: 6 }],
      cumulative: [0],
      length: 0,
    });
  });

  it("collapses duplicate consecutive waypoints", () => {
    const path = sampleSpline([
      { x: 5, y: 6 },
      { x: 5, y: 6 },
    ]);
    expect(path.length).toBe(0);
    expect(path.points).toHaveLength(1);
  });

  it("starts and ends exactly on the first and last waypoint", () => {
    const path = sampleSpline(curve);
    expect(path.points[0]).toEqual(curve[0]);
    expect(path.points.at(-1)).toEqual(curve[2]);
  });

  it("passes through interior waypoints", () => {
    const path = sampleSpline(curve);
    const closest = Math.min(...path.points.map((p) => dist(p, curve[1])));
    expect(closest).toBeLessThan(1e-6);
  });

  it("measures a straight line exactly", () => {
    const path = sampleSpline([
      { x: 0, y: 0 },
      { x: 100, y: 0 },
    ]);
    expect(path.length).toBeCloseTo(100, 3);
  });

  it("produces a non-decreasing cumulative length ending at total length", () => {
    const path = sampleSpline(curve, 10);
    expect(path.cumulative[0]).toBe(0);
    for (let i = 1; i < path.cumulative.length; i++) {
      expect(path.cumulative[i]).toBeGreaterThanOrEqual(path.cumulative[i - 1]);
    }
    expect(path.cumulative.at(-1)).toBe(path.length);
    // 2 segments * 10 samples + the start point
    expect(path.points).toHaveLength(21);
  });
});

describe("pointAtArcLength / pointAtT", () => {
  const path = sampleSpline(curve);

  it("clamps out-of-range inputs", () => {
    expect(pointAtArcLength(path, -50)).toEqual(curve[0]);
    expect(pointAtArcLength(path, path.length + 50)).toEqual(curve[2]);
    expect(pointAtT(path, -1)).toEqual(curve[0]);
    expect(pointAtT(path, 2)).toEqual(curve[2]);
  });

  it("returns the origin for an empty path", () => {
    expect(pointAtT(sampleSpline([]), 0.5)).toEqual({ x: 0, y: 0 });
  });

  it("interpolates linearly along a straight line", () => {
    const line = sampleSpline([
      { x: 0, y: 0 },
      { x: 200, y: 0 },
    ]);
    const mid = pointAtT(line, 0.25);
    expect(mid.x).toBeCloseTo(50, 3);
    expect(mid.y).toBeCloseTo(0, 6);
  });

  it("moves at uniform speed along a curve", () => {
    const N = 48;
    const chords: number[] = [];
    let prev = pointAtT(path, 0);
    for (let i = 1; i <= N; i++) {
      const cur = pointAtT(path, i / N);
      chords.push(dist(prev, cur));
      prev = cur;
    }
    expect(Math.max(...chords) / Math.min(...chords)).toBeLessThan(1.25);
  });
});

describe("resampleByArcLength", () => {
  it("includes exact endpoints with roughly even spacing", () => {
    const line = sampleSpline([
      { x: 0, y: 0 },
      { x: 100, y: 0 },
    ]);
    const pts = resampleByArcLength(line, 10);
    expect(pts).toHaveLength(11);
    expect(pts[0]).toEqual({ x: 0, y: 0 });
    expect(pts.at(-1)!.x).toBeCloseTo(100, 6);
    for (let i = 1; i < pts.length; i++) {
      expect(dist(pts[i - 1], pts[i])).toBeCloseTo(10, 2);
    }
  });

  it("copies degenerate paths as-is", () => {
    expect(resampleByArcLength(sampleSpline([{ x: 1, y: 2 }]), 5)).toEqual([{ x: 1, y: 2 }]);
  });
});

describe("ease", () => {
  for (const kind of ["linear", "easeInOut", "easeOut"] as const) {
    it(`${kind} maps 0->0, 1->1 and is monotonic`, () => {
      expect(ease(kind, 0)).toBeCloseTo(0, 9);
      expect(ease(kind, 1)).toBeCloseTo(1, 9);
      let prev = -Infinity;
      for (let i = 0; i <= 50; i++) {
        const v = ease(kind, i / 50);
        expect(v).toBeGreaterThanOrEqual(prev - 1e-9);
        prev = v;
      }
    });

    it(`${kind} clamps input outside [0, 1]`, () => {
      expect(ease(kind, -3)).toBeCloseTo(0, 9);
      expect(ease(kind, 4)).toBeCloseTo(1, 9);
    });
  }

  it("easeInOut is symmetric around the midpoint", () => {
    expect(ease("easeInOut", 0.5)).toBeCloseTo(0.5, 9);
    expect(ease("easeInOut", 0.2) + ease("easeInOut", 0.8)).toBeCloseTo(1, 9);
  });

  it("easeOut front-loads progress", () => {
    expect(ease("easeOut", 0.5)).toBeGreaterThan(0.5);
  });
});
