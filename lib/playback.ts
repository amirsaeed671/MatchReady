// ---------------------------------------------------------------------------
// Playback engine (implementation plan §2)
//
// Playback is a PURE FUNCTION OF TIME. compileDrill() precomputes sampled
// splines and per-action timing; positionsAt() maps a time to entity positions.
// Both the live rAF player and the GIF exporter call positionsAt, so what you
// preview is exactly what you export. No side effects, no accumulated state.
//
// Steps run SEQUENTIALLY with a fixed gap; a step's duration is the max of its
// actions' durations; actions within a step run in PARALLEL.
// ---------------------------------------------------------------------------

import { ease, pointAtT, sampleSpline, type SampledPath } from "./geometry";
import { STEP_GAP, type Action, type Drill, type Point } from "./types";

/** How far ahead of the dribbling player the carried ball sits (pitch units). */
export const DRIBBLE_BALL_LEAD = 18;

const MIN_ACTION_DURATION = 0.05;

export interface CompiledAction {
  action: Action;
  sampled: SampledPath;
  /** Absolute start time on the drill timeline (seconds). */
  start: number;
  /** Absolute end time on the drill timeline (seconds). */
  end: number;
}

export interface CompiledStep {
  index: number;
  start: number;
  end: number;
  duration: number;
}

export interface CompiledDrill {
  duration: number;
  actions: CompiledAction[];
  steps: CompiledStep[];
  basePositions: Map<string, Point>;
}

export function compileDrill(drill: Drill): CompiledDrill {
  const basePositions = new Map<string, Point>();
  for (const e of drill.entities) basePositions.set(e.id, { x: e.x, y: e.y });

  const actions: CompiledAction[] = [];
  const steps: CompiledStep[] = [];
  let cursor = 0;

  drill.steps.forEach((step, index) => {
    const stepDuration = step.actions.reduce(
      (max, a) => Math.max(max, Math.max(MIN_ACTION_DURATION, a.duration)),
      0
    );
    const start = cursor;
    const end = start + stepDuration;
    steps.push({ index, start, end, duration: stepDuration });

    for (const action of step.actions) {
      actions.push({
        action,
        sampled: sampleSpline(action.path),
        start,
        end: start + Math.max(MIN_ACTION_DURATION, action.duration),
      });
    }

    cursor = end + STEP_GAP;
  });

  // Drill ends at the last step's end (trailing gap is not counted).
  const duration = steps.length ? steps[steps.length - 1].end : 0;

  return { duration, actions, steps, basePositions };
}

/**
 * Entity positions at absolute time `t`. Actions are applied in chronological
 * order; an entity sits at its base position until its first action starts, then
 * follows each action's eased, arc-length-uniform progress, holding the end
 * point once the action completes.
 */
export function positionsAt(
  compiled: CompiledDrill,
  t: number
): Map<string, Point> {
  const positions = new Map<string, Point>();
  for (const [id, p] of compiled.basePositions) positions.set(id, { ...p });

  // Stable chronological order (compiled.actions is already emitted in step order).
  const ordered = [...compiled.actions].sort((a, b) => a.start - b.start);

  for (const ca of ordered) {
    if (t <= ca.start) continue;
    const span = ca.end - ca.start;
    const raw = span > 0 ? (t - ca.start) / span : 1;
    const eased = ease(ca.action.easing, Math.min(1, raw));

    const p = pointAtT(ca.sampled, eased);
    positions.set(ca.action.entityId, p);

    if (ca.action.type === "dribble" && ca.action.ballId) {
      positions.set(
        ca.action.ballId,
        offsetAhead(ca.sampled, eased, DRIBBLE_BALL_LEAD)
      );
    }
  }

  return positions;
}

/** A point `lead` units ahead of the position at parameter t, along travel direction. */
function offsetAhead(path: SampledPath, t: number, lead: number): Point {
  const p = pointAtT(path, t);
  const dir = tangentAtT(path, t);
  return { x: p.x + dir.x * lead, y: p.y + dir.y * lead };
}

/** Unit tangent (direction of travel) at parameter t. */
function tangentAtT(path: SampledPath, t: number): Point {
  const h = 0.02;
  const a = pointAtT(path, Math.max(0, t - h));
  const b = pointAtT(path, Math.min(1, t + h));
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy);
  if (len < 1e-6) return { x: 1, y: 0 };
  return { x: dx / len, y: dy / len };
}
