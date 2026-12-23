/**
 * Search box of the home page: finds store products, syllabus subjects (also by unit / topic name)
 * and the free pages of the website. A product opens its category and scrolls to its card.
 */
import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { PRODUCTS, getCategory } from '../data/storeData';
import { SUBJECTS } from '../data/syllabus';
import { useCatalog } from '../lib/catalog';
import { useUploadedSyllabus } from '../lib/syllabusStore';
import { useSiteConfig } from '../lib/siteConfig';
import { matches } from '../lib/fuzzy';
import './HomeSearch.css';

const PAGES = [
  { to: '/syllabus', title: 'Diploma Syllabus', words: 'branch subject semester', icon: 'school-outline' },
  { to: '/mock-tests', title: 'Mock Test Series', words: 'quiz mcq practice exam', icon: 'timer-outline' },
  { to: '/tools', title: 'Free Tools', words: 'cgpa sgpa percentage calculator pdf merge compress image resize photo', icon: 'hammer-outline' },
  { to: '/calculator', title: 'Scientific Calculator', words: 'calc sin cos log equation matrix graph integration unit converter binary hex', icon: 'keypad-outline' },
  { to: '/notices', title: 'JUT Notices', words: 'notice board exam result date sheet', icon: 'notifications-outline', flag: 'noticeBoard' },
  { to: '/admit-card', title: 'JUT Admit Card', words: 'hall ticket download', icon: 'card-outline', flag: 'admitCard' },
  { to: '/app-download', title: 'Download App', words: 'android apk mobile', icon: 'phone-portrait-outline' },
];

const MAX_EACH = 6;

function findSubjects(words, fuzzy, inTopics) {
  const out = [];
  for (const s of Object.values(SUBJECTS)) {
    let hint = s.semester;
    let found = matches(`${s.title} ${s.code} syllabus`, words, fuzzy);
    if (!found && inTopics) {
      // not in the name: look for a unit or topic of this subject
      const lines = s.units.flatMap((u) => [u.title, ...u.sections.flatMap((x) => [x.heading, ...x.topics])]);
      const line = lines.find((l) => l && matches(l, words, fuzzy));
      if (line) {
        hint = line;
        found = true;
      }
    }
    // the same subject can be built in and also uploaded by the admin: show it once
    if (found && !out.some((o) => o.title.toLowerCase() === s.title.toLowerCase())) out.push({ key: `s-${s.id}`, title: s.title, hint, icon: s.icon, to: `/syllabus/${s.branches === 'all' ? 'all' : s.branches[0]}/${s.id}` });
    if (out.length >= MAX_EACH) break;
  }
  return out;
}

export default function HomeSearch({ onShowProduct }) {
  const navigate = useNavigate();
  const site = useSiteConfig();
  const { status, source } = useCatalog();
  const [text, setText] = useState('');
  const [used, setUsed] = useState(false); // the big syllabus list is fetched only when someone starts to search
  useUploadedSyllabus(used);
  const words = text.toLowerCase().split(/\s+/).filter(Boolean);
  const active = text.trim().length >= 2;

  const search = (fuzzy, inTopics = true) => {
    // only products that came from the server (the built-in list is demo data)
    const products = source === 'server'
      ? PRODUCTS.filter((p) => matches(`${p.title} ${p.desc1} ${p.desc2} ${p.badge} ${getCategory(p.category)?.title}`, words, fuzzy))
        .slice(0, MAX_EACH)
        .map((p) => ({
          key: `p-${p.id}`,
          title: p.title,
          hint: `${getCategory(p.category)?.title} · ${p.price ? `₹${p.price}` : 'Free'}`,
          icon: getCategory(p.category)?.icon,
          product: p,
        }))
      : [];
    const pages = PAGES.filter((p) => (!p.flag || site[p.flag]) && matches(`${p.title} ${p.words}`, words, fuzzy))
      .map((p) => ({ ...p, key: p.to }));
    return [
      { name: 'Store', items: products },
      { name: 'Syllabus', items: findSubjects(words, fuzzy, inTopics) },
      { name: 'Pages', items: pages },
    ].filter((g) => g.items.length);
  };

  // exact spelling first; only when that finds nothing, look for close words
  let groups = active ? search(false) : [];
  let guessed = false;
  if (active && !groups.length) {
    // close words: names first; unit and topic lines only when no name is close (they match too much)
    groups = search(true, false);
    if (!groups.length) groups = search(true);
    guessed = groups.length > 0;
  }
  const loading = active && source !== 'server' && status !== 'error';

  const open = (item) => {
    setText('');
    if (item.product) onShowProduct(item.product);
    else navigate(item.to);
  };

  return (
    <div className="hs">
      <form
        className="hs-box"
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          if (groups.length) open(groups[0].items[0]);
        }}
      >
        <ion-icon name="search-outline"></ion-icon>
        <input
          type="text"
          inputMode="search"
          enterKeyHint="search"
          value={text}
          onFocus={() => setUsed(true)}
          onChange={(e) => { setUsed(true); setText(e.target.value); }}
          onKeyDown={(e) => e.key === 'Escape' && setText('')}
          placeholder="Search notes, subjects, templates..."
          aria-label="Search the website"
          autoComplete="off"
        />
        {text && (
          <button type="button" className="hs-clear" onClick={() => setText('')} aria-label="Clear search">
            <ion-icon name="close-outline"></ion-icon>
          </button>
        )}
      </form>

      {active && (
        <div className="hs-results" aria-live="polite">
          {guessed && <p className="hs-note">No exact match. Showing close results.</p>}
          {groups.map((g) => (
            <div key={g.name} className="hs-group">
              <h4>{g.name}</h4>
              {g.items.map((item) => (
                <button key={item.key} type="button" className="hs-item" onClick={() => open(item)}>
                  <ion-icon name={item.icon || 'document-outline'}></ion-icon>
                  <span>
                    <b>{item.title}</b>
                    {item.hint && <small>{item.hint}</small>}
                  </span>
                </button>
              ))}
            </div>
          ))}
          {loading && <p className="hs-note">Loading store products...</p>}
          {!loading && !groups.length && <p className="hs-note">Nothing found for "{text.trim()}".</p>}
        </div>
      )}
    </div>
  );
}
