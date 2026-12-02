/**
 * No copying of the text of the website (and so of the Android app, which shows this same website).
 *
 *   installCopyGuard()   once, from main.jsx
 *
 * - the CSS in src/styles/no-copy.css stops the text from being selected (also the long-press "Copy" of a phone)
 * - this file stops the copy / cut / drag of anything that is not a typing field, as a second layer
 * Typing fields (inputs, text boxes, editable text of the resume editor), the admin panel and anything marked
 * class="allow-copy" (for example an order id) can still be selected and copied.
 *
 * It protects the notes from a casual copy-paste. A person can still take a screenshot or read the page in other ways:
 * nothing that is shown on a screen can be made impossible to copy.
 */
const ALLOWED = 'input, textarea, select, [contenteditable], [contenteditable] *, .allow-copy, .allow-copy *, .adm-app, .adm-app *, .adm-gate, .adm-gate *'

const isAllowed = (target) => {
  const el = target && target.nodeType === 1 ? target : target && target.parentElement
  return !!(el && el.closest && el.closest(ALLOWED))
}

export function installCopyGuard() {
  if (typeof document === 'undefined' || window.__pmCopyGuard) return
  window.__pmCopyGuard = true

  ;['copy', 'cut', 'dragstart'].forEach((type) =>
    document.addEventListener(
      type,
      (e) => {
        if (isAllowed(e.target)) return
        e.preventDefault()
      },
      true
    )
  )
  // a text selection that starts outside a typing field is cancelled (the CSS already prevents it; this covers old browsers)
  document.addEventListener(
    'selectstart',
    (e) => {
      if (isAllowed(e.target)) return
      e.preventDefault()
    },
    true
  )
  // "select all" and "copy" from the keyboard, outside typing fields
  document.addEventListener(
    'keydown',
    (e) => {
      const k = String(e.key || '').toLowerCase()
      if ((e.ctrlKey || e.metaKey) && (k === 'a' || k === 'c' || k === 'x') && !isAllowed(document.activeElement)) {
        e.preventDefault()
      }
    },
    true
  )
}
