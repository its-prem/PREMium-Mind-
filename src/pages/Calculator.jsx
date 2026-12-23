import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Keypad from '../tools/calc/Keypad';
import { Calculus, Constants, Convert, Equations, Graph, Matrices, NumberSystems, Statistics, Vectors } from '../tools/calc/Panels';
import { useSaved } from '../tools/calc/parts';
import { fromPlain } from '../lib/calc/natural';
import { goBack } from '../lib/goBack';
import './Tools.css';
import './Calculator.css';

/* The Scientific Calculator, a page of its own (/calculator), opened from Free Tools.
   The working out is in src/lib/calc/ (engine.js: sums, more.js: equations, matrices, statistics, units).
   To add a page to it: write it in src/tools/calc/Panels.jsx and add one line to PAGES. */
const PAGES = [
  ['calc', 'Calculator', null, '+−'],
  ['equations', 'Equations', Equations, 'x='],
  ['matrix', 'Matrix', Matrices, '[ ]'],
  ['vector', 'Vectors', Vectors, '→'],
  ['stats', 'Statistics', Statistics, 'x̄'],
  ['calculus', 'Calculus', Calculus, '∫'],
  ['graph', 'Graph', Graph, '∿'],
  ['base', 'Binary and hex', NumberSystems, '01'],
  ['convert', 'Units', Convert, '⇄'],
  ['constants', 'Constants', Constants, 'π'],
];

export default function Calculator() {
  const navigate = useNavigate();
  const [page, setPage] = useState('calc');
  const [menu, setMenu] = useState(false);
  const menuKey = useRef(null);
  const [expr, setExpr] = useState('');
  const [st, setSt] = useSaved('pm_calc', { vars: {}, ans: { re: 0, im: 0 } });
  const [history, setHistory] = useSaved('pm_calc_history', []);
  const [, label, Page] = PAGES.find((p) => p[0] === page);

  useEffect(() => {
    document.title = 'Scientific Calculator | PREMium Mind';
    window.scrollTo(0, 0);
    // Free Tools opens this page full screen on a phone: give the bars back when leaving
    return () => {
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    };
  }, []);

  const close = () => {
    setMenu(false);
    menuKey.current?.focus();
  };
  // Escape closes the side bar, Tab stays inside it
  const sideKey = (e) => {
    if (e.key === 'Escape') close();
    if (e.key !== 'Tab') return;
    const keys = [...e.currentTarget.querySelectorAll('button')];
    const last = e.shiftKey ? keys[0] : keys.at(-1);
    if (document.activeElement !== last) return;
    e.preventDefault();
    (e.shiftKey ? keys.at(-1) : keys[0]).focus();
  };

  const useConstant = (text) => {
    const piece = fromPlain(text);
    setExpr((s) => (/[\d)a-zA-Zπ!%\ue0ff]$/.test(s) ? `${s}×${piece}` : s + piece));
    setPage('calc');
  };

  return (
    <div className={`tl-page sc ${Page ? '' : 'is-fit'}`}>
      <h1 className="sc-name">Scientific Calculator</h1>
      <div className="sc-bar">
        <button type="button" className="sc-back" aria-label="Exit the calculator" onClick={() => goBack(navigate, '/tools')}>
          <ion-icon name="arrow-back-outline"></ion-icon> Exit
        </button>
        <button ref={menuKey} type="button" className="sc-menu" aria-haspopup="dialog" aria-expanded={menu} onClick={() => setMenu(true)}>
          <ion-icon name="grid-outline"></ion-icon> {label}
        </button>
      </div>
      {menu && (
        <div className="sc-side" role="dialog" aria-modal="true" aria-label="Pages of the calculator" onClick={(e) => e.target === e.currentTarget && close()} onKeyDown={sideKey}>
          <nav>
            <div className="sc-side-head">
              <b>Calculator</b>
              <button type="button" aria-label="Close" onClick={close}><ion-icon name="close-outline"></ion-icon></button>
            </div>
            {PAGES.map(([id, text, , mark]) => (
              <button key={id} type="button" autoFocus={id === page} className={id === page ? 'is-on' : ''} aria-current={id === page ? 'page' : undefined} onClick={() => { setPage(id); close(); }}>
                <i aria-hidden="true">{mark}</i>{text}
              </button>
            ))}
          </nav>
        </div>
      )}
      <main className={Page ? 'sc-page' : 'sc-body'} key={page}>
        {Page ? (
          <>
            <h2>{label}</h2>
            <Page onUse={useConstant} />
          </>
        ) : (
          <Keypad st={st} setSt={setSt} history={history} setHistory={setHistory} expr={expr} setExpr={setExpr} />
        )}
      </main>
    </div>
  );
}
