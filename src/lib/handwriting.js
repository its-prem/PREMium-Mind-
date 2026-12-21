/**
 * Reads handwriting with Google's handwriting input service (free, not an official public API: it may stop working).
 * ONLY the pen movements of the "Handwriting to text" tool are sent there; the PDF / PowerPoint never is.
 */
const URL = 'https://inputtools.google.com/request?app=mobilesearch&ime=handwriting&cs=1&oe=UTF-8&itc=';

/** strokes = [{x: [], y: [], t: []}] in screen pixels. Gives the text, or '' when nothing could be read. */
export async function readHandwriting(strokes, lang, width, height) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 7000);
  try {
    const res = await fetch(`${URL}${lang}-t-i0-handwrit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      signal: ctrl.signal,
      body: JSON.stringify({
        options: 'enable_pre_space',
        requests: [
          {
            writing_guide: { writing_area_width: Math.round(width), writing_area_height: Math.round(height) },
            ink: strokes.map((s) => [s.x, s.y, s.t]),
            language: lang,
            max_num_results: 1,
          },
        ],
      }),
    });
    const data = await res.json();
    return data[0] === 'SUCCESS' ? data[1]?.[0]?.[1]?.[0] || '' : '';
  } finally {
    clearTimeout(timer);
  }
}
