"use client";

// Renders committed action lines (coaching notation) and the live draft ghost.
// Placed inside the content group, behind entities.

import { Fragment } from "react";
import { Circle, Group, Line } from "react-konva";
import { arrowheadPoints, buildActionGeometry } from "@/lib/notation";
import type { Action, ActionType, Point, Step } from "@/lib/types";
import type { Draft } from "@/lib/store";

function draftAction(type: ActionType, path: Point[]): Action {
  return { id: "__draft", type, entityId: "", path, duration: 0, easing: "linear" };
}

function ActionLine({ action, opacity = 1 }: { action: Action; opacity?: number }) {
  const geo = buildActionGeometry(action);
  if (geo.linePoints.length < 4) return null;
  const { style, arrow } = geo;

  return (
    <>
      <Line
        points={geo.linePoints}
        stroke={style.color}
        strokeWidth={style.width}
        lineCap="round"
        lineJoin="round"
        opacity={opacity}
        listening={false}
      />
      {style.innerColor && (
        <Line
          points={geo.linePoints}
          stroke={style.innerColor}
          strokeWidth={style.innerWidth ?? 2}
          lineCap="round"
          lineJoin="round"
          opacity={opacity}
          listening={false}
        />
      )}
      <Line
        points={arrowheadPoints(arrow.tip, arrow.angle, style.arrowSize)}
        closed
        fill={style.color}
        opacity={opacity}
        listening={false}
      />
    </>
  );
}

export function ActionLayer({
  steps,
  activeStepId,
  draft,
  playing,
  hideMovementLines,
}: {
  steps: Step[];
  activeStepId: string;
  draft: Draft | null;
  playing: boolean;
  hideMovementLines: boolean;
}) {
  return (
    <>
      {(!playing || !hideMovementLines) && (
        <Group name="movement-lines">
          {steps.map((step) => (
            <Fragment key={step.id}>
              {step.actions.map((action) => (
                <ActionLine
                  key={action.id}
                  action={action}
                  opacity={playing || step.id === activeStepId ? 1 : 0.55}
                />
              ))}
            </Fragment>
          ))}
        </Group>
      )}

      {draft && !playing && <DraftView draft={draft} />}
    </>
  );
}

function DraftView({ draft }: { draft: Draft }) {
  const path = draft.cursor ? [...draft.points, draft.cursor] : draft.points;

  return (
    <>
      {path.length >= 2 && <ActionLine action={draftAction(draft.type, path)} opacity={0.7} />}
      {draft.points.map((pt, i) => (
        <Circle
          key={i}
          x={pt.x}
          y={pt.y}
          radius={i === 0 ? 5 : 4}
          fill={i === 0 ? "#ffd447" : "#0d1411"}
          stroke="#ffd447"
          strokeWidth={2}
          listening={false}
        />
      ))}
    </>
  );
}
