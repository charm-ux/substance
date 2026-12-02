// The two field tags, public API and quirks: every check runs the same page code against @material/web 2.5.0 and
// Substance in the same engine and run, and expects the same, stated result from both. The registration checks at the end
// cover the Substance rules (idempotent registration, the class-only entry), which differ from @material/web on purpose.
import { entries, VARIANTS } from './field.diff.mjs';
import { expect, substanceUrl, test } from './support/fixtures.mjs';

const pair = { reference: entries.material, candidate: entries.substance };
const CLASSES = { filled: 'MdFilledField', outlined: 'MdOutlinedField' };
const TAGS = VARIANTS.map(v => `md-${v}-field`);

// Runs `fn(stage, arg)` in a fresh stage in both pages and returns [reference, candidate].
async function both(openPair, fn, arg) {
  const pages = await openPair(pair);
  const run = page => page.evaluate(async ({ source, arg }) => {
    await window.harnessReady;
    const stage = document.createElement('div');
    document.body.replaceChildren(stage);
    return new Function('stage', 'arg', `return (${source})(stage, arg);`)(stage, arg);
  }, { source: fn.toString(), arg });
  return [await run(pages.reference), await run(pages.candidate)];
}

async function same(openPair, fn, expected, arg) {
  const [reference, candidate] = await both(openPair, fn, arg);
  expect(reference, '@material/web').toEqual(expected);
  expect(candidate, 'Substance').toEqual(reference);
}

for (const [i, variant] of VARIANTS.entries()) {
  const tag = `md-${variant}-field`;
  const name = CLASSES[variant];

  test(`${tag} is defined as the ${name} exported by field/${variant}-field.js`, async ({ openPair }) => {
    const pages = await openPair(pair);
    for (const [page, url] of [[pages.reference, entries.material[i]], [pages.candidate, entries.substance[i]]]) {
      const result = await page.evaluate(async ({ url, tag, name }) => {
        const module = await import(url);
        const El = module[name];
        return { exports: Object.keys(module).sort(), defined: customElements.get(tag) === El,
          instance: document.createElement(tag) instanceof El, formAssociated: Boolean(El.formAssociated),
          options: { ...El.shadowRootOptions } };
      }, { url, tag, name });
      expect(result).toEqual({ exports: [name], defined: true, instance: true, formAssociated: false, options: { mode: 'open' } });
    }
  });

  test(`${tag} renders @material/web's shadow tree`, async ({ openPair }) => {
    const [reference, candidate] = await both(openPair, async (stage, tag) => {
      const shape = node => node.nodeType === 1
        ? [node.localName, ...[...node.attributes].map(a => `${a.name}=${a.value}`).sort(), ...[...node.childNodes].map(shape).filter(Boolean)]
        : node.nodeType === 3 && node.textContent.trim() ? `#${node.textContent.trim()}` : null;
      const out = [];
      for (const markup of [`<${tag}><input></${tag}>`, `<${tag} label="L" required populated><input value="v"></${tag}>`,
        `<${tag} label="L" required no-asterisk focused has-start has-end supporting-text="S" count="2" max="5"><input></${tag}>`,
        `<${tag} label="L" error error-text="E" supporting-text="S" disabled resizable><textarea></textarea></${tag}>`,
        `<${tag} error error-text="E" count="1" max="3"><input></${tag}>`]) {
        stage.innerHTML = markup;
        const el = stage.firstElementChild;
        await el.updateComplete;
        await new Promise(resolve => requestAnimationFrame(() => resolve()));
        await el.updateComplete;
        out.push([...el.shadowRoot.childNodes].map(shape).filter(Boolean));
      }
      return out;
    }, tag);
    expect(reference.length).toBe(5);
    expect(candidate).toEqual(reference);
  });

  test(`${tag} properties have @material/web's defaults and reflect as it does`, async ({ openPair }) => {
    await same(openPair, async (stage, tag) => {
      const el = document.createElement(tag);
      stage.append(el);
      await el.updateComplete;
      const props = ['disabled', 'error', 'focused', 'label', 'noAsterisk', 'populated', 'required', 'resizable', 'supportingText',
        'errorText', 'count', 'max', 'hasStart', 'hasEnd'];
      const defaults = Object.fromEntries(props.map(p => [p, el[p]]));
      // Attributes set the properties; properties never write attributes.
      const attrs = { disabled: '', error: '', focused: '', label: 'L', 'no-asterisk': '', populated: '', required: '', resizable: '',
        'supporting-text': 'S', 'error-text': 'E', count: '4', max: '9', 'has-start': '', 'has-end': '' };
      const fromAttributes = document.createElement(tag);
      for (const [k, v] of Object.entries(attrs)) fromAttributes.setAttribute(k, v);
      stage.append(fromAttributes);
      await fromAttributes.updateComplete;
      const set = Object.fromEntries(props.map(p => [p, fromAttributes[p]]));
      for (const p of props) el[p] = typeof defaults[p] === 'boolean' ? true : typeof defaults[p] === 'number' ? 3 : 'x';
      await el.updateComplete;
      return { defaults, set, attributes: el.getAttributeNames() };
    }, {
      defaults: { disabled: false, error: false, focused: false, label: '', noAsterisk: false, populated: false, required: false,
        resizable: false, supportingText: '', errorText: '', count: -1, max: -1, hasStart: false, hasEnd: false },
      // Disabling a field drops focus (focused is reset), as @material/web does.
      set: { disabled: true, error: true, focused: false, label: 'L', noAsterisk: true, populated: true, required: true,
        resizable: true, supportingText: 'S', errorText: 'E', count: 4, max: 9, hasStart: true, hasEnd: true },
      attributes: [],
    }, tag);
  });
}

// The rest of the behaviour lives in the shared Field base, so it is checked on md-outlined-field (which renders the
// floating label into its outline) and md-filled-field where they differ.
test('the label shows a required asterisk unless no-asterisk; no label renders no label and sets no-label', async ({ openPair }) => {
  await same(openPair, async (stage, tags) => {
    const out = [];
    for (const tag of tags) {
      for (const attrs of ['label="Name"', 'label="Name" required', 'label="Name" required no-asterisk', 'required']) {
        stage.innerHTML = `<${tag} ${attrs}><input></${tag}>`;
        const el = stage.firstElementChild;
        await el.updateComplete;
        const labels = [...el.shadowRoot.querySelectorAll('.label')].map(l => [
          `${l.classList.contains('floating') ? 'floating' : 'resting'}${l.classList.contains('hidden') ? ' hidden' : ''}`,
          l.textContent, l.getAttribute('aria-hidden')]);
        out.push([attrs, el.shadowRoot.querySelector('.field').classList.contains('no-label'), labels]);
      }
    }
    return out;
  }, ['resting', 'floating'].flatMap(first => {
    // The filled field renders the resting label first; the outlined field renders the floating label into its outline,
    // before the container.
    const labels = text => {
      const resting = ['resting', text, 'false'];
      const floating = ['floating hidden', text, 'true'];
      return first === 'resting' ? [resting, floating] : [floating, resting];
    };
    return [['label="Name"', false, labels('Name')], ['label="Name" required', false, labels('Name*')],
      ['label="Name" required no-asterisk', false, labels('Name')], ['required', true, []]];
  }), TAGS);
});

test('focused or populated floats the label: the floating label shows and the resting one hides, after the animation', async ({ openPair }) => {
  const [reference, candidate] = await both(openPair, async (stage, tags) => {
    const out = [];
    const visible = el => [...el.shadowRoot.querySelectorAll('.label')].map(l => `${l.classList.contains('floating') ? 'floating' : 'resting'}:${l.classList.contains('hidden') ? 'hidden' : 'shown'}`).join(' ');
    for (const tag of tags) {
      stage.innerHTML = `<${tag} label="Label"><input></${tag}>`;
      const el = stage.firstElementChild;
      await el.updateComplete;
      const seen = [visible(el)];
      el.focused = true;
      await el.updateComplete;
      // While the label animates, both labels are hidden but the floating one, which moves.
      seen.push(visible(el), el.shadowRoot.querySelector('.label.floating').getAnimations().length);
      await Promise.all(el.shadowRoot.querySelector('.label.floating').getAnimations().map(a => a.finished));
      await el.updateComplete;
      seen.push(visible(el));
      el.focused = false;
      el.populated = true;
      await el.updateComplete;
      seen.push(visible(el));
      el.populated = false;
      await el.updateComplete;
      await Promise.all(el.shadowRoot.querySelector('.label.floating').getAnimations().map(a => a.finished));
      await el.updateComplete;
      seen.push(visible(el));
      out.push(seen);
    }
    return out;
  }, TAGS);
  expect(reference).toEqual([
    ['resting:shown floating:hidden', 'resting:hidden floating:shown', 1, 'resting:hidden floating:shown', 'resting:hidden floating:shown',
      'resting:shown floating:hidden'],
    ['floating:hidden resting:shown', 'floating:shown resting:hidden', 1, 'floating:shown resting:hidden', 'floating:shown resting:hidden',
      'floating:hidden resting:shown'],
  ]);
  expect(candidate).toEqual(reference);
});

test('supporting text, error text and the counter: error text replaces supporting text only in error, with role=alert', async ({ openPair }) => {
  await same(openPair, async stage => {
    stage.innerHTML = '<md-outlined-field label="L"><input></md-outlined-field>';
    const el = stage.firstElementChild;
    const read = async () => {
      await el.updateComplete;
      const s = el.shadowRoot.querySelector('.supporting-text');
      return s ? [s.textContent.replace(/\s+/g, ' ').trim(), s.getAttribute('role'), el.shadowRoot.querySelector('.counter')?.textContent ?? null] : null;
    };
    const seen = [await read()];
    el.supportingText = 'Help';
    seen.push(await read());
    el.errorText = 'Wrong';
    seen.push(await read());
    el.error = true;
    seen.push(await read());
    el.count = 3;
    seen.push(await read());
    el.max = 10;
    seen.push(await read());
    el.max = 0;
    seen.push(await read());
    el.error = false;
    el.supportingText = '';
    seen.push(await read());
    return seen;
  }, [null, ['Help', null, null], ['Help', null, null], ['Wrong', 'alert', null], ['Wrong', 'alert', null],
    ['Wrong3 / 10', 'alert', '3 / 10'], ['Wrong', 'alert', null], null]);
});

test('reannounceError() removes the error role for one frame and puts it back', async ({ openPair }) => {
  await same(openPair, async stage => {
    stage.innerHTML = '<md-filled-field error error-text="Wrong"><input></md-filled-field>';
    const el = stage.firstElementChild;
    await el.updateComplete;
    const role = () => el.shadowRoot.querySelector('.supporting-text').getAttribute('role');
    const seen = [role()];
    el.reannounceError();
    await el.updateComplete;
    seen.push(role());
    await new Promise(resolve => requestAnimationFrame(() => resolve()));
    await el.updateComplete;
    seen.push(role());
    return seen;
  }, ['alert', null, 'alert']);
});

test('elements in the aria-describedby slot receive the supporting or error text and counter, and are hidden', async ({ openPair }) => {
  await same(openPair, async stage => {
    stage.innerHTML = '<md-outlined-field supporting-text="Help" count="2" max="8"><input aria-describedby="d"><div id="d" slot="aria-describedby"></div></md-outlined-field>';
    const el = stage.firstElementChild;
    const d = el.querySelector('#d');
    await el.updateComplete;
    await new Promise(resolve => setTimeout(resolve));
    const read = () => [d.textContent.replace(/\s+/g, ' ').trim(), d.hidden];
    const seen = [read()];
    el.error = true;
    el.errorText = 'Wrong';
    await el.updateComplete;
    seen.push(read());
    el.count = 5;
    await el.updateComplete;
    seen.push(read());
    return seen;
  }, [['Help 2 / 8', true], ['Wrong 2 / 8', true], ['Wrong 5 / 8', true]]);
});

// Quirk: the field refreshes the slotted descriptions when supportingText, errorText, count or max change, or when the
// slot's content changes, but not when error alone changes. Toggling only error swaps the visible text and its alert role,
// while the hidden description keeps the previous text until a watched property changes.
test('quirk: toggling only error leaves the aria-describedby description stale until a watched property changes', async ({ openPair }) => {
  await same(openPair, async (stage, tags) => {
    const out = [];
    for (const tag of tags) {
      stage.innerHTML = `<${tag} supporting-text="Help" error-text="Wrong" count="2" max="8"><input aria-describedby="d"><div id="d" slot="aria-describedby"></div></${tag}>`;
      const el = stage.firstElementChild;
      const d = el.querySelector('#d');
      const settle = async () => {
        await el.updateComplete;
        await new Promise(resolve => requestAnimationFrame(() => resolve()));
        await new Promise(resolve => setTimeout(resolve));
        await el.updateComplete;
      };
      const read = () => {
        const s = el.shadowRoot.querySelector('.supporting-text');
        return [s.firstElementChild.textContent, s.getAttribute('role'), d.textContent.replace(/\s+/g, ' ').trim(), d.hidden];
      };
      await settle();
      const seen = [read()];
      el.error = true;
      await settle();
      seen.push(read());
      // A watched property refreshes the description.
      el.count = 3;
      await settle();
      seen.push(read());
      el.error = false;
      await settle();
      seen.push(read());
      el.supportingText = 'More help';
      await settle();
      seen.push(read());
      out.push(seen);
    }
    return out;
  }, TAGS.map(() => [
    ['Help', null, 'Help 2 / 8', true],
    ['Wrong', 'alert', 'Help 2 / 8', true],
    ['Wrong', 'alert', 'Wrong 3 / 8', true],
    ['Help', null, 'Wrong 3 / 8', true],
    ['More help', null, 'More help 3 / 8', true],
  ]), TAGS);
});

test('the field classes follow its state: error only while enabled, and disabling drops focus', async ({ openPair }) => {
  await same(openPair, async (stage, tags) => {
    const out = [];
    for (const tag of tags) {
      stage.innerHTML = `<${tag} label="L" error focused has-start has-end populated resizable required><input></${tag}>`;
      const el = stage.firstElementChild;
      await el.updateComplete;
      const classes = () => [...el.shadowRoot.querySelector('.field').classList].sort().join(' ');
      const seen = [classes()];
      el.disabled = true;
      await el.updateComplete;
      seen.push(classes(), el.focused);
      await new Promise(resolve => requestAnimationFrame(() => resolve()));
      await el.updateComplete;
      seen.push(classes());
      out.push(seen);
    }
    return out;
  }, TAGS.map(() => ['error field focused populated required resizable with-end with-start',
    // Disabling drops error and focused, and disables transitions until the next frame.
    'disable-transitions disabled field populated required resizable with-end with-start', false,
    'disabled field populated required resizable with-end with-start']), TAGS);
});

test('getSurfacePositionClientRect() returns the container\'s rectangle', async ({ openPair }) => {
  await same(openPair, async (stage, tags) => {
    const out = [];
    for (const tag of tags) {
      stage.innerHTML = `<${tag} label="L" supporting-text="S" style="width: 200px"><input></${tag}>`;
      const el = stage.firstElementChild;
      await el.updateComplete;
      const rect = el.getSurfacePositionClientRect();
      const container = el.shadowRoot.querySelector('.container').getBoundingClientRect();
      out.push([rect.width === container.width && rect.height === container.height && rect.x === container.x && rect.y === container.y,
        rect.height < el.getBoundingClientRect().height]);
    }
    return out;
  }, [[true, true], [true, true]], TAGS);
});

test('the fields dispatch no event of their own when they connect, render and change state', async ({ openPair }) => {
  await same(openPair, async (stage, tags) => {
    const seen = [];
    for (const tag of tags) {
      const el = document.createElement(tag);
      const types = ['change', 'input', 'focus', 'blur', 'click', 'animationstart', 'transitionstart'];
      for (const type of types) el.addEventListener(type, e => { if (e.target === el) seen.push(`${tag} ${type}`); });
      el.label = 'L';
      stage.append(el);
      await el.updateComplete;
      el.focused = true;
      el.error = true;
      await el.updateComplete;
      el.disabled = true;
      await el.updateComplete;
    }
    return seen;
  }, [], TAGS);
});

test('the field classes have @material/web\'s styles, in its order', async ({ openPair }) => {
  const [reference, candidate] = await both(openPair, (stage, tags) => tags.map(tag => customElements.get(tag).styles.map(s => {
    const sheet = s.styleSheet ?? s;
    return sheet.cssText ?? [...sheet.cssRules].map(r => r.cssText).join('');
  })), TAGS);
  expect(reference.map(s => s.length)).toEqual([2, 2]);
  expect(candidate).toEqual(reference);
});

test('the field dir is the platform property: empty by default, and setting it writes the attribute', async ({ openPair }) => {
  await same(openPair, async stage => {
    stage.dir = 'rtl';
    stage.innerHTML = '<md-outlined-field label="L" has-start><i slot="start"></i><input></md-outlined-field>';
    const el = stage.firstElementChild;
    await el.updateComplete;
    const start = () => el.shadowRoot.querySelector('.start').getBoundingClientRect().x > el.shadowRoot.querySelector('.middle').getBoundingClientRect().x;
    const seen = [el.dir, el.getAttribute('dir'), start()];
    el.dir = 'ltr';
    await el.updateComplete;
    seen.push(el.dir, el.getAttribute('dir'), start());
    return seen;
  }, ['', null, true, 'ltr', 'ltr', false]);
});

test.describe('forced colours', () => {
  test.use({ forcedColors: 'active' });

  test('in forced-colors mode a disabled field draws GrayText, as @material/web does', async ({ openPair }) => {
    const [reference, candidate] = await both(openPair, async (stage, tags) => {
      stage.innerHTML = tags.map(t => `<${t} label="L" supporting-text="S" disabled><input disabled></${t}>`).join('');
      await Promise.all([...stage.children].map(el => el.updateComplete));
      return { matches: matchMedia('(forced-colors: active)').matches, parts: [...stage.children].map(el => {
        const label = getComputedStyle(el.shadowRoot.querySelector('.label.resting'));
        const supporting = getComputedStyle(el.shadowRoot.querySelector('.supporting-text'));
        return [label.color, label.opacity, supporting.color, supporting.opacity];
      }) };
    }, TAGS);
    expect(reference.matches, 'forced colours are emulated').toBe(true);
    expect(candidate).toEqual(reference);
  });
});

// Substance rules: registration never throws (an earlier definition wins), and field/class.js defines no field.
test('Substance: importing a field module when its tag is already defined keeps that definition and does not throw', async ({ openPair }) => {
  const pages = await openPair({ reference: entries.material, candidate: entries.material });
  const result = await pages.candidate.evaluate(async urls => {
    const out = [];
    for (const url of urls) {
      const tag = `md-${/field\/(.+)-field\.js$/.exec(url)[1]}-field`;
      const before = customElements.get(tag);
      const module = await import(url);
      out.push({ kept: customElements.get(tag) === before, differs: Object.values(module)[0] !== before });
    }
    return out;
  }, entries.substance);
  expect(result).toEqual(VARIANTS.map(() => ({ kept: true, differs: true })));
});

test('Substance: field/class.js exports the two classes and defines no field', async ({ openPair }) => {
  const pages = await openPair({ reference: entries.material, candidate: ['/fixtures/empty.js'] });
  const result = await pages.candidate.evaluate(async ({ url, tags }) => {
    const module = await import(url);
    return { exports: Object.keys(module).sort(), defined: tags.filter(t => customElements.get(t)),
      named: Object.entries(module).map(([k, v]) => k === v.name) };
  }, { url: substanceUrl('field/class'), tags: TAGS });
  expect(result).toEqual({ exports: Object.values(CLASSES).sort(), defined: [], named: VARIANTS.map(() => true) });
});
