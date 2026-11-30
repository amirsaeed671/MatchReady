# MatchReady

A 2D interactive soccer drill builder. Place players, cones, goals and zones on a
floodlit pitch, draw passes / runs / dribbles / shots as paths, play the drill back
as a smooth animation, save drills locally, and export an animated GIF.

100% client-side — no backend, no account. Drills persist in IndexedDB.

## Stack

- **Next.js 15** (App Router, TypeScript strict) — the editor is client-only
- **react-konva + konva** — 2D canvas rendering
- **Zustand + zundo** — state with undo/redo (undo tracks the document only)
- **Dexie** — IndexedDB persistence (drills carry PNG thumbnails)
- **gifenc** in a Web Worker — GIF encoding off the main thread

## Develop

```bash
npm install
npm run dev        # http://localhost:3000
npm run build      # production build
npm run typecheck  # tsc --noEmit
npm test           # vitest unit tests (lib/)
npm run validate   # headless engine invariants + a real GIF encode (no browser)
```

## How it works

Playback is a **pure function of time**. `compileDrill()` precomputes arc-length
parameterised Catmull-Rom splines and per-action timing; `positionsAt(t)` maps a
time to entity positions. Both the live rAF player and the GIF exporter call
`positionsAt`, so **what you preview is exactly what you export**.

- Logical pitch space is `1050 × 680`; the stage scales to fit.
- Steps run sequentially (0.25s gap); actions within a step run in parallel.
- Positions are written imperatively to Konva nodes inside one rAF loop — React
  re-renders only the scrubber. This is the smoothness requirement.

## Decisions

### Playback is a pure function of time

The core choice: **an entity's position is computed from `t`, never stepped
forward frame by frame.**

```ts
const compiled = compileDrill(drill);    // once, when the drill changes
const positions = positionsAt(compiled, t); // any t, any order, no side effects
```

`compileDrill()` does the expensive work up front: each action's waypoints
become an arc-length sampled spline, and every action gets an absolute
`start`/`end` on the drill timeline. `positionsAt()` then only has to ask, for
each action, "how far through am I at `t`?", apply easing, and look up the
point at that fraction of the path's length.

The alternative — an animation loop that nudges entities by `velocity × dt`
each frame — is the obvious first approach, and it has costs this design avoids:

| Concern | Frame-stepped (`pos += v·dt`) | Time-based (`positionsAt(t)`) |
|---|---|---|
| Scrubbing / seeking | Replay from 0 up to the target | Evaluate once at the target |
| Preview vs. export | Different frame rates drift apart | Same function, identical frames |
| Dropped frames / slow tabs | Error accumulates | Next frame is exactly right |
| Pause, reverse, loop | State to save and restore | Just choose a different `t` |
| Testing | Needs a running loop | Plain assertions, no browser |

What that buys in practice:

- **What you preview is what you export.** The live rAF player
  (`components/usePlayback.ts`) and the GIF exporter
  (`components/gifExport.ts`) both call `positionsAt`. The player reads `t`
  from the wall clock; the exporter steps `t` evenly from 0 to the drill's
  duration, one value per frame. A 15 fps GIF and a 120 Hz preview therefore
  show the same motion.
- **The scrubber is free.** `seek(t)` is just `positionsAt(t)` applied to the
  stage. Nothing has to be replayed to get there.
- **The engine is testable headlessly.** `npm test` and `npm run validate`
  assert positions at chosen times, and `validate` encodes a real GIF, all
  without a browser.
- **The data model stays a plain document.** A drill is data (entities, steps,
  actions with waypoints and durations); timing is derived when it is compiled.
  Saved drills store no animation state.

The trade-off is that effects which depend on history (collisions, physics,
reacting to where a ball actually ended up) do not fit this model. Each action
is authored as a path and a duration, so a drill is choreography rather than
simulation. For a coaching diagram that is the right trade.

### Arc-length parameterisation for uniform speed

A Catmull-Rom spline's own parameter does not move at constant speed: points
bunch up on tight curves, so a player would visibly speed up and slow down.
Paths are therefore sampled densely and indexed by **cumulative arc length**;
`pointAtT(path, 0.5)` really is halfway along the path. Easing is then applied
on top deliberately (`easeOut` for balls, `easeInOut` for players) rather than
appearing by accident. The splines are centripetal (α = 0.5), which avoids
cusps and loops when waypoints are uneven.

### Steps run in sequence, actions in parallel

A drill is a list of steps; a step's length is its longest action, and steps are
separated by a fixed 0.25 s gap. This matches how coaches talk through a drill
("first the pass and the overlap together, then the cross") and means timing
never has to be authored by hand. It also keeps `compileDrill` a single linear
pass.

### React renders the editor; the animation loop writes to Konva directly

During playback, positions are written straight to Konva nodes inside one
`requestAnimationFrame` loop and the stage is redrawn in a batch. Pushing 60
position updates a second through React state would re-render the whole stage
tree; this way React re-renders only the scrubber. Editing (dragging,
selecting) still goes through the Zustand store as normal.

### Undo tracks the document only

zundo's `partialize` limits history to the `drill`. Switching tools, changing
selection or moving the playhead is never undoable, so **Undo** always reverts
a change to the drill itself.

### Client-only, no backend

Drills are saved to IndexedDB with Dexie. IndexedDB rather than `localStorage`,
because every drill carries a PNG thumbnail and those exceed `localStorage`
limits quickly. No accounts and no server keeps the app free to host as a
static site and private by default. GIF encoding runs in a Web Worker with
`gifenc`, so exporting doesn't freeze the editor.

## Key modules

| Path | Responsibility |
|---|---|
| `lib/types.ts` | Data model (Entity, Action, Step, Drill) |
| `lib/geometry.ts` | Splines, arc-length sampling, easing |
| `lib/playback.ts` | `compileDrill` / `positionsAt` |
| `lib/notation.ts` | Coaching line styles (squiggle / zigzag / arrowheads) |
| `lib/store.ts` | Zustand + zundo editor store |
| `lib/db.ts` | Dexie persistence |
| `lib/templates.ts` | The four built-in drills |
| `components/` | Konva stage, entities, timeline, GIF export |
| `scripts/validate.ts` | Headless engine regression guard |
| `tests/` | Vitest unit tests for geometry, playback, notation, store, templates |
| `.github/workflows/ci.yml` | CI: typecheck, tests, engine validation, build |

## License

[MIT](./LICENSE)
