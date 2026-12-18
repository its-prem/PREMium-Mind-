/** Home page card that opens the JUT notices; shows the newest one. */
import React from 'react';
import { useNavigate } from 'react-router-dom';
import { noticeDate, useJutNotices, useOwnNotices } from '../lib/jutNotices';
import { useSiteConfig } from '../lib/siteConfig';
import './JutNoticeCard.css';

export default function JutNoticeCard() {
  const navigate = useNavigate();
  const { latest } = useJutNotices();
  const own = useOwnNotices();
  const site = useSiteConfig();
  // the newest of yours and JUT's
  const top = [own[0], latest[0]].filter(Boolean).sort((a, b) => (b.date || '').localeCompare(a.date || ''))[0];
  if (!site.noticeBoard && !site.admitCard) return null;

  return (
    <div className="pm-container">
      {site.noticeBoard && (
      <button type="button" className="jn-card" onClick={() => navigate('/notices')}>
        <img src="/jut-logo.png" alt="" width="64" height="64" />
        <span className="jn-card-text">
          <b>JUT Notices</b>
          <small>{top ? top.title : 'Latest notices of Jharkhand University of Technology'}</small>
          {top?.date && <em>{noticeDate(top.date)}</em>}
        </span>
        <ion-icon name="chevron-forward-outline"></ion-icon>
      </button>
      )}
      {site.admitCard && (
      <button type="button" className="jn-card jn-admit" onClick={() => navigate('/admit-card')}>
        <span className="jn-card-text">
          <b>Admit Card</b>
          <small>Get it with your registration number</small>
        </span>
        <ion-icon name="chevron-forward-outline"></ion-icon>
      </button>
      )}
      <button type="button" className="jn-card jn-admit" onClick={() => navigate('/ekalyan-help')}>
        <span className="jn-card-text">
          <b>Scholarship (eKalyan)</b>
          <small>See your scholarship status with an OTP</small>
        </span>
        <ion-icon name="chevron-forward-outline"></ion-icon>
      </button>
    </div>
  );
}
