import { describe, expect, it } from "vitest";
import { sampleSpline } from "../lib/geometry";
import { arrowFromPath, arrowheadPoints, buildActionGeometry, NOTATION } from "../lib/notation";
import type { Action, ActionType } from "../lib/types";

function action(type: ActionType): Action {
  return {
    id: "a",
    type,
    entityId: "e",
    path: [
      { x: 0, y: 0 },
      { x: 200, y: 0 },
    ],
    duration: 1,
    easing: "linear",
  };
}

describe("arrowFromPath", () => {
  it("points along the direction of travel", () => {
    const right = arrowFromPath(sampleSpline([{ x: 0, y: 0 }, { x: 100, y: 0 }]));
    expect(right.tip).toEqual({ x: 100, y: 0 });
    expect(right.angle).toBeCloseTo(0, 6);

    const down = arrowFromPath(sampleSpline([{ x: 0, y: 0 }, { x: 0, y: 100 }]));
    expect(down.angle).toBeCloseTo(Math.PI / 2, 6);
  });

  it("handles degenerate paths", () => {
    expect(arrowFromPath(sampleSpline([]))).toEqual({ tip: { x: 0, y: 0 }, angle: 0 });
    expect(arrowFromPath(sampleSpline([{ x: 3, y: 4 }]))).toEqual({ tip: { x: 3, y: 4 }, angle: 0 });
  });
});

describe("arrowheadPoints", () => {
  it("returns a triangle with the tip first and wings behind it", () => {
    const pts = arrowheadPoints({ x: 100, y: 50 }, 0, 10);
    expect(pts).toHaveLength(6);
    expect(pts.slice(0, 2)).toEqual([100, 50]);
    // Both wings trail the tip and sit symmetrically about the axis.
    expect(pts[2]).toBeLessThan(100);
    expect(pts[4]).toBeLessThan(100);
    expect(pts[3] - 50).toBeCloseTo(-(pts[5] - 50), 9);
  });
});

describe("buildActionGeometry", () => {
  it("draws passes and shots as straight lines", () => {
    for (const type of ["pass", "shot"] as const) {
      const g = buildActionGeometry(action(type));
      expect(g.style).toBe(NOTATION[type]);
      const ys = g.linePoints.filter((_, i) => i % 2 === 1);
      expect(Math.max(...ys.map(Math.abs))).toBeLessThan(1e-6);
    }
  });

  it("offsets runs and dribbles into a wave bounded by the amplitude", () => {
    for (const type of ["run", "dribble"] as const) {
      const g = buildActionGeometry(action(type));
      const ys = g.linePoints.filter((_, i) => i % 2 === 1);
      const amp = NOTATION[type].amplitude!;
      const maxOff = Math.max(...ys.map(Math.abs));
      expect(maxOff).toBeGreaterThan(amp * 0.5);
      expect(maxOff).toBeLessThanOrEqual(amp + 1e-6);
    }
  });

  it("tapers waves to zero at both ends", () => {
    const g = buildActionGeometry(action("run"));
    const pts = g.linePoints;
    expect(pts[0]).toBeCloseTo(0, 6);
    expect(pts[1]).toBeCloseTo(0, 6);
    expect(pts.at(-2)!).toBeCloseTo(200, 6);
    expect(pts.at(-1)!).toBeCloseTo(0, 6);
  });

  it("places the arrow on the final waypoint", () => {
    const g = buildActionGeometry(action("pass"));
    expect(g.arrow.tip).toEqual({ x: 200, y: 0 });
    expect(g.arrow.angle).toBeCloseTo(0, 6);
  });
});
