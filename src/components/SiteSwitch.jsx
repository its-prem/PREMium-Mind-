/** A page the admin can switch off (Admin -> Notice board). */
import React from 'react';
import { Link } from 'react-router-dom';
import { useSiteConfig } from '../lib/siteConfig';
import '../pages/Tools.css';

export default function SiteSwitch({ flag, children }) {
  const site = useSiteConfig();
  if (site[flag]) return children;
  return (
    <div className="tl-page">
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
