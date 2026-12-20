import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import ResumeDocument, {
  ACCENTS,
  BLANK_RESUME,
  ResumeScaled,
  SAMPLE_RESUME,
} from '../components/ResumeDocument';
import { PRODUCTS, getProduct } from '../data/storeData';
import { refreshPurchases, usePurchases } from '../lib/purchases';
import { isCustomTemplate } from '../lib/resumeTemplates';
import CheckoutModal from '../components/CheckoutModal';
import ResumeTools, { shrink, useHistory, useItemDrag } from './ResumeTools';
import { useCatalog } from '../lib/catalog';
import { cloudGet, cloudPut, stampGet, stampSet } from '../lib/cloud';
import { getPdfSession, getStoredEmail } from '../lib/session';
import { goBack } from '../lib/goBack';
import { ADMIN_MADE_EXTRA, buildResumeMessage, whatsappLink } from '../lib/resumeService';
import './ResumeEditor.css';

const newId = () => Math.random().toString(36).slice(2, 8);

const BLANKS = {
  experience: () => ({ id: newId(), role: '', company: '', period: '', points: '' }),
  education: () => ({ id: newId(), degree: '', school: '', period: '', score: '' }),
  projects: () => ({ id: newId(), name: '', desc: '' }),
};

const TEMPLATE_LABEL = { modern: 'Modern', classic: 'Classic', compact: 'Compact' };

function Field({ label, value, onChange, placeholder, textarea = false, rows = 3 }) {
  const Tag = textarea ? 'textarea' : 'input';
  return (
    <label className="re-field">
      <span>{label}</span>
      <Tag
        value={value}
        placeholder={placeholder}
        rows={textarea ? rows : undefined}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}

function Block({ title, icon, open, onToggle, children }) {
  return (
    <section className={`re-block ${open ? 'is-open' : ''}`}>
      <button type="button" className="re-block-head" onClick={onToggle} aria-expanded={open}>
        <span>
          <ion-icon name={icon}></ion-icon> {title}
        </span>
        <ion-icon name={open ? 'chevron-up' : 'chevron-down'}></ion-icon>
      </button>
      {open && <div className="re-block-body">{children}</div>}
    </section>
  );
}

export default function ResumeEditor() {
  const { productId } = useParams();
  const navigate = useNavigate();
  const { status: catalogStatus } = useCatalog(); // the products come from the server
  const product = getProduct(productId);
  const { owns } = usePurchases();
  const allowed = !!product && product.category === 'resume'; // anyone can customize it
  // Only a buyer can download the PDF. The purchase is confirmed by the SERVER (not the copy kept in the browser),
  // so changing the browser's storage does not unlock the clean PDF.
  const [confirmed, setConfirmed] = useState(null); // null = still checking
  const free = !!product && Number(product.price) === 0; // a free template: nothing to pay
  const paid = !!product && (free || confirmed === true);
  const loggedIn = !!(getPdfSession() && getStoredEmail());
  useEffect(() => {
    let dead = false;
    if (!product) return undefined;
    if (!getPdfSession()) {
      setConfirmed(false);
      return undefined;
    }
    refreshPurchases().then((ids) => {
      if (!dead) setConfirmed(Array.isArray(ids) ? ids.map(String).includes(String(product.id)) : false);
    });
    return () => {
      dead = true;
    };
  }, [product?.id, owns(product?.id)]); // eslint-disable-line
  const [pay, setPay] = useState(null); // the checkout popup (for the download amount)

  const email = getStoredEmail();
  const storeKey = `pm_resume_data:${(email || 'guest').toLowerCase()}`;

  const [data, setData] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(storeKey) || 'null');
      return saved ? { ...BLANK_RESUME, ...saved } : SAMPLE_RESUME;
    } catch {
      return SAMPLE_RESUME;
    }
  });
  const [skillsText, setSkillsText] = useState(() => data.skills.join(', '));
  const [template, setTemplate] = useState(product?.template || 'modern');
  const [accent, setAccent] = useState(product?.accent || ACCENTS[0]);
  const [open, setOpen] = useState(''); // the form is closed at first: the page itself is edited by clicking on it
  const [tab, setTab] = useState('preview'); // phone: edit | preview
  const [selected, setSelected] = useState(''); // the added photo / text being changed
  // a tapped added text is written in directly; the page scrolls if the tool bar would hide it
  const { handlers: dragHandlers, wasOnItem } = useItemDrag(data, setData, setSelected, (item) => {
    const text = item.querySelector('.rs-add-text[data-edit]');
    if (!text) return;
    if (item.getBoundingClientRect().bottom > window.innerHeight * 0.55) setTimeout(() => item.scrollIntoView({ block: 'center' }), 50);
    if (!text.isContentEditable) editInPlace(text);
  });
  const history = useHistory(data, (old) => {
    setData(old);
    setSkillsText((old.skills || []).join(', '));
  });
  const [saved, setSaved] = useState('');
  const first = useRef(true);

  // Templates the buyer owns (they can switch between them)
  const ownedTemplates = useMemo(
    () => PRODUCTS.filter((p) => p.category === 'resume' && owns(p.id)),
    [owns]
  );

  // Autosave (on this device)
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return undefined;
    }
    const t = setTimeout(() => {
      try {
        localStorage.setItem(storeKey, JSON.stringify(data));
        stampSet(storeKey);
        cloudPut('resume', data); // also in the student's account
        setSaved('Saved');
        setTimeout(() => setSaved(''), 1400);
      } catch {
        /* storage blocked */
      }
    }, 450);
    return () => clearTimeout(t);
  }, [data, storeKey]);

  useEffect(() => {
    document.title = 'Resume Editor | PREMium Mind';
  }, []);

  // The template of the product (it may arrive after the first render, when the store loads from the server)
  useEffect(() => {
    if (product?.template) setTemplate(product.template);
    if (product?.accent) setAccent(product.accent);
  }, [product?.id]); // eslint-disable-line

  // Take the resume saved in the account if it is newer than this device's copy
  useEffect(() => {
    let dead = false;
    cloudGet('resume').then((remote) => {
      if (dead || !remote || !remote.data) return;
      if (remote.ts > stampGet(storeKey)) {
        first.current = true; // do not echo it straight back to the server
        stampSet(storeKey, remote.ts);
        const next = { ...BLANK_RESUME, ...remote.data };
        setData(next);
        setSkillsText((next.skills || []).join(', '));
      }
    });
    return () => {
      dead = true;
    };
  }, []); // eslint-disable-line

  const set = (patch) => setData((prev) => ({ ...prev, ...patch }));

  // Change one text of the resume by its path, e.g. "experience.0.role" or "experience.0.points#1"
  const setByPath = (path, value) => {
    setData((prev) => {
      const next = JSON.parse(JSON.stringify(prev));
      const [main, line] = path.split('#');
      const keys = main.split('.');
      let node = next;
      for (let i = 0; i < keys.length - 1; i += 1) node = node?.[keys[i]];
      const last = keys[keys.length - 1];
      if (node == null || !(last in node)) return prev;
      if (line !== undefined) {
        // points are one text with a line for each point: change just this line
        const lines = String(node[last] || '').split('\n').filter((t) => t.trim());
        lines[Number(line)] = value;
        node[last] = lines.filter((t) => t.trim()).join('\n');
      } else {
        node[last] = value;
      }
      if (keys[0] === 'skills') setSkillsText(next.skills.join(', '));
      return next;
    });
  };

  // Click on a text in the preview: it becomes editable right there; leaving it (or Enter) saves it
  const photoInput = useRef(null); // the photo of a design that has a photo spot
  const pickPhoto = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      set({ photo: await shrink(file) });
    } catch {
      window.alert('Ye photo nahi khuli. JPG ya PNG chunein.'); // eslint-disable-line no-alert
    }
  };

  // Makes a text editable right where it is. `frame` = the text is inside an HTML design's frame. No listeners are put
  // inside the frame (a browser may not run them there): a timer sees when the student has left the text.
  const editInPlace = (el, frame) => {
    const doc = el.ownerDocument;
    const path = el.getAttribute('data-edit');
    const multiline = el.getAttribute('data-multiline') === '1' || path === 'summary' || path.endsWith('.desc');
    const before = el.textContent;
    el.contentEditable = 'plaintext-only';
    if (el.contentEditable !== 'plaintext-only') el.contentEditable = 'true';
    el.classList.add('re-editing');
    if (frame) {
      el.style.outline = '2px solid #2563eb';
      frame.style.pointerEvents = 'auto'; // taps now move the cursor inside the page
      frame.focus();
    }
    el.focus();
    const sel = doc.defaultView.getSelection();
    const range = doc.createRange();
    range.selectNodeContents(el);
    range.collapse(false);
    sel.removeAllRanges();
    sel.addRange(range);

    const onKey = (ev) => {
      if (ev.key === 'Escape') {
        ev.preventDefault();
        finish(false);
      } else if (ev.key === 'Enter' && !multiline) {
        ev.preventDefault();
        finish(true);
      }
    };
    const timer = setInterval(() => {
      const left = !el.isConnected || doc.activeElement !== el || (frame && document.activeElement !== frame);
      const entered = !multiline && /\n/.test(el.innerText.trim() + (el.querySelector('br') ? '\n.' : ''));
      if (left || entered) finish(true);
    }, 200);
    let done = false;
    function finish(save) {
      if (done) return;
      done = true;
      clearInterval(timer);
      el.removeEventListener('keydown', onKey);
      const typed = (el.innerText || '').replace(/\u00a0/g, ' ').replace(/\r?\n+/g, multiline ? '\n' : ' ').trim();
      el.removeAttribute('contenteditable');
      el.classList.remove('re-editing');
      el.textContent = before; // put the page back exactly as it was drawn, then let React redraw the new text
      if (frame) {
        el.style.outline = '';
        frame.style.pointerEvents = '';
        frame.blur();
      } else {
        el.blur();
      }
      if (save && typed !== before.trim()) setByPath(path, typed);
    }
    el.addEventListener('keydown', onKey);
  };

  // An HTML design is inside a frame: find what is under the finger there
  const editInFrame = (e, frame) => {
    const rect = frame.getBoundingClientRect();
    const scale = rect.width / frame.offsetWidth;
    const hit = frame.contentDocument?.elementFromPoint((e.clientX - rect.left) / scale, (e.clientY - rect.top) / scale);
    if (hit?.closest('[data-photo]')) {
      photoInput.current.click();
      return;
    }
    const el = hit?.closest('[data-edit]') || (hit?.children.length === 1 ? hit.querySelector('[data-edit]') : null);
    if (el && !el.isContentEditable) editInPlace(el, frame);
  };

  const onPreviewClick = (e) => {
    if (wasOnItem()) return; // handled by the drag code
    setSelected('');
    const frame = e.currentTarget.querySelector('iframe.rs-html');
    if (frame) {
      editInFrame(e, frame);
      return;
    }
    const el = e.target.closest('[data-edit]');
    if (el && !el.isContentEditable) editInPlace(el);
  };
  const updateItem = (key, id, patch) =>
    setData((prev) => ({
      ...prev,
      [key]: prev[key].map((it) => (it.id === id ? { ...it, ...patch } : it)),
    }));
  const addItem = (key) =>
    setData((prev) => ({ ...prev, [key]: [...prev[key], BLANKS[key]()] }));
  const removeItem = (key, id) =>
    setData((prev) => ({ ...prev, [key]: prev[key].filter((it) => it.id !== id) }));

  const toggle = (id) => setOpen((cur) => (cur === id ? '' : id));

  // Download PDF: free for a buyer; everybody else pays the price set in the admin first
  const openPay = (after) =>
    setPay({
      courseId: product.id,
      kind: 'course',
      title: product.title,
      price: product.price,
      mrp: product.oldPrice,
      showTnc: product.showTnc,
      tncText: product.tncText,
      openLabel: after === 'whatsapp' ? 'Send details on WhatsApp' : 'Download my resume',
      doneText: after === 'whatsapp' ? 'Payment done. Your details can go to the admin on WhatsApp now.' : 'Payment done. You can download your resume now.',
      after,
      product,
    });

  const download = () => {
    if (paid) window.print();
    else openPay('print');
  };

  // The WhatsApp message goes only after the template is paid
  const openWhatsapp = () => {
    window.location.href = whatsappLink(buildResumeMessage(product, data));
  };
  const sendWhatsapp = () => {
    if (paid) openWhatsapp();
    else openPay('whatsapp');
  };

  const reset = (next) => {
    // eslint-disable-next-line no-alert
    if (!window.confirm(next === SAMPLE_RESUME ? 'Bring back the sample data?' : 'Clear everything?')) return;
    setData(next);
    setSkillsText(next.skills.join(', '));
  };

  /* ---------- locked / not found ---------- */
  if (!allowed && !product && catalogStatus === 'loading') {
    return (
      <main className="re-locked">
        <div className="re-locked-card">
          <h1>Loading...</h1>
          <p>Checking your template.</p>
        </div>
      </main>
    );
  }

  const needsLogin = allowed && isCustomTemplate(product.template) && !loggedIn;

  if (needsLogin) {
    return (
      <main className="re-locked">
        <div className="re-locked-card">
          <div className="re-locked-icon">
            <ion-icon name="lock-closed-outline"></ion-icon>
          </div>
          <h1>Login required</h1>
          <p>Log in first to customize this template.</p>
          <div className="re-locked-actions">
            <Link to="/login" className="re-btn re-btn-dark">
              Login
            </Link>
            <Link to="/#our-store" className="re-btn">
              Back to Store
            </Link>
          </div>
        </div>
      </main>
    );
  }

  if (!allowed) {
    return (
      <main className="re-locked">
        <div className="re-locked-card">
          <div className="re-locked-icon">
            <ion-icon name={product ? 'lock-closed-outline' : 'alert-circle-outline'}></ion-icon>
          </div>
          <h1>{product ? 'Template locked' : 'Template not found'}</h1>
          <p>
            {product
              ? 'You do not have this resume template yet. After buying it from the store you can edit it and download the PDF.'
              : 'This link is not correct. Choose your template from the store.'}
          </p>
          <div className="re-locked-actions">
            <Link to="/#our-store" className="re-btn re-btn-dark">
              <ion-icon name="bag-handle-outline"></ion-icon> Go to Store
            </Link>
            <Link to="/lecture" className="re-btn">
              My Courses
            </Link>
          </div>
        </div>
      </main>
    );
  }

  return (
    <div className="re-root">
      {/* ================= TOP BAR ================= */}
      <header className="re-bar re-ui">
        <button type="button" className="re-btn re-icon" onClick={() => goBack(navigate, '/lecture')} aria-label="Back">
          <ion-icon name="chevron-back-outline"></ion-icon>
        </button>
        <div className="re-bar-title">
          <strong>Resume Editor</strong>
          <small>{product.title}</small>
        </div>
        <span className="re-saved" aria-live="polite">
          {saved}
        </span>
        <button type="button" className={`re-btn re-dl${paid ? ' is-paid' : ''}`} onClick={download} aria-label={paid ? 'Download PDF' : `Download PDF for ₹${product.price}`}>
          <ion-icon name="download-outline"></ion-icon>
          <em>{paid ? 'Download PDF' : 'Download'}</em>
          {!paid && <b className="re-dl-price">₹{product.price}</b>}
          {free && <b className="re-dl-price">FREE</b>}
        </button>
      </header>

      {/* phone: switch between editing and preview */}
      <div className="re-tabs re-ui" role="tablist">
        <button type="button" role="tab" aria-selected={tab === 'edit'} className={tab === 'edit' ? 'is-on' : ''} onClick={() => setTab('edit')}>
          <ion-icon name="create-outline"></ion-icon> Edit
        </button>
        <button type="button" role="tab" aria-selected={tab === 'preview'} className={tab === 'preview' ? 'is-on' : ''} onClick={() => setTab('preview')}>
          <ion-icon name="eye-outline"></ion-icon> Preview
        </button>
      </div>

      <div className="re-layout re-ui">
        {/* ================= EDITOR ================= */}
        <div className={`re-editor ${tab === 'edit' ? 'is-active' : ''}`}>
          <div className="re-style">
            {ownedTemplates.length > 1 && (
              <div className="re-row">
                <span className="re-label">Template</span>
                <div className="re-chips">
                  {ownedTemplates.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      className={`re-chip ${template === p.template ? 'is-on' : ''}`}
                      onClick={() => {
                        setTemplate(p.template);
                        setAccent(p.accent);
                      }}
                    >
                      {TEMPLATE_LABEL[p.template] || p.title}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <div className="re-row">
              <span className="re-label">Color</span>
              <div className="re-swatches">
                {ACCENTS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    aria-label={`Color ${c}`}
                    aria-pressed={accent === c}
                    className={`re-swatch ${accent === c ? 'is-on' : ''}`}
                    style={{ background: c }}
                    onClick={() => setAccent(c)}
                  />
                ))}
              </div>
            </div>
            <div className="re-row re-row-end">
              <button type="button" className="re-link" onClick={() => reset(SAMPLE_RESUME)}>
                Load sample
              </button>
              <button type="button" className="re-link" onClick={() => reset(BLANK_RESUME)}>
                Clear all
              </button>
            </div>
          </div>

          <Block title="Basic details" icon="person-outline" open={open === 'basic'} onToggle={() => toggle('basic')}>
            {data.photo && (
              <button type="button" className="re-remove" onClick={() => set({ photo: '' })}>
                <ion-icon name="trash-outline"></ion-icon> Remove photo
              </button>
            )}
            <Field label="Full name" value={data.name} onChange={(v) => set({ name: v })} placeholder="Your name" />
            <Field label="Job title / Degree" value={data.title} onChange={(v) => set({ title: v })} placeholder="e.g. Diploma in CSE" />
            <div className="re-two">
              <Field label="Email" value={data.email} onChange={(v) => set({ email: v })} placeholder="you@example.com" />
              <Field label="Phone" value={data.phone} onChange={(v) => set({ phone: v })} placeholder="+91 ..." />
            </div>
            <div className="re-two">
              <Field label="Location" value={data.location} onChange={(v) => set({ location: v })} placeholder="City, State" />
              <Field label="LinkedIn / Portfolio" value={data.link} onChange={(v) => set({ link: v })} placeholder="linkedin.com/in/..." />
            </div>
          </Block>

          <Block title="Summary" icon="chatbox-ellipses-outline" open={open === 'summary'} onToggle={() => toggle('summary')}>
            <Field label="2-3 lines about you" textarea rows={5} value={data.summary} onChange={(v) => set({ summary: v })} placeholder="Short professional summary..." />
          </Block>

          <Block title="Skills" icon="flash-outline" open={open === 'skills'} onToggle={() => toggle('skills')}>
            <Field
              label="Separate with commas"
              textarea
              rows={3}
              value={skillsText}
              placeholder="HTML, CSS, JavaScript, Python"
              onChange={(v) => {
                setSkillsText(v);
                set({ skills: v.split(',').map((s) => s.trim()).filter(Boolean) });
              }}
            />
          </Block>

          <Block title="Experience / Internship" icon="briefcase-outline" open={open === 'experience'} onToggle={() => toggle('experience')}>
            {data.experience.map((e) => (
              <div className="re-item" key={e.id}>
                <Field label="Role" value={e.role} onChange={(v) => updateItem('experience', e.id, { role: v })} placeholder="e.g. Web Intern" />
                <div className="re-two">
                  <Field label="Company" value={e.company} onChange={(v) => updateItem('experience', e.id, { company: v })} placeholder="Company, City" />
                  <Field label="Period" value={e.period} onChange={(v) => updateItem('experience', e.id, { period: v })} placeholder="Jun 2025 - Aug 2025" />
                </div>
                <Field label="What you did (one point per line)" textarea rows={4} value={e.points} onChange={(v) => updateItem('experience', e.id, { points: v })} />
                <button type="button" className="re-remove" onClick={() => removeItem('experience', e.id)}>
                  <ion-icon name="trash-outline"></ion-icon> Remove
                </button>
              </div>
            ))}
            <button type="button" className="re-add" onClick={() => addItem('experience')}>
              <ion-icon name="add-circle-outline"></ion-icon> Add experience
            </button>
          </Block>

          <Block title="Education" icon="school-outline" open={open === 'education'} onToggle={() => toggle('education')}>
            {data.education.map((e) => (
              <div className="re-item" key={e.id}>
                <Field label="Degree / Class" value={e.degree} onChange={(v) => updateItem('education', e.id, { degree: v })} />
                <Field label="School / College" value={e.school} onChange={(v) => updateItem('education', e.id, { school: v })} />
                <div className="re-two">
                  <Field label="Period" value={e.period} onChange={(v) => updateItem('education', e.id, { period: v })} placeholder="2022 - 2025" />
                  <Field label="Score" value={e.score} onChange={(v) => updateItem('education', e.id, { score: v })} placeholder="8.4 CGPA" />
                </div>
                <button type="button" className="re-remove" onClick={() => removeItem('education', e.id)}>
                  <ion-icon name="trash-outline"></ion-icon> Remove
                </button>
              </div>
            ))}
            <button type="button" className="re-add" onClick={() => addItem('education')}>
              <ion-icon name="add-circle-outline"></ion-icon> Add education
            </button>
          </Block>

          <Block title="Projects" icon="code-slash-outline" open={open === 'projects'} onToggle={() => toggle('projects')}>
            {data.projects.map((p) => (
              <div className="re-item" key={p.id}>
                <Field label="Project name" value={p.name} onChange={(v) => updateItem('projects', p.id, { name: v })} />
                <Field label="Short description" textarea rows={3} value={p.desc} onChange={(v) => updateItem('projects', p.id, { desc: v })} />
                <button type="button" className="re-remove" onClick={() => removeItem('projects', p.id)}>
                  <ion-icon name="trash-outline"></ion-icon> Remove
                </button>
              </div>
            ))}
            <button type="button" className="re-add" onClick={() => addItem('projects')}>
              <ion-icon name="add-circle-outline"></ion-icon> Add project
            </button>
          </Block>

          {/* the admin makes the resume: the filled data goes into the WhatsApp message */}
          <section className="re-wa">
            <div className="re-wa-head">
              <ion-icon name="logo-whatsapp"></ion-icon>
              <b>Do not want to make the resume yourself?</b>
            </div>
            <p>
              Fill in your details and press the button below. <b>After payment</b> all your data goes into a WhatsApp message
              and <b>the admin will make your resume for you</b>.
            </p>
            <p className="re-wa-price">
              {free ? (
                <>
                  This template is <b>free</b>. If the admin makes it for you, you only pay the admin charge of <b>₹{ADMIN_MADE_EXTRA}</b> to the admin.
                </>
              ) : paid ? (
                <>
                  Template payment is done ✓. The admin charge of <b>₹{ADMIN_MADE_EXTRA}</b> is paid to the admin separately.
                </>
              ) : (
                <>
                  First pay <b>₹{product.price}</b> for the template online. On top of that, the admin charge of <b>₹{ADMIN_MADE_EXTRA}</b> is paid to the admin
                  separately.
                </>
              )}
            </p>
            <button type="button" className="re-wa-btn" onClick={sendWhatsapp}>
              <ion-icon name={paid ? 'logo-whatsapp' : 'lock-closed-outline'}></ion-icon>
              <span>{paid ? 'Send on WhatsApp' : `Pay ₹${product.price} & send`}</span>
              <b>+₹{ADMIN_MADE_EXTRA}</b>
            </button>
          </section>

          <p className="re-tip">
            <ion-icon name="information-circle-outline"></ion-icon>
            <span>
              {paid ? (
                <>
                  {free && <>Ye template <b>free</b> hai. </>}
                  <b>Download PDF</b> dabane par print window khulegi: wahan <b>&ldquo;Save as PDF&rdquo;</b> chunein.
                  Aapka kaam is device par apne aap save hota hai.
                </>
              ) : (
                <>
                  Customizing the resume is <b>free</b>. Downloading the PDF costs <b>₹{product.price}</b>. Your work is saved on this device automatically.
                </>
              )}
            </span>
          </p>
        </div>

        {/* ================= LIVE PREVIEW ================= */}
        <div className={`re-preview ${tab === 'preview' ? 'is-active' : ''}`}>
          <ResumeTools data={data} setData={setData} selected={selected} setSelected={setSelected} history={history} />
          <div className={`re-sheet${paid ? '' : ' is-locked'}`} {...dragHandlers} onClick={onPreviewClick} onContextMenu={(e) => !paid && e.preventDefault()}>
            <ResumeScaled template={template} data={data} accent={accent} editable selected={selected} />
            {!paid && <div className="re-wm" aria-hidden="true" />}
            <input ref={photoInput} type="file" accept="image/*" hidden onChange={pickPhoto} />
          </div>
        </div>
      </div>

      {/* Full-size copy used only when printing / saving as PDF (it exists only after the payment) */}
      {paid && (
        <div className="re-print" aria-hidden="true">
          <ResumeDocument template={template} data={data} accent={accent} />
        </div>
      )}

      {pay && (
        <CheckoutModal
          item={pay}
          onClose={() => setPay(null)}
          onOpen={async () => {
            setPay(null);
            const ids = await refreshPurchases(); // ask the server again
            const ok = Array.isArray(ids) && ids.map(String).includes(String(product.id));
            setConfirmed(ok);
            if (!ok) return;
            if (pay.after === 'whatsapp') openWhatsapp();
            else setTimeout(() => window.print(), 400); // the clean PDF copy appears once the purchase is confirmed
          }}
        />
      )}
    </div>
  );
}
