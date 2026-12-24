/** A page the admin can switch off (Admin -> Notice board). */
import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { goBackOrHome } from '../lib/goBack';
import { useSiteConfig } from '../lib/siteConfig';
import '../pages/Tools.css';

export default function SiteSwitch({ flag, children }) {
  const site = useSiteConfig();
  const navigate = useNavigate();
  if (site[flag]) return children;
  return (
    <div className="tl-page tl-home">
      <header className="tl-top tl-dock">
        <button type="button" className="tl-back" aria-label="Back" onClick={() => goBackOrHome(navigate)}>
          <ion-icon name="arrow-back-outline"></ion-icon>
        </button>
        <div>
          <h1>PREMium Mind</h1>
          <p>This page is closed</p>
        </div>
        <img className="tl-logo" src="/small-logo.png?v=2" alt="" />
      </header>
      <main className="tl-wrap">
        <div className="tl-panel">
          <h2>Not available right now</h2>
          <p className="tl-help">This page is closed at the moment. Please check again later.</p>
          <Link className="tl-btn" to="/">
            Home
          </Link>
        </div>
      </main>
    </div>
  );
}
