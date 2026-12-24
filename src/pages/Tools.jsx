import React, { useEffect, useLayoutEffect, useState } from 'react';
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { TOOLS } from '../tools';
import CardIcon from '../components/CardIcon';
import { useSentTool } from '../tools/handoff';
import { goBack } from '../lib/goBack';
import './Tools.css';

const find = (id) => TOOLS.find((t) => t.id === id && t.Component);

/**
 * Free Tools: /tools shows the cards, /tools/<id> is the page of one tool.
 * Every tool has its own file in src/tools/ (see src/tools/index.js).
 */
export default function Tools() {
  const navigate = useNavigate();
  const { tool: id } = useParams();
  const [query] = useSearchParams();
  const tool = find(id);
  const wanted = id || query.get('tool'); // /tools?tool=split is the older address of a tool

  // Tools you have opened stay alive (just hidden), so going back to the cards never loses what you typed or uploaded.
  const [opened, setOpened] = useState([]);
  if (tool && !opened.includes(id)) setOpened([...opened, id]);

  useEffect(() => {
    document.title = `${tool ? tool.title : 'Free Tools'} | PREMium Mind`;
  }, [tool]);

  // Every tool starts at its top (going back to the cards, lib/scrollKeeper.js returns to where you were)
  useLayoutEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [tool]);

  const open = (t) => {
    if (t.to) {
      // the calculator fills the whole screen of a phone (a browser allows that only right after a tap)
      if (window.matchMedia('(pointer: coarse)').matches) document.documentElement.requestFullscreen?.().catch(() => {});
      navigate(t.to);
    } else {
      navigate(`/tools/${t.id}`, { replace: !!tool }); // from one tool to the next: "back" still leads to the cards
    }
  };

  useSentTool((to) => navigate(`/tools/${to}`, { replace: !!tool })); // "use it in Compress" on a finished file

  if (wanted && !tool) return <Navigate to={find(wanted) ? `/tools/${wanted}` : '/tools'} replace />;

  return (
    <div className="tl-page tl-home">
      <header className="tl-top tl-dock">
        <button
          type="button"
          className="tl-back"
          aria-label={tool ? 'Back to Free Tools' : 'Back to store'}
          onClick={() => goBack(navigate, tool ? '/tools' : '/')}
        >
          <ion-icon name="arrow-back-outline"></ion-icon>
        </button>
        <div>
          <h1>Free Tools {!tool && <span>{TOOLS.length}</span>}</h1>
          <p>Free for every student</p>
        </div>
        <img className="tl-logo" src="/small-logo.png?v=2" alt="" />
      </header>

      <main className={`tl-wrap ${tool ? 'tl-one' : ''}`} style={tool ? { '--tint': tool.tint } : undefined}>
        {tool ? (
          <section className="tl-hero">
            <span className="tl-hero-icon"><CardIcon id={tool.id} name={tool.icon} /></span>
            <div>
              <h2>{tool.title}</h2>
              <p>{tool.sub}</p>
            </div>
          </section>
        ) : (
          <div className="tl-grid">
            {TOOLS.map((t) => (
              <button key={t.id} type="button" className="tl-pick" style={{ '--tint': t.tint }} onClick={() => open(t)}>
                <span className="tl-pick-icon"><CardIcon id={t.id} name={t.icon} /></span>
                <b>{t.title}</b>
                <span className="tl-sub">{t.sub}</span>
                <span className="tl-chip">FREE</span>
              </button>
            ))}
          </div>
        )}

        {TOOLS.filter((t) => opened.includes(t.id)).map((t) => (
          <div key={t.id} id={`tool-${t.id}`} hidden={t !== tool}>
            <t.Component />
          </div>
        ))}

        {tool && (
          <nav className="tl-more" aria-label="Other tools">
            <h3>Other tools</h3>
            <div>
              {TOOLS.filter((t) => t !== tool).map((t) => (
                <button key={t.id} type="button" style={{ '--tint': t.tint }} onClick={() => open(t)}>
                  <span className="tl-hero-icon"><CardIcon id={t.id} name={t.icon} /></span>
                  {t.title}
                </button>
              ))}
            </div>
          </nav>
        )}
      </main>
    </div>
  );
}
