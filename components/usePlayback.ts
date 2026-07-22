"use client";

// Imperative playback (implementation plan §1 gotcha 6, §4).
//
// Positions are written DIRECTLY to Konva nodes inside a single rAF loop --
// never through React state. React re-renders only the scrubber (via
// setPlayhead). This is the smoothness requirement; treat it as non-negotiable.

import { useCallback, useEffect, useRef } from "react";
import type Konva from "konva";
import { positionsAt, type CompiledDrill } from "@/lib/playback";
import { useEditor } from "@/lib/store";

const HOLD_MS = 600;

export function usePlayback(
  stageRef: React.RefObject<Konva.Stage | null>,
  compiled: CompiledDrill
) {
  const rafRef = useRef<number | undefined>(undefined);
  const holdRef = useRef<number | undefined>(undefined);
  const startRef = useRef(0);
  const compiledRef = useRef(compiled);
  compiledRef.current = compiled;

  const applyAt = useCallback(
    (t: number) => {
      const stage = stageRef.current;
      if (!stage) return;
      const positions = positionsAt(compiledRef.current, t);
      for (const [id, p] of positions) {
        const node = stage.findOne("#" + id);
        if (node) node.position(p);
      }
      stage.batchDraw();
    },
    [stageRef]
  );

  const clearTimers = useCallback(() => {
    if (rafRef.current !== undefined) cancelAnimationFrame(rafRef.current);
    if (holdRef.current !== undefined) window.clearTimeout(holdRef.current);
    rafRef.current = undefined;
    holdRef.current = undefined;
  }, []);

  const stop = useCallback(() => {
    clearTimers();
    useEditor.getState().setPlaying(false);
    useEditor.getState().setPlayhead(0);
    applyAt(0); // restore base positions
  }, [applyAt, clearTimers]);

  const play = useCallback(() => {
    const duration = compiledRef.current.duration;
    if (!stageRef.current || duration <= 0) return;
    clearTimers();

    const store = useEditor.getState();
    store.setPlaying(true);
    store.select(null);
    const from = store.playhead < duration - 1e-3 ? store.playhead : 0;
    startRef.current = performance.now() - from * 1000;

    const tick = () => {
      const t = (performance.now() - startRef.current) / 1000;
      const dur = compiledRef.current.duration;
      if (t >= dur) {
        applyAt(dur);
        useEditor.getState().setPlayhead(dur);
        // Hold the last frame, then restore base positions.
        holdRef.current = window.setTimeout(() => {
          applyAt(0);
          useEditor.getState().setPlayhead(0);
          useEditor.getState().setPlaying(false);
          holdRef.current = undefined;
        }, HOLD_MS);
        rafRef.current = undefined;
        return;
      }
      applyAt(t);
      useEditor.getState().setPlayhead(t);
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
  }, [applyAt, clearTimers, stageRef]);

  /** Scrub: pauses playback and snaps to time t. */
  const seek = useCallback(
    (t: number) => {
      clearTimers();
      useEditor.getState().setPlaying(false);
      useEditor.getState().setPlayhead(t);
      applyAt(t);
    },
    [applyAt, clearTimers]
  );

  /** Re-sync every node to the store's base positions (after undo/redo). */
  const resync = useCallback(() => {
    const stage = stageRef.current;
    if (!stage) return;
    for (const e of useEditor.getState().drill.entities) {
      const node = stage.findOne("#" + e.id);
      if (node) node.position({ x: e.x, y: e.y });
    }
    stage.batchDraw();
  }, [stageRef]);

  useEffect(() => clearTimers, [clearTimers]);

  return { play, stop, seek, resync, applyAt };
}
