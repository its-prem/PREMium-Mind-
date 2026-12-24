/** Drag the products into the order they should appear on the home page, then Save. */
import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { adminGet, adminPost } from '../api';
import Icon from '../Icon';
import { ErrorBox, Loading, money, useLoad, useUi } from '../ui';
import '../admin-pro.css';

export default function Ranking() {
  const { toast } = useUi();
  const navigate = useNavigate();
  const { data, error, loading, reload } = useLoad(() => adminGet('ranking.php'));
  const [list, setList] = useState([]);
  const [dragId, setDragId] = useState(null);
  const [overId, setOverId] = useState(null);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);

  // Auto-scroll while a card is dragged near the top or bottom edge of the screen.
  const ptrY = useRef(0);
  useEffect(() => {
    if (dragId == null) return undefined;
    const EDGE = 110;
    const scroller = () => {
      for (let el = document.querySelector('.adm-rank'); el && el !== document.body; el = el.parentElement) {
        const oy = getComputedStyle(el).overflowY;
        if ((oy === 'auto' || oy === 'scroll') && el.scrollHeight > el.clientHeight + 2) return el;
      }
      return null;
    };
    const onOver = (e) => {
      ptrY.current = e.clientY;
    };
    window.addEventListener('dragover', onOver);
    let raf = 0;
    const tick = () => {
      const el = scroller();
      const top = el ? el.getBoundingClientRect().top : 0;
      const bottom = el ? el.getBoundingClientRect().bottom : window.innerHeight;
      const y = ptrY.current;
      let dy = 0;
      if (y && y < top + EDGE) dy = -Math.ceil(((top + EDGE - y) / EDGE) * 22);
      else if (y && y > bottom - EDGE) dy = Math.ceil(((y - (bottom - EDGE)) / EDGE) * 22);
      if (dy) (el || window).scrollBy(0, dy);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('dragover', onOver);
      ptrY.current = 0;
    };
  }, [dragId]);

  useEffect(() => {
    if (data) {
      setList(data.courses);
      setDirty(false);
    }
  }, [data]);

  const drop = (targetId) => {
    if (dragId == null || dragId === targetId) return;
    const next = list.filter((c) => c.id !== dragId);
    const idx = next.findIndex((c) => c.id === targetId);
    next.splice(idx, 0, list.find((c) => c.id === dragId));
    setList(next);
    setDirty(true);
  };

  // the arrows on a card: phones cannot drag
  const move = (e, i, by) => {
    e.stopPropagation();
    const to = i + by;
    if (to < 0 || to >= list.length) return;
    const next = [...list];
    [next[i], next[to]] = [next[to], next[i]];
    setList(next);
    setDirty(true);
  };

  const save = async () => {
    setSaving(true);
    try {
      await adminPost('ranking.php', { order: list.map((c) => Number(c.id)) });
      toast('Home order saved');
      setDirty(false);
    } catch (e) {
      toast(e.message, 'error');
    }
    setSaving(false);
  };

  if (loading) return <Loading />;
  if (error) return <ErrorBox error={error} onRetry={reload} />;

  return (
    <>
      <div className={`adm-toolbar adm-rank-bar${dirty ? ' is-dirty' : ''}`}>
        <span className="adm-muted grow">
          {dirty ? 'The order is changed but not saved yet.' : 'Top left shows first on the home page. Drag a card, or use its arrows. Click a card to edit that product.'}
        </span>
        {dirty && (
          <button className="adm-btn ghost" onClick={reload} disabled={saving}>
            Undo
          </button>
        )}
        <button className="adm-btn" onClick={save} disabled={!dirty || saving}>
          {saving ? 'Saving…' : 'Save order'}
        </button>
      </div>
      <ul className="adm-rank adm-rank-grid">
        {list.map((c, i) => (
          <li
            key={c.id}
            draggable
            title={`${c.title} — click to edit`}
            onClick={() => navigate(`/admin/courses?edit=${c.id}`)}
            className={`${dragId === c.id ? 'drag' : ''} ${overId === c.id && dragId !== c.id ? 'over' : ''}`}
            onDragStart={() => setDragId(c.id)}
            onDragOver={(e) => {
              e.preventDefault();
              setOverId(c.id);
            }}
            onDragEnd={() => {
              setDragId(null);
              setOverId(null);
            }}
            onDrop={() => {
              drop(c.id);
              setDragId(null);
              setOverId(null);
            }}
          >
            <span className="adm-pos">{i + 1}</span>
            <span className="adm-grip" title="Drag">
              <Icon name="grip" />
            </span>
            <img className="adm-thumb" src={c.image} alt="" draggable={false} onError={(e) => (e.currentTarget.style.visibility = 'hidden')} />
            <span className="adm-rank-edit">
              <Icon name="edit" size={11} /> Edit
            </span>
            <b className="adm-rank-title">{c.title}</b>
            <div className="adm-muted small">
              {c.category} · {money(c.price)}
            </div>
            <div className="adm-rank-move">
              <button type="button" aria-label="Move earlier" title="Move earlier" disabled={i === 0} onClick={(e) => move(e, i, -1)}>
                <Icon name="back" size={15} />
              </button>
              <button type="button" aria-label="Move later" title="Move later" disabled={i === list.length - 1} onClick={(e) => move(e, i, 1)}>
                <Icon name="arrow" size={15} />
              </button>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
