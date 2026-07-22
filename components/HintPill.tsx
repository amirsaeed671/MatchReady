"use client";

// Floating hint pill shown while drafting a path (implementation plan §4).

import { useEditor, isDrawTool } from "@/lib/store";

const LABEL: Record<string, string> = {
  pass: "Passing",
  run: "Running",
  dribble: "Dribbling",
  shot: "Shooting",
};

export function HintPill() {
  const draft = useEditor((s) => s.draft);
  const tool = useEditor((s) => s.tool);
  const playing = useEditor((s) => s.playing);

  if (playing) return null;

  if (draft) {
    return (
      <div className="hint-pill" role="status">
        <strong>{LABEL[draft.type]}</strong>
        <span className="hint-dot">•</span>
        Click to add waypoints
        <span className="hint-dot">•</span>
        <kbd>Enter</kbd> / double-click to finish
        <span className="hint-dot">•</span>
        <kbd>Esc</kbd> cancel
        <span className="hint-dot">•</span>
        <kbd>⌫</kbd> undo point
      </div>
    );
  }

  if (isDrawTool(tool)) {
    const target = tool === "pass" || tool === "shot" ? "a ball" : "a player";
    return (
      <div className="hint-pill" role="status">
        Click near <strong>{target}</strong> to start the {tool}
      </div>
    );
  }

  return null;
}
