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
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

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

// The `part.property` names whose values differ between two snapshots of the same library.
export function changedProperties(before, after) {
  return diffStyles(before, after).map(d => `${d.part}.${d.property}`);
}

// Validates a component description and returns its states in order. Throws on anything malformed.
export function checkComponent(component) {
  const fail = msg => { throw new Error(`token-diff component: ${msg}`); };
  if (!/^[a-z][a-z0-9]*-[a-z0-9-]+$/.test(component?.tag ?? '')) fail('tag');
  for (const lib of ['reference', 'candidate']) if (typeof component.entries?.[lib] !== 'string') fail(`entries.${lib}`);
  const parts = Object.entries(component.parts ?? {});
  if (!parts.length) fail('parts');
  for (const [name, p] of parts) {
    if (Object.keys(p).some(k => !['shadow', 'pseudo'].includes(k))) fail(`part ${name}`);
    if (p.pseudo !== undefined && !/^::(?:before|after|placeholder|marker)$/.test(p.pseudo)) fail(`part ${name} pseudo`);
  }
  const states = Object.keys(component.states ?? {});
  if (!states.length) fail('states');
  for (const [name, s] of Object.entries(component.states)) {
    if (typeof s.markup !== 'string' || (s.dir !== undefined && !['ltr', 'rtl'].includes(s.dir))) fail(`state ${name}`);
  }
  return states;
}

// In the page: renders `markup` in a fresh stage, then snapshots every part's computed style without and (when given)
// with `token: value` set inline on the first `tag` element.
async function snapshot(page, { tag, parts, markup, dir, token, value }) {
  return page.evaluate(async ({ tag, parts, markup, dir, token, value }) => {
    await window.harnessReady;
    const read = host => {
      const out = {};
      for (const [name, p] of Object.entries(parts)) {
        const el = p.shadow ? host.shadowRoot?.querySelector(p.shadow) : host;
        if (!el) { out[name] = null; continue; }
        const cs = getComputedStyle(el, p.pseudo ?? null);
        const style = {};
        for (let i = 0; i < cs.length; i++) {
          const property = cs[i];
          if (!property.startsWith('--')) style[property] = cs.getPropertyValue(property);
        }
        out[name] = style;
      }
      return out;
    };
    const stage = document.createElement('div');
    stage.id = 'stage';
    if (dir) stage.dir = dir;
    stage.innerHTML = markup;
    document.body.replaceChildren(stage);
    await customElements.whenDefined(tag);
    const host = stage.querySelector(tag);
    if (!host) throw new Error('host not found');
    await host.updateComplete;
    const base = read(host);
    if (token === null) return { base, withToken: null };
    host.style.setProperty(token, value);
    await host.updateComplete;
    return { base, withToken: read(host) };
  }, { tag, parts, markup, dir: dir ?? null, token, value });
}

// Runs one token (or, with token null, only the defaults) in one state on both pages. `pages` holds a reference and a
// candidate page already opened on the component's entries (see support/fixtures.mjs: openLibrary).
export async function tokenDiff(pages, component, { state, token = null, value = null }) {
  checkComponent(component);
  const s = component.states[state];
  if (!s) throw new Error(`unknown state ${state}`);
  if (token !== null && (typeof value !== 'string' || !value)) throw new Error(`no probe value for ${token}`);
  const args = { tag: component.tag, parts: component.parts, markup: s.markup, dir: s.dir, token, value };
  const reference = await snapshot(pages.reference, args);
  const candidate = await snapshot(pages.candidate, args);
  return {
    state, token, value,
    defaults: diffStyles(reference.base, candidate.base),
    overridden: token === null ? [] : diffStyles(reference.withToken, candidate.withToken),
    effect: token === null ? [] : changedProperties(reference.base, reference.withToken),
  };
}
