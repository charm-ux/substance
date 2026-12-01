// md-menu and md-menu-item, token differential (spec 6.2, behavioural): for every public token each tag reads, in every
// state its styles distinguish (open and closed for the menu; hover, keyboard focus and press done with real input for
// the item), Substance's computed styles equal @material/web 2.5.0's with the token unset and with it set, and the token
// visibly changes the rendering (or is listed with the state that shows it). One test per token per chunk of
// states (stateChunks). md-sub-menu reads no token. The negative controls prove the harness catches a menu surface colour that skips
// its token and a wrong selected item colour: fixtures that register a deliberately wrong element must fail it.
import { components, entries, KEYS, noEffect, probe, tokens } from './menu.diff.mjs';
import { expect, test } from './support/fixtures.mjs';
import { assessTokenDiff, probeFor, stateChunks, tokenDiff } from './support/token-diff.mjs';

const valueFor = (token, fallbacks) => probe(token) ?? probeFor(fallbacks.find(f => f !== null) ?? null);
// Every menu tag in both pages, so a menu renders its items.
const pair = { reference: entries.material, candidate: entries.substance };

for (const key of KEYS) {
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

// A part that matches nothing reads as missing in both pages, which the diff cannot tell from a match; so every part
// must exist, in an open menu and in an item with every slot, in both libraries.
test('md-menu and md-menu-item: every compared part exists in both libraries', async ({ openPair }) => {
  const pages = await openPair(pair);
  const missing = [];
  for (const [key, state] of [['menu', 'open'], ['menu-item', 'full']]) {
    const { tag, parts } = components[key];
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

// Negative controls. Each fixture registers Substance's class-only classes (menu/class.js) with one rule appended that a
// wrong implementation could have; nothing in the component changes.
const control = fixture => ({ reference: entries.material, candidate: [`/fixtures/${fixture}`] });

test('negative control: a menu surface colour that skips its token fails the token diff', async ({ openPair }) => {
  const menu = components.menu;
  const options = { noEffect: noEffect.menu, states: Object.keys(menu.states) };
  const pages = await openPair(control('menu-wrong-container-color.js'));
  // The fallback is the same colour, so nothing differs until the token is set...
  expect(assessTokenDiff(await tokenDiff(pages, menu, { state: 'open' }), options)).toEqual([]);
  const result = await tokenDiff(pages, menu, { state: 'open', token: '--md-menu-container-color', value: 'rgb(1, 2, 3)' });
  expect(assessTokenDiff(result, options)).toEqual(expect.arrayContaining([
    'open, --md-menu-container-color: rgb(1, 2, 3): items background-color: reference "rgb(1, 2, 3)", candidate "rgb(243, 237, 247)"',
  ]));
});

test('negative control: a wrong selected item colour fails the token diff on a selected item only', async ({ openPair }) => {
  const item = components['menu-item'];
  const options = { noEffect: noEffect['menu-item'], states: Object.keys(item.states) };
  const pages = await openPair(control('menu-item-wrong-selected-color.js'));
  expect(assessTokenDiff(await tokenDiff(pages, item, { state: 'full' }), options)).toEqual([]);
  expect(assessTokenDiff(await tokenDiff(pages, item, { state: 'selected' }), options)).toEqual([
    'selected, no token set: item background-color: reference "rgb(232, 222, 248)", candidate "rgb(232, 222, 249)"',
  ]);
});
