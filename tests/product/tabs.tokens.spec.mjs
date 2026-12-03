// md-primary-tab and md-secondary-tab, token differential (spec 6.2, behavioural): for every public token each tab reads,
// in every state its styles distinguish (hover, keyboard focus and press done with real input), Substance's computed
// styles equal @material/web 2.5.0's with the token unset and with it set, and the token visibly changes the rendering (or
// is listed with the state that shows it). One test per token per chunk of states (stateChunks). md-tabs reads no token:
// its computed styles are compared with none set. The negative controls prove the harness catches a wrong default and a
// rule that reads the wrong token in one interaction state: fixtures that register a deliberately wrong tab must fail it.
import { components, entries, noEffect, probe, TAB_KEYS, tokens } from './tabs.diff.mjs';
import { expect, test } from './support/fixtures.mjs';
import { assessTokenDiff, probeFor, stateChunks, tokenDiff } from './support/token-diff.mjs';

const valueFor = (token, fallbacks) => probe(token) ?? probeFor(fallbacks.find(f => f !== null) ?? null);
// All three tags in both pages, so a tab bar renders its tabs.
const pair = { reference: entries.material, candidate: entries.substance };

for (const key of TAB_KEYS) {
  const component = components[key];
  const states = Object.keys(component.states);
  const options = { noEffect: noEffect[key], states };

  test(`the ${component.tag} token list from the inventory is not empty and every token has a probe value`, () => {
    expect(tokens[key].size).toBeGreaterThan(0);
    for (const [token, fallbacks] of tokens[key]) expect(valueFor(token, fallbacks), token).toBeTruthy();
  });

  for (const chunk of stateChunks(component)) {
    test(`${component.tag}: the computed styles equal @material/web's with no token set, in ${chunk.label}`, async ({ openPair }) => {
      const pages = await openPair(pair);
      const problems = [];
      for (const state of chunk.states) problems.push(...assessTokenDiff(await tokenDiff(pages, component, { state }), options));
      expect(problems).toEqual([]);
    });
  }

  for (const [token, fallbacks] of tokens[key]) {
    const value = valueFor(token, fallbacks);
    for (const chunk of stateChunks(component)) {
      test(`${component.tag}: ${token} has the same effect as in @material/web, in ${chunk.label}`, async ({ openPair }) => {
        expect(value, 'a probe value for the token').toBeTruthy();
        const pages = await openPair(pair);
        const problems = [];
        for (const state of chunk.states) {
          problems.push(...assessTokenDiff(await tokenDiff(pages, component, { state, token, value }), options));
        }
        expect(problems).toEqual([]);
      });
    }
  }
}

for (const chunk of stateChunks(components.tabs)) {
  test(`md-tabs: the computed styles equal @material/web's, in ${chunk.label}`, async ({ openPair }) => {
    const pages = await openPair(pair);
    const problems = [];
    for (const state of chunk.states) {
      problems.push(...assessTokenDiff(await tokenDiff(pages, components.tabs, { state }), { states: Object.keys(components.tabs.states) }));
    }
    expect(problems).toEqual([]);
  });
}

// A part that matches nothing reads as missing in both pages, which the diff cannot tell from a match; so every part
// must exist in an active tab with an icon and a label, and in a tab bar, in both libraries.
test('every compared part of the tabs exists in both libraries', async ({ openPair }) => {
  const pages = await openPair(pair);
  const missing = [];
  const cases = [...TAB_KEYS.map(k => components[k]), components.tabs].map(c => ({
    tag: c.tag, parts: c.parts, markup: c.states[c.tag === 'md-tabs' ? 'primary' : 'icon active'].markup,
  }));
  for (const [label, page] of [['@material/web', pages.reference], ['Substance', pages.candidate]]) {
    missing.push(...(await page.evaluate(async cases => {
      await window.harnessReady;
      const out = [];
      for (const { tag, parts, markup } of cases) {
        document.body.innerHTML = markup;
        const host = document.body.firstElementChild;
        await host.updateComplete;
        for (const [name, p] of Object.entries(parts)) {
          let el = host;
          if (p.light) el = host.querySelector(p.light);
          else for (const selector of p.shadow ? [p.shadow].flat() : []) el = el?.shadowRoot?.querySelector(selector) ?? null;
          if (!el) out.push(`${tag} ${name}`);
        }
      }
      return out;
    }, cases)).map(n => `${label}: ${n}`));
  }
  expect(missing).toEqual([]);
});

// Negative controls. Each fixture registers Substance's class-only tab (tabs/class.js) with one rule appended that a wrong
// implementation could have; nothing in the component changes.
const optionsFor = key => ({ noEffect: noEffect[key], states: Object.keys(components[key].states) });
const control = (key, fixture) => ({ reference: [components[key].entries.reference], candidate: [`/fixtures/${fixture}`] });

test('negative control: a wrong --md-primary-tab-active-indicator-height default fails the token diff on the indicator', async ({ openPair }) => {
  const primary = components['primary-tab'];
  const pages = await openPair(control('primary-tab', 'primary-tab-wrong-indicator-height.js'));
  expect(assessTokenDiff(await tokenDiff(pages, primary, { state: 'label active' }), optionsFor('primary-tab'))).toEqual(expect.arrayContaining([
    'label active, no token set: indicator height: reference "3px", candidate "2px"',
  ]));
});

test('negative control: an active hover label colour that reads the resting active token fails only while hovered', async ({ openPair }) => {
  const secondary = components['secondary-tab'];
  const options = optionsFor('secondary-tab');
  const token = '--md-secondary-tab-active-hover-label-text-color';
  const pages = await openPair(control('secondary-tab', 'secondary-tab-wrong-active-hover.js'));
  // The fallback is the same colour, so nothing differs until the hover token is set...
  expect(assessTokenDiff(await tokenDiff(pages, secondary, { state: 'active hover' }), options)).toEqual([]);
  const result = await tokenDiff(pages, secondary, { state: 'active hover', token, value: 'rgb(1, 2, 3)' });
  expect(assessTokenDiff(result, options)).toEqual(expect.arrayContaining([
    `active hover, ${token}: rgb(1, 2, 3): host color: reference "rgb(1, 2, 3)", candidate "rgb(29, 27, 32)"`,
  ]));
  // ...and only while hovered: at rest the rule does not apply.
  expect(assessTokenDiff(await tokenDiff(pages, secondary, { state: 'icon active', token, value: 'rgb(1, 2, 3)' }), options)).toEqual([]);
});
