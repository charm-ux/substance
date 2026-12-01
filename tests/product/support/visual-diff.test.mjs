// The pure parts of the visual differential harness (support/visual-diff.mjs): PNG decoding, pixel comparison, the
// tolerance configuration, and the stage settling run in the page (with stand-ins for the page globals). PNGs are encoded
// here with Node built-ins, each filter type included.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { crc32, deflateSync } from 'node:zlib';
import { assessVisual, checkConfig, comparePixels, decodePng, iconFontReady, loadConfig, PngError, settleStage, toleranceFor } from './visual-diff.mjs';

const chunk = (type, data) => {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(data.length, 0);
  head.write(type, 4, 'latin1');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])));
  return Buffer.concat([head, data, crc]);
};
const SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
// Encodes RGBA rows (arrays of [r, g, b, a]) as an 8-bit PNG of `color` type, each row with the given filter.
function encode(rows, { color = 6, filters = [], header = {} } = {}) {
  const channels = { 0: 1, 2: 3, 4: 2, 6: 4 }[color];
  const height = rows.length;
  const width = rows[0].length;
  const raw = [];
  let prev = null;
  rows.forEach((row, y) => {
    const line = row.flatMap(([r, g, b, a]) => (color === 6 ? [r, g, b, a] : color === 2 ? [r, g, b] : color === 4 ? [r, a] : [r]));
    const filter = filters[y] ?? 0;
    const out = line.map((v, x) => {
      const left = x >= channels ? line[x - channels] : 0;
      const up = prev ? prev[x] : 0;
      const ul = prev && x >= channels ? prev[x - channels] : 0;
      const p = left + up - ul;
      const pred = [0, left, up, (left + up) >> 1,
        Math.abs(p - left) <= Math.abs(p - up) && Math.abs(p - left) <= Math.abs(p - ul) ? left : Math.abs(p - up) <= Math.abs(p - ul) ? up : ul][filter];
      return (v - pred) & 0xff;
    });
    raw.push(filter, ...out);
    prev = line;
  });
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = header.depth ?? 8; ihdr[9] = color; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = header.interlace ?? 0;
  return Buffer.concat([SIG, chunk('IHDR', ihdr), chunk('IDAT', deflateSync(Buffer.from(raw))), chunk('IEND', Buffer.alloc(0))]);
}

const W = [255, 255, 255, 255];
const K = [0, 0, 0, 255];
const R = [200, 10, 30, 128];
const image = [[W, K, R, W], [K, R, W, K], [R, W, K, R]];

test('decodePng decodes 8-bit RGBA with every filter type', () => {
  for (const filters of [[0, 0, 0], [1, 1, 1], [2, 2, 2], [3, 3, 3], [4, 4, 4], [0, 4, 3]]) {
    const { width, height, data } = decodePng(encode(image, { filters }));
    assert.equal(width, 4);
    assert.equal(height, 3);
    assert.deepEqual([...data], image.flat(2), filters.join(','));
  }
});

test('decodePng expands RGB, grey and grey+alpha to RGBA', () => {
  const grey = [[[10, 10, 10, 255], [20, 20, 20, 7]]];
  assert.deepEqual([...decodePng(encode(grey, { color: 0 })).data], [10, 10, 10, 255, 20, 20, 20, 255]);
  assert.deepEqual([...decodePng(encode(grey, { color: 4 })).data], [10, 10, 10, 255, 20, 20, 20, 7]);
  assert.deepEqual([...decodePng(encode([[R]], { color: 2 })).data], [200, 10, 30, 255]);
});

test('decodePng refuses what it cannot decode exactly', () => {
  const good = encode(image);
  const bad = {
    'not a PNG': Buffer.from('GIF89a'),
    truncated: good.subarray(0, good.length - 6),
    'bad CRC': Buffer.from(good).fill(0, good.length - 4),
    '16-bit': encode(image, { header: { depth: 16 } }),
    interlaced: encode(image, { header: { interlace: 1 } }),
    palette: Buffer.concat([SIG, chunk('IHDR', Buffer.from([0, 0, 0, 1, 0, 0, 0, 1, 8, 3, 0, 0, 0])), chunk('PLTE', Buffer.from([0, 0, 0])), chunk('IEND', Buffer.alloc(0))]),
    'no IEND': good.subarray(0, good.length - 12),
  };
  for (const [name, buffer] of Object.entries(bad)) assert.throws(() => decodePng(buffer), PngError, name);
});

test('comparePixels counts every pixel with any differing channel and reports the first', () => {
  const a = decodePng(encode(image));
  assert.deepEqual(comparePixels(a, decodePng(encode(image))), { sameSize: true, diffPixels: 0, first: null, size: { reference: [4, 3], candidate: [4, 3] } });
  const changed = image.map(row => row.map(px => [...px]));
  changed[1][2][3] = 254; // alpha only
  changed[2][0][0] = 201;
  const c = comparePixels(a, decodePng(encode(changed)));
  assert.equal(c.diffPixels, 2);
  assert.deepEqual(c.first, { x: 2, y: 1 });
});

test('comparePixels treats a size difference as every pixel differing', () => {
  const c = comparePixels(decodePng(encode(image)), decodePng(encode(image.slice(0, 2))));
  assert.equal(c.sameSize, false);
  assert.equal(c.diffPixels, 12);
  assert.equal(assessVisual(c, 1000).ok, false);
});

test('assessVisual passes within the tolerance and fails above it', () => {
  const one = { sameSize: true, diffPixels: 1, first: { x: 3, y: 0 }, size: { reference: [4, 3], candidate: [4, 3] } };
  assert.deepEqual(assessVisual(one, 0), { ok: false, message: '1 pixels differ (allowed 0); first at 3,0' });
  assert.deepEqual(assessVisual(one, 1), { ok: true, message: '1 pixels differ (allowed 1)' });
});

test('the tolerance config defaults to 0 and needs a reason for any non-zero tolerance', () => {
  const config = { pages: { divider: { maxDiffPixels: 0 }, button: { maxDiffPixels: 3, reason: 'subpixel text antialiasing' } } };
  assert.equal(toleranceFor(config, 'divider'), 0);
  assert.equal(toleranceFor(config, 'button'), 3);
  assert.equal(toleranceFor(config, 'select'), 0);
  for (const bad of [
    null, [], { pages: [] }, { pages: {}, extra: 1 },
    { pages: { Divider: { maxDiffPixels: 0 } } },
    { pages: { divider: { maxDiffPixels: -1 } } },
    { pages: { divider: { maxDiffPixels: 1.5, reason: 'x' } } },
    { pages: { divider: { maxDiffPixels: '2', reason: 'x' } } },
    { pages: { divider: { maxDiffPixels: 2 } } },
    { pages: { divider: { maxDiffPixels: 2, reason: '  ' } } },
    { pages: { divider: { maxDiffPixels: 0, reason: 'none needed' } } },
    { pages: { divider: { maxDiffPixels: 0, tolerance: 5 } } },
  ]) assert.throws(() => checkConfig(bad), /visual-diff config/, JSON.stringify(bad));
});

test('the committed tolerance config is valid and allows no difference on the divider page', () => {
  const config = loadConfig();
  assert.equal(toleranceFor(config, 'divider'), 0);
  for (const [page, { maxDiffPixels, reason }] of Object.entries(config.pages)) {
    if (maxDiffPixels > 0) assert.ok(reason, page);
  }
});

// Stand-ins for the page: elements with a light DOM, an optional shadow root and animations; a log records every wait
// and every finish in order. `onFrame(n)` runs on the nth frame (from 1), as frame-scheduled rendering would.
function fakePage() {
  const log = [];
  const animation = (name, { endTime = 300, playbackRate = 1, onFinish } = {}) => {
    const a = { name, playState: 'running', playbackRate, effect: { getComputedTiming: () => ({ endTime }) },
      finish() { log.push(`finish ${name}`); a.playState = 'finished'; onFinish?.(); } };
    return a;
  };
  const node = (localName, { children = [], shadow = null, animations = [] } = {}) => {
    const el = { localName, children, animations, shadowRoot: null };
    if (localName.includes('-')) {
      Object.defineProperty(el, 'updateComplete', { get: () => Promise.resolve().then(() => log.push(`updated ${localName}`)) });
    }
    if (shadow) el.shadowRoot = root(shadow);
    el.querySelectorAll = () => descendants(el);
    el.getAnimations = ({ subtree } = {}) => (subtree ? [el, ...descendants(el)] : [el]).flatMap(n => n.animations);
    return el;
  };
  const root = children => {
    const r = { children };
    r.querySelectorAll = () => descendants(r);
    // A shadow root's getAnimations covers its own tree, not the shadow trees below it.
    r.getAnimations = () => descendants(r).flatMap(n => n.animations);
    return r;
  };
  const descendants = n => n.children.flatMap(c => [c, ...descendants(c)]);
  let frames = 0;
  const env = (stage, onFrame) => ({
    stage,
    fonts: { get ready() { log.push('fonts'); return Promise.resolve(); } },
    registry: { whenDefined: name => { log.push(`defined ${name}`); return Promise.resolve(); } },
    frame: () => { log.push('frame'); onFrame?.(++frames); return Promise.resolve(); },
  });
  return { log, animation, node, env };
}

test('settleStage finishes every finite animation in the stage and its shadow roots, and ends on a round with none', async () => {
  const { log, animation, node, env } = fakePage();
  const grow = animation('grow');
  const fade = animation('fade');
  const inner = animation('inner');
  const spin = animation('spin', { endTime: Infinity });
  const still = animation('still', { playbackRate: 0 });
  const stage = node('div', { children: [
    node('md-radio', { shadow: [node('svg', { animations: [grow] }), node('md-ripple', { shadow: [node('div', { animations: [inner] })] })] }),
    node('span', { animations: [fade, spin, still] }),
  ] });
  await settleStage(env(stage));
  assert.deepEqual([grow, fade, inner, spin, still].map(a => a.playState), ['finished', 'finished', 'finished', 'running', 'running']);
  // Each round waits for every custom element (nested ones included) to be defined and updated, fonts and two frames,
  // then looks; round one finishes what is pending, round two finds nothing and ends the wait.
  const round = ['defined md-radio', 'defined md-ripple', 'updated md-radio', 'updated md-ripple', 'fonts', 'frame', 'frame'];
  assert.deepEqual(log, [...round, 'finish fade', 'finish grow', 'finish inner', ...round]);
});

test('settleStage finishes an animation that finishing another one started, and ends after one round on a still stage', async () => {
  const { log, animation, node, env } = fakePage();
  const span = node('span');
  const second = animation('second');
  span.animations.push(animation('first', { onFinish: () => span.animations.push(second) }));
  await settleStage(env(node('div', { children: [span] })));
  assert.equal(second.playState, 'finished');
  const round = ['fonts', 'frame', 'frame'];
  assert.deepEqual(log, [...round, 'finish first', ...round, 'finish second', ...round]);

  const still = fakePage();
  await settleStage(still.env(still.node('div', { children: [still.node('p')] })));
  assert.deepEqual(still.log, round);
});

test('settleStage catches an animation started in its last frames', async () => {
  // A still stage whose second frame starts a finite animation, as frame-scheduled rendering can: the frames are part
  // of the round, so the round that ran them does not end the wait.
  const { log, animation, node, env } = fakePage();
  const span = node('span');
  const late = animation('late');
  await settleStage(env(node('div', { children: [span] }), n => { if (n === 2) span.animations.push(late); }));
  assert.equal(late.playState, 'finished');
  assert.deepEqual(log, ['fonts', 'frame', 'frame', 'finish late', 'fonts', 'frame', 'frame']);
});

test('settleStage waits for a custom element that appears during a round, and for one with an update pending', async () => {
  const { log, node, env } = fakePage();
  const stage = node('div');
  const late = node('md-late');
  await settleStage(env(stage, n => { if (n === 1) stage.children.push(late); }));
  assert.deepEqual(log, ['fonts', 'frame', 'frame', 'defined md-late', 'updated md-late', 'fonts', 'frame', 'frame']);

  const pending = fakePage();
  const busy = pending.node('md-busy');
  busy.isUpdatePending = true;
  await settleStage(pending.env(pending.node('div', { children: [busy] }), n => { if (n === 2) busy.isUpdatePending = false; }));
  const round = ['defined md-busy', 'updated md-busy', 'fonts', 'frame', 'frame'];
  // The first round ends with no update pending (the second frame finished it), so one round is enough; while it is
  // pending, rounds go on.
  assert.deepEqual(pending.log, round);
  const stuck = fakePage();
  const never = stuck.node('md-never');
  never.isUpdatePending = true;
  await assert.rejects(settleStage(stuck.env(stuck.node('div', { children: [never] }))), /still animating or rendering after 10 rounds/);
});

test('settleStage throws rather than capture a stage that keeps animating', async () => {
  const { animation, node, env } = fakePage();
  const span = node('span');
  const restart = () => span.animations.push(animation('again', { onFinish: restart }));
  restart();
  await assert.rejects(settleStage(env(node('div', { children: [span] }))), /still animating or rendering after 10 rounds/);
});

test('iconFontReady needs a loaded face of the family, not only document.fonts.check', async () => {
  const fonts = (faces, check = true, load = async () => []) => Object.assign(faces, { load, check: () => check });
  const face = (family, status) => ({ family, status });
  assert.equal(await iconFontReady({ fonts: fonts([face('"Material Symbols Outlined"', 'loaded')]) }), true);
  assert.equal(await iconFontReady({ fonts: fonts([face('Material Symbols Outlined', 'loaded')]) }), true);
  // check() passes vacuously when no face of the family is declared: not ready.
  assert.equal(await iconFontReady({ fonts: fonts([]) }), false);
  assert.equal(await iconFontReady({ fonts: fonts([face('Roboto', 'loaded')]) }), false);
  for (const status of ['unloaded', 'loading', 'error']) {
    assert.equal(await iconFontReady({ fonts: fonts([face('Material Symbols Outlined', status)]) }), false, status);
  }
  assert.equal(await iconFontReady({ fonts: fonts([face('Material Symbols Outlined', 'loaded')], false) }), false);
  assert.equal(await iconFontReady({ fonts: fonts([face('Material Symbols Outlined', 'loaded')], true, async () => { throw new Error('x'); }) }), false);
});
