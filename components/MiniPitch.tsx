// Lightweight SVG pitch preview for template + saved-drill cards.

import { PITCH_LENGTH, PITCH_WIDTH, type Entity } from "@/lib/types";

const TEAM: Record<string, string> = {
  home: "#d94141",
  away: "#2f6fd6",
  keeper: "#3fae5a",
};

export function MiniPitch({ entities }: { entities: Entity[] }) {
  return (
    <svg
      className="mini-pitch"
      viewBox={`0 0 ${PITCH_LENGTH} ${PITCH_WIDTH}`}
      preserveAspectRatio="xMidYMid slice"
      aria-hidden
    >
      <rect width={PITCH_LENGTH} height={PITCH_WIDTH} fill="#2b7245" />
      <rect
        x={12}
        y={12}
        width={PITCH_LENGTH - 24}
        height={PITCH_WIDTH - 24}
        fill="none"
        stroke="#e9f2e9"
        strokeWidth={4}
        opacity={0.7}
      />
      <line
        x1={PITCH_LENGTH / 2}
        y1={12}
        x2={PITCH_LENGTH / 2}
        y2={PITCH_WIDTH - 12}
        stroke="#e9f2e9"
        strokeWidth={4}
        opacity={0.7}
      />
      <circle
        cx={PITCH_LENGTH / 2}
        cy={PITCH_WIDTH / 2}
        r={80}
        fill="none"
        stroke="#e9f2e9"
        strokeWidth={4}
        opacity={0.7}
      />
      {entities.map((e) => {
        if (e.type === "player") {
          return <circle key={e.id} cx={e.x} cy={e.y} r={20} fill={TEAM[e.team ?? "home"]} />;
        }
        if (e.type === "ball") {
          return <circle key={e.id} cx={e.x} cy={e.y} r={12} fill="#fff" stroke="#111" strokeWidth={2} />;
        }
        if (e.type === "cone") {
          return (
            <polygon
              key={e.id}
              points={`${e.x},${e.y - 14} ${e.x - 11},${e.y + 10} ${e.x + 11},${e.y + 10}`}
              fill="#ff8c1a"
            />
          );
        }
        if (e.type === "goal") {
          return (
            <rect
              key={e.id}
              x={e.x - 8}
              y={e.y - 37}
              width={16}
              height={74}
              fill="rgba(245,247,242,0.5)"
              stroke="#f5f7f2"
              strokeWidth={3}
            />
          );
        }
        if (e.type === "zone") {
          return (
            <rect
              key={e.id}
              x={e.x}
              y={e.y}
              width={e.width ?? 180}
              height={e.height ?? 130}
              rx={12}
              fill="rgba(255,212,71,0.18)"
              stroke="#ffd447"
              strokeWidth={3}
              strokeDasharray="14 10"
            />
          );
        }
        return null;
      })}
    </svg>
  );
}
