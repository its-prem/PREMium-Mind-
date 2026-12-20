/**
 * A short plain-text paragraph at the bottom of the home page, for search engines and for people who wonder what the
 * site is. The questions and answers are on the Help page (Help.jsx).
 */
import React from 'react';
import { Link } from 'react-router-dom';
import './HomeSeo.css';

export default function HomeSeo() {
  return (
    <section className="hs-seo" aria-labelledby="hs-seo-title">
      <div className="hs-seo-box">
        <h2 id="hs-seo-title">Study material for Diploma and Engineering students</h2>
        <p>
          PREMium Mind brings notes, previous year question papers, important questions, the JUT syllabus, JUT notices, mock
          tests and free PDF tools together for Polytechnic and Engineering students of Jharkhand.{' '}
          <Link to="/help">Read the FAQ</Link>
        </p>
      </div>
    </section>
  );
}
