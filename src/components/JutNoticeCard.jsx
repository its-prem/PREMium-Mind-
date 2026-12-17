/** Home page card that opens the JUT notices; shows the newest one. */
import React from 'react';
import { useNavigate } from 'react-router-dom';
import { noticeDate, useJutNotices } from '../lib/jutNotices';
import './JutNoticeCard.css';

export default function JutNoticeCard() {
  const navigate = useNavigate();
  const { latest } = useJutNotices();
  const top = latest[0];

  return (
    <div className="pm-container">
      <button type="button" className="jn-card" onClick={() => navigate('/notices')}>
        <img src="/jut-logo.png" alt="" width="64" height="64" />
        <span className="jn-card-text">
          <b>JUT Notices</b>
          <small>{top ? top.title : 'Latest notices of Jharkhand University of Technology'}</small>
          {top?.date && <em>{noticeDate(top.date)}</em>}
        </span>
        <ion-icon name="chevron-forward-outline"></ion-icon>
      </button>
      <button type="button" className="jn-card jn-admit" onClick={() => navigate('/admit-card')}>
        <span className="jn-card-text">
          <b>Admit Card</b>
          <small>Get it with your registration number</small>
        </span>
        <ion-icon name="chevron-forward-outline"></ion-icon>
      </button>
    </div>
  );
}
