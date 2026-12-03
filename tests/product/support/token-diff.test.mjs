// The pure parts of the token differential harness (support/token-diff.mjs): the token list from the inventory,
// probe values, style diffs and the assessment rules. The browser half runs in the product specs.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import {
  assessTokenDiff, changedProperties, checkComponent, createPartMeter, diffStyles, innermostFallback, PART_READS_PER_TEST, probeFor,
  readInPage, stateChunks, statesPerTest, tokenDiff, tokensFromInventory,
} from './token-diff.mjs';

test('tokensFromInventory reads the divider entry of inventory/tokens.json', () => {
  const inventory = JSON.parse(readFileSync(new URL('../../../inventory/tokens.json', import.meta.url), 'utf8'));
  const expected = Object.entries(inventory.components.divider.tokens).map(([name, f]) => [name, Array.isArray(f) ? f : [f]]).sort();
  assert.deepEqual([...tokensFromInventory('divider')], expected);
  assert.ok(expected.length > 0);
});

test('tokensFromInventory sorts names and fallbacks, keeps null, and refuses another source or a missing component', () => {
  const inventory = { source: '@material/web 2.5.0', components: { x: { tokens: { '--md-x-b': ['2px', '1px'], '--md-x-a': null } } } };
  assert.deepEqual([...tokensFromInventory('x', inventory)], [['--md-x-a', [null]], ['--md-x-b', ['1px', '2px']]]);
  assert.throws(() => tokensFromInventory('x', { ...inventory, source: '@material/web 2.4.0' }), /2\.5\.0 required/);
  assert.throws(() => tokensFromInventory('y', inventory), /no tokens for y/);
  assert.throws(() => tokensFromInventory('x', { ...inventory, components: { x: { tokens: {} } } }), /no tokens for x/);
});

test('innermostFallback follows a fallback chain to its literal', () => {
  assert.equal(innermostFallback('var(--md-sys-color-outline-variant, #cac4d0)'), '#cac4d0');
  assert.equal(innermostFallback('var(--a, var(--b, 1px))'), '1px');
  assert.equal(innermostFallback('1px'), '1px');
  assert.equal(innermostFallback('var(--a)'), null);
  assert.equal(innermostFallback(null), null);
});

test('probeFor picks a value of the default type that differs from the default', () => {
  assert.equal(probeFor('var(--md-sys-color-outline-variant, #cac4d0)'), 'rgb(1, 2, 3)');
  assert.equal(probeFor('rgba(0, 0, 0, 0.5)'), 'rgb(1, 2, 3)');
  assert.equal(probeFor('1px'), '7px');
  assert.equal(probeFor('7px'), '9px');
  assert.equal(probeFor('1.5rem'), '7rem');
  assert.equal(probeFor('0.38'), '0.37');
  assert.equal(probeFor('0.37'), '0.63');
  assert.equal(probeFor('Roboto'), null);
  assert.equal(probeFor(null), null);
});

test('diffStyles lists every differing property and missing part, and nothing for equal snapshots', () => {
  const a = { host: { color: 'red', height: '1px' }, line: { width: '2px' } };
  assert.deepEqual(diffStyles(a, structuredClone(a)), []);
  assert.deepEqual(diffStyles(a, { host: { color: 'blue', height: '1px', extra: 'x' }, line: null }), [
    { part: 'host', property: 'color', reference: 'red', candidate: 'blue' },
    { part: 'host', property: 'extra', reference: '(absent)', candidate: 'x' },
    { part: 'line', property: '(part)', reference: 'present', candidate: 'missing' },
  ]);
  assert.deepEqual(changedProperties(a, { ...a, host: { color: 'red', height: '7px' } }), ['host.height']);
});

test('changedProperties compares a url(#id) reference without its id, and diffStyles keeps it exact', () => {
  const before = { circle: { 'mask-image': 'url("#cutout3")', fill: 'red' } };
  const renumbered = { circle: { 'mask-image': 'url("#cutout4")', fill: 'red' } };
  assert.deepEqual(changedProperties(before, renumbered), []);
  assert.deepEqual(changedProperties(before, { circle: { 'mask-image': 'url(#cutout9)', fill: 'blue' } }), ['circle.fill']);
  // Anything else in the value still counts, and so does a change between url() and none or an external url.
  assert.deepEqual(changedProperties(before, { circle: { 'mask-image': 'none', fill: 'red' } }), ['circle.mask-image']);
  assert.deepEqual(changedProperties(before, { circle: { 'mask-image': 'url("a.svg#cutout3")', fill: 'red' } }),
    ['circle.mask-image']);
  assert.equal(diffStyles(before, renumbered).length, 1);
});

test('changedProperties still detects a change to a url() value besides its id, or to another property', () => {
  const layered = id => `url("#${id}"), linear-gradient(rgb(255, 0, 0), rgb(0, 0, 255))`;
  const before = {
    circle: { 'mask-image': layered('cutout3'), 'mask-mode': 'alpha', fill: 'red' },
    dot: { fill: 'red' },
  };
  const changed = (part, property, value) => ({ ...before, [part]: { ...before[part], [property]: value } });
  // Only the id differs: no effect.
  assert.deepEqual(changedProperties(before, changed('circle', 'mask-image', layered('cutout4'))), []);
  // Another layer of the same value, a different fragment-free url, another property, another part: each detected.
  assert.deepEqual(changedProperties(before, changed('circle', 'mask-image',
    'url("#cutout4"), linear-gradient(rgb(255, 0, 0), rgb(0, 128, 0))')), ['circle.mask-image']);
  assert.deepEqual(changedProperties(before, changed('circle', 'mask-image',
    'url("https://example.com/m.svg"), linear-gradient(rgb(255, 0, 0), rgb(0, 0, 255))')), ['circle.mask-image']);
  assert.deepEqual(changedProperties(before, changed('circle', 'mask-mode', 'luminance')), ['circle.mask-mode']);
  assert.deepEqual(changedProperties(before, changed('dot', 'fill', 'blue')), ['dot.fill']);
  // A url(#id) in one snapshot and none in the other is a change.
  assert.deepEqual(changedProperties(before, changed('circle', 'mask-image', 'none')), ['circle.mask-image']);
});

const result = over => ({ state: 'default', token: '--md-x', value: '7px', defaults: [], overridden: [], effect: ['host.height'], ...over });
const states = ['default', 'inset'];

test('assessTokenDiff passes equal styles with a visible effect', () => {
  assert.deepEqual(assessTokenDiff(result(), { states }), []);
  assert.deepEqual(assessTokenDiff(result({ token: null, value: null, effect: [] }), { states }), []);
});

test('assessTokenDiff reports wrong defaults and wrong overridden styles', () => {
  const d = { part: 'host', property: 'height', reference: '1px', candidate: '2px' };
  assert.deepEqual(assessTokenDiff(result({ defaults: [d] }), { states }), ['default, no token set: host height: reference "1px", candidate "2px"']);
  assert.deepEqual(assessTokenDiff(result({ token: null, defaults: [d] }), { states }), ['default, no token set: host height: reference "1px", candidate "2px"']);
  assert.deepEqual(assessTokenDiff(result({ overridden: [d] }), { states }), ['default, --md-x: 7px: host height: reference "1px", candidate "2px"']);
});

test('a token without visible effect must be listed with the state that shows it, and a listing must be true', () => {
  assert.deepEqual(assessTokenDiff(result({ effect: [] }), { states }), ['--md-x has no visible effect in default; list it with the state that shows it']);
  assert.deepEqual(assessTokenDiff(result({ effect: [] }), { states, noEffect: { '--md-x': { default: 'inset' } } }), []);
  assert.deepEqual(assessTokenDiff(result(), { states, noEffect: { '--md-x': { default: 'inset' } } }),
    ['--md-x is listed as having no effect in default but changes host.height']);
  assert.deepEqual(assessTokenDiff(result({ effect: [] }), { states, noEffect: { '--md-x': { default: 'hover' } } }),
    ['--md-x in default: listed with an unknown state "hover"']);
  assert.deepEqual(assessTokenDiff(result({ effect: [] }), { states, noEffect: { '--md-x': { default: 'default' } } }),
    ['--md-x in default: listed with its own state']);
});

test('checkComponent accepts a well-formed component and refuses malformed ones', () => {
  const good = { tag: 'md-x', entries: { reference: '/a', candidate: '/b' }, parts: { host: {}, line: { pseudo: '::before' }, inner: { shadow: '.x' } },
    states: { default: { markup: '<md-x></md-x>' }, rtl: { markup: '<md-x></md-x>', dir: 'rtl' } } };
  assert.deepEqual(checkComponent(good), ['default', 'rtl']);
  for (const bad of [
    { ...good, tag: 'x' },
    { ...good, entries: { reference: '/a' } },
    { ...good, parts: {} },
    { ...good, parts: { host: { other: 1 } } },
    { ...good, parts: { host: { pseudo: '::selection' } } },
    { ...good, states: {} },
    { ...good, states: { default: { markup: '<md-x></md-x>', dir: 'up' } } },
    { ...good, states: { default: {} } },
  ]) assert.throws(() => checkComponent(bad), /token-diff component/);
});

test('checkComponent accepts nested shadow and light-DOM parts and interaction states, and refuses malformed ones', () => {
  const good = { tag: 'md-x', entries: { reference: '/a', candidate: '/b' },
    parts: { host: {}, deep: { shadow: ['md-y', '.surface'], pseudo: '::after' }, icon: { light: '[slot=icon]' } },
    states: { default: { markup: '<md-x></md-x>' }, hover: { markup: '<md-x></md-x>', interact: 'hover' },
      focus: { markup: '<md-x></md-x>', interact: 'focus' }, press: { markup: '<md-x></md-x>', interact: 'press' } } };
  assert.deepEqual(checkComponent(good), ['default', 'hover', 'focus', 'press']);
  for (const bad of [
    { ...good, parts: { deep: { shadow: [] } } },
    { ...good, parts: { deep: { shadow: ['md-y', ''] } } },
    { ...good, parts: { deep: { shadow: 1 } } },
    { ...good, parts: { icon: { light: '' } } },
    { ...good, parts: { icon: { light: 'i', shadow: '.x' } } },
    { ...good, states: { default: { markup: '<md-x></md-x>', interact: 'drag' } } },
    { ...good, states: { default: { markup: '<md-x></md-x>', other: 1 } } },
  ]) assert.throws(() => checkComponent(bad), /token-diff component/);
});

// A component with `parts` parts and `states` states named s1, s2, ...
const sized = (parts, states) => ({ tag: 'md-x', entries: { reference: '/a', candidate: '/b' },
  parts: Object.fromEntries(Array.from({ length: parts }, (_, i) => [`p${i + 1}`, i ? { shadow: `.p${i + 1}` } : {}])),
  states: Object.fromEntries(Array.from({ length: states }, (_, i) => [`s${i + 1}`, { markup: '<md-x></md-x>' }])) });

test('statesPerTest fits floor(budget / parts) states in a test, at least one, and refuses a bad budget', () => {
  assert.equal(PART_READS_PER_TEST, 120);
  assert.equal(statesPerTest(sized(10, 12)), 12);
  assert.equal(statesPerTest(sized(26, 15)), 4);
  assert.equal(statesPerTest(sized(35, 15)), 3);
  assert.equal(statesPerTest(sized(120, 3)), 1);
  assert.throws(() => statesPerTest(sized(121, 3)), /parts: more than 120/);
  assert.equal(statesPerTest(sized(10, 12), 25), 2);
  for (const bad of [0, -1, 1.5, '120']) assert.throws(() => statesPerTest(sized(10, 12), bad), /budget/);
  assert.throws(() => statesPerTest({ ...sized(10, 12), states: {} }), /token-diff component/);
});

test('stateChunks splits the states in order into the fewest, most even chunks that fit, each labelled', () => {
  // 10 parts: 12 states fit in one test.
  assert.deepEqual(stateChunks(sized(10, 12)).map(c => c.label), ['every state']);
  assert.deepEqual(stateChunks(sized(10, 12))[0].states, Object.keys(sized(10, 12).states));
  // 26 parts: at most 4 states, so 15 states in 4 chunks of 4, 4, 4, 3.
  const chunks = stateChunks(sized(26, 15));
  assert.deepEqual(chunks.map(c => c.states.length), [4, 4, 4, 3]);
  assert.deepEqual(chunks.flatMap(c => c.states), Object.keys(sized(26, 15).states));
  assert.deepEqual(chunks.map(c => c.label), ['states s1, s2, s3, s4', 'states s5, s6, s7, s8', 'states s9, s10, s11, s12', 'states s13, s14, s15']);
  // 15 parts: at most 8, so 25 states in 4 chunks of 7, 6, 6, 6 (not 8, 8, 8, 1).
  assert.deepEqual(stateChunks(sized(15, 25)).map(c => c.states.length), [7, 6, 6, 6]);
  // As many parts as the budget: one state per test.
  assert.deepEqual(stateChunks(sized(120, 3)).map(c => c.label), ['states s1', 'states s2', 'states s3']);
  assert.throws(() => stateChunks(sized(10, 12), 0), /budget/);
});

test('a part meter adds every diff of a test to one budget, across components, and restarts with the next test', () => {
  const meter = createPartMeter();
  // A chunk of four 26-part states (104 reads) fits; a fifth state of the same test does not.
  for (let i = 1; i <= 4; i++) assert.equal(meter.charge(sized(26, 15), 'test-a'), 26 * i);
  assert.throws(() => meter.charge(sized(26, 15), 'test-a'), /would read 130 part styles .*over PART_READS_PER_TEST \(120\).*stateChunks/);
  // The budget counts part reads, not calls: one 100-part diff and then twenty one-part diffs fit, the twenty-first does not.
  assert.equal(meter.charge(sized(100, 1), 'test-b'), 100);
  for (let i = 1; i <= 20; i++) meter.charge(sized(1, 1), 'test-b');
  assert.throws(() => meter.charge(sized(1, 1), 'test-b'), /would read 121 part styles/);
  // The next test starts again, and a whole budget's worth of parts fits in one diff.
  assert.equal(meter.charge(sized(120, 3), 'test-c'), 120);
  assert.throws(() => meter.charge(sized(1, 1), 'test-c'), /would read 121 part styles/);
  assert.throws(() => meter.charge(sized(1, 1), ''), /test key/);
  for (const bad of [0, -1, 1.5, '120']) assert.throws(() => createPartMeter(bad), /budget/);
});

test('part meters do not share counts, and checkComponent refuses a component with more parts than the budget', () => {
  const a = createPartMeter();
  const b = createPartMeter();
  for (let i = 0; i < 3; i++) a.charge(sized(40, 1), 'test');
  // Charging another meter, with another key or the same one, leaves the first meter's count alone.
  b.charge(sized(40, 1), 'other');
  b.charge(sized(40, 1), 'test');
  assert.throws(() => a.charge(sized(40, 1), 'test'), /would read 160 part styles/);
  assert.throws(() => a.charge(sized(121, 1), 'fresh'), /token-diff component: parts: more than 120/);
  assert.throws(() => { a.charge = () => 0; }, TypeError);
});

test('tokenDiff charges the running test before touching a page, and refuses to run outside a Playwright test', async () => {
  const untouchable = new Proxy({}, { get() { throw new Error('page touched'); } });
  await assert.rejects(tokenDiff({ reference: untouchable, candidate: untouchable }, sized(2, 1), { state: 's1' }),
    /tokenDiff runs only inside a Playwright test/);
});

// readInPage on a fake page: a host whose pseudo-class state a script controls, with one part. `log` records every
// interaction check, frame, finished animation and style read in order, so the tests can see what ran between the check
// and the reads. With `transition`, the state starts a finite transition the first time settling looks while it holds
// (as fab's :hover elevation does); the part reads 'red' only once that transition is finished, 'start' before.
async function withFakePage(holdsFor, run, { transition = false } = {}) {
  const log = [];
  let started = false;
  let finished = false;
  const animation = {
    get playState() { return finished ? 'finished' : 'running'; },
    effect: { getComputedTiming: () => ({ endTime: 280 }) },
    finish() { finished = true; log.push('finish'); },
  };
  const host = {
    style: { setProperty() {} },
    shadowRoot: null,
    getAnimations() {
      if (transition && !started && holdsFor(null, log)) started = true;
      return started ? [animation] : [];
    },
    matches(selector) { const held = holdsFor(selector, log); log.push(`check ${selector} ${held}`); return held; },
    contains: () => false,
  };
  const color = () => (started && !finished ? 'start' : 'red');
  const saved = Object.fromEntries(['document', 'requestAnimationFrame', 'getComputedStyle'].map(k => [k, globalThis[k]]));
  globalThis.document = { querySelector: () => host, activeElement: host };
  globalThis.requestAnimationFrame = resolve => { log.push('frame'); setTimeout(resolve, 1); };
  globalThis.getComputedStyle = () => { log.push('read'); return Object.assign(['color'], { getPropertyValue: color }); };
  try { return await run(log); } finally { Object.assign(globalThis, saved); }
}
// Held from the third frame on: a late hold, after the first settling and check.
const lateHold = (selector, log) => log.filter(entry => entry === 'frame').length >= 3;
const fakeRead = interaction => ({
  tag: 'md-x', parts: { host: {} }, token: null, value: null, interaction, waitMs: 40,
});

test('readInPage reads with no interaction check when the state has no interaction', async () => {
  await withFakePage(() => { throw new Error('checked'); }, async log => {
    assert.deepEqual(await readInPage(fakeRead(null)), { parts: { host: { color: 'red' } } });
    assert.ok(!log.some(entry => entry.startsWith('check')));
  });
});

test('readInPage waits for the interaction, then checks, reads and checks again in one synchronous turn', async () => {
  for (const [interaction, pseudo] of [['hover', ':hover'], ['press', ':active'], ['focus', ':focus-visible']]) {
    await withFakePage(lateHold, async log => {
      assert.deepEqual(await readInPage(fakeRead(interaction)), { parts: { host: { color: 'red' } } });
      // Not held at first (a frame and settling after each check), then held: the reads follow that check with no
      // frame between them, and the post-read check closes the turn.
      assert.ok(log.includes(`check ${pseudo} false`), interaction);
      const tail = log.slice(log.lastIndexOf('frame') + 1);
      assert.deepEqual(tail, [`check ${pseudo} true`, 'read', `check ${pseudo} true`], interaction);
    });
  }
});

test('readInPage settles a state that starts to hold late before the read, so its transitions are read at their end', async () => {
  await withFakePage(lateHold, async log => {
    assert.deepEqual(await readInPage(fakeRead('hover')), { parts: { host: { color: 'red' } } });
    // The check that failed came first; the transition the late hold started was finished after it, and the check that
    // passed, the read and the post-read check came after that, with no frame between them.
    const failed = log.indexOf('check :hover false');
    const finish = log.indexOf('finish');
    assert.ok(failed >= 0 && finish > failed, log.join(', '));
    assert.deepEqual(log.slice(log.lastIndexOf('frame') + 1), ['check :hover true', 'read', 'check :hover true']);
  }, { transition: true });
});

test('readInPage fails with "wait" when the interaction never holds, without reading or repeating input', async () => {
  await withFakePage(() => false, async log => {
    assert.deepEqual(await readInPage(fakeRead('hover')), { failure: 'wait' });
    assert.ok(!log.includes('read'));
  });
});

test('readInPage fails with "lost" when the interaction no longer holds after the reads (the post-read check)', async () => {
  await withFakePage((selector, log) => !log.includes('read'), async log => {
    assert.deepEqual(await readInPage(fakeRead('press')), { failure: 'lost' });
    assert.deepEqual(log.slice(-3), ['check :active true', 'read', 'check :active false']);
  });
});
