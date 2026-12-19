/** eKalyan's public Notice Board, read by our server (server/ekalyan_notices.php). Shows nothing if it cannot be read. */
import React, { useEffect, useState } from 'react';
import { SITE_API } from '../lib/api';
import '../pages/EkalyanStatus.css';

export default function EkalyanNotices() {
  const [news, setNews] = useState(null);

  useEffect(() => {
    let cancelled = false;
    fetch(`${SITE_API}/ekalyan_notices.php`, { mode: 'cors', credentials: 'omit' })
      .then((r) => r.json())
      .then((d) => !cancelled && d.status === 'success' && d.items?.length && setNews(d))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  if (!news) return null;
  const date = new Date(news.fetched);
  return (
    <section className="ek-own">
      <h3>eKalyan notice board</h3>
      <ul className="ek-news">
        {news.items.map((line, i) => (
          <li key={i}>{line}</li>
        ))}
      </ul>
      <small>From the official eKalyan website{Number.isNaN(date.getTime()) ? '' : `, read on ${date.toLocaleDateString('en-IN')}`}.</small>
    </section>
  );
}
