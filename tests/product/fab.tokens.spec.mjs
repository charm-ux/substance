// md-fab and md-branded-fab, token differential (spec 6.2): with no token set, and with each public token the FABs read
// set in turn, every compared part computes the same styles as with @material/web 2.5.0, in every state, in the same
// engine; a token shows exactly in the states fab.diff.mjs says. Quirk: the hover, focus and pressed label colours change
// nothing in any state, extended and interacted with included, as in @material/web (see NEVER_SHOWN). The negative
// controls prove the harness catches a wrong token in an interaction state and a wrong fallback: fixtures that register
// a deliberately wrong FAB must fail it.
import { components, NEVER_SHOWN, noEffect, tokens, valueFor, VARIANTS } from './fab.diff.mjs';
import { expect, test } from './support/fixtures.mjs';
import { assessTokenDiff, stateChunks, tokenDiff } from './support/token-diff.mjs';

const optionsFor = variant => ({ noEffect: noEffect[variant], states: Object.keys(components[variant].states) });
const pairFor = variant => ({ reference: [components[variant].entries.reference], candidate: [components[variant].entries.candidate] });

test('the FAB token lists from the inventory are not empty, every token has a probe value, and the quirk names real tokens', () => {
  for (const variant of VARIANTS) {
    expect(tokens[variant].size, variant).toBeGreaterThan(0);
    for (const [token, fallbacks] of tokens[variant]) expect(valueFor(token, fallbacks), token).toBeTruthy();
    for (const token of NEVER_SHOWN[variant]) expect(tokens[variant].has(token), token).toBe(true);
  }
  // Every hover, focus and pressed label colour: three for each of the four md-fab colours, three for md-branded-fab.
  expect([NEVER_SHOWN.fab.size, NEVER_SHOWN['branded-fab'].size]).toEqual([12, 3]);
});

for (const variant of VARIANTS) {
  const component = components[variant];
  const { tag } = component;
  const options = optionsFor(variant);
  const pair = pairFor(variant);

  for (const chunk of stateChunks(component)) {
    test(`${tag}: the computed styles equal @material/web's with no token set, in ${chunk.label}`, async ({ openPair }) => {
      const pages = await openPair(pair);
      const problems = [];
      for (const state of chunk.states) problems.push(...assessTokenDiff(await tokenDiff(pages, component, { state }), options));
      expect(problems).toEqual([]);
    });
  }

  for (const [token, fallbacks] of tokens[variant]) {
    const value = valueFor(token, fallbacks);
    const never = NEVER_SHOWN[variant].has(token);
    for (const chunk of stateChunks(component)) {
      if (never) {
        test(`quirk: ${tag}: ${token} changes nothing in ${chunk.label}, as in @material/web`, async ({ openPair }) => {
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
        continue;
      }
      test(`${tag}: ${token} has the same effect as in @material/web, in ${chunk.label}`, async ({ openPair }) => {
        expect(value, 'a probe value for the token').toBeTruthy();
        const pages = await openPair(pair);
        const problems = [];
        for (const state of chunk.states) {
          const result = await tokenDiff(pages, component, { state, token, value });
          const found = assessTokenDiff(result, options);
          problems.push(...found);
          // DIAG (throwaway): every failing state's pseudo-class/geometry record, both pages, in the JSON report.
          if (found.length || process.env.DIAG_FORCE) {
            test.info().annotations.push({ type: 'diag', description: JSON.stringify({
              state, token, value, problems: found.slice(0, 12), problemCount: found.length,
              reference: result.diag.reference, candidate: result.diag.candidate,
            }) });
          }
        }
        expect(problems).toEqual([]);
      });
    }
  }
}

// Negative controls. Each fixture registers Substance's class-only FAB (fab/class.js) with one rule appended that a wrong
// implementation could have; nothing in the component changes.
const fab = components.fab;
const fabOptions = optionsFor('fab');
const control = (component, fixture) => ({ reference: [component.entries.reference], candidate: [`/fixtures/${fixture}`] });

test('negative control: a hover icon colour that reads the resting token fails the token diff in the hover state', async ({ openPair }) => {
  const pages = await openPair(control(fab, 'fab-wrong-hover.js'));
  // The fallback is the same colour, so nothing differs until the hover token is set...
  expect(assessTokenDiff(await tokenDiff(pages, fab, { state: 'hover' }), fabOptions)).toEqual([]);
  const result = await tokenDiff(pages, fab, { state: 'hover', token: '--md-fab-hover-icon-color', value: 'rgb(1, 2, 3)' });
  expect(assessTokenDiff(result, fabOptions)).toEqual(expect.arrayContaining([
    'hover, --md-fab-hover-icon-color: rgb(1, 2, 3): fab color: reference "rgb(1, 2, 3)", candidate "rgb(103, 80, 164)"',
  ]));
  // ...and only while hovered: at rest the rule does not apply.
  const rest = await tokenDiff(pages, fab, { state: 'default', token: '--md-fab-hover-icon-color', value: 'rgb(1, 2, 3)' });
  expect(assessTokenDiff(rest, fabOptions)).toEqual([]);
});

test('negative control: a wrong lowered pressed elevation fails the token diff only in the lowered press state', async ({ openPair }) => {
  const pages = await openPair(control(fab, 'fab-wrong-lowered-press.js'));
  const token = '--md-fab-lowered-pressed-container-elevation';
  // Both elevations default to level 1, so nothing differs until the token is set...
  expect(assessTokenDiff(await tokenDiff(pages, fab, { state: 'lowered press' }), fabOptions)).toEqual([]);
  const problems = assessTokenDiff(await tokenDiff(pages, fab, { state: 'lowered press', token, value: '0.37' }), fabOptions);
  expect(problems.length).toBeGreaterThan(0);
  expect(problems.every(p => p.startsWith(`lowered press, ${token}: 0.37: shadow `) || p.startsWith(`${token} has no visible effect`)))
    .toBe(true);
  // ...and only while pressed.
  expect(assessTokenDiff(await tokenDiff(pages, fab, { state: 'lowered', token, value: '0.37' }), fabOptions)).toEqual([]);
});

test('negative control: a wrong --md-fab-branded-icon-size default fails the token diff on the slotted icon', async ({ openPair }) => {
  const branded = components['branded-fab'];
  const pages = await openPair(control(branded, 'branded-fab-wrong-icon-size.js'));
  expect(assessTokenDiff(await tokenDiff(pages, branded, { state: 'default' }), optionsFor('branded-fab'))).toEqual(expect.arrayContaining([
    'default, no token set: icon width: reference "36px", candidate "24px"',
  ]));
  // Large FABs have their own icon size, so the wrong default does not reach them.
  expect(assessTokenDiff(await tokenDiff(pages, branded, { state: 'large' }), optionsFor('branded-fab'))).toEqual([]);
});
