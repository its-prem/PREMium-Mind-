/** The whole Scientific Calculator. Used by the website's page (src/pages/Calculator.jsx) and by the phone app PREMind Calc
 *  (D:/PREMind Cal), so a change here goes into both.
 *  onExit: shows the Exit button (the app has none). name: written on top of the side bar. by: the maker, written at its end.
 *  dark + onDark: a dark mode switch in the side bar (the website has its own elsewhere).
 *  The working out is in src/lib/calc/ (engine.js: sums, natural.js: book-style writing, more.js: equations, matrices, units).
 *  To add a page: write it in Panels.jsx and add one line to PAGES. */
import React, { useEffect, useRef, useState } from 'react';
import { fromPlain } from '../../lib/calc/natural';
import { isSoundOn, playKey, setSoundOn } from '../../lib/uiSounds';
import Keypad from './Keypad';
import { Calculus, Constants, Convert, Equations, Graph, Matrices, NumberSystems, Statistics, Vectors } from './Panels';
import { useSaved } from './parts';
import '../../pages/Tools.css';
import '../../pages/Calculator.css';

// [id, name, page, sign on its key, group in the side bar]
const PAGES = [
  ['calc', 'Calculator', null, '±'],
  ['equations', 'Equations', Equations, <b>x<sup>2</sup></b>, 'Solve'],
  ['matrix', 'Matrix', Matrices, '[ ]', 'Solve'],
  ['vector', 'Vectors', Vectors, '→', 'Solve'],
  ['calculus', 'Calculus', Calculus, '∫', 'Solve'],
  ['graph', 'Graph', Graph, <svg viewBox="0 0 24 16" aria-hidden="true"><path d="M1 8c3.5-9.5 7.5-9.5 11 0s7.5 9.5 11 0" /></svg>, 'Solve'],
  ['stats', 'Statistics', Statistics, <svg viewBox="0 0 24 16" aria-hidden="true"><path d="M4 15V9M12 15V2M20 15V6" /></svg>, 'Solve'],
  ['convert', 'Units', Convert, '⇄', 'Tools'],
  ['base', 'Binary', NumberSystems, '01', 'Tools'],
  ['constants', 'Constants', Constants, 'π', 'Tools'],
];

export default function CalculatorView({ onExit, name = 'Calculator', by, dark, onDark }) {
  const [page, setPage] = useState('calc');
  const [menu, setMenu] = useState(false);
  const [sound, setSound] = useState(isSoundOn);
  const menuKey = useRef(null);
  const [expr, setExpr] = useState('');
  const [st, setSt] = useSaved('pm_calc', { vars: {}, ans: { re: 0, im: 0 } });
  const [history, setHistory] = useSaved('pm_calc_history', []);
  const [, label, Page] = PAGES.find((p) => p[0] === page);

  const close = () => {
    setMenu(false);
    menuKey.current?.focus({ preventScroll: true });
  };
  const open = (id) => {
    setPage(id);
    window.scrollTo(0, 0);
    close();
  };
  // the back key of the phone (the app asks): side bar, then history, then the other pages; false = nothing left to close
  useEffect(() => {
    window.pmCalcBack = () => {
      const past = document.querySelector('.sc-clock[aria-pressed="true"]');
      if (menu) setMenu(false);
      else if (page !== 'calc') setPage('calc');
      else if (past) past.click();
      else return false;
      return true;
    };
    return () => delete window.pmCalcBack;
  }, [menu, page]);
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
  const turnSound = () => {
    setSoundOn(!sound);
    setSound(!sound);
    if (!sound) playKey();
  };

  const useConstant = (text) => {
    const piece = fromPlain(text);
    setExpr((s) => (/[\d)a-zA-Zπ!%\ue0ff]$/.test(s) ? `${s}×${piece}` : s + piece));
    setPage('calc');
  };
  const key = ([id, text, , sign]) => (
    <button key={id} type="button" autoFocus={id === page} className={id === page ? 'is-on' : ''} aria-current={id === page ? 'page' : undefined} onClick={() => open(id)}>
      <i aria-hidden="true">{sign}</i>
      <span>{text}</span>
    </button>
  );

  return (
    <div className={`tl-page sc ${Page ? '' : 'is-fit'}`}>
      <h1 className="sc-name">Scientific Calculator</h1>
      <div className="sc-bar">
        {onExit && (
          <button type="button" className="sc-back" aria-label="Exit the calculator" onClick={onExit}>
            <ion-icon name="arrow-back-outline"></ion-icon> Exit
          </button>
        )}
        {!onExit && <b className="sc-brand">{name}</b>}
        <button ref={menuKey} type="button" className={`sc-menu ${onExit || Page ? '' : 'is-round'}`} aria-label={`Menu, ${label}`} aria-haspopup="dialog" aria-expanded={menu} onClick={() => setMenu(true)}>
          <ion-icon name="grid-outline"></ion-icon> {(onExit || Page) && label}
        </button>
      </div>
      {menu && (
        <div className="sc-side" role="dialog" aria-modal="true" aria-label="Pages of the calculator" onClick={(e) => e.target === e.currentTarget && close()} onKeyDown={sideKey}>
          <nav>
            <div className="sc-side-head">
              <b>{name}</b>
              <button type="button" aria-label="Close" onClick={close}><ion-icon name="close-outline"></ion-icon></button>
            </div>
            <div className="sc-side-main">{key(PAGES[0])}</div>
            {['Solve', 'Tools'].map((group) => (
              <section key={group}>
                <h2>{group}</h2>
                <div>{PAGES.filter((p) => p[4] === group).map(key)}</div>
              </section>
            ))}
            {onDark && (
              <button type="button" className="sc-side-sound" role="switch" aria-checked={dark} onClick={onDark}>
                <ion-icon name="moon-outline"></ion-icon> Dark mode <i />
              </button>
            )}
            <button type="button" className="sc-side-sound" role="switch" aria-checked={sound} data-no-sound onClick={turnSound}>
              <ion-icon name={sound ? 'volume-high-outline' : 'volume-mute-outline'}></ion-icon> Key sound <i />
            </button>
            {by && <p className="sc-side-by">Developed by <b>{by}</b></p>}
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
