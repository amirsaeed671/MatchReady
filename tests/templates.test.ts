import { describe, expect, it } from "vitest";
import { compileDrill, positionsAt } from "../lib/playback";
import { getTemplate, TEMPLATES } from "../lib/templates";
import { PITCH_LENGTH, PITCH_MARGIN, PITCH_WIDTH, type Drill } from "../lib/types";

function toDrill(key: string): Drill {
  const seed = getTemplate(key)!.build();
  return { ...seed, id: key, createdAt: 0, updatedAt: 0 };
}

describe("templates", () => {
  it("ships the four built-in drills", () => {
    expect(TEMPLATES.map((t) => t.key)).toEqual(["rondo", "wing-cross", "slalom", "pass-follow"]);
  });

  it("returns undefined for unknown keys", () => {
    expect(getTemplate("nope")).toBeUndefined();
  });

  for (const t of TEMPLATES) {
    describe(t.key, () => {
      const d = toDrill(t.key);
      const ids = new Set(d.entities.map((e) => e.id));

      it("has metadata matching its seed", () => {
        expect(t.name).toBe(d.name);
        expect(t.description.length).toBeGreaterThan(0);
        expect(t.playerCount).toBe(d.entities.filter((e) => e.type === "player").length);
        expect(t.stepCount).toBe(d.steps.length);
        expect(d.schemaVersion).toBe(1);
      });

      it("has unique entity ids", () => {
        expect(ids.size).toBe(d.entities.length);
      });

      it("only references entities that exist", () => {
        for (const step of d.steps) {
          for (const a of step.actions) {
            expect(ids.has(a.entityId)).toBe(true);
            if (a.ballId) expect(ids.has(a.ballId)).toBe(true);
            expect(a.path.length).toBeGreaterThanOrEqual(2);
            expect(a.duration).toBeGreaterThan(0);
          }
        }
      });

      it("keeps entities on the pitch", () => {
        for (const e of d.entities) {
          expect(e.x).toBeGreaterThanOrEqual(-PITCH_MARGIN);
          expect(e.x).toBeLessThanOrEqual(PITCH_LENGTH + PITCH_MARGIN);
          expect(e.y).toBeGreaterThanOrEqual(-PITCH_MARGIN);
          expect(e.y).toBeLessThanOrEqual(PITCH_WIDTH + PITCH_MARGIN);
        }
      });

      it("compiles to a sane duration", () => {
        const c = compileDrill(d);
        expect(c.duration).toBeGreaterThan(1);
        expect(c.duration).toBeLessThan(60);
        for (const p of positionsAt(c, c.duration / 2).values()) {
          expect(Number.isFinite(p.x) && Number.isFinite(p.y)).toBe(true);
        }
      });

      it("mints fresh ids on every build", () => {
        const a = t.build();
        const b = t.build();
        expect(a.entities[0].id).not.toBe(b.entities[0].id);
      });
    });
  }
});
