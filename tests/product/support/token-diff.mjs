// Token differential harness (spec 6.2, behavioural gate). The same markup is rendered with @material/web 2.5.0 (the
// reference) and with Substance (the candidate) in two pages of the same browser context, so the same engine and run. For
// one public `--md-*` token at a time, set inline on the component's host, it reads the computed style of each named part
// of the component in both libraries, before and after the token is set, and reports:
//
//   defaults    parts whose computed styles differ with no token set (a wrong fallback shows here)
//   overridden  parts whose computed styles differ with the token set (a token read wrongly, or not read, shows here)
//   effect      the properties the token changes in the reference; empty means the token has no visible effect in
//               this state, which is allowed only when the component lists the token there with the state that shows it
//
// Every standard property the engine enumerates is compared; custom properties (`--*`) are not, since they name tokens and
// private variables rather than rendering. The component description and the token list are inputs; the token list comes
// from the generated token inventory, inventory/tokens.json (`tokensFromInventory`).
//
// A part is the host (`{}`), an element in the host's shadow root (`shadow: '.x'`), one in a nested shadow root
// (`shadow: ['md-ripple', '.surface']`) or one in the host's light DOM (`light: '[slot=icon]'`), optionally a pseudo-element
// of it. A state is markup, optionally a direction and an interaction (`hover`, `focus`, `press`, done with real input).
// Styles are read once every animation and transition in the component has been finished.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from '@playwright/test';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));

// A component's public tokens from inventory/tokens.json (generated from @material/web 2.5.0's compiled styles), as a
// sorted map name -> sorted fallbacks (null for a var() without one). `key` is the inventory's component key, the tag
// without `md-` ('divider'). Throws when the inventory is not for 2.5.0, the component is missing or lists no token.
export function tokensFromInventory(key, inventory = JSON.parse(readFileSync(path.join(ROOT, 'inventory/tokens.json'), 'utf8'))) {
  if (inventory?.source !== '@material/web 2.5.0') throw new Error('token inventory for @material/web 2.5.0 required');
  const entry = inventory.components?.[key];
  if (!entry || typeof entry.tokens !== 'object' || !Object.keys(entry.tokens).length) throw new Error(`no tokens for ${key}`);
  const list = Object.entries(entry.tokens).map(([name, f]) => [name, [...new Set(Array.isArray(f) ? f : [f])].sort()]);
  return new Map(list.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
}

// The literal at the end of a fallback chain: `var(--a, var(--b, 1px))` -> '1px'; null when the chain ends without one.
export function innermostFallback(fallback) {
  let value = fallback;
  for (;;) {
    if (value === null) return null;
    const m = /^var\(\s*(--[\w-]+)\s*(?:,(.*))?\)$/s.exec(value.trim());
    if (!m) return value.trim();
    value = m[2] === undefined ? null : m[2].trim();
  }
}

const PROBE_COLOR = 'rgb(1, 2, 3)';
// A value to set the token to, chosen from the type of its default so that it differs from it: a colour for a colour,
// a length for a length. null when the type is not recognised (the component then names a probe for that token).
export function probeFor(fallback) {
  const literal = innermostFallback(fallback);
  if (literal === null) return null;
  if (/^(?:#[0-9a-f]{3,8}|(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\(.*\))$/is.test(literal)) return PROBE_COLOR;
  const length = /^(-?\d*\.?\d+)(px|rem|em)$/.exec(literal);
  if (length) return Number(length[1]) === 7 ? `9${length[2]}` : `7${length[2]}`;
  if (/^-?\d*\.?\d+$/.test(literal)) return Number(literal) === 0.37 ? '0.63' : '0.37';
  return null;
}

// Part -> property differences between two style snapshots ({ part: { property: value } | null }), sorted.
export function diffStyles(reference, candidate) {
  const out = [];
  const parts = [...new Set([...Object.keys(reference), ...Object.keys(candidate)])].sort();
  for (const part of parts) {
    const a = reference[part];
    const b = candidate[part];
    if (!a || !b) {
      if (a !== b) out.push({ part, property: '(part)', reference: a ? 'present' : 'missing', candidate: b ? 'present' : 'missing' });
      continue;
    }
    for (const property of [...new Set([...Object.keys(a), ...Object.keys(b)])].sort()) {
      if (a[property] !== b[property]) out.push({ part, property, reference: a[property] ?? '(absent)', candidate: b[property] ?? '(absent)' });
    }
  }
  return out;
}

// The checks a token-diff result must pass, as readable problem lines (empty = passed). `noEffect` maps a token to the
// states where it has no visible effect, each naming the state that shows it.
export function assessTokenDiff(result, { noEffect = {}, states = [] } = {}) {
  const problems = [];
  const line = (kind, d) => `${kind}: ${d.part} ${d.property}: reference ${JSON.stringify(d.reference)}, candidate ${JSON.stringify(d.candidate)}`;
  for (const d of result.defaults) problems.push(line(`${result.state}, no token set`, d));
  if (result.token === null) return problems;
  for (const d of result.overridden) problems.push(line(`${result.state}, ${result.token}: ${result.value}`, d));
  const listed = noEffect[result.token]?.[result.state];
  if (listed !== undefined && !states.includes(listed)) problems.push(`${result.token} in ${result.state}: listed with an unknown state ${JSON.stringify(listed)}`);
  if (listed !== undefined && listed === result.state) problems.push(`${result.token} in ${result.state}: listed with its own state`);
  if (!result.effect.length && listed === undefined) {
    problems.push(`${result.token} has no visible effect in ${result.state}; list it with the state that shows it`);
  }
  if (result.effect.length && listed !== undefined) problems.push(`${result.token} is listed as having no effect in ${result.state} but changes ${result.effect.join(', ')}`);
  return problems;
}

// The `part.property` names whose values differ between two snapshots of the same library. A reference to an element
// in the document, `url(#id)`, is compared without its id: in a state with an interaction the two snapshots come from
// separate renders (see snapshot), and an element that numbers its ids per instance (md-radio's mask, `cutout${n}`)
// gives each render its own; no token changes an id. Between the two libraries (diffStyles) values stay exact.
const withoutLocalIds = snapshot => Object.fromEntries(Object.entries(snapshot).map(([part, style]) => [part,
  style && Object.fromEntries(Object.entries(style).map(([property, value]) =>
    [property, value.replace(/url\(\s*(["']?)#[^"')]*\1\s*\)/g, 'url(#)')]))]));
export function changedProperties(before, after) {
  return diffStyles(withoutLocalIds(before), withoutLocalIds(after)).map(d => `${d.part}.${d.property}`);
}

// Validates a component description and returns its states in order. Throws on anything malformed.
export function checkComponent(component) {
  const fail = msg => { throw new Error(`token-diff component: ${msg}`); };
  if (!/^[a-z][a-z0-9]*-[a-z0-9-]+$/.test(component?.tag ?? '')) fail('tag');
  for (const lib of ['reference', 'candidate']) if (typeof component.entries?.[lib] !== 'string') fail(`entries.${lib}`);
  const parts = Object.entries(component.parts ?? {});
  if (!parts.length) fail('parts');
  // One diff reads every part; more than a test's whole budget could never be diffed (see createPartMeter).
  if (parts.length > PART_READS_PER_TEST) fail(`parts: more than ${PART_READS_PER_TEST}`);
  const selector = v => typeof v === 'string' && v.length > 0;
  for (const [name, p] of parts) {
    if (Object.keys(p).some(k => !['shadow', 'light', 'pseudo'].includes(k))) fail(`part ${name}`);
    if (p.shadow !== undefined && p.light !== undefined) fail(`part ${name}: shadow or light, not both`);
    if (p.shadow !== undefined && !(selector(p.shadow) || (Array.isArray(p.shadow) && p.shadow.length && p.shadow.every(selector)))) {
      fail(`part ${name} shadow`);
    }
    if (p.light !== undefined && !selector(p.light)) fail(`part ${name} light`);
    if (p.pseudo !== undefined && !/^::(?:before|after|placeholder|marker)$/.test(p.pseudo)) fail(`part ${name} pseudo`);
  }
  const states = Object.keys(component.states ?? {});
  if (!states.length) fail('states');
  for (const [name, s] of Object.entries(component.states)) {
    if (Object.keys(s).some(k => !['markup', 'dir', 'interact'].includes(k))) fail(`state ${name}`);
    if (typeof s.markup !== 'string' || (s.dir !== undefined && !['ltr', 'rtl'].includes(s.dir))) fail(`state ${name}`);
    if (s.interact !== undefined && !INTERACTIONS.includes(s.interact)) fail(`state ${name} interact`);
  }
  return states;
}

// How many part styles one token-diff test reads per snapshot: a test covers as many of a component's states as fit, so
// its time follows the work it does rather than the component's size. A test that covered every state took time in
// proportion to states x parts (12 x 11 for a button, 15 x 35 for an outlined text field), and CI's shards, then equal
// runs of tests by count, were equal in count but not in time. Shards are now balanced by each test's measured duration
// (scripts/ci/shard-plan.mjs), and a test must still be short next to a shard.
export const PART_READS_PER_TEST = 120;

// The most states one test diffs: floor(budget / parts), at least one. Throws on a malformed component or budget.
export function statesPerTest(component, budget = PART_READS_PER_TEST) {
  checkComponent(component);
  if (!Number.isInteger(budget) || budget < 1) throw new Error('token-diff: budget');
  return Math.max(1, Math.floor(budget / Object.keys(component.parts).length));
}

// A meter of part reads per test: charge(component, key) adds the component's part count to the test named `key` and
// throws once that test's total would pass the budget. A worker runs one test at a time, so the count restarts when the
// key changes. Every meter has its own count: the one tokenDiff charges is private to this module and keyed only on the
// running Playwright test, so nothing a spec can call resets or lowers it; the factory exists for the harness's own unit
// tests. checkComponent refuses a component with more parts than PART_READS_PER_TEST, so one diff always fits.
export function createPartMeter(budget = PART_READS_PER_TEST) {
  if (!Number.isInteger(budget) || budget < 1) throw new Error('token-diff: budget');
  let charged = { key: null, reads: 0 };
  return Object.freeze({
    charge(component, key) {
      checkComponent(component);
      if (typeof key !== 'string' || !key) throw new Error('token-diff: test key');
      if (charged.key !== key) charged = { key, reads: 0 };
      const reads = charged.reads + Object.keys(component.parts).length;
      if (reads > budget) {
        throw new Error(`token-diff: this test would read ${reads} part styles per snapshot, over PART_READS_PER_TEST (${budget}); split its states across tests with stateChunks`);
      }
      charged.reads = reads;
      return reads;
    },
  });
}

// The meter tokenDiff charges: every diff's part count goes to the Playwright test that runs it (test.info(): test id,
// repeat index and retry), whatever page pair or component it uses, so a spec that diffs every state in one test fails at
// once instead of unbalancing the shards.
const testMeter = createPartMeter();

// The running Playwright test, as a key for the test meter. Throws outside a running test.
function currentTestKey() {
  let info;
  try { info = test.info(); } catch { info = null; }
  if (!info) throw new Error('token-diff: tokenDiff runs only inside a Playwright test');
  return `${info.testId}#${info.repeatEachIndex}#${info.retry}`;
}

// The component's states in the fewest consecutive chunks of at most statesPerTest(component, budget) states, as even
// as possible, one chunk per test. `label` names the chunk for the test title: 'every state' when one chunk covers them
// all, else 'states a, b, c'. Throws on a malformed component or budget.
export function stateChunks(component, budget = PART_READS_PER_TEST) {
  const states = checkComponent(component);
  const per = statesPerTest(component, budget);
  const count = Math.ceil(states.length / per);
  const chunks = [];
  for (let i = 0, from = 0; i < count; i++) {
    const size = Math.floor(states.length / count) + (i < states.length % count ? 1 : 0);
    const chunk = states.slice(from, from + size);
    from += size;
    chunks.push({ states: chunk, label: count === 1 ? 'every state' : `states ${chunk.join(', ')}` });
  }
  return chunks;
}

// The interactions a state may hold, performed with Playwright's real input on the component's host after it renders
// (synthetic events would not match :hover, :focus-visible or :active): `hover` moves the pointer over its centre,
// `focus` gives a temporary input focus by script and then moves focus with Tab to a second one before focusing the host
// (keyboard focus, so :focus-visible matches even after a press), `press` holds the primary button down over its centre
// until the snapshot is read. Each snapshot of an interaction state has its own render, with the interaction performed
// after the token is set (see snapshot).
export const INTERACTIONS = Object.freeze(['hover', 'focus', 'press']);

// In the page: renders `markup` in a fresh stage and waits until the first `tag` element has rendered.
async function render(page, { tag, markup, dir }) {
  await page.mouse.move(0, 0);
  await page.evaluate(async ({ tag, markup, dir }) => {
    await window.harnessReady;
    document.activeElement?.blur?.();
    const stage = document.createElement('div');
    stage.id = 'stage';
    if (dir) stage.dir = dir;
    stage.innerHTML = markup;
    document.body.replaceChildren(stage);
    await customElements.whenDefined(tag);
    const host = stage.querySelector(tag);
    if (!host) throw new Error('host not found');
    await host.updateComplete;
  }, { tag, markup, dir: dir ?? null });
}

// In the page: reads every part's computed style once the host's updates are done and every animation and transition in
// it (its light DOM and every shadow root below it) is at its end. Finite ones are finished rather than awaited, so a
// token that starts a transition, and an interaction that starts an animation, are read at their end state at once.
// With `token`, sets it inline on the host first. A part's `shadow` is a selector in the host's shadow root, or a list of
// selectors each looked up in the shadow root of the element before it; `light` is a selector in the host's light DOM.
//
// With an `interaction`, the check and the read are one atomic step in the page: it settles and checks the interaction
// (INTERACTION_CHECK), and until the interaction holds, waits a frame and settles and checks again (at most `waitMs`).
// Settling before every check means a pseudo-class that starts to hold late has its transitions (fab's 280 ms :hover
// elevation, say) finished before the read, not read at their start. The settling ends synchronously, so the check that
// passes, the reads of every part and a second check after the reads are one synchronous turn: nothing can run between
// them (no engine timer, such as WebKit's :hover update after a layout change, fires inside a synchronous turn), and the
// second check fails the read if the state was lost anyway. It never repeats the input. Returns `{ parts }`, or
// `{ failure: 'wait' | 'lost' }`.
// Self-contained (no closure), because Playwright serialises it into the page; token-diff.test.mjs drives it on a fake page.
export async function readInPage({ tag, parts, token, value, interaction = null, waitMs = 0 }) {
  const host = document.querySelector(`#stage ${tag}`);
  if (!host) throw new Error('host not found');
  if (token !== null) host.style.setProperty(token, value);
  const frame = () => new Promise(resolve => requestAnimationFrame(() => resolve()));
  const elements = root => [...root.querySelectorAll('*')];
  const roots = () => {
    const out = [];
    const walk = root => {
      out.push(root);
      for (const el of elements(root)) if (el.shadowRoot) walk(el.shadowRoot);
    };
    if (host.shadowRoot) walk(host.shadowRoot);
    return out;
  };
  // Ends synchronously: after its last await it only finishes animations, so a caller's check right after it is in the
  // same turn as the settled styles.
  const settle = async () => {
    for (let round = 0; round < 10; round++) {
      const updating = [host, ...roots().flatMap(elements)].filter(el => el.updateComplete).map(el => el.updateComplete);
      await Promise.all(updating);
      await frame();
      const animations = new Set([...host.getAnimations({ subtree: true }), ...roots().flatMap(root => root.getAnimations())]);
      const running = [...animations].filter(a => a.playState !== 'finished' && Number.isFinite(a.effect?.getComputedTiming().endTime));
      if (!running.length) return;
      for (const a of running) a.finish();
    }
  };
  // The interaction's pseudo-class (keep in step with INTERACTION_CHECK): the host matches :hover or :active, which a
  // shadow descendant under the pointer gives its host; for focus, the deepest focused element, found from the host
  // through open shadow roots, matches :focus-visible.
  const holds = () => {
    if (interaction === 'hover') return host.matches(':hover');
    if (interaction === 'press') return host.matches(':active');
    const top = document.activeElement;
    if (!top || (top !== host && !host.contains(top))) return false;
    let el = top;
    while (el.shadowRoot?.activeElement) el = el.shadowRoot.activeElement;
    return el.matches(':focus-visible');
  };
  const until = performance.now() + waitMs;
  for (;;) {
    await settle();
    // From this check (when it passes) to the second check after the reads: one synchronous turn.
    if (!interaction || holds()) break;
    if (performance.now() >= until) return { failure: 'wait' };
    await frame();
  }
  const find = p => {
    if (p.light) return host.querySelector(p.light);
    if (!p.shadow) return host;
    let el = host;
    for (const selector of Array.isArray(p.shadow) ? p.shadow : [p.shadow]) {
      el = el?.shadowRoot?.querySelector(selector) ?? null;
    }
    return el;
  };
  const out = {};
  for (const [name, p] of Object.entries(parts)) {
    const el = find(p);
    if (!el) { out[name] = null; continue; }
    const cs = getComputedStyle(el, p.pseudo ?? null);
    const style = {};
    for (let i = 0; i < cs.length; i++) {
      const property = cs[i];
      if (!property.startsWith('--')) style[property] = cs.getPropertyValue(property);
    }
    out[name] = style;
  }
  if (interaction && !holds()) return { failure: 'lost' };
  return { parts: out };
}

// The pseudo-class each interaction must hold while a snapshot is read (readInPage checks it in the page), for messages.
const INTERACTION_CHECK = Object.freeze({ hover: ':hover', press: ':active', focus: ':focus-visible' });

// How long a read waits for its interaction's pseudo-class before the test fails.
const INTERACTION_WAIT_MS = 5000;

// Reads every part on `page` (see readInPage); a failed interaction check fails the test, naming the state, the page,
// the tag and the read.
async function read(page, { tag, parts, token, value, interaction = null, state, label }) {
  const result = await page.evaluate(readInPage, { tag, parts, token, value, interaction, waitMs: INTERACTION_WAIT_MS });
  if (result.failure) {
    const pseudo = INTERACTION_CHECK[interaction];
    const phase = token === null ? 'default' : token;
    throw new Error(result.failure === 'wait'
      ? `state ${state}: the ${label} page's ${tag} did not hold ${pseudo} before the ${phase} read `
        + `within ${INTERACTION_WAIT_MS} ms`
      : `state ${state}: the ${label} page's ${tag} no longer held ${pseudo} after the ${phase} read`);
  }
  return result.parts;
}

// Performs a state's interaction on the host; returns the function that ends it.
async function interact(page, tag, interaction) {
  if (!interaction) return async () => {};
  const host = page.locator(`#stage ${tag}`).first();
  const box = await host.boundingBox();
  if (!box) throw new Error('host has no box');
  const centre = [box.x + box.width / 2, box.y + box.height / 2];
  if (interaction === 'hover') {
    await page.mouse.move(...centre);
    return async () => { await page.mouse.move(0, 0); };
  }
  if (interaction === 'focus') {
    // Keyboard focus first, so the focus that follows is :focus-visible in every engine: two temporary inputs go first
    // in the document, the first is focused by script (which also fixes where Tab starts from), and Tab moves keyboard
    // focus to the second; focus then moves on to the host from that keyboard-focused element. A key press alone is not enough:
    // after a mouse press (an earlier state on the same page) the script focus that followed a Shift press was not
    // :focus-visible in WebKit, nor in Firefox in CI. Tab does not go to the host itself because it does not reach
    // buttons in WebKit on macOS; it does reach a text input.
    await page.evaluate(() => {
      const inputs = ['focus-start', 'focus-origin'].map(id => {
        const input = document.createElement('input');
        input.id = id;
        input.setAttribute('aria-label', id);
        input.style.cssText = 'position: fixed; left: 0; top: 0; width: 1px; height: 1px; opacity: 0';
        return input;
      });
      document.body.prepend(...inputs);
      inputs[0].focus();
    });
    await page.keyboard.press('Tab');
    const reached = await page.evaluate(() => document.activeElement?.id === 'focus-origin');
    if (!reached) throw new Error('keyboard focus did not reach the focus origin');
    await host.evaluate(el => el.focus());
    await page.evaluate(() => {
      for (const id of ['focus-start', 'focus-origin']) document.getElementById(id)?.remove();
    });
    return async () => { await page.evaluate(() => document.activeElement?.blur?.()); };
  }
  await page.mouse.move(...centre);
  await page.mouse.down();
  return async () => { await page.mouse.up(); await page.mouse.move(0, 0); };
}

// Renders the state and snapshots every part without and (when given) with `token: value`.
//
// In a state with an interaction, each snapshot has its own fresh render, and the token is set and settled before the
// interaction starts: render, set the token, settle, interact, read (readInPage). Nothing changes the layout under a
// held hover, press or focus, so no engine has a layout change to re-evaluate :hover or :active against while the
// state is held (WebKit drops :active that way); readInPage's check remains the guard. A state without an interaction
// is rendered once and read without, then with, the token.
async function snapshot(page, { tag, parts, markup, dir, interaction, token, value, state, label }) {
  const at = { tag, parts, interaction, state, label };
  if (!interaction) {
    await render(page, { tag, markup, dir });
    const base = await read(page, { ...at, token: null, value: null });
    if (token === null) return { base, withToken: null };
    return { base, withToken: await read(page, { ...at, token, value }) };
  }
  const interacted = async (token, value) => {
    await render(page, { tag, markup, dir });
    // Sets the token and settles, reading no part (and checking no interaction).
    if (token !== null) await read(page, { tag, parts: {}, token, value, interaction: null, state, label });
    const end = await interact(page, tag, interaction);
    try {
      return await read(page, { ...at, token, value });
    } finally {
      await end();
    }
  };
  const base = await interacted(null, null);
  if (token === null) return { base, withToken: null };
  return { base, withToken: await interacted(token, value) };
}

// Runs one token (or, with token null, only the defaults) in one state on both pages. `pages` holds a reference and a
// candidate page already opened on the component's entries (see support/fixtures.mjs: openLibrary).
export async function tokenDiff(pages, component, { state, token = null, value = null }) {
  checkComponent(component);
  const s = component.states[state];
  if (!s) throw new Error(`unknown state ${state}`);
  if (token !== null && (typeof value !== 'string' || !value)) throw new Error(`no probe value for ${token}`);
  // Charged once the call is valid, before any page is touched.
  testMeter.charge(component, currentTestKey());
  const args = { tag: component.tag, parts: component.parts, markup: s.markup, dir: s.dir, interaction: s.interact, token, value };
  const reference = await snapshot(pages.reference, { ...args, state, label: 'reference' });
  const candidate = await snapshot(pages.candidate, { ...args, state, label: 'candidate' });
  return {
    state, token, value,
    defaults: diffStyles(reference.base, candidate.base),
    overridden: token === null ? [] : diffStyles(reference.withToken, candidate.withToken),
    effect: token === null ? [] : changedProperties(reference.base, reference.withToken),
  };
}
