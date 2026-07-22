// ---------------------------------------------------------------------------
// Ship-these-four templates (implementation plan §7)
//
// Authored as code with small builder helpers; coordinates in pitch space
// (1050 x 680). A template returns a "seed" (drill without id/timestamps);
// loading one mints a fresh drill id and clears undo history.
// ---------------------------------------------------------------------------

import { nanoid } from "nanoid";
import {
  DEFAULT_DURATION,
  DEFAULT_EASING,
  type Action,
  type ActionType,
  type Drill,
  type Easing,
  type Entity,
  type Point,
  type Step,
} from "./types";

export type DrillSeed = Omit<Drill, "id" | "createdAt" | "updatedAt">;

// --- builders --------------------------------------------------------------

function player(team: "home" | "away", number: number, x: number, y: number): Entity {
  return { id: nanoid(), type: "player", team, number, x, y };
}
function keeper(x: number, y: number): Entity {
  return { id: nanoid(), type: "player", team: "keeper", number: 1, x, y };
}
function ball(x: number, y: number): Entity {
  return { id: nanoid(), type: "ball", x, y };
}
function cone(x: number, y: number): Entity {
  return { id: nanoid(), type: "cone", x, y };
}
function goal(x: number, y: number, rotation = 0): Entity {
  return { id: nanoid(), type: "goal", x, y, rotation };
}
function act(
  type: ActionType,
  entityId: string,
  path: Point[],
  opts: { duration?: number; easing?: Easing; ballId?: string } = {}
): Action {
  return {
    id: nanoid(),
    type,
    entityId,
    ballId: opts.ballId,
    path,
    duration: opts.duration ?? DEFAULT_DURATION[type],
    easing: opts.easing ?? DEFAULT_EASING[type],
  };
}
function step(...actions: Action[]): Step {
  return { id: nanoid(), actions };
}
function p(x: number, y: number): Point {
  return { x, y };
}

// --- 1. Rondo 4v2 ----------------------------------------------------------
// 4 passers on a circle around center, 2 defenders inside, corner cones.
// The ball is passed around the ring; it ends near where it started (a loop).
function rondo(): DrillSeed {
  const cx = 525;
  const cy = 340;
  const r = 130;
  const top = player("home", 1, cx, cy - r);
  const right = player("home", 2, cx + r, cy);
  const bottom = player("home", 3, cx, cy + r);
  const left = player("home", 4, cx - r, cy);
  const d1 = player("away", 1, cx - 30, cy - 20);
  const d2 = player("away", 2, cx + 30, cy + 20);
  const b = ball(top.x, top.y);

  const cones = [
    cone(cx - r - 40, cy - r - 40),
    cone(cx + r + 40, cy - r - 40),
    cone(cx + r + 40, cy + r + 40),
    cone(cx - r - 40, cy + r + 40),
  ];

  return {
    schemaVersion: 1,
    name: "Rondo 4v2",
    pitch: "full",
    entities: [top, right, bottom, left, d1, d2, b, ...cones],
    steps: [
      step(
        act("pass", b.id, [p(top.x, top.y), p(right.x, right.y)]),
        act("run", d1.id, [p(d1.x, d1.y), p(cx + 40, cy - 55)])
      ),
      step(
        act("pass", b.id, [p(right.x, right.y), p(bottom.x, bottom.y)]),
        act("run", d2.id, [p(d2.x, d2.y), p(cx + 55, cy + 40)])
      ),
      step(
        act("pass", b.id, [p(bottom.x, bottom.y), p(left.x, left.y)]),
        act("run", d1.id, [p(cx + 40, cy - 55), p(cx - 55, cy + 30)])
      ),
      step(
        act("pass", b.id, [p(left.x, left.y), p(top.x, top.y)]),
        act("run", d2.id, [p(cx + 55, cy + 40), p(cx - 40, cy - 30)])
      ),
    ],
  };
}

// --- 2. Wing cross + finish ------------------------------------------------
// MF pass to winger -> winger dribbles the flank WHILE striker makes a curved
// run -> cutback pass -> shot. Keeper + goal on the right.
function wingCross(): DrillSeed {
  const mid = player("home", 8, 470, 400);
  const winger = player("home", 11, 760, 560);
  const striker = player("home", 9, 820, 300);
  const b = ball(mid.x + 6, mid.y + 6);
  const g = goal(1015, 340, 0);
  const gk = keeper(972, 340);

  const wingerEnd = p(905, 545);
  const strikerEnd = p(900, 372);

  return {
    schemaVersion: 1,
    name: "Wing cross + finish",
    pitch: "full",
    entities: [mid, winger, striker, b, g, gk],
    steps: [
      step(act("pass", b.id, [p(mid.x, mid.y), p(winger.x, winger.y)])),
      step(
        act("dribble", winger.id, [p(winger.x, winger.y), p(850, 555), wingerEnd], {
          ballId: b.id,
        }),
        act("run", striker.id, [p(striker.x, striker.y), p(840, 250), strikerEnd])
      ),
      step(act("pass", b.id, [wingerEnd, p(895, 430), strikerEnd])),
      step(act("shot", b.id, [strikerEnd, p(1000, 340)])),
    ],
  };
}

// --- 3. Slalom + shot ------------------------------------------------------
// Dribble weave through 4 cones, then shoot. Keeper + goal on the right.
function slalom(): DrillSeed {
  const startX = 330;
  const coneXs = [410, 490, 570, 650];
  const cones = coneXs.map((x) => cone(x, 340));
  const striker = player("home", 7, startX, 340);
  const b = ball(startX + 4, 344);
  const g = goal(1015, 340, 0);
  const gk = keeper(972, 340);

  const weave: Point[] = [
    p(startX, 340),
    p(coneXs[0], 300),
    p(coneXs[1], 384),
    p(coneXs[2], 300),
    p(coneXs[3], 384),
    p(735, 340),
  ];

  return {
    schemaVersion: 1,
    name: "Slalom + shot",
    pitch: "full",
    entities: [striker, b, ...cones, g, gk],
    steps: [
      step(act("dribble", striker.id, weave, { ballId: b.id, duration: 2.6 })),
      step(act("shot", b.id, [p(735, 340), p(1000, 340)])),
    ],
  };
}

// --- 4. Pass-and-follow square ---------------------------------------------
// 4 corners; pass, then follow your pass to the next corner.
function passAndFollow(): DrillSeed {
  const a = player("home", 1, 400, 220);
  const b2 = player("home", 2, 650, 220);
  const c = player("home", 3, 650, 460);
  const d = player("home", 4, 400, 460);
  const b = ball(a.x + 6, a.y + 6);

  const corner = (pl: Entity) => p(pl.x, pl.y);

  return {
    schemaVersion: 1,
    name: "Pass-and-follow square",
    pitch: "full",
    entities: [a, b2, c, d, b],
    steps: [
      step(
        act("pass", b.id, [corner(a), corner(b2)]),
        act("run", a.id, [corner(a), corner(b2)])
      ),
      step(
        act("pass", b.id, [corner(b2), corner(c)]),
        act("run", b2.id, [corner(b2), corner(c)])
      ),
      step(
        act("pass", b.id, [corner(c), corner(d)]),
        act("run", c.id, [corner(c), corner(d)])
      ),
      step(
        act("pass", b.id, [corner(d), corner(a)]),
        act("run", d.id, [corner(d), corner(a)])
      ),
    ],
  };
}

// --- registry --------------------------------------------------------------

export interface TemplateMeta {
  key: string;
  name: string;
  description: string;
  playerCount: number;
  stepCount: number;
  build: () => DrillSeed;
}

function meta(key: string, description: string, build: () => DrillSeed): TemplateMeta {
  const seed = build();
  return {
    key,
    name: seed.name,
    description,
    playerCount: seed.entities.filter((e) => e.type === "player").length,
    stepCount: seed.steps.length,
    build,
  };
}

export const TEMPLATES: TemplateMeta[] = [
  meta("rondo", "4 passers, 2 defenders, keep-away in a ring.", rondo),
  meta("wing-cross", "Build down the wing, cut it back, finish.", wingCross),
  meta("slalom", "Weave through the cones and shoot.", slalom),
  meta("pass-follow", "Pass across the square, then follow your pass.", passAndFollow),
];

export function getTemplate(key: string): TemplateMeta | undefined {
  return TEMPLATES.find((t) => t.key === key);
}
