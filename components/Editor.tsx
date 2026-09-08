"use client";

// Editor orchestrator (implementation plan §4). Owns the stage ref, playback,
// undo/redo, save (with thumbnail) and GIF export; wires the panels together.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useStore } from "zustand";
import type Konva from "konva";
import { compileDrill } from "@/lib/playback";
import { getDrill, saveDrill } from "@/lib/db";
import { getTemplate } from "@/lib/templates";
import { newDrill, useEditor } from "@/lib/store";
import { exportGif } from "./gifExport";
import { usePlayback } from "./usePlayback";
import { PitchStage } from "./PitchStage";
import { ToolRail } from "./ToolRail";
import { Timeline } from "./Timeline";
import { HintPill } from "./HintPill";

export function Editor({
  initialId,
  initialTemplate,
}: {
  initialId?: string;
  initialTemplate?: string;
}) {
  const stageRef = useRef<Konva.Stage | null>(null);
  const drill = useEditor((s) => s.drill);
  const name = useEditor((s) => s.drill.name);
  const setName = useEditor((s) => s.setName);
  const playing = useEditor((s) => s.playing);

  const compiled = useMemo(() => compileDrill(drill), [drill]);
  const { play, stop, seek, resync } = usePlayback(stageRef, compiled);

  const pastCount = useStore(useEditor.temporal, (s) => s.pastStates.length);
  const futureCount = useStore(useEditor.temporal, (s) => s.futureStates.length);

  const [saving, setSaving] = useState(false);
  const [exportProg, setExportProg] = useState<{ done: number; total: number } | null>(null);

  // --- load once on mount ---
  const loaded = useRef(false);
  useEffect(() => {
    if (loaded.current) return;
    loaded.current = true;
    let cancelled = false;
    (async () => {
      const store = useEditor.getState();
      if (initialId) {
        const rec = await getDrill(initialId);
        if (rec && !cancelled) {
          const { thumbnail: _t, ...d } = rec;
          store.loadDrill(d, rec.id);
        }
      } else if (initialTemplate) {
        const t = getTemplate(initialTemplate);
        if (t && !cancelled) store.loadSeed(t.build());
      } else {
        store.loadDrill(newDrill(), null);
      }
      useEditor.temporal.getState().clear();
    })();
    return () => {
      cancelled = true;
    };
  }, [initialId, initialTemplate]);

  // --- history helpers ---
  const afterHistory = useCallback(() => {
    requestAnimationFrame(() => resync());
    const s = useEditor.getState();
    if (!s.drill.steps.some((st) => st.id === s.activeStepId)) {
      s.setActiveStep(s.drill.steps[0]?.id ?? "");
    }
  }, [resync]);

  const doUndo = useCallback(() => {
    useEditor.temporal.getState().undo();
    afterHistory();
  }, [afterHistory]);
  const doRedo = useCallback(() => {
    useEditor.temporal.getState().redo();
    afterHistory();
  }, [afterHistory]);

  // --- keyboard shortcuts ---
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = document.activeElement as HTMLElement | null;
      const inInput =
        !!el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable);
      const meta = e.metaKey || e.ctrlKey;

      if (meta && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) doRedo();
        else doUndo();
        return;
      }
      if (inInput) return;

      const store = useEditor.getState();
      if (store.draft) {
        if (e.key === "Enter") {
          e.preventDefault();
          store.commitDraft();
        } else if (e.key === "Escape") {
          store.cancelDraft();
        } else if (e.key === "Backspace") {
          e.preventDefault();
          store.popDraftPoint();
        }
        return;
      }

      if ((e.key === "Delete" || e.key === "Backspace") && store.selectedId) {
        e.preventDefault();
        store.removeEntity(store.selectedId);
      } else if (e.key === "Escape") {
        store.select(null);
      } else if (e.key === " ") {
        e.preventDefault();
        useEditor.getState().playing ? stop() : play();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [doUndo, doRedo, play, stop]);

  // --- save ---
  const handleSave = useCallback(async () => {
    const stage = stageRef.current;
    if (!stage) return;
    stop();
    setSaving(true);
    try {
      let thumbnail: string | undefined;
      try {
        thumbnail = stage.toDataURL({ pixelRatio: 220 / Math.max(1, stage.width()) });
      } catch {
        thumbnail = undefined;
      }
      const current = useEditor.getState().drill;
      const rec = await saveDrill(current, thumbnail);
      useEditor.getState().markSaved(rec.id, rec.updatedAt);
      window.history.replaceState(null, "", `/editor?id=${rec.id}`);
    } finally {
      setSaving(false);
    }
  }, [stop]);

  // --- export ---
  const handleExport = useCallback(async () => {
    const stage = stageRef.current;
    if (!stage) return;
    stop();
    useEditor.getState().select(null);
    setExportProg({ done: 0, total: 0 });
    try {
      await exportGif(
        stage,
        useEditor.getState().drill,
        (done, total) => setExportProg({ done, total }),
        useEditor.getState().hideMovementLines
      );
    } finally {
      setExportProg(null);
    }
  }, [stop]);

  const exporting = exportProg !== null;

  return (
    <div className="editor">
      <header className="topbar">
        <a className="brand" href="/" title="Back to library">
          ◆ MatchReady
        </a>
        <input
          className="name-input"
          value={name}
          onChange={(e) => setName(e.target.value)}
          aria-label="Drill name"
          spellCheck={false}
        />
        <div className="topbar-actions">
          <button className="btn" onClick={doUndo} disabled={pastCount === 0} title="Undo (Ctrl+Z)">
            ↩ Undo
          </button>
          <button
            className="btn"
            onClick={doRedo}
            disabled={futureCount === 0}
            title="Redo (Ctrl+Shift+Z)"
          >
            ↪ Redo
          </button>
          <button className="btn" onClick={handleSave} disabled={saving || playing}>
            {saving ? "Saving…" : "Save"}
          </button>
          <button
            className="btn btn-primary"
            onClick={handleExport}
            disabled={exporting || playing || compiled.duration <= 0}
          >
            {exporting
              ? `Exporting ${exportProg!.done}/${exportProg!.total}`
              : "Export GIF"}
          </button>
        </div>
      </header>

      <div className="editor-body">
        <ToolRail />
        <main className="canvas-area">
          <div className="canvas-wrap">
            <PitchStage stageRef={stageRef} />
            <HintPill />
          </div>
        </main>
        <Timeline play={play} stop={stop} seek={seek} duration={compiled.duration} />
      </div>
    </div>
  );
}
