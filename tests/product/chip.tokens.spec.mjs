// The chips, token differential (spec 6.2, behavioural): for every public token each chip reads, in every state its styles
// distinguish (hover, keyboard focus and press done with real input), Substance's computed styles equal @material/web
// 2.5.0's with the token unset and with it set, and the token visibly changes the rendering (or is listed with the state
// that shows it). Each token has one test per half of its chip's states (chip.diff.mjs: HALVES). The quirk tokens that
// show in no state are proven to change nothing in either library, and the filter chip's focused remove-button colour is
// proven with the remove button focused. md-chip-set reads no token. The negative controls prove the harness catches a
// wrong token in an interaction state and a wrong fallback: fixtures that register a deliberately wrong chip must fail it.
import { components, HALVES, NEVER_SHOWN, noEffect, TRAILING_FOCUS, tokens, valueFor, VARIANTS } from './chip.diff.mjs';
import { expect, test } from './support/fixtures.mjs';
import { assessTokenDiff, tokenDiff } from './support/token-diff.mjs';

const optionsFor = variant => ({ noEffect: noEffect[variant], states: Object.keys(components[variant].states) });
const pairFor = variant => ({ reference: [components[variant].entries.reference], candidate: [components[variant].entries.candidate] });

test('the chip token lists from the inventory are not empty and every token has a probe value', () => {
  for (const variant of VARIANTS) {
    expect(tokens[variant].size, variant).toBeGreaterThan(0);
    for (const [token, fallbacks] of tokens[variant]) expect(valueFor(token, fallbacks), token).toBeTruthy();
    for (const token of [...NEVER_SHOWN[variant], ...(TRAILING_FOCUS[variant] ?? [])]) expect(tokens[variant].has(token), token).toBe(true);
    // The halves cover every state once.
    expect(Object.values(HALVES[variant]).flat().sort(), variant).toEqual(Object.keys(components[variant].states).sort());
  }
});

for (const variant of VARIANTS) {
  const tag = `md-${variant}-chip`;
  const component = components[variant];
  const options = optionsFor(variant);
  const pair = pairFor(variant);

  for (const [half, states] of Object.entries(HALVES[variant])) {
    test(`${tag}: the computed styles equal @material/web's with no token set, ${half}`, async ({ openPair }) => {
      const pages = await openPair(pair);
      const problems = [];
      for (const state of states) problems.push(...assessTokenDiff(await tokenDiff(pages, component, { state }), options));
      expect(problems).toEqual([]);
    });
  }

  for (const [token, fallbacks] of tokens[variant]) {
    const value = valueFor(token, fallbacks);
    const never = NEVER_SHOWN[variant].has(token);
    const trailingFocus = Boolean(TRAILING_FOCUS[variant]?.has(token));
    for (const [half, states] of Object.entries(HALVES[variant])) {
      if (never || trailingFocus) {
        const title = never ? `quirk: ${tag}: ${token} changes nothing, ${half}, as in @material/web`
          : `${tag}: ${token} changes nothing until the remove button has keyboard focus, ${half}, as in @material/web`;
        test(title, async ({ openPair }) => {
          expect(value, 'a probe value for the token').toBeTruthy();
          const pages = await openPair(pair);
          const problems = [];
          const effects = [];
          for (const state of states) {
            const result = await tokenDiff(pages, component, { state, token, value });
            // Equal to @material/web with and without the token; the only problem left is the missing effect itself.
            problems.push(...assessTokenDiff(result, options).filter(p => !p.startsWith(`${token} has no visible effect in `)));
            effects.push(...result.effect.map(e => `${state}: ${e}`));
          }
          expect(problems).toEqual([]);
          expect(effects).toEqual([]);
        });
        continue;
      }
      test(`${tag}: ${token} has the same effect as in @material/web, ${half}`, async ({ openPair }) => {
        expect(value, 'a probe value for the token').toBeTruthy();
        const pages = await openPair(pair);
        const problems = [];
        for (const state of states) problems.push(...assessTokenDiff(await tokenDiff(pages, component, { state, token, value }), options));
        expect(problems).toEqual([]);
      });
    }
  }
}

// The filter chip's focused remove-button colour shows only while the remove button has keyboard focus, which the
// harness's focus interaction does not reach: here the remove button is focused with focus({trailing: true}) after a key
// press, and its icon colour is read without and with the token in both libraries.
test('md-filter-chip: --md-filter-chip-focus-trailing-icon-color colours the keyboard-focused remove button, as in @material/web', async ({ openPair }) => {
  const token = '--md-filter-chip-focus-trailing-icon-color';
  const pages = await openPair(pairFor('filter'));
  const read = async page => {
    await page.evaluate(async () => {
      document.body.innerHTML = '<div id="stage" style="padding: 48px"><md-filter-chip removable label="Chip"></md-filter-chip></div>';
      await document.querySelector('md-filter-chip').updateComplete;
    });
    await page.keyboard.press('Shift');
    return page.evaluate(async token => {
      const chip = document.querySelector('md-filter-chip');
      chip.focus({ trailing: true });
      const icon = chip.shadowRoot.querySelector('.trailing.icon');
      const seen = [chip.shadowRoot.activeElement?.className, getComputedStyle(icon).color];
      chip.style.setProperty(token, 'rgb(1, 2, 3)');
      seen.push(getComputedStyle(icon).color);
      chip.blur();
      seen.push(getComputedStyle(icon).color);
      return seen;
    }, token);
  };
  const reference = await read(pages.reference);
  expect(reference).toEqual(['trailing action', 'rgb(73, 69, 79)', 'rgb(1, 2, 3)', 'rgb(73, 69, 79)']);
  expect(await read(pages.candidate)).toEqual(reference);
});

// Negative controls. Each fixture registers Substance's class-only chip (chips/class.js) with one rule appended that a
// wrong implementation could have; nothing in the component changes.
const control = (variant, fixture) => ({ reference: [components[variant].entries.reference], candidate: [`/fixtures/${fixture}`] });

test('negative control: a hovered selected label that reads the resting token fails the token diff in the hover state only', async ({ openPair }) => {
  const pages = await openPair(control('filter', 'filter-chip-wrong-selected-hover.js'));
  const component = components.filter;
  const options = optionsFor('filter');
  const token = '--md-filter-chip-selected-hover-label-text-color';
  const value = 'rgb(1, 2, 3)';
  expect(assessTokenDiff(await tokenDiff(pages, component, { state: 'selected', token, value }), options)).toEqual([]);
  const problems = assessTokenDiff(await tokenDiff(pages, component, { state: 'hover selected', token, value }), options);
  expect(problems).toEqual(expect.arrayContaining([
    `hover selected, ${token}: ${value}: label color: reference "rgb(1, 2, 3)", candidate "rgb(29, 25, 43)"`,
  ]));
});

test('negative control: a wrong --md-input-chip-avatar-size default fails it for an avatar only', async ({ openPair }) => {
  const pages = await openPair(control('input', 'input-chip-wrong-avatar-size.js'));
  const component = components.input;
  const options = optionsFor('input');
  expect(assessTokenDiff(await tokenDiff(pages, component, { state: 'icon' }), options)).toEqual([]);
  const problems = assessTokenDiff(await tokenDiff(pages, component, { state: 'avatar' }), options);
  expect(problems).toEqual(expect.arrayContaining([
    'avatar, no token set: icon width: reference "24px", candidate "20px"',
    'avatar, no token set: icon height: reference "24px", candidate "20px"',
  ]));
});
