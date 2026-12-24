import React, { useEffect, useRef, useState } from 'react';
import { formatBytes } from '../lib/cdn';
import { FilePick, FileCard, NameField, Steps, baseName, safeName } from './shared';
import ResultActions from './ResultActions';
import { useIncoming } from './handoff';

/* ======================= Image resize (with crop area) ======================= */

const FORMATS = [
  ['image/jpeg', 'JPG', 'jpg'],
  ['image/png', 'PNG', 'png'],
  ['image/webp', 'WebP', 'webp'],
];

// one tap for what online forms usually ask: [name, width, height, max KB]
const READY = [
  ['Photo', 200, 230, 50],
  ['Signature', 140, 60, 20],
  ['Passport', 413, 531, 100],
  ['Square', 1080, 1080, ''],
];

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export default function ImageResizeTool() {
  const [file, setFile] = useState(null);
  const [outName, setOutName] = useState('');
  const [src, setSrc] = useState('');
  const [natural, setNatural] = useState(null);
  const [w, setW] = useState('');
  const [h, setH] = useState('');
  const [lock, setLock] = useState(true);
  const [box, setBox] = useState(null); // the part that is kept, in pixels of the photo: { x, y, w, h }
  const [fmt, setFmt] = useState('image/jpeg');
  const [quality, setQuality] = useState(85);
  const [maxKb, setMaxKb] = useState('');
  const [result, setResult] = useState(null);
  const [msg, setMsg] = useState(null);
  const imgRef = useRef(null);
  const wrapRef = useRef(null);
  const drag = useRef(null);

  useEffect(() => () => src && URL.revokeObjectURL(src), [src]);

  const pick = (list) => {
    const f = list[0];
    if (!/^image\//.test(f.type)) {
      setMsg({ err: true, text: 'Please choose an image (JPG, PNG or WebP).' });
      return;
    }
    const url = URL.createObjectURL(f);
    const img = new Image();
    img.onload = () => {
      setNatural({ w: img.naturalWidth, h: img.naturalHeight });
      setW(String(img.naturalWidth));
      setH(String(img.naturalHeight));
      setBox({ x: 0, y: 0, w: img.naturalWidth, h: img.naturalHeight });
      imgRef.current = img;
      setFile(f);
      setOutName(baseName(f.name) + '-resized');
      setSrc(url);
      setResult(null);
      setMsg(null);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      setMsg({ err: true, text: `"${f.name}" could not be read. It may be damaged, or a type this browser cannot open (try JPG or PNG).` });
    };
    img.src = url;
  };

  useIncoming('image', pick);

  /** The largest area of this shape, around the middle of the present one */
  const fitted = (ratio, cur) => {
    const bw = Math.min(natural.w, natural.h * ratio);
    const bh = bw / ratio;
    return {
      w: bw,
      h: bh,
      x: clamp(cur.x + cur.w / 2 - bw / 2, 0, natural.w - bw),
      y: clamp(cur.y + cur.h / 2 - bh / 2, 0, natural.h - bh),
    };
  };
  const applyReady = ([, rw, rh, kb]) => {
    setW(String(rw));
    setH(String(rh));
    setMaxKb(String(kb));
    if (kb) setFmt('image/jpeg');
    setBox((cur) => fitted(rw / rh, cur));
  };
  const applyWhole = (share) => {
    setW(String(Math.max(1, Math.round(natural.w * share))));
    setH(String(Math.max(1, Math.round(natural.h * share))));
    setMaxKb('');
    setBox({ x: 0, y: 0, w: natural.w, h: natural.h });
  };

  const outW = Math.round(Number(w)) || 0;
  const outH = Math.round(Number(h)) || 0;

  const largest = box ? fitted(box.w / box.h, box) : null;
  const zoom = box ? Math.round((box.w / largest.w) * 100) : 100; // the area in % of the largest one of its shape

  useEffect(() => setResult(null), [w, h, box, fmt, quality, maxKb]);

  // width and height together: the other one follows; apart: the kept part takes the new shape
  const changeW = (v) => {
    setW(v);
    if (!box || !(Number(v) > 0)) return;
    if (lock) setH(String(Math.max(1, Math.round((Number(v) * box.h) / box.w))));
    else if (outH > 0) setBox((cur) => fitted(Number(v) / outH, cur));
  };
  const changeH = (v) => {
    setH(v);
    if (!box || !(Number(v) > 0)) return;
    if (lock) setW(String(Math.max(1, Math.round((Number(v) * box.w) / box.h))));
    else if (outW > 0) setBox((cur) => fitted(outW / Number(v), cur));
  };

  /** Same shape, other size, around the middle of `from` */
  const scaleTo = (from, wide) => {
    const max = fitted(from.w / from.h, from);
    const nw = clamp(wide, max.w * 0.1, max.w);
    const nh = (nw * from.h) / from.w;
    setBox({
      w: nw,
      h: nh,
      x: clamp(from.x + (from.w - nw) / 2, 0, natural.w - nw),
      y: clamp(from.y + (from.h - nh) / 2, 0, natural.h - nh),
    });
  };

  // One finger slides the area, two make it bigger or smaller; a corner does the same with one finger,
  // the bars on the sides change only the width or only the height
  const fingers = useRef(new Map());
  const span = () => {
    const [a, b] = [...fingers.current.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  };
  const hold = (grip) => {
    const list = [...fingers.current.values()];
    if (list.length === 1) drag.current = { sx: list[0].x, sy: list[0].y, from: box, grip, outW, outH };
    else if (list.length === 2) drag.current = { span: span(), from: box };
    else drag.current = null;
  };
  const onDown = (e) => {
    if (!box) return;
    if (e.pointerType === 'mouse') e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    hold(fingers.current.size === 1 ? e.target.closest('[data-grip]')?.dataset.grip : undefined);
  };
  const onMove = (e) => {
    if (!drag.current || !box || !wrapRef.current || !fingers.current.has(e.pointerId)) return;
    fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const d = drag.current;
    if (d.span) {
      scaleTo(d.from, (d.from.w * span()) / d.span);
      return;
    }
    const k = natural.w / wrapRef.current.getBoundingClientRect().width;
    const dx = (e.clientX - d.sx) * k;
    const dy = (e.clientY - d.sy) * k;
    const f = d.from;
    if (!d.grip) {
      setBox({ ...f, x: clamp(f.x + dx, 0, natural.w - f.w), y: clamp(f.y + dy, 0, natural.h - f.h) });
      return;
    }
    const least = 54 * k; // still easy to hold on the screen
    const left = d.grip.includes('w');
    const top = d.grip.includes('n');
    const roomW = left ? f.x + f.w : natural.w - f.x;
    const roomH = top ? f.y + f.h : natural.h - f.y;
    let nw = f.w;
    let nh = f.h;
    if (d.grip.length === 2) {
      // corner: the shape stays, the opposite corner stays where it is
      const grow = Math.max((f.w + (left ? -dx : dx)) / f.w, (f.h + (top ? -dy : dy)) / f.h);
      const max = Math.min(roomW / f.w, roomH / f.h);
      const g = clamp(grow, Math.min(max, least / Math.min(f.w, f.h)), max);
      nw = f.w * g;
      nh = f.h * g;
    } else if (d.grip === 'e' || d.grip === 'w') {
      nw = clamp(f.w + (left ? -dx : dx), Math.min(least, roomW), roomW);
      setW(String(Math.max(1, Math.round((d.outW * nw) / f.w))));
    } else {
      nh = clamp(f.h + (top ? -dy : dy), Math.min(least, roomH), roomH);
      setH(String(Math.max(1, Math.round((d.outH * nh) / f.h))));
    }
    setBox({ w: nw, h: nh, x: left ? f.x + f.w - nw : f.x, y: top ? f.y + f.h - nh : f.y });
  };
  const onUp = (e) => {
    fingers.current.delete(e.pointerId);
    if (box) hold();
  };

  const keptPct = box ? Math.round(((box.w * box.h) / (natural.w * natural.h)) * 100) : 100;

  const encode = (canvas, type, q) => new Promise((res) => canvas.toBlob(res, type, q));

  const run = async () => {
    if (!box || outW < 1 || outH < 1 || outW > 8000 || outH > 8000) {
      setMsg({ err: true, text: 'Width and height must be between 1 and 8000.' });
      return;
    }
    setMsg(null);
    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext('2d');
    if (fmt === 'image/jpeg') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, outW, outH);
    }
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(imgRef.current, box.x, box.y, box.w, box.h, 0, 0, outW, outH);

    const target = fmt === 'image/png' ? 0 : Number(maxKb) * 1024; // a PNG has no quality to lower
    let blob;
    let reached = true;
    if (fmt !== 'image/png' && target > 0) {
      let lo = 0.05;
      let hi = 0.95;
      blob = await encode(canvas, fmt, lo);
      if (blob && blob.size > target) {
        reached = false; // even the lowest quality is too big
      } else {
        for (let i = 0; i < 7; i += 1) {
          const mid = (lo + hi) / 2;
          const b = await encode(canvas, fmt, mid);
          if (b && b.size <= target) {
            blob = b;
            lo = mid;
          } else {
            hi = mid;
          }
        }
      }
    } else {
      blob = await encode(canvas, fmt, quality / 100);
    }
    if (!blob) {
      setMsg({ err: true, text: 'This browser cannot save that format. Try JPG.' });
      return;
    }
    setResult({ blob, size: blob.size, reached, target: target > 0 ? target : null });
  };

  const ext = FORMATS.find((x) => x[0] === fmt)[2];
  const outFile = () => ({
    blob: result.blob,
    name: safeName(outName, ext, baseName(file.name) + '-resized'),
  });

  return (
    <div className="tl-panel">
      <h2>Image Resize</h2>
      <Steps at={result ? 3 : file ? 2 : 1} second="Set size" />
      {!file ? (
        <FilePick accept="image/*" onFiles={pick} label="Tap to choose an image" hint="JPG, PNG or WebP" />
      ) : (
        <>
          <FileCard
            icon="image-outline"
            name={file.name}
            meta={`${natural ? `${natural.w} x ${natural.h}px · ` : ''}${formatBytes(file.size)}`}
            accept="image/*"
            onFiles={pick}
            addLabel="Change"
          />

          {natural && (
            <>
              <p className="tl-label">Pick a size</p>
              <div className="tl-chips">
                {READY.map((x) => (
                  <button
                    key={x[0]}
                    type="button"
                    className={`tl-chipbtn is-tall ${outW === x[1] && outH === x[2] ? 'is-on' : ''}`}
                    onClick={() => applyReady(x)}
                  >
                    {x[0]}<small>{x[1]} x {x[2]}</small>{x[3] && <small>{x[3]} KB</small>}
                  </button>
                ))}
                <button type="button" className={`tl-chipbtn is-tall ${keptPct === 100 && outW === natural.w ? 'is-on' : ''}`} onClick={() => applyWhole(1)}>
                  Original<small>{natural.w} x {natural.h}</small>
                </button>
                <button type="button" className={`tl-chipbtn is-tall ${keptPct === 100 && outW === Math.round(natural.w / 2) ? 'is-on' : ''}`} onClick={() => applyWhole(0.5)}>
                  Half<small>{Math.round(natural.w / 2)} x {Math.round(natural.h / 2)}</small>
                </button>
              </div>
            </>
          )}

          {src && (
            <div className="tl-crop-wrap">
              <div className="tl-crop" ref={wrapRef}>
                <img src={src} alt="Selected" draggable="false" />
                {box && (
                  <div
                    className={`tl-crop-box ${keptPct === 100 ? 'is-full' : ''}`}
                    style={{
                      left: `${(box.x / natural.w) * 100}%`,
                      top: `${(box.y / natural.h) * 100}%`,
                      width: `${(box.w / natural.w) * 100}%`,
                      height: `${(box.h / natural.h) * 100}%`,
                    }}
                    onPointerDown={onDown}
                    onPointerMove={onMove}
                    onPointerUp={onUp}
                    onPointerCancel={onUp}
                  >
                    <span className="tl-crop-size">{outW || '?'} x {outH || '?'}</span>
                    {['n', 's', 'e', 'w', 'nw', 'ne', 'sw', 'se'].map((g) => <i key={g} className={`tl-grab is-${g}`} data-grip={g} />)}
                  </div>
                )}
              </div>
              <p className="tl-tip">
                Drag a corner to make the area bigger or smaller, a side bar for only the width or the height. Drag the middle to move it.
              </p>
              <label className="tl-slide">
                Area
                <input type="range" min="10" max="100" value={zoom} onChange={(e) => scaleTo(box, (largest.w * Number(e.target.value)) / 100)} />
                <b>{zoom}%</b>
              </label>
            </div>
          )}

          <div className="tl-row">
            <div className="tl-field">
              <label>Width (px)</label>
              <input className="tl-input" inputMode="numeric" value={w} onChange={(e) => changeW(e.target.value)} />
            </div>
            <div className="tl-field">
              <label>Height (px)</label>
              <input className="tl-input" inputMode="numeric" value={h} onChange={(e) => changeH(e.target.value)} />
            </div>
          </div>
          <label className="tl-tick">
            <input type="checkbox" checked={lock} onChange={(e) => setLock(e.target.checked)} /> Width and height change together
          </label>

          <p className="tl-label">Save as</p>
          <div className="tl-seg">
            {FORMATS.map(([v, l]) => (
              <button key={v} type="button" className={fmt === v ? 'is-on' : ''} onClick={() => setFmt(v)}>{l}</button>
            ))}
          </div>
          {fmt !== 'image/png' && (
            <>
              <div className="tl-row">
                <div className="tl-field">
                  <label>Largest file size in KB (optional)</label>
                  <input
                    className="tl-input"
                    inputMode="numeric"
                    placeholder={`e.g. 50 (now ${Math.round(file.size / 1024)} KB)`}
                    value={maxKb}
                    onChange={(e) => setMaxKb(e.target.value.replace(/[^0-9]/g, ''))}
                  />
                </div>
              </div>
              {!maxKb && (
                <label className="tl-slide">
                  Quality
                  <input type="range" min="30" max="100" value={quality} onChange={(e) => setQuality(Number(e.target.value))} />
                  <b>{quality}%</b>
                </label>
              )}
            </>
          )}

          <button type="button" className="tl-btn is-main tl-go" disabled={!natural} onClick={run}>
            <ion-icon name="resize-outline"></ion-icon> Resize to {outW || '?'} x {outH || '?'}
          </button>

          {result && !result.reached && (
            <p className="tl-msg is-err">
              Could not get under {formatBytes(result.target)}. The smallest possible is {formatBytes(result.size)}. Try a smaller width and height.
            </p>
          )}
          {result && (
            <ResultActions
              from="image"
              title="Your photo is ready"
              info={`${outW} x ${outH}, ${formatBytes(file.size)} is now ${formatBytes(result.size)}`}
              files={[outFile()]}
              onMessage={(t) => setMsg({ ok: true, text: t })}
            >
              <NameField value={outName} onChange={setOutName} ext={ext} placeholder="new file name" />
            </ResultActions>
          )}
        </>
      )}
      {msg && <p className={`tl-msg ${msg.ok ? 'is-ok' : ''} ${msg.err ? 'is-err' : ''}`}>{msg.text}</p>}
    </div>
  );
}
