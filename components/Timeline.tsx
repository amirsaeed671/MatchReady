"use client";

// Right timeline panel (implementation plan §4): step cards with action chips
// (colored by type, editable durations), add/remove step, play/stop + scrubber.

import { NOTATION } from "@/lib/notation";
import { useEditor } from "@/lib/store";
import type { Action } from "@/lib/types";

const TYPE_LABEL: Record<Action["type"], string> = {
  pass: "Pass",
  run: "Run",
  dribble: "Dribble",
  shot: "Shot",
};

interface Props {
  play: () => void;
  stop: () => void;
  seek: (t: number) => void;
  duration: number;
}

export function Timeline({ play, stop, seek, duration }: Props) {
  const steps = useEditor((s) => s.drill.steps);
  const activeStepId = useEditor((s) => s.activeStepId);
  const playing = useEditor((s) => s.playing);
  const playhead = useEditor((s) => s.playhead);
  const hideMovementLines = useEditor((s) => s.hideMovementLines);

  const setActiveStep = useEditor((s) => s.setActiveStep);
  const addStep = useEditor((s) => s.addStep);
  const removeStep = useEditor((s) => s.removeStep);
  const updateAction = useEditor((s) => s.updateAction);
  const removeAction = useEditor((s) => s.removeAction);
  const setHideMovementLines = useEditor((s) => s.setHideMovementLines);

  return (
    <aside className="timeline">
      <div className="playback">
        <button
          className={`btn play-btn${playing ? " playing" : ""}`}
          onClick={playing ? stop : play}
          disabled={duration <= 0}
        >
          {playing ? "■ Stop" : "▶ Play"}
        </button>
        <span className="time-readout">
          {playhead.toFixed(1)}s <span className="dim">/ {duration.toFixed(1)}s</span>
        </span>
        <input
          className="scrubber"
          type="range"
          min={0}
          max={Math.max(0.01, duration)}
          step={0.01}
          value={Math.min(playhead, duration)}
          onChange={(e) => seek(parseFloat(e.target.value))}
          disabled={duration <= 0}
          aria-label="Scrub timeline"
        />
        <label className="playback-option">
          <input
            type="checkbox"
            checked={hideMovementLines}
            onChange={(e) => setHideMovementLines(e.target.checked)}
          />
          <span>Hide lines in playback &amp; export</span>
        </label>
      </div>

      <div className="steps">
        <div className="steps-head">
          <span className="tag">Steps</span>
          <span className="dim steps-note">actions in a step run together</span>
        </div>

        {steps.map((step, i) => {
          const stepDur = step.actions.reduce((m, a) => Math.max(m, a.duration), 0);
          const active = step.id === activeStepId;
          return (
            <div
              key={step.id}
              className={`step-card${active ? " active" : ""}`}
              onClick={() => setActiveStep(step.id)}
            >
              <div className="step-head">
                <span className="step-title">Step {i + 1}</span>
                <span className="dim step-dur">{stepDur.toFixed(1)}s</span>
                <button
                  className="icon-btn"
                  title="Remove step"
                  onClick={(e) => {
                    e.stopPropagation();
                    removeStep(step.id);
                  }}
                >
                  ×
                </button>
              </div>

              {step.actions.length === 0 ? (
                <p className="step-empty">Draw a pass, run, dribble or shot on the pitch.</p>
              ) : (
                <div className="chips">
                  {step.actions.map((a) => (
                    <div
                      key={a.id}
                      className="chip"
                      style={{ borderColor: NOTATION[a.type].color }}
                    >
                      <span className="chip-dot" style={{ background: NOTATION[a.type].color }} />
                      <span className="chip-label">{TYPE_LABEL[a.type]}</span>
                      <input
                        className="chip-dur"
                        type="number"
                        min={0.1}
                        step={0.1}
                        value={a.duration}
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) => {
                          const v = parseFloat(e.target.value);
                          if (!Number.isNaN(v) && v > 0) {
                            updateAction(step.id, a.id, { duration: v });
                          }
                        }}
                        aria-label={`${TYPE_LABEL[a.type]} duration in seconds`}
                      />
                      <span className="chip-unit">s</span>
                      <button
                        className="icon-btn"
                        title="Remove action"
                        onClick={(e) => {
                          e.stopPropagation();
                          removeAction(step.id, a.id);
                        }}
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}

        <button className="btn add-step" onClick={addStep}>
          + Add step
        </button>
      </div>
    </aside>
  );
}
