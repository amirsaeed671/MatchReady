// ---------------------------------------------------------------------------
// MatchReady data model (implementation plan §2)
//
// Logical pitch space is 1050 x 680 (105m x 68m, x10). Every entity coordinate
// lives in this space; the Konva stage scales to fit its container.
// ---------------------------------------------------------------------------

export const PITCH_LENGTH = 1050;
export const PITCH_WIDTH = 680;
/** Chalk apron drawn around the field of play. */
export const PITCH_MARGIN = 40;

export interface Point {
  x: number;
  y: number;
}

export type EntityType = "player" | "ball" | "cone" | "goal" | "zone";
export type Team = "home" | "away" | "keeper";

export interface Entity {
  id: string;
  type: EntityType;
  x: number;
  y: number;
  team?: Team;
  number?: number;
  rotation?: number;
  width?: number;
  height?: number;
}

export type ActionType = "pass" | "run" | "dribble" | "shot";
export type Easing = "linear" | "easeInOut" | "easeOut";

export interface Action {
  id: string;
  type: ActionType;
  /** What travels: ball for pass/shot, player for run/dribble. */
  entityId: string;
  /** Dribble only: the ball carried alongside the player (offset slightly ahead). */
  ballId?: string;
  /** Raw waypoints in pitch space; splined at render time. */
  path: Point[];
  /** Seconds. */
  duration: number;
  easing: Easing;
}

/** Actions within a step run in PARALLEL. */
export interface Step {
  id: string;
  actions: Action[];
}

export type PitchKind = "full" | "half";

export interface Drill {
  id: string;
  schemaVersion: 1;
  name: string;
  pitch: PitchKind;
  entities: Entity[];
  steps: Step[];
  createdAt: number;
  updatedAt: number;
}

/** Persisted record: a drill plus a rendered thumbnail (PNG data URL). */
export interface DrillRecord extends Drill {
  thumbnail?: string;
}

// --- action presentation defaults ------------------------------------------

/** Which entity kind a draw tool must start on. */
export const ACTION_START_KIND: Record<ActionType, EntityType> = {
  pass: "ball",
  shot: "ball",
  run: "player",
  dribble: "player",
};

export const DEFAULT_EASING: Record<ActionType, Easing> = {
  pass: "easeOut",
  shot: "easeOut",
  run: "easeInOut",
  dribble: "easeInOut",
};

export const DEFAULT_DURATION: Record<ActionType, number> = {
  pass: 1.1,
  shot: 0.8,
  run: 1.6,
  dribble: 1.8,
};

/** Sequential gap inserted between steps during playback (seconds). */
export const STEP_GAP = 0.25;
