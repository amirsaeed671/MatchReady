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
        <div className="foot-copy">
          <span>
            Made with <span className="foot-heart" aria-label="love">♥</span> by Amir Ali
          </span>
          <span className="foot-note">
            MatchReady is local-first — your drills stay in your browser.
          </span>
        </div>
        <nav className="foot-links" aria-label="Creator links">
          <a
            href="https://github.com/amirsaeed671"
            target="_blank"
            rel="noopener noreferrer"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="currentColor"
                d="M12 .7a11.5 11.5 0 0 0-3.64 22.41c.58.11.79-.25.79-.56v-2.23c-3.22.7-3.9-1.37-3.9-1.37-.53-1.34-1.29-1.7-1.29-1.7-1.05-.72.08-.71.08-.71 1.17.08 1.78 1.2 1.78 1.2 1.04 1.78 2.72 1.27 3.38.97.1-.75.4-1.27.74-1.56-2.57-.29-5.27-1.28-5.27-5.68 0-1.26.45-2.28 1.19-3.09-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.16 1.18A10.98 10.98 0 0 1 12 6.13c.98 0 1.95.13 2.87.38 2.2-1.49 3.16-1.18 3.16-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.83 1.19 3.09 0 4.41-2.71 5.38-5.29 5.67.42.36.79 1.06.79 2.14v3.27c0 .31.21.67.8.56A11.5 11.5 0 0 0 12 .7Z"
              />
            </svg>
            GitHub
          </a>
          <a href="https://amir-ali.me" target="_blank" rel="noopener noreferrer">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="9.5" />
              <path d="M2.8 12h18.4M12 2.5c2.4 2.6 3.7 5.8 3.7 9.5S14.4 18.9 12 21.5M12 2.5C9.6 5.1 8.3 8.3 8.3 12s1.3 6.9 3.7 9.5" />
            </svg>
            Portfolio
          </a>
        </nav>
      </footer>
    </div>
  );
}
