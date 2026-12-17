import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { BRANCHES, SEMESTERS, getBranch, getSubject, listTopics, semesterName, subjectsOfSemester } from '../data/syllabus';
import { goBack } from '../lib/goBack';
import { getSyllabusDrive, getSyllabusPdfs, syllabusPdfUrl, useUploadedSyllabus } from '../lib/syllabusStore';
import { jutFileUrl, useJutSyllabus } from '../lib/jutSyllabus';
import { loadKept, saveKept } from '../lib/keep';
import { cloudGet, cloudPut, stampGet, stampSet } from '../lib/cloud';
import './Tools.css';
import './Syllabus.css';

const FILTERS = [
  ['all', 'All'],
  ['left', 'Remaining'],
  ['done', 'Completed'],
];

/** One subject: progress header, "continue" button, search + filter and one card per unit. Every topic can be ticked. */
function SubjectView({ subject }) {
  const doneKey = `syllabus-topics-${subject.id}`;
  const topicsAll = listTopics(subject);
  const [open, setOpen] = useState([]); // open unit numbers
  const [done, setDone] = useState(() => loadKept(doneKey, { topics: [] }).topics); // ids of completed topics
  const [find, setFind] = useState('');
  const [filter, setFilter] = useState('all');
  const [flash, setFlash] = useState(''); // topic highlighted by "continue"

  const cloudReady = useRef(false);

  useEffect(() => {
    saveKept('syllabus-last', { id: subject.id }); // for "continue studying" on the first screen
  }, [subject.id]);

  // Remember the ticks on this device, and in the student's account (so they follow to another phone)
  useEffect(() => {
    saveKept(doneKey, { topics: done });
    if (cloudReady.current) {
      stampSet(doneKey);
      cloudPut(doneKey, { topics: done });
    }
  }, [done]); // eslint-disable-line

  // On opening: take the account's copy if it is newer than this device's copy
  useEffect(() => {
    let dead = false;
    cloudGet(doneKey).then((remote) => {
      if (dead) return;
      cloudReady.current = true;
      if (remote && remote.data && Array.isArray(remote.data.topics) && remote.ts > stampGet(doneKey)) {
        stampSet(doneKey, remote.ts);
        setDone(remote.data.topics);
      } else if (done.length && !remote) {
        cloudPut(doneKey, { topics: done }, 0); // first time: upload what this device already has
      }
    });
    return () => {
      dead = true;
    };
  }, []); // eslint-disable-line

  const toggleOpen = (i) => setOpen((cur) => (cur.includes(i) ? cur.filter((x) => x !== i) : [...cur, i]));
  const toggleTopic = (id) => setDone((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));
  // Tick or untick every topic of one unit at once
  const toggleUnit = (ui) => {
    const ids = topicsAll.filter((t) => t.unit === ui).map((t) => t.id);
    setDone((cur) => (ids.every((id) => cur.includes(id)) ? cur.filter((id) => !ids.includes(id)) : [...new Set([...cur, ...ids])]));
  };

  const total = topicsAll.length;
  const doneCount = topicsAll.filter((t) => done.includes(t.id)).length;
  const percent = total ? Math.round((doneCount / total) * 100) : 0;
  const allOpen = open.length === subject.units.length;
  const semester = subject.semester.replace(/\s*\(.*\)/, '');
  const next = topicsAll.find((t) => !done.includes(t.id)); // first topic not ticked yet

  const needle = find.trim().toLowerCase();
  const narrowed = needle !== '' || filter !== 'all'; // while searching or filtering, matching units are open
  const matches = (id, text) =>
    (!needle || text.toLowerCase().includes(needle)) && (filter === 'all' || (filter === 'done') === done.includes(id));
  const anyMatch = subject.units.some((u, ui) => u.sections.some((sec, si) => sec.topics.some((t, ti) => matches(`${ui}-${si}-${ti}`, t))));

  const goNext = () => {
    if (!next) return;
    setFind('');
    setFilter('all');
    setOpen((cur) => (cur.includes(next.unit) ? cur : [...cur, next.unit]));
    setFlash(next.id);
  };

  useEffect(() => {
    if (!flash) return undefined;
    document.getElementById(`sy-t-${flash}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    const timer = setTimeout(() => setFlash(''), 2200);
    return () => clearTimeout(timer);
  }, [flash]);

  return (
    <>
      <section className="sy-top">
        <div className="sy-ring" style={{ '--p': percent }} role="img" aria-label={`${percent}% completed`}>
          <b>{percent}%</b>
        </div>
        <div className="sy-top-main">
          <h2>{subject.title}</h2>
          <p>
            {semester} · {subject.units.length} units
          </p>
          <div className="sy-stats">
            <span className="ok"><b>{doneCount}</b> done</span>
            <span><b>{total - doneCount}</b> remaining</span>
          </div>
        </div>
      </section>

      {next ? (
        <button type="button" className="sy-next" onClick={goNext}>
          <span className="sy-next-text">
            <small>{doneCount ? 'Continue from' : 'Start here'} · Unit {next.unit + 1}</small>
            <b>{subject.units[next.unit].sections[next.section].topics[Number(next.id.split('-')[2])]}</b>
          </span>
          <ion-icon name="arrow-forward-outline"></ion-icon>
        </button>
      ) : (
        total > 0 && <p className="sy-finished">All topics completed. Revise once more before the exam.</p>
      )}

      <div className="sy-find">
        <ion-icon name="search-outline"></ion-icon>
        <input type="search" placeholder="Search a topic" aria-label="Search a topic" value={find} onChange={(e) => setFind(e.target.value)} />
      </div>

      <div className="sy-tools">
        <div className="sy-seg" role="group" aria-label="Show">
          {FILTERS.map(([id, label]) => (
            <button type="button" key={id} className={filter === id ? 'on' : ''} aria-pressed={filter === id} onClick={() => setFilter(id)}>
              {label}
            </button>
          ))}
        </div>
        {!narrowed && (
          <button type="button" className="sy-openall" onClick={() => setOpen(allOpen ? [] : subject.units.map((_, i) => i))}>
            {allOpen ? 'Close all' : 'Open all'}
          </button>
        )}
      </div>

      {!anyMatch && <p className="tl-help sy-soon">{needle ? 'No topic matches your search.' : filter === 'done' ? 'No topic completed yet.' : 'Nothing remaining.'}</p>}

      <div className="sy-units">
        {subject.units.map((u, ui) => {
          const sections = u.sections
            .map((sec, si) => ({
              heading: sec.heading,
              si,
              rows: sec.topics.map((t, ti) => ({ t, id: `${ui}-${si}-${ti}` })).filter((x) => matches(x.id, x.t)),
            }))
            .filter((sec) => sec.rows.length);
          if (narrowed && !sections.length) return null;
          const isOpen = narrowed || open.includes(ui);
          const unitTopics = topicsAll.filter((t) => t.unit === ui);
          const unitDone = unitTopics.filter((t) => done.includes(t.id)).length;
          const complete = unitTopics.length > 0 && unitDone === unitTopics.length;
          return (
            <article className={`sy-unit ${isOpen ? 'is-open' : ''} ${complete ? 'is-done' : ''}`} key={u.title}>
              <button type="button" className="sy-unit-main" aria-expanded={isOpen} onClick={() => !narrowed && toggleOpen(ui)}>
                <span className="sy-unit-no">{complete ? <ion-icon name="checkmark-outline"></ion-icon> : ui + 1}</span>
                <span className="sy-unit-name">
                  <em>Unit {ui + 1}</em>
                  {u.title}
                  <span className="sy-unit-bar"><i style={{ width: `${unitTopics.length ? (unitDone / unitTopics.length) * 100 : 0}%` }} /></span>
                </span>
                <span className="sy-count">
                  {unitDone}/{unitTopics.length}
                </span>
                {!narrowed && <ion-icon name="chevron-down-outline" class="sy-chev"></ion-icon>}
              </button>

              {isOpen && (
                <div className="sy-unit-body">
                  {sections.map((sec) => (
                    <div className="sy-sec" key={sec.si}>
                      {sec.heading && <h4>{sec.heading}</h4>}
                      <ul className="sy-topics">
                        {sec.rows.map(({ t, id }) => {
                          const on = done.includes(id);
                          return (
                            <li key={id} id={`sy-t-${id}`}>
                              <button type="button" className={`sy-topic ${on ? 'is-on' : ''} ${flash === id ? 'is-flash' : ''}`} aria-pressed={on} onClick={() => toggleTopic(id)}>
                                <span className="sy-check"><ion-icon name="checkmark-outline"></ion-icon></span>
                                <span className="sy-topic-text">{t}</span>
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  ))}
                  {!narrowed && (
                    <button type="button" className="sy-markall" onClick={() => toggleUnit(ui)}>
                      {complete ? 'Unmark whole unit' : 'Mark whole unit as completed'}
                    </button>
                  )}
                </div>
              )}
            </article>
          );
        })}
      </div>
    </>
  );
}

const SUBJECT_TINTS = ['#e11d48', '#2563eb', '#d97706', '#059669', '#7c3aed', '#0891b2'];

/** One subject of a semester: icon, name, size and how much of it the student has ticked. */
function SubjectCard({ subject, tint, onOpen, note }) {
  const topics = listTopics(subject);
  const ticked = loadKept(`syllabus-topics-${subject.id}`, { topics: [] }).topics;
  const done = topics.filter((t) => ticked.includes(t.id)).length;
  return (
    <button type="button" className="sy-sub" style={{ '--tint': tint }} onClick={onOpen}>
      <span className="sy-sub-icon">
        <ion-icon name={subject.icon}></ion-icon>
      </span>
      <span className="sy-sub-main">
        <b>{subject.title}</b>
        <small>
          {note ? `${note} · ` : ''}{subject.units.length} units · {topics.length} topics{note || subject.branches === 'all' ? '' : ' · Selected branches'}
        </small>
        {done > 0 && (
          <span className="sy-sub-prog">
            <span><i style={{ width: `${(done / topics.length) * 100}%` }} /></span>
            <em>{done}/{topics.length}</em>
          </span>
        )}
      </span>
      <ion-icon name="chevron-forward-outline" class="sy-go"></ion-icon>
    </button>
  );
}

const SyllabusViewer = lazy(() => import('./SyllabusViewer'));

/** The official syllabus of every branch for one semester. It opens inside the app (our viewer, or Drive's preview). */
function BranchPdfs({ sem, branchId }) {
  const jut = useJutSyllabus(sem); // JUT's own files, shown where the admin has not put one
  const pdfs = getSyllabusPdfs();
  const drive = getSyllabusDrive();
  const [open, setOpen] = useState(null); // { file, name }
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  // saved per branch and semester as "cse-3"; "all-1" is one file common to every branch
  const keyOf = (b) => `${b.id}-${sem}`;
  const own = (b) => !!(pdfs[keyOf(b)] || drive[keyOf(b)]);
  const has = (b) => own(b) || !!jut.branches[b.id];
  const common = { id: 'all', title: 'All branches', icon: 'library-outline' };
  const list = [...(has(common) ? [common] : []), ...(branchId ? BRANCHES.filter((b) => b.id === branchId) : BRANCHES)];

  const view = async (b) => {
    if (busy) return;
    const name = `${b.title} · ${semesterName(sem)}`;
    setBusy(b.id);
    setError('');
    const official = own(b) ? null : jut.branches[b.id];
    const driveId = official ? official.id : drive[keyOf(b)];
    try {
      const res = await fetch(official ? jutFileUrl(official.id) : syllabusPdfUrl(keyOf(b)), { mode: 'cors', credentials: 'omit' });
      if (!res.ok) throw new Error('failed');
      setOpen({ file: await res.blob(), name });
    } catch {
      // a Drive file our server could not copy still opens with Drive's own preview
      if (driveId) setOpen({ drive: driveId, name });
      else setError('Could not open the PDF. Check your internet and try again.');
    }
    setBusy('');
  };

  const viewFile = async (f) => {
    if (busy) return;
    setBusy(f.id);
    setError('');
    try {
      const res = await fetch(jutFileUrl(f.id), { mode: 'cors', credentials: 'omit' });
      if (!res.ok) throw new Error('failed');
      setOpen({ file: await res.blob(), name: f.name });
    } catch {
      setOpen({ drive: f.id, name: f.name }); // too big for our server: Drive's own preview
    }
    setBusy('');
  };
  const groups = [...new Set(jut.files.map((f) => f.group))];

  return (
    <section className="sy-pdfs">
      <h3>{semesterName(sem)} syllabus PDF</h3>
      {error && <p className="sy-pdf-error">{error}</p>}
      <div className="sy-pdf-list">
        {list.map((b) => (
          <button key={b.id} type="button" className="sy-pdf" disabled={!has(b) || !!busy} onClick={() => view(b)}>
            <ion-icon name={b.icon}></ion-icon>
            <span>
              <b>{b.title}</b>
              <small>{!has(b) ? 'Coming soon' : busy === b.id ? 'Opening…' : 'View PDF'}</small>
            </span>
          </button>
        ))}
      </div>
      {groups.map((g) => (
        <div key={g} className="sy-jut">
          <h4>JUT official · {g}</h4>
          {jut.files
            .filter((f) => f.group === g)
            .map((f) => (
              <button key={f.id} type="button" disabled={!!busy} onClick={() => viewFile(f)}>
                <ion-icon name="document-text-outline"></ion-icon>
                <span>{f.name}</span>
                <small>{busy === f.id ? 'Opening…' : 'View'}</small>
              </button>
            ))}
        </div>
      ))}
      {open && (
        <Suspense fallback={null}>
          <SyllabusViewer name={open.name} file={open.file} driveId={open.drive} onClose={() => setOpen(null)} />
        </Suspense>
      )}
    </section>
  );
}

/** First screen: search every subject, continue the last one, or pick a semester. */
function SemesterHome({ branchId, onSemester, onSubject }) {
  const jut = useJutSyllabus();
  const [find, setFind] = useState('');
  const needle = find.trim().toLowerCase();
  const lists = SEMESTERS.map((n) => ({ n, subjects: subjectsOfSemester(n, branchId) }));
  const all = lists.flatMap((x) => x.subjects);
  const found = needle ? all.filter((s) => s.title.toLowerCase().includes(needle)) : [];
  const last = all.find((s) => s.id === loadKept('syllabus-last', { id: '' }).id);

  return (
    <>
      <div className="sy-find">
        <ion-icon name="search-outline"></ion-icon>
        <input type="search" placeholder={`Search in ${all.length} subjects`} aria-label="Search a subject" value={find} onChange={(e) => setFind(e.target.value)} />
      </div>

      {needle ? (
        <div className="sy-subs sy-results">
          {found.slice(0, 30).map((s, i) => (
            <SubjectCard key={s.id} subject={s} tint={SUBJECT_TINTS[i % SUBJECT_TINTS.length]} note={`Sem ${s.sem}`} onOpen={() => onSubject(s.id)} />
          ))}
          {!found.length && <p className="tl-help sy-soon">No subject matches your search.</p>}
        </div>
      ) : (
        <>
          {last && (
            <button type="button" className="sy-next sy-resume" onClick={() => onSubject(last.id)}>
              <span className="sy-next-text">
                <small>Continue studying</small>
                <b>{last.title}</b>
              </span>
              <ion-icon name="arrow-forward-outline"></ion-icon>
            </button>
          )}
          {[1, 2, 3].map((year) => (
            <section className="sy-year" key={year}>
              <h3>{['1st', '2nd', '3rd'][year - 1]} Year</h3>
              <div className="sy-pair">
                {lists.slice(year * 2 - 2, year * 2).map(({ n, subjects }) => (
                  <button key={n} type="button" className={`sy-block${subjects.length || jut.has(n) ? '' : ' is-empty'}`} style={{ '--tint': SUBJECT_TINTS[year - 1] }} onClick={() => onSemester(n)}>
                    <span className="sy-block-no" aria-hidden="true">{n}</span>
                    <span className="sy-block-label">Semester {n}</span>
                    <span className="sy-block-count">{subjects.length ? 'Full Syllabus' : jut.has(n) ? 'Syllabus PDF' : 'Soon'}</span>
                    <span className="sy-block-foot">
                      {subjects.length ? 'view subjects' : 'being added'}
                      <ion-icon name="arrow-forward-outline"></ion-icon>
                    </span>
                  </button>
                ))}
              </div>
            </section>
          ))}
        </>
      )}
    </>
  );
}

/**
 * Diploma syllabus pages. Every tap opens the next screen (no drop-downs):
 *   /syllabus                     -> semesters 1-6
 *   /syllabus/sem/:n              -> the subject cards of that semester
 *   /syllabus/:branch/:subject    -> the syllabus (units and topics) of one subject   (:branch can be "all")
 *   /syllabus/:branch             -> the semester list for one branch (older link)
 * The branch chips only filter: they add ?b=cse to the address. The data lives in src/data/syllabus.js.
 */
export default function Syllabus() {
  const navigate = useNavigate();
  const { branch: p1, subject: p2 } = useParams();
  const [query] = useSearchParams();
  const loadingUploaded = useUploadedSyllabus(); // subjects uploaded from the admin panel

  const isSemPage = p1 === 'sem';
  const semNo = isSemPage ? Number(p2) : 0;
  const subjectId = !isSemPage && p2 ? p2 : '';
  const branchId = isSemPage ? query.get('b') : p1 && p1 !== 'all' ? p1 : query.get('b');
  const branch = branchId ? getBranch(branchId) : null;
  const subject = subjectId ? getSubject(subjectId) : null;
  const bq = branch ? `?b=${branch.id}` : ''; // keeps the chosen branch while moving between screens

  const waiting = loadingUploaded && subjectId && !subject; // an uploaded subject is still being fetched
  const missing = !loadingUploaded && ((branchId && !branch) || (subjectId && !subject) || (isSemPage && !SEMESTERS.includes(semNo)));

  useEffect(() => {
    document.title = `${(subject && subject.title) || (isSemPage && !missing && semesterName(semNo)) || 'Diploma Syllabus'} | PREMium Mind`;
    window.scrollTo(0, 0);
  }, [p1, p2, branchId]); // eslint-disable-line

  let title = 'Diploma Syllabus';
  let sub = 'Semester wise subjects';
  if (isSemPage && !missing) {
    title = semesterName(semNo);
    sub = 'Choose a subject';
  }
  if (subject) {
    title = subject.title;
    sub = subject.semester.replace(/\s*\(.*\)/, '');
  }

  const pickBranch = (id) => navigate(isSemPage ? `/syllabus/sem/${semNo}${id ? `?b=${id}` : ''}` : `/syllabus${id ? `?b=${id}` : ''}`, { replace: true });

  const chips = (
    <>
      <div className="sy-chips" role="group" aria-label="Branch">
        <button type="button" className={`sy-chip${!branch ? ' on' : ''}`} onClick={() => pickBranch('')}>
          All branches
        </button>
        {BRANCHES.map((b) => (
          <button key={b.id} type="button" className={`sy-chip${branch && branch.id === b.id ? ' on' : ''}`} onClick={() => pickBranch(b.id)}>
            {b.title}
          </button>
        ))}
      </div>
      <p className="sy-hint">
        {branch ? `Showing ${branch.title} subjects and the subjects common to every branch.` : 'Pick your branch above to see only your subjects.'}
      </p>
    </>
  );

  return (
    <div className="tl-page sy-page">
      <header className="tl-top">
        <button type="button" className="tl-back" aria-label="Back" onClick={() => goBack(navigate, subject ? `/syllabus/sem/${subject.sem}${bq}` : isSemPage ? `/syllabus${bq}` : "/")}>
          <ion-icon name="arrow-back-outline"></ion-icon>
        </button>
        <div>
          <h1>{title}</h1>
          <p>{sub}</p>
        </div>
        <img className="tl-logo" src="/small-logo.png" alt="" />
      </header>

      <main className="tl-wrap">
        {missing && (
          <div className="tl-panel">
            <h2>Not found</h2>
            <p className="tl-help">This page does not exist. Go back to the syllabus list.</p>
            <button type="button" className="tl-btn" onClick={() => navigate('/syllabus', { replace: true })}>
              Syllabus
            </button>
          </div>
        )}

        {/* ---------- 1. semesters 1-6: tap one to see its subjects ---------- */}
        {waiting && <p className="tl-help sy-soon">Loading…</p>}

        {!missing && !waiting && !isSemPage && !subject && (
          <>
            {chips}
            <SemesterHome
              branchId={branch && branch.id}
              onSemester={(n) => navigate(`/syllabus/sem/${n}${bq}`)}
              onSubject={(id) => navigate(`/syllabus/${branch ? branch.id : 'all'}/${id}`)}
            />
          </>
        )}

        {/* ---------- 2. one semester: its subject cards ---------- */}
        {!missing && isSemPage && (
          <>
            {chips}
            <BranchPdfs key={semNo} sem={semNo} branchId={branch && branch.id} />
            {subjectsOfSemester(semNo, branch && branch.id).length ? (
              <div className="sy-subs">
                {subjectsOfSemester(semNo, branch && branch.id).map((s, i) => (
                  <SubjectCard key={s.id} subject={s} tint={SUBJECT_TINTS[i % SUBJECT_TINTS.length]} onOpen={() => navigate(`/syllabus/${branch ? branch.id : 'all'}/${s.id}`)} />
                ))}
              </div>
            ) : (
              <p className="tl-help sy-soon">Subjects of this semester are being added.</p>
            )}
          </>
        )}

        {/* ---------- 3. one subject: its syllabus ---------- */}
        {!missing && subject && <SubjectView key={subject.id} subject={subject} />}
      </main>
    </div>
  );
}
