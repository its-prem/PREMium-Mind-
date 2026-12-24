/**
 * What Google and the share previews read about each page: description, canonical address, robots and the
 * Open Graph tags. A single table; add a line for a new public page. Titles are set by the pages themselves
 * (only pages that have none of their own, like the home page, get it here).
 */
export const SITE_ORIGIN = 'https://premind.netlify.app'; // the address Google should list (change it if the site moves to its own domain)

export const HOME_TITLE = 'PREMium Mind | Diploma & Engineering Notes, PYQ, JUT Syllabus';
const HOME_DESC = 'Notes, previous year question papers, important questions and the official JUT syllabus for Polytechnic (diploma) and Engineering students of Jharkhand. Free PDF tools, JUT notices and mock tests.';

const PUBLIC_PAGES = [
  ['/', { title: HOME_TITLE, description: HOME_DESC }],
  ['/syllabus', { description: 'Semester wise diploma syllabus for all branches: subjects, topics and the official JUT syllabus PDFs (NEP) in one place.' }],
  ['/notices', { description: 'Latest JUT (Jharkhand University of Technology) notices: exam forms, results, timetables and admission news, with PDF links and alerts.' }],
  ['/help', { description: 'Help and FAQ: where to find diploma notes and PYQs, the JUT syllabus and notices, free PDF tools and the PREMium Mind app.' }],
  ['/tools', { description: 'Free tools for students: scientific calculator, CGPA calculator, merge, split and compress PDFs, convert images to PDF, resize images and add a watermark. No sign up.' }],
  ['/calculator', { description: 'Free online scientific calculator for diploma and engineering students: trigonometry, equations, matrix, statistics, calculus, graphs, binary and units.' }],
  ['/mock-tests', { description: 'Chapter wise online mock tests for diploma and engineering students, with timer, marking and answer review.' }],
  ['/app-download', { title: 'Download App | PREMium Mind', description: 'Download the PREMium Mind Android app: notes, PYQs and syllabus for diploma and engineering students.' }],
  ['/termcondition', { title: 'Terms & Conditions | PREMium Mind', description: 'Terms and conditions of PREMium Mind.' }],
];

// private pages that do not set a title themselves (without this the title of the page before stays)
const TITLES = { '/lecture': 'Video Lectures | PREMium Mind', '/login': 'Login | PREMium Mind', '/admit-card': 'JUT Admit Card | PREMium Mind' };

const clean = (path) => (String(path || '/').replace(/\/+$/, '') || '/');

/** { index, description, canonical, title? } for an address. Everything that is not listed is kept out of Google. */
export function seoFor(pathname) {
  let p = clean(pathname);
  if (p.startsWith('/p/') || p === '/index.html') p = '/'; // a shared product card is the home page
  if (p.startsWith('/tools/')) p = '/tools'; // the page of one tool counts as Free Tools
  const hit = PUBLIC_PAGES.find(([path]) => path === p);
  if (hit) return { index: true, canonical: SITE_ORIGIN + (p === '/' ? '/' : p), ...hit[1] };
  const sem = p.match(/^\/syllabus\/sem\/([1-6])$/);
  if (sem) {
    const name = ['1st', '2nd', '3rd', '4th', '5th', '6th'][sem[1] - 1];
    return { index: true, canonical: SITE_ORIGIN + p, description: `Diploma ${name} semester syllabus: subject wise topics and the official JUT syllabus PDFs, branch wise.` };
  }
  return { index: false, canonical: '', description: '', title: TITLES[p] };
}

function setMeta(selector, create, value) {
  let el = document.head.querySelector(selector);
  if (!value) {
    if (el && el.dataset.pmSeo) el.remove();
    return;
  }
  if (!el) {
    el = document.createElement(create.tag);
    Object.entries(create.attrs).forEach(([k, v]) => el.setAttribute(k, v));
    el.dataset.pmSeo = '1';
    document.head.appendChild(el);
  }
  el.setAttribute(create.valueAttr, value);
}

export function applySeo(pathname) {
  const s = seoFor(pathname);
  if (s.title) document.title = s.title;
  const meta = (name, value, attr = 'name') => setMeta(`meta[${attr}="${name}"]`, { tag: 'meta', attrs: { [attr]: name }, valueAttr: 'content' }, value);
  meta('description', s.description);
  meta('robots', s.index ? 'index, follow' : 'noindex, nofollow');
  meta('og:description', s.description, 'property');
  meta('og:url', s.canonical, 'property');
  if (s.title) meta('og:title', s.title, 'property');
  setMeta('link[rel="canonical"]', { tag: 'link', attrs: { rel: 'canonical' }, valueAttr: 'href' }, s.canonical);
}
