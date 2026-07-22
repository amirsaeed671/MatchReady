"use client";

// Vector entity shapes (implementation plan §4). Every entity is a Konva Group
// keyed by its id (`id={entity.id}`) so the playback loop can move it via
// stage.findOne('#' + id) without going through React.

import { Circle, Group, Line, Rect, RegularPolygon, Text } from "react-konva";
import type { KonvaEventObject } from "konva/lib/Node";
import type { Entity } from "@/lib/types";

const TEAM_FILL: Record<string, string> = {
  home: "#d94141",
  away: "#2f6fd6",
  keeper: "#3fae5a",
};

const GOAL_HALF_WIDTH = 73.2 / 2;
const GOAL_DEPTH = 24;

export interface EntityShapeProps {
  entity: Entity;
  selected: boolean;
  draggable: boolean;
  onSelect: (id: string) => void;
  onDragStart: (id: string) => void;
  onDragEnd: (id: string, x: number, y: number) => void;
}

export function EntityShape({
  entity,
  selected,
  draggable,
  onSelect,
  onDragStart,
  onDragEnd,
}: EntityShapeProps) {
  const handleDragEnd = (e: KonvaEventObject<DragEvent>) => {
    onDragEnd(entity.id, e.target.x(), e.target.y());
  };

  return (
    <Group
      id={entity.id}
      x={entity.x}
      y={entity.y}
      rotation={entity.rotation ?? 0}
      draggable={draggable}
      // Only listen in select mode; otherwise clicks pass through to the stage
      // so placement / path-snapping works even on top of an entity.
      listening={draggable}
      onMouseDown={(e) => {
        e.cancelBubble = true;
        onSelect(entity.id);
      }}
      onTap={(e) => {
        e.cancelBubble = true;
        onSelect(entity.id);
      }}
      onDragStart={() => onDragStart(entity.id)}
      onDragEnd={handleDragEnd}
    >
      {renderShape(entity)}
      {selected && <SelectionRing entity={entity} />}
    </Group>
  );
}

function renderShape(entity: Entity) {
  switch (entity.type) {
    case "player":
      return <PlayerShape entity={entity} />;
    case "ball":
      return <BallShape />;
    case "cone":
      return <ConeShape />;
    case "goal":
      return <GoalShape />;
    case "zone":
      return <ZoneShape entity={entity} />;
    default:
      return null;
  }
}

function PlayerShape({ entity }: { entity: Entity }) {
  const fill = TEAM_FILL[entity.team ?? "home"] ?? TEAM_FILL.home;
  return (
    <>
      <Circle
        radius={16}
        fill={fill}
        shadowColor="#000"
        shadowBlur={8}
        shadowOpacity={0.4}
        shadowOffsetY={2}
      />
      <Circle radius={13} stroke="#ffffff" strokeWidth={2} opacity={0.85} />
      {typeof entity.number === "number" && (
        <Text
          text={String(entity.number)}
          x={-16}
          y={-16}
          width={32}
          height={32}
          align="center"
          verticalAlign="middle"
          fontSize={15}
          fontStyle="bold"
          fill="#ffffff"
          listening={false}
        />
      )}
    </>
  );
}

function BallShape() {
  return (
    <>
      <Circle radius={8} fill="#ffffff" stroke="#1a1a1a" strokeWidth={1.2} />
      <RegularPolygon sides={5} radius={3.4} fill="#1a1a1a" rotation={-18} />
    </>
  );
}

function ConeShape() {
  return (
    <>
      <Line points={[0, -11, -8, 8, 8, 8]} closed fill="#ff8c1a" stroke="#b5610f" strokeWidth={1} />
      <Rect x={-10} y={7} width={20} height={4} cornerRadius={2} fill="#b5610f" />
    </>
  );
}

function GoalShape() {
  const h = GOAL_HALF_WIDTH;
  const d = GOAL_DEPTH / 2;
  // Net grid inside the goal mouth.
  const net: number[][] = [];
  for (let gx = -d + 4; gx < d; gx += 6) net.push([gx, -h, gx, h]);
  for (let gy = -h + 6; gy < h; gy += 8) net.push([-d, gy, d, gy]);

  return (
    <>
      <Rect x={-d} y={-h} width={d * 2} height={h * 2} fill="rgba(245,247,242,0.10)" />
      {net.map((p, i) => (
        <Line key={i} points={p} stroke="#e9f2e9" strokeWidth={0.5} opacity={0.35} listening={false} />
      ))}
      {/* Heavy chalk U-outline: opening faces the field (-x at rotation 0). */}
      <Line
        points={[-d, -h, d, -h, d, h, -d, h]}
        stroke="#f5f7f2"
        strokeWidth={3}
        lineJoin="round"
        lineCap="round"
      />
    </>
  );
}

function ZoneShape({ entity }: { entity: Entity }) {
  const w = entity.width ?? 180;
  const h = entity.height ?? 130;
  return (
    <Rect
      width={w}
      height={h}
      cornerRadius={12}
      fill="rgba(255,212,71,0.14)"
      stroke="#ffd447"
      strokeWidth={2}
      dash={[10, 7]}
    />
  );
}

function SelectionRing({ entity }: { entity: Entity }) {
  if (entity.type === "zone") {
    const w = entity.width ?? 180;
    const h = entity.height ?? 130;
    return (
      <Rect
        x={-6}
        y={-6}
        width={w + 12}
        height={h + 12}
        cornerRadius={14}
        stroke="#ffd447"
        strokeWidth={2}
        dash={[6, 5]}
        listening={false}
      />
    );
  }
  const r = entity.type === "goal" ? GOAL_HALF_WIDTH + 10 : entity.type === "ball" ? 15 : 23;
  return <Circle radius={r} stroke="#ffd447" strokeWidth={2} dash={[6, 5]} listening={false} />;
}
