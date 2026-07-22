"use client";

// Programmatic pitch (implementation plan §4). Rendered inside a
// listening={false} layer. All coordinates in pitch space (0..1050 x 0..680).

import { Circle, Group, Line, Rect } from "react-konva";
import { PITCH_LENGTH, PITCH_MARGIN, PITCH_WIDTH } from "@/lib/types";

const CHALK = "#e9f2e9";
const LINE_W = 3;
const STRIPES = 14;

function arcPoints(
  cx: number,
  cy: number,
  r: number,
  a0: number,
  a1: number,
  segments = 40
): number[] {
  const pts: number[] = [];
  for (let i = 0; i <= segments; i++) {
    const a = a0 + ((a1 - a0) * i) / segments;
    pts.push(cx + r * Math.cos(a), cy + r * Math.sin(a));
  }
  return pts;
}

const D = (deg: number) => (deg * Math.PI) / 180;

export function PitchMarkings() {
  const cx = PITCH_LENGTH / 2;
  const cy = PITCH_WIDTH / 2;
  const stripeW = PITCH_LENGTH / STRIPES;

  // Penalty box: 165 deep x 403 wide. Six-yard: 55 deep x 183 wide.
  const penH = 403;
  const sixH = 183;
  const penTop = cy - penH / 2;
  const sixTop = cy - sixH / 2;

  // Penalty-arc sweep: where the r=91.5 circle around the spot (x=110) exits the
  // 165-deep box => cos(a) = (165-110)/91.5.
  const arcHalf = Math.acos(55 / 91.5);

  const line = (points: number[], key?: string) => (
    <Line key={key} points={points} stroke={CHALK} strokeWidth={LINE_W} lineCap="round" />
  );

  return (
    <Group listening={false}>
      {/* Apron + base grass */}
      <Rect
        x={-PITCH_MARGIN}
        y={-PITCH_MARGIN}
        width={PITCH_LENGTH + PITCH_MARGIN * 2}
        height={PITCH_WIDTH + PITCH_MARGIN * 2}
        fill="#25623b"
      />
      {/* Mow stripes */}
      {Array.from({ length: STRIPES }, (_, i) => (
        <Rect
          key={`s${i}`}
          x={i * stripeW}
          y={0}
          width={stripeW}
          height={PITCH_WIDTH}
          fill={i % 2 === 0 ? "#2e7a48" : "#2a7043"}
        />
      ))}

      {/* Boundary + halfway */}
      <Rect x={0} y={0} width={PITCH_LENGTH} height={PITCH_WIDTH} stroke={CHALK} strokeWidth={LINE_W} />
      {line([cx, 0, cx, PITCH_WIDTH], "half")}

      {/* Center circle + spot */}
      <Circle x={cx} y={cy} radius={91.5} stroke={CHALK} strokeWidth={LINE_W} />
      <Circle x={cx} y={cy} radius={2.5} fill={CHALK} />

      {/* Left penalty + six-yard boxes */}
      <Rect x={0} y={penTop} width={165} height={penH} stroke={CHALK} strokeWidth={LINE_W} />
      <Rect x={0} y={sixTop} width={55} height={sixH} stroke={CHALK} strokeWidth={LINE_W} />
      <Circle x={110} y={cy} radius={2.5} fill={CHALK} />
      {line(arcPoints(110, cy, 91.5, -arcHalf, arcHalf), "dleft")}

      {/* Right penalty + six-yard boxes */}
      <Rect x={PITCH_LENGTH - 165} y={penTop} width={165} height={penH} stroke={CHALK} strokeWidth={LINE_W} />
      <Rect x={PITCH_LENGTH - 55} y={sixTop} width={55} height={sixH} stroke={CHALK} strokeWidth={LINE_W} />
      <Circle x={PITCH_LENGTH - 110} y={cy} radius={2.5} fill={CHALK} />
      {line(arcPoints(PITCH_LENGTH - 110, cy, 91.5, Math.PI - arcHalf, Math.PI + arcHalf), "dright")}

      {/* Corner arcs (r=10) */}
      {line(arcPoints(0, 0, 10, D(0), D(90)), "c-tl")}
      {line(arcPoints(PITCH_LENGTH, 0, 10, D(90), D(180)), "c-tr")}
      {line(arcPoints(PITCH_LENGTH, PITCH_WIDTH, 10, D(180), D(270)), "c-br")}
      {line(arcPoints(0, PITCH_WIDTH, 10, D(270), D(360)), "c-bl")}
    </Group>
  );
}
