// md-focus-ring, its documented event: every check runs the same page code against @material/web 2.5.0 and Substance in
// the same engine and run, and expects the same, stated result from both. The titles below back the event's entry in
// tests/product/events.json (the manifest gate requires a product test for every event Substance's manifest lists).
import { expect, test } from './support/fixtures.mjs';
import { MATERIAL, substanceUrl } from './support/fixtures.mjs';

const pair = { reference: [`${MATERIAL}focus/md-focus-ring.js`], candidate: [substanceUrl('focus/md-focus-ring')] };

// Runs `fn(stage)` in a fresh stage in both pages; expects `expected` from @material/web and the same from Substance.
async function same(openPair, fn, expected) {
  const pages = await openPair(pair);
  const run = page => page.evaluate(async source => {
    await window.harnessReady;
    const stage = document.createElement('div');
    document.body.replaceChildren(stage);
    return new Function('stage', `return (${source})(stage);`)(stage);
  }, fn.toString());
  const reference = await run(pages.reference);
  const candidate = await run(pages.candidate);
  expect(reference, '@material/web').toEqual(expected);
  expect(candidate, 'Substance').toEqual(reference);
}

test('md-focus-ring dispatches visibility-changed whenever visible changes', async ({ openPair }) => {
  await same(openPair, async stage => {
    const seen = [];
    const ring = document.createElement('md-focus-ring');
    ring.addEventListener('visibility-changed', e => {
      seen.push({ visible: ring.visible, type: e.type, plain: e.constructor === Event, bubbles: e.bubbles,
        composed: e.composed, cancelable: e.cancelable, target: e.target === ring });
    });
    stage.append(ring);
    await ring.updateComplete;
    const firstRender = seen.length;
    ring.visible = true;
    await ring.updateComplete;
    ring.visible = true;
    await ring.updateComplete;
    ring.visible = false;
    await ring.updateComplete;
    return { firstRender, seen };
  }, {
    // The first render counts as a change of `visible` (Lit's initial update), so it dispatches once.
    firstRender: 1,
    seen: [false, true, false].map(visible => ({ visible, type: 'visibility-changed', plain: true, bubbles: false,
      composed: false, cancelable: false, target: true })),
  });
});

test('md-focus-ring dispatches visibility-changed when its control gains and loses keyboard focus', async ({ openPair }) => {
  await same(openPair, async stage => {
    stage.innerHTML = '<button id="control">control</button><md-focus-ring for="control"></md-focus-ring>';
    const ring = stage.querySelector('md-focus-ring');
    const control = stage.querySelector('button');
    await ring.updateComplete;
    const seen = [];
    ring.addEventListener('visibility-changed', () => seen.push(ring.visible));
    // A keyboard-style focus: focus-visible applies to programmatic focus after no pointer interaction.
    control.focus();
    await ring.updateComplete;
    control.blur();
    await ring.updateComplete;
    return { seen };
  }, { seen: [true, false] });
});
