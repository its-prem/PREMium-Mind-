/** Shown for an address that does not exist on the website. */
import React, { useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import '../styles/theme.css';
import './NotFound.css';

const LINKS = [
  { to: '/#our-store', title: 'Store', icon: 'cart-outline' },
  { to: '/syllabus', title: 'Syllabus', icon: 'school-outline' },
  { to: '/tools', title: 'Free Tools', icon: 'hammer-outline' },
  { to: '/mock-tests', title: 'Mock Tests', icon: 'timer-outline' },
];

export default function NotFound() {
  const navigate = useNavigate();
  const { pathname, key } = useLocation();

  useEffect(() => {
    const oldTitle = document.title;
    document.title = 'Page not found | PREMium Mind';
    // search engines must not list wrong addresses
    const meta = document.createElement('meta');
    meta.name = 'robots';
    meta.content = 'noindex';
    document.head.appendChild(meta);
    return () => {
      document.title = oldTitle;
      meta.remove();
    };
  }, []);

  return (
    <main className="nf-page">
      <div className="nf-box">
        <img src="/small-logo.png?v=2" alt="PREMium Mind" className="nf-logo" />
        <div className="nf-code" aria-label="Error 404">
          <span>4</span>
          <span className="nf-zero" aria-hidden="true">
            <ion-icon name="compass-outline"></ion-icon>
          </span>
          <span>4</span>
        </div>
        <h1>Page not found</h1>
        <p>The link is wrong, or this page has been removed.</p>
        <code className="nf-path">{pathname}</code>

        <div className="nf-actions">
          <Link to="/" className="nf-btn nf-btn-main">
            <ion-icon name="home-outline"></ion-icon> Go to Home
          </Link>
          {/* only when there is a page of this website to go back to */}
          {key !== 'default' && (
            <button type="button" className="nf-btn" onClick={() => navigate(-1)}>
              <ion-icon name="arrow-back-outline"></ion-icon> Go back
            </button>
          )}
        </div>

        <nav className="nf-links" aria-label="Popular pages">
          {LINKS.map((l) => (
            <Link key={l.to} to={l.to}>
              <ion-icon name={l.icon}></ion-icon>
              <span>{l.title}</span>
            </Link>
          ))}
        </nav>
      </div>
    </main>
  );
}
