/**
 * Opens a PowerPoint file (.pptx) on this device and draws its slides. Nothing is uploaded.
 * The library is downloaded only when a presentation is opened. It shows no animations, and a font can differ.
 */
export const PPTX_MIME = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
export const isSlides = (it) => (it.mime || it.type) === PPTX_MIME || /\.pptx$/i.test(it.name || '');

const WIDTH = 960; // every slide is drawn this wide and then scaled to the screen

// The library puts the text of a slide into the page as HTML. A file from anywhere must not be able to add
// its own tags or scripts, so while it draws, every element it makes takes that HTML as plain text only.
const inert = document.createElement('template'); // what is put in a template never loads or runs
const plainText = (html) => {
  inert.innerHTML = String(html);
  const text = inert.content.textContent;
  inert.innerHTML = '';
  return text;
};
function drawSafely(draw) {
  const own = Object.prototype.hasOwnProperty.call(document, 'createElement');
  const make = document.createElement;
  document.createElement = function createElement(...args) {
    const el = make.apply(document, args);
    Object.defineProperty(el, 'innerHTML', {
      configurable: true,
      get: () => el.textContent,
      set: (html) => {
        el.textContent = plainText(html);
      },
    });
    return el;
  };
  try {
    draw();
  } finally {
    if (own) document.createElement = make;
    else delete document.createElement;
  }
}

// The library knows the parts of a file by PowerPoint's own short names (p:, a:, r: ...). Files made by other programs,
// many AI tools among them, can call them ns0:, ns1: ...; such files are given the usual names first.
const USUAL = [
  [/presentationml\/(2006\/)?main$/, 'p'],
  [/drawingml\/(2006\/)?main$/, 'a'],
  [/drawingml\/(2006\/)?chart$/, 'c'],
  [/drawingml\/(2006\/)?diagram$/, 'dgm'],
  [/officeDocument\/(2006\/)?relationships$/, 'r'],
  [/drawing\/2008\/diagram$/, 'dsp'],
  [/package\/2006\/(relationships|content-types)$/, ''],
];
async function usualNames(file) {
  const data = await file.arrayBuffer();
  const { default: JSZip } = await import('jszip');
  const zip = await JSZip.loadAsync(data);
  let changed = false;
  await Promise.all(
    zip.file(/\.(xml|rels)$/i).map(async (part) => {
      const xml = await part.async('string');
      const names = new Map();
      for (const [, name, uri] of xml.matchAll(/\sxmlns:([\w.-]+)=["']([^"']+)["']/g)) {
        const usual = USUAL.find(([re]) => re.test(uri));
        if (usual && usual[1] !== name) names.set(name, usual[1]);
      }
      if (!names.size) return;
      changed = true;
      zip.file(
        part.name,
        xml.replace(/<[^!?][^>]*>/g, (tag) =>
          tag.replace(/^(<\/?)([\w.-]+):/, (all, open, name) => (names.has(name) ? open + (names.get(name) && `${names.get(name)}:`) : all))
            .replace(/(\s)([\w.-]+):([\w.-]+=)/g, (all, gap, name, rest) => (names.get(name) ? `${gap}${names.get(name)}:${rest}` : all))
        )
      );
    })
  );
  return changed ? zip.generateAsync({ type: 'arraybuffer' }) : data;
}

/** { count, w, h, draw(index) -> an element w by h, close() } */
export async function openSlides(file) {
  const { init } = await import('pptx-preview');
  const viewer = init(document.createElement('div'), { width: WIDTH, height: 540, mode: 'slide' });
  const deck = await viewer.load(await usualNames(file));
  if (!viewer.slideCount) throw new Error('This presentation has no slides.');
  const h = (WIDTH * deck.height) / deck.width; // the real shape of the slides (16:9, 4:3 ...)
  viewer.htmlRender.options.viewPort.height = h;
  return {
    count: viewer.slideCount,
    w: WIDTH,
    h,
    draw(index) {
      viewer.wrapper.replaceChildren();
      drawSafely(() => viewer.htmlRender.renderSlide(index));
      const slide = viewer.wrapper.lastElementChild;
      slide.remove();
      slide.style.margin = '0';
      slide.style.top = '0';
      return slide;
    },
    close: () => viewer.destroy(),
  };
}

/** the small picture of the first slide that PowerPoint keeps inside most files (a data address), or '' */
export async function slidesPicture(blob) {
  const { default: JSZip } = await import('jszip');
  const zip = await JSZip.loadAsync(await blob.arrayBuffer());
  const pic = zip.file(/^docProps\/thumbnail\.(jpe?g|png)$/i)[0];
  if (!pic) return '';
  const url = `data:image/${/png$/i.test(pic.name) ? 'png' : 'jpeg'};base64,${await pic.async('base64')}`;
  // some programs write an empty white picture: the drawn icon says more than that
  const img = new Image();
  img.src = url;
  await img.decode();
  const canvas = document.createElement('canvas');
  canvas.width = 24;
  canvas.height = 24;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, 0, 0, 24, 24);
  const px = ctx.getImageData(0, 0, 24, 24).data;
  let marked = 0;
  for (let i = 0; i < px.length; i += 4) if (Math.abs(px[i] - px[0]) + Math.abs(px[i + 1] - px[1]) + Math.abs(px[i + 2] - px[2]) > 40) marked += 1;
  return marked > 12 ? url : '';
}
