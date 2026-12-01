// md-filled-select, md-outlined-select and md-select-option, token differential (spec 6.2, behavioural): for every public
// token each tag reads, in every state its styles distinguish (hover, keyboard focus and press done with real input),
// Substance's computed styles equal @material/web 2.5.0's with the token unset and with it set, and the token visibly
// changes the rendering (or is listed with the state that shows it). One test per token per chunk of states
// (stateChunks). The quirk tokens that show in no state are proven to change nothing in either library. The negative
// controls prove the harness catches a filled select container colour that skips its token and a wrong selected option
// colour.
import { components, KEYS, NEVER_SHOWN, noEffect, probe, tokens } from './select.diff.mjs';
import { expect, test } from './support/fixtures.mjs';
import { assessTokenDiff, probeFor, stateChunks, tokenDiff } from './support/token-diff.mjs';

const valueFor = (token, fallbacks) => probe(token) ?? probeFor(fallbacks.find(f => f !== null) ?? null);
const pairFor = component => ({ reference: [component.entries.reference], candidate: [component.entries.candidate] });

for (const key of KEYS) {
  const component = components[key];
  const states = Object.keys(component.states);
  const options = { noEffect: noEffect[key], states };
  const pair = pairFor(component);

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
    if (NEVER_SHOWN.has(token)) {
      for (const chunk of stateChunks(component)) {
        test(`quirk: ${component.tag}: ${token} changes nothing in ${chunk.label}, as in @material/web`, async ({ openPair }) => {
          expect(value, 'a probe value for the token').toBeTruthy();
          const pages = await openPair(pair);
          const problems = [];
          const effects = [];
          for (const state of chunk.states) {
            const result = await tokenDiff(pages, component, { state, token, value });
            // Equal to @material/web with and without the token; the only problem left is the missing effect itself.
            problems.push(...assessTokenDiff(result, options).filter(p => !p.startsWith(`${token} has no visible effect in `)));
            effects.push(...result.effect.map(e => `${state}: ${e}`));
          }
          expect(problems).toEqual([]);
          expect(effects).toEqual([]);
        });
      }
      continue;
    }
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

// A part that matches nothing reads as missing in both pages, which the diff cannot tell from a match; so every part
// must exist, in a populated select with a leading icon and in an option with every slot, in both libraries.
test('md-filled-select, md-outlined-select and md-select-option: every compared part exists in both libraries', async ({ openPair }) => {
  const missing = [];
  for (const [key, state] of [['filled-select', 'icon'], ['outlined-select', 'icon'], ['select-option', 'full']]) {
    const { tag, parts } = components[key];
    const pages = await openPair(pairFor(components[key]));
    for (const [label, page] of [['@material/web', pages.reference], ['Substance', pages.candidate]]) {
      missing.push(...(await page.evaluate(async ({ tag, markup, parts }) => {
        await window.harnessReady;
        document.body.innerHTML = markup;
        const host = document.body.querySelector(tag);
        await host.updateComplete;
        await new Promise(resolve => requestAnimationFrame(() => resolve()));
        return Object.entries(parts).filter(([, p]) => {
          if (p.light) return !host.querySelector(p.light);
          let el = host;
          for (const selector of p.shadow ? [p.shadow].flat() : []) el = el?.shadowRoot?.querySelector(selector) ?? null;
          return !el;
        }).map(([name]) => name);
      }, { tag, markup: components[key].states[state].markup, parts })).map(n => `${label} ${tag}: ${n}`));
    }
  }
  expect(missing).toEqual([]);
});

// Negative controls. Each fixture registers Substance's class-only classes (select/class.js) with one rule appended that
// a wrong implementation could have; nothing in the component changes.
const control = (key, fixture) => ({ reference: [components[key].entries.reference], candidate: [`/fixtures/${fixture}`] });

test('negative control: a filled select container colour that skips its token fails the token diff', async ({ openPair }) => {
  const select = components['filled-select'];
  const options = { noEffect: noEffect['filled-select'], states: Object.keys(select.states) };
  const pages = await openPair(control('filled-select', 'select-wrong-container-color.js'));
  // The fallback is the same colour, so nothing differs until the token is set...
  expect(assessTokenDiff(await tokenDiff(pages, select, { state: 'default' }), options)).toEqual([]);
  const token = '--md-filled-select-text-field-container-color';
  const result = await tokenDiff(pages, select, { state: 'default', token, value: 'rgb(1, 2, 3)' });
  expect(assessTokenDiff(result, options)).toEqual(expect.arrayContaining([
    `default, ${token}: rgb(1, 2, 3): background background-color: reference "rgb(1, 2, 3)", candidate "rgb(230, 224, 233)"`,
  ]));
});

test('negative control: a wrong selected option colour fails the token diff on a selected option only', async ({ openPair }) => {
  const option = components['select-option'];
  const options = { noEffect: noEffect['select-option'], states: Object.keys(option.states) };
  const pages = await openPair(control('select-option', 'select-option-wrong-selected-color.js'));
  expect(assessTokenDiff(await tokenDiff(pages, option, { state: 'full' }), options)).toEqual([]);
  expect(assessTokenDiff(await tokenDiff(pages, option, { state: 'selected' }), options)).toEqual([
    'selected, no token set: item background-color: reference "rgb(232, 222, 248)", candidate "rgb(232, 222, 249)"',
  ]);
});
