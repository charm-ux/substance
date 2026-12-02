// md-circular-progress and md-linear-progress, public API and quirks: every check runs the same page code against
// @material/web 2.5.0 and Substance in the same engine and run, and expects the same, stated result from both. The
// registration checks at the end cover the Substance rules (idempotent registration, the class-only entry), which differ
// from @material/web on purpose.
import { both as entries, entries as byTag } from './progress.diff.mjs';
import { expect, substanceUrl, test } from './support/fixtures.mjs';

const pair = { reference: entries.material, candidate: entries.substance };

// Runs `fn(stage, arg)` in a fresh stage in both pages and returns [reference, candidate].
async function both(openPair, fn, arg) {
  const pages = await openPair(pair);
  const run = page => page.evaluate(async ({ source, arg }) => {
    await window.harnessReady;
    const stage = document.createElement('div');
    document.body.replaceChildren(stage);
    return new Function('stage', 'arg', `return (${source})(stage, arg);`)(stage, arg);
  }, { source: fn.toString(), arg });
  return [await run(pages.reference), await run(pages.candidate)];
}

async function same(openPair, fn, expected, arg) {
  const [reference, candidate] = await both(openPair, fn, arg);
  expect(reference, '@material/web').toEqual(expected);
  expect(candidate, 'Substance').toEqual(reference);
}

const ELEMENTS = [
  { tag: 'md-circular-progress', name: 'MdCircularProgress', module: 'progress/circular-progress.js', key: 'circular' },
  { tag: 'md-linear-progress', name: 'MdLinearProgress', module: 'progress/linear-progress.js', key: 'linear' },
];

for (const { tag, name, key } of ELEMENTS) {
  test(`${tag} is defined as the ${name} its module exports`, async ({ openPair }) => {
    const pages = await openPair(pair);
    for (const [page, url] of [[pages.reference, byTag[key].material[0]], [pages.candidate, byTag[key].substance[0]]]) {
      const result = await page.evaluate(async ({ url, tag, name }) => {
        const module = await import(url);
        return { exports: Object.keys(module).sort(), defined: customElements.get(tag) === module[name],
          instance: document.createElement(tag) instanceof module[name] };
      }, { url, tag, name });
      expect(result).toEqual({ exports: [name], defined: true, instance: true });
    }
  });
}

test('the progress properties default to no progress out of 1, and add no attribute to the host', async ({ openPair }) => {
  await same(openPair, async stage => {
    stage.innerHTML = '<md-circular-progress></md-circular-progress><md-linear-progress></md-linear-progress>';
    const out = [];
    for (const el of stage.children) {
      await el.updateComplete;
      out.push({ value: el.value, max: el.max, indeterminate: el.indeterminate, fourColor: el.fourColor, buffer: el.buffer,
        attributes: el.getAttributeNames(), tabIndex: el.tabIndex, mode: el.shadowRoot?.mode });
    }
    return out;
  }, [
    { value: 0, max: 1, indeterminate: false, fourColor: false, buffer: undefined, attributes: [], tabIndex: -1, mode: 'open' },
    { value: 0, max: 1, indeterminate: false, fourColor: false, buffer: 0, attributes: [], tabIndex: -1, mode: 'open' },
  ]);
});

for (const { tag } of ELEMENTS) {
  test(`quirk: ${tag} reads its attributes into properties but reflects none of them back`, async ({ openPair }) => {
    await same(openPair, async (stage, tag) => {
      stage.innerHTML = `<${tag} value="0.25" max="2" indeterminate four-color buffer="0.5"></${tag}>`;
      const el = stage.firstElementChild;
      await el.updateComplete;
      const read = { value: el.value, max: el.max, indeterminate: el.indeterminate, fourColor: el.fourColor };
      // Any attribute value, even "false", is true (a boolean attribute); a number attribute is read with Number().
      el.setAttribute('indeterminate', 'false');
      el.setAttribute('value', 'abc');
      const converted = { indeterminate: el.indeterminate, value: el.value };
      el.removeAttribute('indeterminate');
      el.removeAttribute('four-color');
      el.removeAttribute('value');
      const removed = { indeterminate: el.indeterminate, fourColor: el.fourColor, value: el.value };
      const fresh = document.createElement(tag);
      stage.append(fresh);
      Object.assign(fresh, { value: 0.5, max: 4, indeterminate: true, fourColor: true });
      await fresh.updateComplete;
      return { read, converted, removed, reflected: fresh.getAttributeNames() };
    }, {
      read: { value: 0.25, max: 2, indeterminate: true, fourColor: true },
      converted: { indeterminate: true, value: NaN },
      removed: { indeterminate: false, fourColor: false, value: null },
      reflected: [],
    }, tag);
  });
}

test('md-linear-progress reads buffer as a number and does not reflect it', async ({ openPair }) => {
  await same(openPair, async stage => {
    stage.innerHTML = '<md-linear-progress buffer="0.75"></md-linear-progress>';
    const el = stage.firstElementChild;
    await el.updateComplete;
    const seen = [el.buffer];
    el.buffer = 0.5;
    await el.updateComplete;
    seen.push(el.getAttribute('buffer'));
    el.removeAttribute('buffer');
    seen.push(el.buffer);
    return seen;
  }, [0.75, '0.75', null]);
});

// The progress bar is the element inside the shadow root: a <div role="progressbar"> with the range in ARIA attributes.
for (const { tag } of ELEMENTS) {
  test(`${tag} renders a progressbar whose ARIA range follows value and max, with no value while indeterminate`, async ({ openPair }) => {
    await same(openPair, async (stage, tag) => {
      stage.innerHTML = `<${tag}></${tag}>`;
      const el = stage.firstElementChild;
      const bar = () => el.shadowRoot.querySelector('[role="progressbar"]');
      const aria = () => Object.fromEntries(['aria-label', 'aria-valuemin', 'aria-valuemax', 'aria-valuenow']
        .map(a => [a, bar().getAttribute(a)]));
      const seen = [];
      await el.updateComplete;
      seen.push({ classes: bar().className.trim().split(/\s+/), ...aria() });
      Object.assign(el, { value: 3, max: 4 });
      await el.updateComplete;
      seen.push(aria());
      // Quirk: neither the value nor the range is clamped.
      Object.assign(el, { value: 7, max: -2 });
      await el.updateComplete;
      seen.push(aria());
      Object.assign(el, { indeterminate: true, fourColor: true });
      await el.updateComplete;
      seen.push({ classes: bar().className.trim().split(/\s+/).sort(), ...aria() });
      return seen;
    }, [
      { classes: ['progress'], 'aria-label': null, 'aria-valuemin': '0', 'aria-valuemax': '1', 'aria-valuenow': '0' },
      { 'aria-label': null, 'aria-valuemin': '0', 'aria-valuemax': '4', 'aria-valuenow': '3' },
      { 'aria-label': null, 'aria-valuemin': '0', 'aria-valuemax': '-2', 'aria-valuenow': '7' },
      { classes: ['four-color', 'indeterminate', 'progress'], 'aria-label': null, 'aria-valuemin': '0', 'aria-valuemax': '-2', 'aria-valuenow': null },
    ], tag);
  });

  test(`${tag} delegates its aria-label to the progressbar, which the accessibility tree names`, async ({ openPair }) => {
    const pages = await openPair(pair);
    for (const page of [pages.reference, pages.candidate]) {
      await page.evaluate(async tag => {
        document.body.innerHTML = `<${tag} value="0.5" aria-label="Download progress"></${tag}>`;
        await document.body.firstElementChild.updateComplete;
      }, tag);
    }
    const read = page => page.evaluate(() => {
      const el = document.body.firstElementChild;
      const bar = el.shadowRoot.querySelector('[role="progressbar"]');
      return { host: el.getAttributeNames().sort(), hostLabel: el.getAttribute('aria-label'), ariaLabel: el.ariaLabel,
        bar: bar.getAttribute('aria-label') };
    });
    const reference = await read(pages.reference);
    // The host keeps its label as data-aria-label (aria delegation), which getAttribute('aria-label') still reads, so
    // only the progressbar carries the ARIA attribute.
    expect(reference).toEqual({ host: ['data-aria-label', 'value'], hostLabel: 'Download progress', ariaLabel: 'Download progress',
      bar: 'Download progress' });
    expect(await read(pages.candidate)).toEqual(reference);
    for (const page of [pages.reference, pages.candidate]) {
      await expect(page.getByRole('progressbar', { name: 'Download progress' })).toHaveCount(1);
      await expect(page.getByRole('progressbar', { name: 'Download progress' })).toHaveAttribute('aria-valuenow', '0.5');
    }
  });
}

test('md-circular-progress draws its determinate arc with stroke-dashoffset (1 - value / max) x 100, unclamped', async ({ openPair }) => {
  await same(openPair, async stage => {
    stage.innerHTML = '<md-circular-progress></md-circular-progress>';
    const el = stage.firstElementChild;
    const seen = [];
    for (const [value, max] of [[0, 1], [0.25, 1], [3, 4], [2, 1], [-1, 1], [0, 0]]) {
      Object.assign(el, { value, max });
      await el.updateComplete;
      seen.push(el.shadowRoot.querySelector('.active-track').getAttribute('stroke-dashoffset'));
    }
    el.indeterminate = true;
    await el.updateComplete;
    seen.push(!!el.shadowRoot.querySelector('svg'), el.shadowRoot.querySelectorAll('.spinner .circle').length);
    return seen;
  }, ['100', '75', '25', '-100', '200', 'NaN', false, 2]);
});

test('md-linear-progress scales its bar to value / max and its track to buffer / max, unclamped', async ({ openPair }) => {
  await same(openPair, async stage => {
    stage.innerHTML = '<md-linear-progress></md-linear-progress>';
    const el = stage.firstElementChild;
    const seen = [];
    // The inline transform's scale, as a fraction: the engines serialise scaleX(25%) as it is or as scaleX(0.25).
    const scale = selector => {
      const m = /^scaleX\((-?[\d.]+)(%?)\)$/.exec(el.shadowRoot.querySelector(selector).style.transform);
      return m ? Number(m[1]) / (m[2] ? 100 : 1) : null;
    };
    const read = () => ({ bar: scale('.primary-bar'), track: scale('.inactive-track') });
    for (const [value, max, buffer] of [[0, 1, 0], [0.25, 1, 0.5], [3, 4, 0], [2, 1, 3], [0.5, 1, -1], [0, 0, 0]]) {
      Object.assign(el, { value, max, buffer });
      await el.updateComplete;
      seen.push(read());
    }
    // Indeterminate: both full, whatever the value and buffer.
    Object.assign(el, { value: 0.5, max: 1, buffer: 0.5, indeterminate: true });
    await el.updateComplete;
    seen.push(read());
    return seen;
  }, [
    { bar: 0, track: 1 },
    { bar: 0.25, track: 0.5 },
    { bar: 0.75, track: 1 },
    { bar: 2, track: 3 },
    { bar: 0.5, track: 1 },
    // Quirk: 0 / 0 is NaN, an invalid transform the style ignores, so the bar keeps its previous scale.
    { bar: 0.5, track: 1 },
    { bar: 1, track: 1 },
  ]);
});

test('md-linear-progress shows its moving buffer dots only for a buffer in (0, max) with progress short of max', async ({ openPair }) => {
  await same(openPair, async stage => {
    stage.innerHTML = '<md-linear-progress></md-linear-progress>';
    const el = stage.firstElementChild;
    const seen = {};
    const cases = {
      'no buffer': { value: 0.5, buffer: 0 }, 'negative buffer': { value: 0.5, buffer: -0.5 }, buffer: { value: 0.5, buffer: 0.8 },
      'buffer below value': { value: 0.8, buffer: 0.5 }, 'buffer at max': { value: 0.5, buffer: 1 },
      'value at max': { value: 1, buffer: 0.8 }, indeterminate: { value: 0.5, buffer: 0.8, indeterminate: true },
      'null buffer': { value: 0.5, buffer: null },
    };
    for (const [name, props] of Object.entries(cases)) {
      Object.assign(el, { indeterminate: false, max: 1, ...props });
      await el.updateComplete;
      const dots = el.shadowRoot.querySelector('.dots');
      seen[name] = { hidden: dots.hidden, display: getComputedStyle(dots).display,
        animations: dots.getAnimations().map(a => a.animationName) };
    }
    return seen;
  }, {
    'no buffer': { hidden: true, display: 'none', animations: [] },
    'negative buffer': { hidden: true, display: 'none', animations: [] },
    buffer: { hidden: false, display: 'block', animations: ['buffering'] },
    // Quirk: a buffer below the progress still shows the dots, beyond the bar.
    'buffer below value': { hidden: false, display: 'block', animations: ['buffering'] },
    'buffer at max': { hidden: true, display: 'none', animations: [] },
    'value at max': { hidden: true, display: 'none', animations: [] },
    indeterminate: { hidden: true, display: 'none', animations: [] },
    'null buffer': { hidden: true, display: 'none', animations: [] },
  });
});

// The animated states: each indeterminate indicator, in one colour and in four, and the linear buffer's moving dots. For
// each, the infinite animations its shadow root runs (name:iterations:playState), and whether every one of them advances
// across two frames. Also whether the page matches prefers-reduced-motion: reduce.
const ANIMATED = {
  'circular indeterminate': '<md-circular-progress indeterminate></md-circular-progress>',
  'circular indeterminate four-color': '<md-circular-progress indeterminate four-color></md-circular-progress>',
  'linear indeterminate': '<md-linear-progress indeterminate></md-linear-progress>',
  'linear indeterminate four-color': '<md-linear-progress indeterminate four-color></md-linear-progress>',
  'linear buffer': '<md-linear-progress value="0.5" buffer="0.8"></md-linear-progress>',
};

async function readAnimations(stage, cases) {
  const frames = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
  const out = { reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches, cases: {} };
  for (const [name, markup] of Object.entries(cases)) {
    stage.innerHTML = markup;
    const el = stage.firstElementChild;
    await el.updateComplete;
    // content-visibility: auto skips a new host's contents, and so its animations, until the next frames.
    await frames();
    const animations = el.shadowRoot.getAnimations();
    const before = animations.map(a => a.currentTime);
    await frames();
    out.cases[name] = {
      animations: [...new Set(animations.map(a => `${a.animationName}:${a.effect.getComputedTiming().iterations}:${a.playState}`))].sort(),
      advancing: animations.length > 0 && animations.every((a, i) => a.currentTime > before[i]),
    };
  }
  return out;
}

const RUNNING_ANIMATIONS = {
  'circular indeterminate': { animations: ['expand-arc:Infinity:running', 'linear-rotate:Infinity:running', 'rotate-arc:Infinity:running'], advancing: true },
  'circular indeterminate four-color': { animations: ['expand-arc:Infinity:running', 'four-color:Infinity:running',
    'linear-rotate:Infinity:running', 'rotate-arc:Infinity:running'], advancing: true },
  'linear indeterminate': { animations: ['primary-indeterminate-scale:Infinity:running', 'primary-indeterminate-translate:Infinity:running',
    'secondary-indeterminate-scale:Infinity:running', 'secondary-indeterminate-translate:Infinity:running'], advancing: true },
  'linear indeterminate four-color': { animations: ['four-color:Infinity:running', 'primary-indeterminate-scale:Infinity:running',
    'primary-indeterminate-translate:Infinity:running', 'secondary-indeterminate-scale:Infinity:running',
    'secondary-indeterminate-translate:Infinity:running'], advancing: true },
  'linear buffer': { animations: ['buffering:Infinity:running'], advancing: true },
};

test('the indeterminate indicators and the buffer dots run their infinite animations, with the four-colour cycle only when four-color is set', async ({ openPair }) => {
  await same(openPair, readAnimations, { reducedMotion: false, cases: RUNNING_ANIMATIONS }, ANIMATED);
});

test.describe('reduced motion', () => {
  // A context option, so both pages of the pair prefer reduced motion. The test asserts the media query matches in both
  // pages, so an engine that cannot emulate it fails here instead of comparing two ordinary renderings.
  test.use({ reducedMotion: 'reduce' });

  test('quirk: with reduced motion preferred, the infinite animations still run, as @material/web 2.5.0 has no rule for it', async ({ openPair }) => {
    await same(openPair, readAnimations, { reducedMotion: true, cases: RUNNING_ANIMATIONS }, ANIMATED);
  });
});

test('the progress hosts\' boxes: a 48px circle and a 4px bar at least 80px wide, both strictly contained', async ({ openPair }) => {
  await same(openPair, async stage => {
    stage.style.width = '40px';
    stage.innerHTML = '<md-circular-progress></md-circular-progress><md-linear-progress></md-linear-progress>';
    const out = [];
    for (const el of stage.children) {
      await el.updateComplete;
      const cs = getComputedStyle(el);
      const box = el.getBoundingClientRect();
      out.push({ display: cs.display, contain: cs.contain, contentVisibility: cs.contentVisibility, width: box.width, height: box.height });
    }
    return out;
  }, [
    { display: 'inline-flex', contain: 'strict', contentVisibility: 'auto', width: 48, height: 48 },
    { display: 'flex', contain: 'strict', contentVisibility: 'auto', width: 80, height: 4 },
  ]);
});

test('md-linear-progress mirrors itself in RTL; md-circular-progress turns clockwise in both directions', async ({ openPair }) => {
  await same(openPair, async stage => {
    stage.dir = 'rtl';
    stage.innerHTML = '<md-circular-progress></md-circular-progress><md-linear-progress></md-linear-progress>';
    const out = [];
    for (const el of stage.children) {
      await el.updateComplete;
      out.push(getComputedStyle(el).transform);
    }
    stage.dir = 'ltr';
    for (const el of stage.children) out.push(getComputedStyle(el).transform);
    return out;
  }, ['none', 'matrix(-1, 0, 0, -1, 0, 0)', 'none', 'none']);
});

test('quirk: the hidden attribute does not hide the progress indicators (their display wins over the UA rule)', async ({ openPair }) => {
  await same(openPair, async stage => {
    stage.innerHTML = '<md-circular-progress hidden></md-circular-progress><md-linear-progress hidden></md-linear-progress>';
    const out = [];
    for (const el of stage.children) {
      await el.updateComplete;
      out.push({ hidden: el.hidden, display: getComputedStyle(el).display });
    }
    return out;
  }, [{ hidden: true, display: 'inline-flex' }, { hidden: true, display: 'flex' }]);
});

// The listeners are on the document, so they see the composed and bubbling events the hosts could dispatch; the
// shadow parts' own animation and transition events are not composed and do not reach it.
test('the progress indicators dispatch no event when they connect, render and update', async ({ openPair }) => {
  await same(openPair, async stage => {
    const seen = [];
    for (const type of ['ready', 'change', 'input', 'load', 'slotchange', 'connected', 'updated', 'animationstart', 'transitionend']) {
      document.addEventListener(type, e => seen.push(e.type), { capture: true });
    }
    stage.innerHTML = '<md-circular-progress></md-circular-progress><md-linear-progress></md-linear-progress>';
    for (const el of stage.children) {
      await el.updateComplete;
      el.value = 0.5;
      await el.updateComplete;
    }
    await new Promise(resolve => requestAnimationFrame(() => resolve()));
    return seen;
  }, []);
});

for (const { tag } of ELEMENTS) {
  test(`${tag}.styles is one stylesheet with @material/web's rules`, async ({ openPair }) => {
    const [reference, candidate] = await both(openPair, (stage, tag) => {
      const El = customElements.get(tag);
      const sheet = El.styles[0];
      return { array: Array.isArray(El.styles), length: El.styles.length, css: sheet.cssText ?? [...sheet.cssRules].map(r => r.cssText).join('') };
    }, tag);
    expect(reference).toMatchObject({ array: true, length: 1 });
    expect(candidate).toEqual(reference);
  });
}

test('quirk: progress/harness.js finds no interactive element (it looks in the light DOM, not the shadow root)', async ({ openPair }) => {
  const pages = await openPair(pair);
  for (const [page, url] of [[pages.reference, '/lib/material/progress/harness.js'], [pages.candidate, substanceUrl('progress/harness')]]) {
    const result = await page.evaluate(async url => {
      const { CircularProgressHarness, LinearProgressHarness } = await import(url);
      document.body.innerHTML = '<md-circular-progress></md-circular-progress><md-linear-progress></md-linear-progress>';
      const [circular, linear] = document.body.children;
      return [await new CircularProgressHarness(circular).getInteractiveElement(),
        await new LinearProgressHarness(linear).getInteractiveElement()];
    }, url);
    expect(result).toEqual([null, null]);
  }
});

test.describe('forced colours', () => {
  // A context option, so every page of the pair (both libraries) renders with forced colours. The test asserts the media
  // query matches in both pages, so an engine that cannot emulate forced colours fails here instead of comparing two
  // ordinary renderings.
  test.use({ forcedColors: 'active' });

  test('in forced-colors mode the indicators draw in CanvasText, not their colour tokens, as @material/web does', async ({ openPair }) => {
    const pages = await openPair(pair);
    const read = p => p.evaluate(async () => {
      await window.harnessReady;
      document.body.innerHTML = '<md-circular-progress value="0.5" style="--md-circular-progress-active-indicator-color: rgb(1, 2, 3)"></md-circular-progress>'
        + '<md-circular-progress indeterminate style="--md-circular-progress-active-indicator-color: rgb(1, 2, 3)"></md-circular-progress>'
        + '<md-linear-progress value="0.5" buffer="0.8" style="--md-linear-progress-active-indicator-color: rgb(1, 2, 3)"></md-linear-progress>';
      const [determinate, indeterminate, linear] = document.body.children;
      for (const el of document.body.children) await el.updateComplete;
      const probe = document.createElement('div');
      probe.style.color = 'CanvasText';
      probe.style.backgroundColor = 'Canvas';
      document.body.append(probe);
      const q = (el, s) => getComputedStyle(el.shadowRoot.querySelector(s));
      return {
        matches: matchMedia('(forced-colors: active)').matches,
        canvasText: getComputedStyle(probe).color,
        canvas: getComputedStyle(probe).backgroundColor,
        stroke: q(determinate, '.active-track').stroke,
        circle: [q(indeterminate, '.circle').borderTopColor, q(indeterminate, '.circle').borderBottomColor],
        outline: [getComputedStyle(linear).outlineWidth, getComputedStyle(linear).outlineStyle, getComputedStyle(linear).outlineColor],
        bar: q(linear, '.bar-inner').backgroundColor,
        dots: q(linear, '.dots').backgroundColor,
      };
    });
    const reference = await read(pages.reference);
    expect(reference.matches, 'forced colours are emulated').toBe(true);
    expect(reference.stroke).toBe(reference.canvasText);
    expect(reference.circle).toEqual([reference.canvasText, reference.canvas]);
    expect(reference.outline).toEqual(['1px', 'solid', reference.canvasText]);
    expect(reference.bar).toBe(reference.canvasText);
    expect(reference.dots).toBe(reference.canvasText);
    expect(await read(pages.candidate)).toEqual(reference);
  });
});

// Substance rules: registration never throws (an earlier definition wins), and progress/class.js defines nothing.
for (const { tag, name, key } of ELEMENTS) {
  test(`Substance: importing ${byTag[key].substance[0].split('/').slice(3).join('/')} when ${tag} is already defined keeps that definition and does not throw`, async ({ openPair }) => {
    const pages = await openPair({ reference: byTag[key].material, candidate: byTag[key].material });
    const result = await pages.candidate.evaluate(async ({ url, tag, name }) => {
      const before = customElements.get(tag);
      const module = await import(url);
      return { kept: customElements.get(tag) === before, differs: module[name] !== before };
    }, { url: byTag[key].substance[0], tag, name });
    expect(result).toEqual({ kept: true, differs: true });
  });
}

test('Substance: progress/class.js exports MdCircularProgress and MdLinearProgress and defines no element', async ({ openPair }) => {
  const pages = await openPair({ reference: byTag.circular.material, candidate: ['/fixtures/empty.js'] });
  const result = await pages.candidate.evaluate(async url => {
    const module = await import(url);
    return { exports: Object.keys(module).sort(), defined: [customElements.get('md-circular-progress') ?? null, customElements.get('md-linear-progress') ?? null],
      named: [module.MdCircularProgress.name, module.MdLinearProgress.name] };
  }, substanceUrl('progress/class'));
  expect(result).toEqual({ exports: ['MdCircularProgress', 'MdLinearProgress'], defined: [null, null],
    named: ['MdCircularProgress', 'MdLinearProgress'] });
});
