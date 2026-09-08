// ---------------------------------------------------------------------------
// Editor store: Zustand + zundo (implementation plan §1, §4)
//
// zundo's `partialize` restricts undo/redo history to the DOCUMENT (`drill`)
// only -- ephemeral editor state (tool, selection, playback, draft) is never
// tracked, so undo never rewinds a tool switch or a selection.
// ---------------------------------------------------------------------------

import { nanoid } from "nanoid";
import { create } from "zustand";
import { temporal } from "zundo";
import {
  DEFAULT_DURATION,
  DEFAULT_EASING,
  PITCH_LENGTH,
  type Action,
  type ActionType,
  type Drill,
  type Entity,
  type Point,
  type Step,
} from "./types";
import type { DrillSeed } from "./templates";

export type Tool =
  | "select"
  | "home"
  | "away"
  | "keeper"
  | "ball"
  | "cone"
  | "goal"
  | "zone"
  | "pass"
  | "run"
  | "dribble"
  | "shot";

export const PLACE_TOOLS: Tool[] = ["home", "away", "keeper", "ball", "cone", "goal", "zone"];
export const DRAW_TOOLS: Tool[] = ["pass", "run", "dribble", "shot"];

export function isDrawTool(t: Tool): t is Extract<Tool, ActionType> {
  return t === "pass" || t === "run" || t === "dribble" || t === "shot";
}

export interface Draft {
  type: ActionType;
  entityId: string;
  ballId?: string;
  points: Point[];
  cursor: Point | null;
}

export function newDrill(name = "Untitled drill"): Drill {
  const now = Date.now();
  return {
    id: nanoid(),
    schemaVersion: 1,
    name,
    pitch: "full",
    entities: [],
    steps: [{ id: nanoid(), actions: [] }],
    createdAt: now,
    updatedAt: now,
  };
}

interface EditorState {
  drill: Drill;

  // ephemeral (not tracked by undo)
  tool: Tool;
  selectedId: string | null;
  activeStepId: string;
  draft: Draft | null;
  playing: boolean;
  playhead: number;
  /** Hide coaching paths during playback and GIF export (editing stays unchanged). */
  hideMovementLines: boolean;
  /** DB id under which this drill is saved (null = never saved). */
  savedId: string | null;

  // --- ephemeral setters ---
  setTool: (tool: Tool) => void;
  select: (id: string | null) => void;
  setActiveStep: (id: string) => void;
  setPlaying: (playing: boolean) => void;
  setPlayhead: (t: number) => void;
  setHideMovementLines: (hide: boolean) => void;

  // --- document mutations (tracked) ---
  setName: (name: string) => void;
  placeEntity: (tool: Tool, x: number, y: number) => void;
  updateEntity: (id: string, patch: Partial<Entity>) => void;
  removeEntity: (id: string) => void;
  addStep: () => void;
  removeStep: (id: string) => void;
  updateAction: (stepId: string, actionId: string, patch: Partial<Action>) => void;
  removeAction: (stepId: string, actionId: string) => void;

  // --- draft flow ---
  startDraft: (type: ActionType, entityId: string, ballId: string | undefined, start: Point) => void;
  addDraftPoint: (p: Point) => void;
  setDraftCursor: (p: Point | null) => void;
  popDraftPoint: () => void;
  commitDraft: () => void;
  cancelDraft: () => void;

  // --- lifecycle ---
  loadDrill: (drill: Drill, savedId: string | null) => void;
  loadSeed: (seed: DrillSeed) => void;
  markSaved: (savedId: string, updatedAt: number) => void;
}

function touch(drill: Drill): Drill {
  return { ...drill, updatedAt: Date.now() };
}

function nextPlayerNumber(entities: Entity[], team: "home" | "away"): number {
  const nums = entities
    .filter((e) => e.type === "player" && e.team === team && typeof e.number === "number")
    .map((e) => e.number as number);
  return nums.length ? Math.max(...nums) + 1 : 1;
}

export const useEditor = create<EditorState>()(
  temporal(
    (set, get) => ({
      drill: newDrill(),
      tool: "select",
      selectedId: null,
      activeStepId: "",
      draft: null,
      playing: false,
      playhead: 0,
      hideMovementLines: true,
      savedId: null,

      setTool: (tool) => set({ tool, draft: null, selectedId: null }),
      select: (id) => set({ selectedId: id }),
      setActiveStep: (id) => set({ activeStepId: id }),
      setPlaying: (playing) => set({ playing }),
      setPlayhead: (t) => set({ playhead: t }),
      setHideMovementLines: (hideMovementLines) => set({ hideMovementLines }),

      setName: (name) => set((s) => ({ drill: touch({ ...s.drill, name }) })),

      placeEntity: (tool, x, y) =>
        set((s) => {
          const entities = s.drill.entities;
          let entity: Entity;
          const base = { id: nanoid(), x, y };
          switch (tool) {
            case "home":
              entity = { ...base, type: "player", team: "home", number: nextPlayerNumber(entities, "home") };
              break;
            case "away":
              entity = { ...base, type: "player", team: "away", number: nextPlayerNumber(entities, "away") };
              break;
            case "keeper":
              entity = { ...base, type: "player", team: "keeper", number: 1 };
              break;
            case "ball":
              entity = { ...base, type: "ball" };
              break;
            case "cone":
              entity = { ...base, type: "cone" };
              break;
            case "goal":
              // Goals on the left half face right (rotate 180deg).
              entity = { ...base, type: "goal", rotation: x < PITCH_LENGTH / 2 ? 180 : 0 };
              break;
            case "zone":
              // x,y is the top-left; center the default box on the click point.
              entity = { ...base, type: "zone", x: x - 90, y: y - 65, width: 180, height: 130 };
              break;
            default:
              return s;
          }
          return {
            drill: touch({ ...s.drill, entities: [...entities, entity] }),
            selectedId: entity.id,
          };
        }),

      updateEntity: (id, patch) =>
        set((s) => ({
          drill: touch({
            ...s.drill,
            entities: s.drill.entities.map((e) => (e.id === id ? { ...e, ...patch } : e)),
          }),
        })),

      removeEntity: (id) =>
        set((s) => ({
          drill: touch({
            ...s.drill,
            entities: s.drill.entities.filter((e) => e.id !== id),
            steps: s.drill.steps.map((step) => ({
              ...step,
              actions: step.actions.filter((a) => a.entityId !== id && a.ballId !== id),
            })),
          }),
          selectedId: s.selectedId === id ? null : s.selectedId,
        })),

      addStep: () =>
        set((s) => {
          const step: Step = { id: nanoid(), actions: [] };
          return {
            drill: touch({ ...s.drill, steps: [...s.drill.steps, step] }),
            activeStepId: step.id,
          };
        }),

      removeStep: (id) =>
        set((s) => {
          const steps = s.drill.steps.filter((st) => st.id !== id);
          const ensured = steps.length ? steps : [{ id: nanoid(), actions: [] }];
          return {
            drill: touch({ ...s.drill, steps: ensured }),
            activeStepId: s.activeStepId === id ? ensured[0].id : s.activeStepId,
          };
        }),

      updateAction: (stepId, actionId, patch) =>
        set((s) => ({
          drill: touch({
            ...s.drill,
            steps: s.drill.steps.map((step) =>
              step.id !== stepId
                ? step
                : {
                    ...step,
                    actions: step.actions.map((a) => (a.id === actionId ? { ...a, ...patch } : a)),
                  }
            ),
          }),
        })),

      removeAction: (stepId, actionId) =>
        set((s) => ({
          drill: touch({
            ...s.drill,
            steps: s.drill.steps.map((step) =>
              step.id !== stepId
                ? step
                : { ...step, actions: step.actions.filter((a) => a.id !== actionId) }
            ),
          }),
        })),

      startDraft: (type, entityId, ballId, start) =>
        set({ draft: { type, entityId, ballId, points: [start], cursor: start } }),

      addDraftPoint: (p) =>
        set((s) => (s.draft ? { draft: { ...s.draft, points: [...s.draft.points, p] } } : s)),

      setDraftCursor: (p) => set((s) => (s.draft ? { draft: { ...s.draft, cursor: p } } : s)),

      popDraftPoint: () =>
        set((s) => {
          if (!s.draft || s.draft.points.length <= 1) return s;
          return { draft: { ...s.draft, points: s.draft.points.slice(0, -1) } };
        }),

      commitDraft: () =>
        set((s) => {
          const d = s.draft;
          if (!d || d.points.length < 2) return { draft: null };
          const action: Action = {
            id: nanoid(),
            type: d.type,
            entityId: d.entityId,
            ballId: d.ballId,
            path: d.points,
            duration: DEFAULT_DURATION[d.type],
            easing: DEFAULT_EASING[d.type],
          };
          const stepId = s.activeStepId || s.drill.steps[0]?.id;
          return {
            draft: null,
            drill: touch({
              ...s.drill,
              steps: s.drill.steps.map((step) =>
                step.id === stepId ? { ...step, actions: [...step.actions, action] } : step
              ),
            }),
          };
        }),

      cancelDraft: () => set({ draft: null }),

      loadDrill: (drill, savedId) =>
        set({
          drill,
          savedId,
          selectedId: null,
          draft: null,
          playing: false,
          playhead: 0,
          activeStepId: drill.steps[0]?.id ?? "",
          tool: "select",
        }),

      loadSeed: (seed) => {
        const now = Date.now();
        const drill: Drill = { ...seed, id: nanoid(), createdAt: now, updatedAt: now };
        get().loadDrill(drill, null);
      },

      markSaved: (savedId, updatedAt) =>
        set((s) => ({ savedId, drill: { ...s.drill, updatedAt } })),
    }),
    {
      // Undo tracks the document only.
      partialize: (state) => ({ drill: state.drill }),
      limit: 100,
      equality: (a, b) => a.drill === b.drill,
    }
  )
);

// Ensure a valid active step on first mount.
if (typeof window !== "undefined") {
  const s = useEditor.getState();
  if (!s.activeStepId && s.drill.steps[0]) {
    useEditor.setState({ activeStepId: s.drill.steps[0].id });
  }
}
