import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Keypad from '../tools/calc/Keypad';
import { Calculus, Constants, Convert, Equations, Graph, Matrices, NumberSystems, Statistics, Vectors } from '../tools/calc/Panels';
import { useSaved } from '../tools/calc/parts';
import { goBack } from '../lib/goBack';
import './Tools.css';
import './Calculator.css';

/* The Scientific Calculator, a page of its own (/calculator), opened from Free Tools.
   The working out is in src/lib/calc/ (engine.js: sums, more.js: equations, matrices, statistics, units).
   To add a page to it: write it in src/tools/calc/Panels.jsx and add one line to PAGES. */
const PAGES = [
  ['calc', 'Calculator', null],
  ['equations', 'Equations', Equations],
  ['matrix', 'Matrix', Matrices],
  ['vector', 'Vectors', Vectors],
  ['stats', 'Statistics', Statistics],
  ['calculus', 'Calculus', Calculus],
  ['graph', 'Graph', Graph],
  ['base', 'Binary and hex', NumberSystems],
  ['convert', 'Units', Convert],
  ['constants', 'Constants', Constants],
];

export default function Calculator() {
  const navigate = useNavigate();
  const [page, setPage] = useState('calc');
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

  const useConstant = (text) => {
    setExpr((e) => (/[\d)a-zA-Zπ!%]$/.test(e) ? `${e}×${text}` : e + text));
    setPage('calc');
  };

  return (
    <div className={`tl-page sc ${Page ? '' : 'is-fit'}`}>
      <h1 className="sc-name">Scientific Calculator</h1>
      <div className="sc-bar">
        <button type="button" className="sc-back" aria-label="Exit the calculator" onClick={() => goBack(navigate, '/tools')}>
          <ion-icon name="arrow-back-outline"></ion-icon> Exit
        </button>
      <nav className="sc-tabs" aria-label="Pages of the calculator">
        {PAGES.map(([id, text]) => (
          <button
            key={id}
            type="button"
            className={id === page ? 'is-on' : ''}
            aria-pressed={id === page}
            onClick={(e) => {
              setPage(id);
              e.currentTarget.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
            }}
          >
            {text}
          </button>
        ))}
      </nav>
      </div>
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
