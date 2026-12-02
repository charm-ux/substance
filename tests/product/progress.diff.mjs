// md-circular-progress and md-linear-progress as the differential specs see them: their entry modules in each library,
// the parts whose computed styles the token diff compares, the states they are rendered in, their public tokens, and the
// examples of the progress docs page.
//
// Two kinds of state. The still states (determinate progress, with or without a hidden buffer) settle: the token harness
// (support/token-diff.mjs) finishes their transitions and reads them. The animated states (indeterminate progress, and a
// linear buffer, whose dots move) run infinite animations, which the harness leaves running, so two pages read at two
// moments would differ. `frozenDiff` below reads those: it pauses every infinite animation in both libraries at the same
// moments (MOMENTS) and compares each moment, so the keyframes, and the four-colour tokens only they read, are diffed too.
import { MATERIAL, substanceUrl } from './support/fixtures.mjs';
import { changedProperties, diffStyles, PART_READS_PER_TEST, tokensFromInventory } from './support/token-diff.mjs';

export const PAGE = 'progress';

export const entries = {
  circular: { material: [`${MATERIAL}progress/circular-progress.js`], substance: [substanceUrl('progress/circular-progress')] },
  linear: { material: [`${MATERIAL}progress/linear-progress.js`], substance: [substanceUrl('progress/linear-progress')] },
};

// Both libraries, for the visual differential and the API checks that need both elements.
export const both = {
  material: [...entries.circular.material, ...entries.linear.material],
  substance: [...entries.circular.substance, ...entries.linear.substance],
};

// The moments, in milliseconds of each animation's time, at which the animated states are read. The circular spinner's
// colour cycle lasts 5332ms and holds each of its four colours at 0, 30, 55 and 80% of it; the linear bars' lasts 4s and
// holds them at 0, 32.5, 57.5 and 82.5%. Each moment also lands mid-way through the other animations (rotation, arc,
// translation, scale and the buffer dots).
export const MOMENTS = { circular: [0, 1600, 2933, 4266], linear: [0, 700, 1300, 2300, 3300] };

// The traits the token rules read: indeterminate, four-colour (only drawn while indeterminate), and buffer dots shown.
function describe(defs) {
  const states = {};
  const traits = {};
  for (const [name, { markup, dir, ...t }] of Object.entries(defs)) {
    states[name] = { markup, ...(dir ? { dir } : {}) };
    traits[name] = { indeterminate: false, fourColor: false, dots: false, ...t };
  }
  return { states, traits };
}

// md-circular-progress. Still: no progress, partial progress, and four-colour while determinate (the class is set, its
// rules need indeterminate). Animated: indeterminate, in one colour and in four.
const circularStill = describe({
  default: { markup: '<md-circular-progress></md-circular-progress>' },
  value: { markup: '<md-circular-progress value="0.6"></md-circular-progress>' },
  'four-color value': { markup: '<md-circular-progress four-color value="0.6"></md-circular-progress>', fourColor: true },
});
const circularAnimated = describe({
  indeterminate: { markup: '<md-circular-progress indeterminate></md-circular-progress>', indeterminate: true },
  'indeterminate four-color': {
    markup: '<md-circular-progress indeterminate four-color></md-circular-progress>', indeterminate: true, fourColor: true,
  },
});

export const circular = {
  tag: 'md-circular-progress',
  entries: { reference: entries.circular.material[0], candidate: entries.circular.substance[0] },
  // The host (its size), the progress box, the determinate SVG and its two circles, and the indeterminate spinner, its two
  // halves and the circle in each.
  parts: {
    host: {},
    progress: { shadow: '.progress' },
    svg: { shadow: 'svg' },
    track: { shadow: '.track' },
    'active-track': { shadow: '.active-track' },
    spinner: { shadow: '.spinner' },
    left: { shadow: '.left' },
    right: { shadow: '.right' },
    'left circle': { shadow: '.left .circle' },
    'right circle': { shadow: '.right .circle' },
  },
  states: circularStill.states,
  animated: circularAnimated.states,
  moments: MOMENTS.circular,
};

// md-linear-progress. Still: no progress, partial progress in both directions (the host is mirrored in RTL), four-colour
// while determinate, and a buffer whose dots are hidden because the progress is complete. Animated: indeterminate in both
// directions and in four colours, and a partial buffer, whose dots move, in both directions.
const linearStill = describe({
  default: { markup: '<md-linear-progress></md-linear-progress>' },
  value: { markup: '<md-linear-progress value="0.6"></md-linear-progress>' },
  'value rtl': { markup: '<md-linear-progress value="0.6"></md-linear-progress>', dir: 'rtl' },
  'four-color value': { markup: '<md-linear-progress four-color value="0.6"></md-linear-progress>', fourColor: true },
  'complete buffer': { markup: '<md-linear-progress value="1" buffer="0.8"></md-linear-progress>' },
});
const linearAnimated = describe({
  indeterminate: { markup: '<md-linear-progress indeterminate></md-linear-progress>', indeterminate: true },
  'indeterminate rtl': { markup: '<md-linear-progress indeterminate></md-linear-progress>', dir: 'rtl', indeterminate: true },
  'indeterminate four-color': {
    markup: '<md-linear-progress indeterminate four-color></md-linear-progress>', indeterminate: true, fourColor: true,
  },
  buffer: { markup: '<md-linear-progress value="0.5" buffer="0.8"></md-linear-progress>', dots: true },
  'buffer rtl': { markup: '<md-linear-progress value="0.5" buffer="0.8"></md-linear-progress>', dir: 'rtl', dots: true },
});

export const linear = {
  tag: 'md-linear-progress',
  entries: { reference: entries.linear.material[0], candidate: entries.linear.substance[0] },
  // The host (its height, shape and direction), the progress box, the buffer dots, the inactive track, and the two bars
  // with their coloured inner boxes.
  parts: {
    host: {},
    progress: { shadow: '.progress' },
    dots: { shadow: '.dots' },
    'inactive-track': { shadow: '.inactive-track' },
    'primary-bar': { shadow: '.primary-bar' },
    'primary-bar inner': { shadow: '.primary-bar > .bar-inner' },
    'secondary-bar': { shadow: '.secondary-bar' },
    'secondary-bar inner': { shadow: '.secondary-bar > .bar-inner' },
  },
  states: linearStill.states,
  animated: linearAnimated.states,
  moments: MOMENTS.linear,
};

// The public tokens each element reads, with their fallbacks, from the token inventory (inventory/tokens.json).
circular.tokens = tokensFromInventory('circular-progress');
linear.tokens = tokensFromInventory('linear-progress');

// The states in which a token has a visible effect, by what it styles (measured on @material/web 2.5.0's computed styles
// and the same in Substance); a token no rule names shows in every state (sizes, widths, heights, the track's colour and
// shape). The four-colour cycle's keyframes set the coloured edges (circular) or the bars' background (linear) at every
// step, so while indeterminate in four colours they replace the one active-indicator colour, and only they show.
const fourColorTokens = /four-color-active-indicator|^--md-sys-color-(?:primary-container|tertiary|tertiary-container)$/;
const RULES = [
  [fourColorTokens, t => t.indeterminate && t.fourColor],
  [/active-indicator-color$/, t => !(t.indeterminate && t.fourColor)],
];

function shownIn(token, traits) {
  const shows = RULES.find(([pattern]) => pattern.test(token))?.[1] ?? (() => true);
  return Object.keys(traits).filter(name => shows(traits[name]));
}

// Tokens with no visible effect in a state (still or animated), each with the first state that shows it.
function noEffectFor(component, traits) {
  const out = {};
  for (const token of component.tokens.keys()) {
    const shows = shownIn(token, traits);
    for (const state of Object.keys(traits)) if (!shows.includes(state)) (out[token] ??= {})[state] = shows[0];
  }
  return out;
}

circular.noEffect = noEffectFor(circular, { ...circularStill.traits, ...circularAnimated.traits });
linear.noEffect = noEffectFor(linear, { ...linearStill.traits, ...linearAnimated.traits });

// In the page: renders `markup` in a fresh stage with `token: value` set inline on the host before its first style,
// waits for its update, finishes every finite animation and transition, pauses every infinite one, and reads every
// part's computed style with each infinite animation's time at each of `moments`. Returns { moment: { part: style } }.
async function frozenRead(page, { tag, parts, markup, dir, token, value, moments }) {
  await page.mouse.move(0, 0);
  return page.evaluate(async ({ tag, parts, markup, dir, token, value, moments }) => {
    await window.harnessReady;
    document.activeElement?.blur?.();
    const stage = document.createElement('div');
    stage.id = 'stage';
    if (dir) stage.dir = dir;
    stage.innerHTML = markup;
    const host = stage.querySelector(tag);
    if (!host) throw new Error('host not found');
    if (token !== null) host.style.setProperty(token, value);
    document.body.replaceChildren(stage);
    await customElements.whenDefined(tag);
    await host.updateComplete;
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    const animations = [...host.getAnimations({ subtree: true }), ...(host.shadowRoot?.getAnimations() ?? [])];
    for (const a of new Set(animations)) {
      if (Number.isFinite(a.effect?.getComputedTiming().endTime)) a.finish();
      else a.pause();
    }
    const infinite = [...new Set(animations)].filter(a => a.playState === 'paused');
    const out = {};
    for (const moment of moments) {
      for (const a of infinite) a.currentTime = moment;
      const snapshot = {};
      for (const [name, p] of Object.entries(parts)) {
        const el = p.shadow ? host.shadowRoot?.querySelector(p.shadow) ?? null : host;
        if (!el) { snapshot[name] = null; continue; }
        const cs = getComputedStyle(el, p.pseudo ?? null);
        const style = {};
        for (let i = 0; i < cs.length; i++) {
          const property = cs[i];
          if (!property.startsWith('--')) style[property] = cs.getPropertyValue(property);
        }
        snapshot[name] = style;
      }
      out[moment] = snapshot;
    }
    return { moments: out, infinite: infinite.length };
  }, { tag, parts, markup, dir: dir ?? null, token, value, moments });
}

// The token diff of an animated state, in the shape of the harness's tokenDiff result (so assessTokenDiff judges it): the
// differences between the libraries with no token and with `token: value`, and the properties the token changes in the
// reference, each at every moment (named in the part, `@1600ms left circle`). `infinite` counts the paused animations in
// each library (with no token), so a spec can require the state to be animated at all.
export async function frozenDiff(pages, component, { state, token = null, value = null }) {
  const s = component.animated[state];
  if (!s) throw new Error(`unknown animated state ${state}`);
  if (token !== null && (typeof value !== 'string' || !value)) throw new Error(`no probe value for ${token}`);
  const args = { tag: component.tag, parts: component.parts, markup: s.markup, dir: s.dir, moments: component.moments };
  const read = (page, t, v) => frozenRead(page, { ...args, token: t, value: v });
  const reference = await read(pages.reference, null, null);
  const candidate = await read(pages.candidate, null, null);
  const referenceToken = token === null ? null : await read(pages.reference, token, value);
  const candidateToken = token === null ? null : await read(pages.candidate, token, value);
  const at = (moment, diffs) => diffs.map(d => ({ ...d, part: `@${moment}ms ${d.part}` }));
  const result = { state, token, value, defaults: [], overridden: [], effect: [],
    infinite: { reference: reference.infinite, candidate: candidate.infinite } };
  for (const moment of component.moments) {
    result.defaults.push(...at(moment, diffStyles(reference.moments[moment], candidate.moments[moment])));
    if (token === null) continue;
    result.overridden.push(...at(moment, diffStyles(referenceToken.moments[moment], candidateToken.moments[moment])));
    result.effect.push(...changedProperties(reference.moments[moment], referenceToken.moments[moment]).map(e => `@${moment}ms ${e}`));
  }
  return result;
}

// The animated states in the fewest consecutive chunks that keep one test within the harness's budget
// (PART_READS_PER_TEST part styles per snapshot), counting each moment's read of every part, as even as possible, one
// chunk per test; labelled like stateChunks's.
export function animatedChunks(component) {
  const states = Object.keys(component.animated);
  const per = Math.max(1, Math.floor(PART_READS_PER_TEST / (Object.keys(component.parts).length * component.moments.length)));
  const count = Math.ceil(states.length / per);
  const chunks = [];
  for (let i = 0, from = 0; i < count; i++) {
    const size = Math.floor(states.length / count) + (i < states.length % count ? 1 : 0);
    const chunk = states.slice(from, from + size);
    from += size;
    chunks.push({ states: chunk, label: count === 1 ? 'every animated state' : `animated states ${chunk.join(', ')}` });
  }
  return chunks;
}

// The examples of the docs page, shared with the page itself (packages/docs/src/examples/progress.ts).
export { examples } from '../../packages/docs/src/examples/progress.ts';
