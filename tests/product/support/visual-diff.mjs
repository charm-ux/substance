// Visual differential harness (spec 6.5). The same markup is rendered with @material/web 2.5.0 (the reference) and with
// Substance (the candidate) in two pages of the same browser context, so the same engine and run; the stage element of
// each is captured as a PNG by Playwright, decoded here with Node built-ins (zlib) and compared pixel by pixel. A pixel
// differs when any of its RGBA channels differs. The allowed number of differing pixels is set per docs page in
// tests/product/visual-diff.config.json: 0 unless the page has an entry, and any non-zero allowance needs a reason.
import { readFileSync } from 'node:fs';
import { crc32, inflateSync } from 'node:zlib';

const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const CHANNELS = { 0: 1, 2: 3, 4: 2, 6: 4 };
export const MAX_PIXELS = 16 * 1024 * 1024;

export class PngError extends Error {}

// Decodes an 8-bit, non-interlaced greyscale, grey+alpha, RGB or RGBA PNG (what browsers' screenshots are) to
// { width, height, data } with RGBA bytes. Everything else (other depths, palettes, interlacing, bad CRCs, truncation)
// throws PngError.
export function decodePng(buffer) {
  const bytes = Buffer.from(buffer);
  if (bytes.length < 8 || !bytes.subarray(0, 8).equals(SIGNATURE)) throw new PngError('not a PNG');
  let at = 8;
  let header = null;
  const idat = [];
  let ended = false;
  while (at < bytes.length) {
    if (at + 12 > bytes.length) throw new PngError('truncated chunk');
    const length = bytes.readUInt32BE(at);
    const type = bytes.toString('latin1', at + 4, at + 8);
    if (at + 12 + length > bytes.length) throw new PngError('truncated chunk');
    const data = bytes.subarray(at + 8, at + 8 + length);
    if (crc32(bytes.subarray(at + 4, at + 8 + length)) !== bytes.readUInt32BE(at + 8 + length)) throw new PngError('bad CRC');
    at += 12 + length;
    if (type === 'IHDR') {
      if (header || length !== 13) throw new PngError('bad IHDR');
      header = { width: data.readUInt32BE(0), height: data.readUInt32BE(4), depth: data[8], color: data[9],
        compression: data[10], filter: data[11], interlace: data[12] };
    } else if (type === 'IDAT') {
      if (!header) throw new PngError('IDAT before IHDR');
      idat.push(data);
    } else if (type === 'IEND') {
      ended = true;
      break;
    } else if (type === 'PLTE') {
      throw new PngError('palette images unsupported');
    }
  }
  if (!header || !ended || !idat.length) throw new PngError('incomplete PNG');
  const { width, height, depth, color, compression, filter, interlace } = header;
  const channels = CHANNELS[color];
  if (depth !== 8 || !channels || compression !== 0 || filter !== 0 || interlace !== 0) throw new PngError('unsupported PNG format');
  if (!width || !height || width * height > MAX_PIXELS) throw new PngError('unsupported size');
  const raw = inflateSync(Buffer.concat(idat));
  const stride = width * channels;
  if (raw.length !== (stride + 1) * height) throw new PngError('bad image data length');
  const pixels = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    const type = raw[y * (stride + 1)];
    const line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    const out = pixels.subarray(y * stride, (y + 1) * stride);
    const prev = y ? pixels.subarray((y - 1) * stride, y * stride) : null;
    for (let x = 0; x < stride; x++) {
      const a = x >= channels ? out[x - channels] : 0;
      const b = prev ? prev[x] : 0;
      const c = prev && x >= channels ? prev[x - channels] : 0;
      let v;
      if (type === 0) v = 0;
      else if (type === 1) v = a;
      else if (type === 2) v = b;
      else if (type === 3) v = (a + b) >> 1;
      else if (type === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        v = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      } else throw new PngError('bad filter type');
      out[x] = (line[x] + v) & 0xff;
    }
  }
  const data = new Uint8Array(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    const s = i * channels;
    const grey = channels <= 2;
    data[i * 4] = pixels[s];
    data[i * 4 + 1] = grey ? pixels[s] : pixels[s + 1];
    data[i * 4 + 2] = grey ? pixels[s] : pixels[s + 2];
    data[i * 4 + 3] = channels === 2 ? pixels[s + 1] : channels === 4 ? pixels[s + 3] : 255;
  }
  return { width, height, data };
}

// Pixel comparison of two decoded images. Images of different sizes differ in every pixel of the larger one.
export function comparePixels(a, b) {
  if (a.width !== b.width || a.height !== b.height) {
    return { sameSize: false, diffPixels: Math.max(a.width * a.height, b.width * b.height), first: null,
      size: { reference: [a.width, a.height], candidate: [b.width, b.height] } };
  }
  let diffPixels = 0;
  let first = null;
  for (let i = 0; i < a.width * a.height; i++) {
    const o = i * 4;
    if (a.data[o] !== b.data[o] || a.data[o + 1] !== b.data[o + 1] || a.data[o + 2] !== b.data[o + 2] || a.data[o + 3] !== b.data[o + 3]) {
      if (!first) first = { x: i % a.width, y: Math.floor(i / a.width) };
      diffPixels++;
    }
  }
  return { sameSize: true, diffPixels, first, size: { reference: [a.width, a.height], candidate: [b.width, b.height] } };
}

// Validates the tolerance configuration: { pages: { <docs page>: { maxDiffPixels, reason? } } }. maxDiffPixels is a
// non-negative integer; a non-zero value needs a non-empty reason and a zero one may not carry one. Throws on anything
// else, so a typo can never widen a tolerance silently.
export function checkConfig(config) {
  const fail = msg => { throw new Error(`visual-diff config: ${msg}`); };
  if (!config || typeof config !== 'object' || Array.isArray(config)) fail('not an object');
  if (Object.keys(config).some(k => k !== 'pages')) fail('unknown top-level key');
  const { pages } = config;
  if (!pages || typeof pages !== 'object' || Array.isArray(pages)) fail('pages must be an object');
  for (const [name, entry] of Object.entries(pages)) {
    if (!/^[a-z][a-z0-9-]*$/.test(name)) fail(`page name ${JSON.stringify(name)}`);
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) fail(`${name}: not an object`);
    if (Object.keys(entry).some(k => k !== 'maxDiffPixels' && k !== 'reason')) fail(`${name}: unknown key`);
    if (!Number.isSafeInteger(entry.maxDiffPixels) || entry.maxDiffPixels < 0) fail(`${name}: maxDiffPixels must be a non-negative integer`);
    if (entry.maxDiffPixels > 0 && (typeof entry.reason !== 'string' || !entry.reason.trim())) fail(`${name}: a non-zero tolerance needs a reason`);
    if (entry.maxDiffPixels === 0 && entry.reason !== undefined) fail(`${name}: a reason belongs to a non-zero tolerance only`);
  }
  return config;
}

export function loadConfig(file = new URL('../visual-diff.config.json', import.meta.url)) {
  return checkConfig(JSON.parse(readFileSync(file, 'utf8')));
}

// The allowed number of differing pixels for a docs page (0 when the page has no entry).
export function toleranceFor(config, page) {
  checkConfig(config);
  return Object.hasOwn(config.pages, page) ? config.pages[page].maxDiffPixels : 0;
}

// Pass/fail for one comparison against a page's tolerance; a size mismatch always fails.
export function assessVisual(comparison, allowed) {
  if (!comparison.sameSize) return { ok: false, message: `sizes differ: reference ${comparison.size.reference.join('x')}, candidate ${comparison.size.candidate.join('x')}` };
  if (comparison.diffPixels > allowed) {
    return { ok: false, message: `${comparison.diffPixels} pixels differ (allowed ${allowed}); first at ${comparison.first.x},${comparison.first.y}` };
  }
  return { ok: true, message: `${comparison.diffPixels} pixels differ (allowed ${allowed})` };
}

// In the page (it is passed to page.evaluate, so it uses nothing from this module): waits until the stage is settled,
// on observable state only. Each round collects the custom elements in the stage and in every shadow root below it, waits
// for them to be defined and updated, and for fonts, then waits two frames. It then looks again: the stage is settled when
// no finite animation or transition is in progress there (CSS animations and transitions included), no custom element
// has appeared during the round, and none has an update pending. Otherwise it finishes the finite animations, as the
// token harness does, and goes round again, so an animation or element that the waits or frames start is caught by the
// next round. A stage not settled after ROUNDS rounds throws rather than being captured. Infinite animations and ones
// with a playback rate of 0 have no end; they are left to the screenshot's `animations: 'disabled'`. `env` replaces the
// page globals in the harness's own tests.
export async function settleStage(env) {
  const ROUNDS = 10;
  const { stage, fonts, registry, frame } = env ?? {
    stage: document.getElementById('stage'),
    fonts: document.fonts,
    registry: customElements,
    frame: () => new Promise(resolve => requestAnimationFrame(() => resolve())),
  };
  const shadowRoots = () => {
    const out = [];
    const walk = root => {
      for (const el of root.querySelectorAll('*')) {
        if (el.shadowRoot) {
          out.push(el.shadowRoot);
          walk(el.shadowRoot);
        }
      }
    };
    walk(stage);
    return out;
  };
  const customElementsNow = () => [stage, ...shadowRoots()].flatMap(root => [...root.querySelectorAll('*')])
    .filter(el => el.localName.includes('-'));
  for (let round = 0; round < ROUNDS; round++) {
    const custom = customElementsNow();
    await Promise.all(custom.map(el => registry.whenDefined(el.localName)));
    await Promise.all(custom.map(el => el.updateComplete));
    await fonts.ready;
    await frame();
    await frame();
    const awaited = new Set(custom);
    const rendering = customElementsNow().filter(el => !awaited.has(el) || el.isUpdatePending === true);
    const animations = new Set([...stage.getAnimations({ subtree: true }), ...shadowRoots().flatMap(root => root.getAnimations())]);
    const pending = [...animations].filter(a => a.playState !== 'finished' && a.playbackRate !== 0
      && Number.isFinite(a.effect?.getComputedTiming().endTime));
    if (!pending.length && !rendering.length) return;
    for (const a of pending) a.finish();
  }
  throw new Error(`visual diff: the stage is still animating or rendering after ${ROUNDS} rounds`);
}

// In the page (passed to page.evaluate, so it uses nothing from this module): loads the icon font every harness page
// declares (support/serve.mjs) and reports whether it is ready: document.fonts.check passes and a declared face of the
// family has loaded. check() alone passes when no face of the family is declared at all, so both are required. `env`
// replaces document.fonts in the harness's own tests.
export async function iconFontReady(env) {
  const family = 'Material Symbols Outlined';
  const spec = `24px "${family}"`;
  const fonts = env?.fonts ?? document.fonts;
  try { await fonts.load(spec); } catch { return false; }
  const faces = [...fonts].filter(f => f.family.replace(/^["']|["']$/g, '') === family);
  return fonts.check(spec) === true && faces.some(f => f.status === 'loaded');
}

// Fails the capture unless the icon font is ready in the page (iconFontReady): an icon that falls back to text would
// otherwise compare equal in both pages without testing the glyphs.
export async function requireIconFont(page) {
  if (!(await page.evaluate(iconFontReady))) throw new Error('visual diff: the Material Symbols Outlined font is not loaded in the page');
}

// In the page: renders `markup` in a fresh stage, waits until it is settled (settleStage), and returns a PNG of it. The
// stage's own stylesheets (an example's font links) have loaded or failed first, so every font face they declare is in
// place; then the capture fails closed unless the icon font is loaded (requireIconFont); that is required before settling,
// so any layout change from the glyphs' metrics has settled before the screenshot.
export async function captureStage(page, markup) {
  await page.evaluate(async markup => {
    await window.harnessReady;
    const stage = document.createElement('div');
    stage.id = 'stage';
    // A fixed-width, opaque, margin-containing box, so both captures have the same size and background.
    stage.style.cssText = 'display:flow-root;box-sizing:border-box;width:480px;padding:8px;background:#fff;color:#000';
    stage.innerHTML = markup;
    // Listened for in the task that inserts the links, so no load or error event can be missed.
    const sheets = [...stage.querySelectorAll('link[rel~="stylesheet"]')].map(link => new Promise(resolve => {
      link.addEventListener('load', resolve, { once: true });
      link.addEventListener('error', resolve, { once: true });
    }));
    document.body.style.margin = '0';
    document.body.replaceChildren(stage);
    await Promise.all(sheets);
  }, markup);
  await requireIconFont(page);
  await page.evaluate(settleStage);
  return page.locator('#stage').screenshot({ animations: 'disabled', caret: 'hide', scale: 'css' });
}

// Renders `markup` on both pages and compares the captures. Returns the comparison and both PNGs.
export async function visualDiff(pages, markup) {
  const reference = await captureStage(pages.reference, markup);
  const candidate = await captureStage(pages.candidate, markup);
  return { ...comparePixels(decodePng(reference), decodePng(candidate)), png: { reference, candidate } };
}
