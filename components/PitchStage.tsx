"use client";

// The interactive Konva stage: pitch layer (non-listening) + content layer
// (actions, entities, draft). Handles placement, path drawing and selection.

import { useCallback, useEffect, useRef, useState } from "react";
import { Group, Layer, Stage } from "react-konva";
import type Konva from "konva";
import type { KonvaEventObject } from "konva/lib/Node";
import {
  ACTION_START_KIND,
  PITCH_LENGTH,
  PITCH_MARGIN,
  PITCH_WIDTH,
  type Entity,
  type Point,
} from "@/lib/types";
import { isDrawTool, PLACE_TOOLS, useEditor } from "@/lib/store";
import { PitchMarkings } from "./PitchMarkings";
import { ActionLayer } from "./ActionLayer";
import { EntityShape } from "./entities";

const DRAW_W = PITCH_LENGTH + PITCH_MARGIN * 2;
const DRAW_H = PITCH_WIDTH + PITCH_MARGIN * 2;

function nearest(
  entities: Entity[],
  p: Point,
  match: (e: Entity) => boolean,
  maxDist: number
): Entity | null {
  let best: Entity | null = null;
  let bestD = maxDist;
  for (const e of entities) {
    if (!match(e)) continue;
    const d = Math.hypot(e.x - p.x, e.y - p.y);
    if (d <= bestD) {
      bestD = d;
      best = e;
    }
  }
  return best;
}

export function PitchStage({ stageRef }: { stageRef: React.RefObject<Konva.Stage | null> }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<Konva.Group>(null);
  const [box, setBox] = useState({ w: 960, h: 640 });

  const drill = useEditor((s) => s.drill);
  const tool = useEditor((s) => s.tool);
  const selectedId = useEditor((s) => s.selectedId);
  const activeStepId = useEditor((s) => s.activeStepId);
  const draft = useEditor((s) => s.draft);
  const playing = useEditor((s) => s.playing);
  const hideMovementLines = useEditor((s) => s.hideMovementLines);

  // Responsive sizing.
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const r = entries[0].contentRect;
      setBox({ w: Math.max(320, r.width), h: Math.max(240, r.height) });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const scale = Math.min(box.w / DRAW_W, box.h / DRAW_H);
  const stageW = DRAW_W * scale;
  const stageH = DRAW_H * scale;

  const toPitch = useCallback((): Point | null => {
    const g = contentRef.current;
    if (!g) return null;
    return g.getRelativePointerPosition();
  }, []);

  const interactive = tool === "select" && !playing;

  const handleDown = useCallback(
    (e: KonvaEventObject<MouseEvent | TouchEvent>) => {
      if (playing) return;
      const p = toPitch();
      if (!p) return;
      const store = useEditor.getState();

      if (PLACE_TOOLS.includes(tool)) {
        store.placeEntity(tool, p.x, p.y);
        return;
      }

      if (isDrawTool(tool)) {
        if (!store.draft) {
          const kind = ACTION_START_KIND[tool];
          const start = nearest(store.drill.entities, p, (en) => en.type === kind, 45);
          if (!start) return; // must begin on a ball (pass/shot) or player (run/dribble)
          let ballId: string | undefined;
          if (tool === "dribble") {
            ballId = nearest(store.drill.entities, p, (en) => en.type === "ball", 60)?.id;
          }
          store.startDraft(tool, start.id, ballId, { x: start.x, y: start.y });
        } else {
          store.addDraftPoint(p);
        }
        return;
      }

      // select tool: clicking empty space (entity clicks are cancelBubble'd) clears selection.
      if (e.target === e.target.getStage()) store.select(null);
    },
    [playing, tool, toPitch]
  );

  const handleMove = useCallback(() => {
    const store = useEditor.getState();
    if (!store.draft) return;
    const p = toPitch();
    if (p) store.setDraftCursor(p);
  }, [toPitch]);

  const handleDblClick = useCallback(() => {
    const store = useEditor.getState();
    if (!store.draft) return;
    // dblclick fired two mousedowns at the same spot; drop the duplicate waypoint.
    store.popDraftPoint();
    store.commitDraft();
  }, []);

  const cursor = playing
    ? "default"
    : PLACE_TOOLS.includes(tool) || isDrawTool(tool)
      ? "crosshair"
      : "default";

  return (
    <div ref={containerRef} className="stage-host">
      <Stage
        ref={stageRef}
        width={stageW}
        height={stageH}
        style={{ cursor }}
        onMouseDown={handleDown}
        onTouchStart={handleDown}
        onMouseMove={handleMove}
        onDblClick={handleDblClick}
        onDblTap={handleDblClick}
      >
        <Layer listening={false} scaleX={scale} scaleY={scale}>
          <Group x={PITCH_MARGIN} y={PITCH_MARGIN}>
            <PitchMarkings />
          </Group>
        </Layer>

        <Layer scaleX={scale} scaleY={scale}>
          <Group ref={contentRef} x={PITCH_MARGIN} y={PITCH_MARGIN}>
            <ActionLayer
              steps={drill.steps}
              activeStepId={activeStepId}
              draft={draft}
              playing={playing}
              hideMovementLines={hideMovementLines}
            />
            {drill.entities.map((entity) => (
              <EntityShape
                key={entity.id}
                entity={entity}
                selected={!playing && selectedId === entity.id}
                draggable={interactive}
                onSelect={(id) => interactive && useEditor.getState().select(id)}
                onDragStart={(id) => useEditor.getState().select(id)}
                onDragEnd={(id, x, y) => useEditor.getState().updateEntity(id, { x, y })}
              />
            ))}
          </Group>
        </Layer>
      </Stage>
    </div>
  );
}
