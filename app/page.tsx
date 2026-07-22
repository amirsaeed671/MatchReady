"use client";

// Landing page (implementation plan §6): hero, template grid, saved-drill grid.

import { useEffect, useState } from "react";
import { deleteDrill, listDrills } from "@/lib/db";
import { TEMPLATES } from "@/lib/templates";
import { MiniPitch } from "@/components/MiniPitch";
import type { DrillRecord } from "@/lib/types";

export default function Home() {
  const [saved, setSaved] = useState<DrillRecord[] | null>(null);

  useEffect(() => {
    listDrills().then(setSaved);
  }, []);

  const remove = async (id: string) => {
    await deleteDrill(id);
    setSaved((s) => (s ? s.filter((d) => d.id !== id) : s));
  };

  return (
    <div className="landing">
      <header className="hero">
        <div className="hero-inner">
          <span className="tag">Soccer drill builder</span>
          <h1>
            Design, animate & share <span className="accent">soccer drills</span>.
          </h1>
          <p>
            Drop players, cones and goals on a floodlit pitch. Draw passes, runs, dribbles and
            shots, then hit play to watch it flow — and export an animated GIF for your team.
          </p>
          <a className="btn btn-primary hero-cta" href="/editor">
            Start a blank drill →
          </a>
        </div>
        <div className="hero-art" aria-hidden>
          <MiniPitch entities={TEMPLATES[1].build().entities} />
        </div>
      </header>

      <section className="section">
        <h2>Templates</h2>
        <p className="section-sub">Load a ready-made drill and make it your own.</p>
        <div className="card-grid">
          {TEMPLATES.map((t) => (
            <a key={t.key} className="card" href={`/editor?template=${t.key}`}>
              <div className="card-pitch">
                <MiniPitch entities={t.build().entities} />
              </div>
              <div className="card-body">
                <h3>{t.name}</h3>
                <p>{t.description}</p>
                <div className="card-meta">
                  <span>{t.playerCount} players</span>
                  <span>•</span>
                  <span>{t.stepCount} steps</span>
                </div>
              </div>
            </a>
          ))}
        </div>
      </section>

      <section className="section">
        <h2>Your drills</h2>
        <p className="section-sub">Saved locally in your browser.</p>
        {saved === null ? (
          <p className="empty">Loading…</p>
        ) : saved.length === 0 ? (
          <p className="empty">
            No saved drills yet. Start from a template or a blank pitch, then hit Save.
          </p>
        ) : (
          <div className="card-grid">
            {saved.map((d) => (
              <div key={d.id} className="card">
                <a className="card-pitch" href={`/editor?id=${d.id}`}>
                  {d.thumbnail ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={d.thumbnail} alt={d.name} />
                  ) : (
                    <MiniPitch entities={d.entities} />
                  )}
                </a>
                <div className="card-body">
                  <h3>{d.name}</h3>
                  <div className="card-meta">
                    <span>Updated {new Date(d.updatedAt).toLocaleDateString()}</span>
                  </div>
                  <button
                    className="btn btn-danger card-delete"
                    onClick={() => remove(d.id)}
                    title="Delete drill"
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <footer className="foot">
        Drill Lab — local-first, no account needed. Your drills stay in your browser.
      </footer>
    </div>
  );
}
