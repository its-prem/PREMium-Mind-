/**
 * A short paragraph at the bottom of the home page, for search engines and for people who wonder what the site is.
 * The questions and answers are on the Help page (Help.jsx).
 * Card look after the "Card" by SouravBandyopadhyay on Uiverse.io (MIT License).
 */
import React from 'react';
import { Link } from 'react-router-dom';
import './HomeSeo.css';

export default function HomeSeo() {
  return (
    <section className="hs-seo" aria-labelledby="hs-seo-title">
      <Link to="/help" className="hs-card">
        <h2 id="hs-seo-title" className="hs-card-title">
          Study material for Diploma and Engineering students
        </h2>
        <p className="hs-card-desc">
          PREMium Mind brings notes, previous year question papers, important questions, the JUT syllabus, JUT notices, mock tests
          and free PDF tools together for Polytechnic and Engineering students of Jharkhand.
        </p>
        <span className="hs-card-more">Read the FAQ</span>
        <span className="hs-corner" aria-hidden="true" />
        <span className="hs-arrow" aria-hidden="true">
          &rarr;
        </span>
      </Link>
    </section>
  );
}
