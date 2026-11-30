import { describe, expect, it } from "vitest";
import { dist } from "../lib/geometry";
import { compileDrill, DRIBBLE_BALL_LEAD, positionsAt } from "../lib/playback";
import { STEP_GAP, type Action, type Drill, type Entity } from "../lib/types";

function drill(entities: Entity[], steps: Action[][]): Drill {
  return {
    id: "d",
    schemaVersion: 1,
    name: "test",
    pitch: "full",
    entities,
    steps: steps.map((actions, i) => ({ id: `s${i}`, actions })),
    createdAt: 0,
    updatedAt: 0,
  };
}

const ball: Entity = { id: "ball", type: "ball", x: 0, y: 0 };
const player: Entity = { id: "p1", type: "player", team: "home", number: 7, x: 100, y: 100 };

function action(partial: Partial<Action> & Pick<Action, "id" | "entityId" | "path">): Action {
  return { type: "pass", duration: 1, easing: "linear", ...partial };
}

describe("compileDrill", () => {
  it("returns zero duration for an empty drill", () => {
    const c = compileDrill(drill([ball], []));
    expect(c.duration).toBe(0);
    expect(c.steps).toEqual([]);
    expect(c.basePositions.get("ball")).toEqual({ x: 0, y: 0 });
  });

  it("runs steps sequentially with a gap and actions in parallel", () => {
    const c = compileDrill(
      drill(
        [ball, player],
        [
          [
            action({ id: "a", entityId: "ball", path: [{ x: 0, y: 0 }, { x: 10, y: 0 }], duration: 1 }),
            action({ id: "b", entityId: "p1", type: "run", path: [{ x: 100, y: 100 }, { x: 200, y: 100 }], duration: 2 }),
          ],
          [action({ id: "c", entityId: "ball", path: [{ x: 10, y: 0 }, { x: 20, y: 0 }], duration: 0.5 })],
        ]
      )
    );

    expect(c.steps[0]).toMatchObject({ start: 0, end: 2, duration: 2 });
    expect(c.steps[1].start).toBeCloseTo(2 + STEP_GAP, 9);
    expect(c.steps[1].end).toBeCloseTo(2.5 + STEP_GAP, 9);
    // Trailing gap is not counted.
    expect(c.duration).toBeCloseTo(2.5 + STEP_GAP, 9);

    const byId = Object.fromEntries(c.actions.map((a) => [a.action.id, a]));
    expect(byId.a.start).toBe(0);
    expect(byId.b.start).toBe(0);
    expect(byId.a.end).toBe(1);
    expect(byId.b.end).toBe(2);
  });

  it("enforces a minimum action duration", () => {
    const c = compileDrill(
      drill([ball], [[action({ id: "a", entityId: "ball", path: [{ x: 0, y: 0 }, { x: 10, y: 0 }], duration: 0 })]])
    );
    expect(c.duration).toBeGreaterThan(0);
    expect(c.actions[0].end).toBeGreaterThan(c.actions[0].start);
  });

  it("does not mutate the input drill", () => {
    const d = drill([ball], [[action({ id: "a", entityId: "ball", path: [{ x: 0, y: 0 }, { x: 10, y: 0 }] })]]);
    const before = structuredClone(d);
    positionsAt(compileDrill(d), 0.5);
    expect(d).toEqual(before);
  });
});

describe("positionsAt", () => {
  const d = drill(
    [ball, player],
    [
      [action({ id: "a", entityId: "ball", path: [{ x: 0, y: 0 }, { x: 100, y: 0 }], duration: 1 })],
      [action({ id: "b", entityId: "ball", path: [{ x: 100, y: 0 }, { x: 100, y: 100 }], duration: 1 })],
    ]
  );
  const c = compileDrill(d);

  it("returns base positions at t=0 and before the start", () => {
    for (const t of [-1, 0]) {
      const pos = positionsAt(c, t);
      expect(pos.get("ball")).toEqual({ x: 0, y: 0 });
      expect(pos.get("p1")).toEqual({ x: 100, y: 100 });
    }
  });

  it("follows linear progress through an action", () => {
    const p = positionsAt(c, 0.5).get("ball")!;
    expect(p.x).toBeCloseTo(50, 3);
    expect(p.y).toBeCloseTo(0, 6);
  });

  it("holds the end point during the gap between steps", () => {
    const p = positionsAt(c, 1 + STEP_GAP / 2).get("ball")!;
    expect(p.x).toBeCloseTo(100, 6);
    expect(p.y).toBeCloseTo(0, 6);
  });

  it("chains actions across steps and ends on the final waypoint", () => {
    const end = positionsAt(c, c.duration).get("ball")!;
    expect(end.x).toBeCloseTo(100, 6);
    expect(end.y).toBeCloseTo(100, 6);
    const after = positionsAt(c, c.duration + 10).get("ball")!;
    expect(after).toEqual(end);
  });

  it("leaves entities without actions untouched", () => {
    expect(positionsAt(c, c.duration).get("p1")).toEqual({ x: 100, y: 100 });
  });

  it("is a pure function of time", () => {
    const a = positionsAt(c, 1.7);
    positionsAt(c, 0.2);
    expect(positionsAt(c, 1.7)).toEqual(a);
  });

  it("carries the ball ahead of a dribbling player", () => {
    const dd = drill(
      [ball, player],
      [[
        action({
          id: "d",
          type: "dribble",
          entityId: "p1",
          ballId: "ball",
          path: [{ x: 100, y: 100 }, { x: 300, y: 100 }],
          duration: 2,
        }),
      ]]
    );
    const pos = positionsAt(compileDrill(dd), 1);
    const pl = pos.get("p1")!;
    const b = pos.get("ball")!;
    expect(pl.x).toBeCloseTo(200, 3);
    expect(b.x - pl.x).toBeCloseTo(DRIBBLE_BALL_LEAD, 3);
    expect(b.y).toBeCloseTo(pl.y, 3);
    expect(dist(pl, b)).toBeCloseTo(DRIBBLE_BALL_LEAD, 3);
  });
});
