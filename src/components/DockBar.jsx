/** The black and red bar of the Free Tools for a page with the side menu: back, the name of the page, the menu button. */
import React, { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { goBackOrHome } from '../lib/goBack';
import '../pages/Tools.css';
import './DockBar.css';

export default function DockBar({ title, sub, onOpenSidebar }) {
  const navigate = useNavigate();
  useEffect(() => {
    if (!window.location.hash) window.scrollTo({ top: 0, behavior: 'instant' }); // opened from the footer: start at the top
  }, []);
  return (
    <div className="tl-page dk-box">
      <header className="tl-top tl-dock">
        <button type="button" className="tl-back" aria-label="Back" onClick={() => goBackOrHome(navigate)}>
          <ion-icon name="arrow-back-outline"></ion-icon>
        </button>
        <div>
          <h1>{title}</h1>
          <p>{sub}</p>
        </div>
        <button type="button" className="dk-menu" aria-label="Open Navigation Menu" onClick={onOpenSidebar}>
          <i />
          <i />
          <i />
        </button>
      </header>
    </div>
  );
}
