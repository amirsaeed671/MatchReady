import { beforeEach, describe, expect, it } from "vitest";
import { isDrawTool, newDrill, useEditor } from "../lib/store";
import { getTemplate } from "../lib/templates";
import { DEFAULT_DURATION, DEFAULT_EASING } from "../lib/types";

const get = () => useEditor.getState();
const temporal = () => useEditor.temporal.getState();

beforeEach(() => {
  const d = newDrill();
  get().loadDrill(d, null);
  temporal().clear();
});

describe("newDrill", () => {
  it("creates an empty drill with one step", () => {
    const d = newDrill("Warm-up");
    expect(d.name).toBe("Warm-up");
    expect(d.schemaVersion).toBe(1);
    expect(d.entities).toEqual([]);
    expect(d.steps).toHaveLength(1);
  });
});

describe("isDrawTool", () => {
  it("recognises draw tools only", () => {
    expect(isDrawTool("pass")).toBe(true);
    expect(isDrawTool("dribble")).toBe(true);
    expect(isDrawTool("select")).toBe(false);
    expect(isDrawTool("cone")).toBe(false);
  });
});

describe("placeEntity", () => {
  it("auto-numbers players per team and selects the new entity", () => {
    get().placeEntity("home", 10, 10);
    get().placeEntity("home", 20, 20);
    get().placeEntity("away", 30, 30);
    const players = get().drill.entities;
    expect(players.map((p) => [p.team, p.number])).toEqual([
      ["home", 1],
      ["home", 2],
      ["away", 1],
    ]);
    expect(get().selectedId).toBe(players[2].id);
  });

  it("faces goals toward the centre", () => {
    get().placeEntity("goal", 50, 340);
    get().placeEntity("goal", 1000, 340);
    const [left, right] = get().drill.entities;
    expect(left.rotation).toBe(180);
    expect(right.rotation).toBe(0);
  });

  it("centres zones on the click point", () => {
    get().placeEntity("zone", 500, 300);
    const z = get().drill.entities[0];
    expect(z.x + z.width! / 2).toBe(500);
    expect(z.y + z.height! / 2).toBe(300);
  });

  it("ignores non-placement tools", () => {
    get().placeEntity("pass", 10, 10);
    expect(get().drill.entities).toEqual([]);
  });
});

describe("removeEntity", () => {
  it("removes actions that reference the entity and clears selection", () => {
    get().placeEntity("ball", 0, 0);
    const ballId = get().drill.entities[0].id;
    get().startDraft("pass", ballId, undefined, { x: 0, y: 0 });
    get().addDraftPoint({ x: 50, y: 0 });
    get().commitDraft();
    expect(get().drill.steps[0].actions).toHaveLength(1);

    get().removeEntity(ballId);
    expect(get().drill.entities).toEqual([]);
    expect(get().drill.steps[0].actions).toEqual([]);
    expect(get().selectedId).toBeNull();
  });
});

describe("draft flow", () => {
  it("commits a draft as an action with type defaults on the active step", () => {
    get().addStep();
    const stepId = get().activeStepId;
    get().startDraft("run", "p1", undefined, { x: 0, y: 0 });
    get().addDraftPoint({ x: 10, y: 0 });
    get().addDraftPoint({ x: 20, y: 0 });
    get().popDraftPoint();
    get().commitDraft();

    expect(get().draft).toBeNull();
    const step = get().drill.steps.find((s) => s.id === stepId)!;
    expect(step.actions).toHaveLength(1);
    expect(step.actions[0]).toMatchObject({
      type: "run",
      entityId: "p1",
      path: [{ x: 0, y: 0 }, { x: 10, y: 0 }],
      duration: DEFAULT_DURATION.run,
      easing: DEFAULT_EASING.run,
    });
  });

  it("discards drafts with fewer than two points", () => {
    get().startDraft("pass", "b", undefined, { x: 0, y: 0 });
    get().popDraftPoint(); // cannot pop the start point
    expect(get().draft!.points).toHaveLength(1);
    get().commitDraft();
    expect(get().draft).toBeNull();
    expect(get().drill.steps[0].actions).toEqual([]);
  });
});

describe("steps", () => {
  it("always keeps at least one step", () => {
    const only = get().drill.steps[0].id;
    get().removeStep(only);
    expect(get().drill.steps).toHaveLength(1);
    expect(get().drill.steps[0].id).not.toBe(only);
    expect(get().activeStepId).toBe(get().drill.steps[0].id);
  });
});

describe("undo / redo", () => {
  it("tracks document changes only", () => {
    get().placeEntity("cone", 1, 1);
    get().setTool("pass");
    get().select(null);
    get().setPlayhead(3);
    expect(temporal().pastStates).toHaveLength(1);

    temporal().undo();
    expect(get().drill.entities).toEqual([]);
    // Ephemeral state is untouched by undo.
    expect(get().tool).toBe("pass");
    expect(get().playhead).toBe(3);

    temporal().redo();
    expect(get().drill.entities).toHaveLength(1);
  });
});

describe("loadSeed", () => {
  it("loads a template with a fresh id and reset editor state", () => {
    get().setTool("cone");
    get().setPlaying(true);
    get().loadSeed(getTemplate("rondo")!.build());
    const s = get();
    expect(s.drill.name).toBe(getTemplate("rondo")!.name);
    expect(s.drill.id).toBeTruthy();
    expect(s.savedId).toBeNull();
    expect(s.tool).toBe("select");
    expect(s.playing).toBe(false);
    expect(s.activeStepId).toBe(s.drill.steps[0].id);
  });
});
