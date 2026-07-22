"use client";

// Left tool rail (implementation plan §4): select, place tools, draw tools.
// The active tool stays selected for repeat placement.

import { useEditor, type Tool } from "@/lib/store";

interface ToolDef {
  tool: Tool;
  label: string;
  glyph: React.ReactNode;
}

const G = ({ children }: { children: React.ReactNode }) => (
  <svg width="22" height="22" viewBox="0 0 22 22" fill="none" aria-hidden>
    {children}
  </svg>
);

const SELECT: ToolDef = {
  tool: "select",
  label: "Select",
  glyph: (
    <G>
      <path d="M5 4l11 5-4.5 1.6L9.5 16 5 4z" fill="currentColor" />
    </G>
  ),
};

const PLACE: ToolDef[] = [
  { tool: "home", label: "Home", glyph: <G><circle cx="11" cy="11" r="7" fill="#d94141" /></G> },
  { tool: "away", label: "Away", glyph: <G><circle cx="11" cy="11" r="7" fill="#2f6fd6" /></G> },
  { tool: "keeper", label: "Keeper", glyph: <G><circle cx="11" cy="11" r="7" fill="#3fae5a" /></G> },
  { tool: "ball", label: "Ball", glyph: <G><circle cx="11" cy="11" r="6" fill="#fff" stroke="#1a1a1a" /></G> },
  { tool: "cone", label: "Cone", glyph: <G><path d="M11 4l6 13H5L11 4z" fill="#ff8c1a" /></G> },
  {
    tool: "goal",
    label: "Goal",
    glyph: <G><path d="M5 5h12v12" stroke="#f5f7f2" strokeWidth="2.2" fill="none" /></G>,
  },
  {
    tool: "zone",
    label: "Zone",
    glyph: <G><rect x="4" y="5" width="14" height="12" rx="3" stroke="#ffd447" strokeWidth="2" strokeDasharray="3 2.5" fill="rgba(255,212,71,0.14)" /></G>,
  },
];

const DRAW: ToolDef[] = [
  {
    tool: "pass",
    label: "Pass",
    glyph: <G><path d="M3 11h14m0 0l-4-3m4 3l-4 3" stroke="#f5f7f2" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" /></G>,
  },
  {
    tool: "run",
    label: "Run",
    glyph: <G><path d="M3 11q2-4 4 0t4 0 4 0m1 0l-3-2m3 2l-3 2" stroke="#ffd447" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" /></G>,
  },
  {
    tool: "dribble",
    label: "Dribble",
    glyph: <G><path d="M3 11l2-4 3 8 3-8 3 8 2-4m1 0l-3-1.5m3 1.5l-2.5 2" stroke="#ff9447" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" /></G>,
  },
  {
    tool: "shot",
    label: "Shot",
    glyph: <G><path d="M3 11h13m1 0l-5-3.5m5 3.5l-5 3.5" stroke="#ff5d5d" strokeWidth="3" fill="none" strokeLinecap="round" strokeLinejoin="round" /></G>,
  },
];

function ToolButton({ def }: { def: ToolDef }) {
  const tool = useEditor((s) => s.tool);
  const setTool = useEditor((s) => s.setTool);
  const active = tool === def.tool;
  return (
    <button
      className={`tool-btn${active ? " active" : ""}`}
      onClick={() => setTool(def.tool)}
      aria-pressed={active}
      title={def.label}
    >
      <span className="tool-glyph">{def.glyph}</span>
      <span className="tool-label">{def.label}</span>
    </button>
  );
}

export function ToolRail() {
  return (
    <aside className="tool-rail">
      <div className="tool-group">
        <ToolButton def={SELECT} />
      </div>
      <div className="tool-sep" />
      <div className="tool-group">
        <span className="tag tool-heading">Place</span>
        {PLACE.map((d) => (
          <ToolButton key={d.tool} def={d} />
        ))}
      </div>
      <div className="tool-sep" />
      <div className="tool-group">
        <span className="tag tool-heading">Draw</span>
        {DRAW.map((d) => (
          <ToolButton key={d.tool} def={d} />
        ))}
      </div>
    </aside>
  );
}
