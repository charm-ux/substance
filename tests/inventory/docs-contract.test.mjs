// inventory/docs-contract.json, checked offline (no test reads the network). The committed file is checked for its shape,
// the pinned source (commit, page paths and SHA-256s), and against independent sources: the tag and token inventories and
// @material/web 2.5.0's own manifest. Every extraction rule of scripts/inventory/material-web-docs.mjs is tested on small
// synthetic fixture pages, with negative controls. Regenerating from the pinned pages is the script's `--check`, run by
// hand (docs/contributing.md, "Docs contract (D7)").
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import {
  FILE, LICENSE, PAGE_HASHES, SOURCE, UNREAD, UNREAD_REASON, analyse, apiSection, buildContract, cells, checkPages,
  fencedBlocks, inventories, markupSlots, pageParts, pageTokens, pagesFromArchive, parseHtml, proseSlots, serialize, sha256,
  variantGroups,
} from '../../scripts/inventory/material-web-docs.mjs';
import { COMMIT } from '../../scripts/vendor/material-web.mjs';
import { flattenMaterial, prepareMaterial } from '../api/gates.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const SCRIPT = 'scripts/inventory/material-web-docs.mjs';
const committedText = readFileSync(path.join(root, FILE), 'utf8');
const committed = JSON.parse(committedText);
const inv = inventories(root);

// ---------------------------------------------------------------------------------------------------------------------
// The committed file.

test('the committed contract is canonical and names its pinned source', () => {
  assert.equal(serialize(committed), committedText);
  assert.deepEqual(Object.keys(committed), ['commit', 'count', 'documentedUnread', 'license', 'pages', 'source', 'tags']);
  assert.equal(committed.commit, COMMIT);
  assert.match(COMMIT, /^[0-9a-f]{40}$/);
  assert.equal(committed.source, SOURCE);
  assert.equal(committed.license, LICENSE);
  assert.equal(committed.documentedUnread, UNREAD_REASON);
});

test('every page records its path, commit and SHA-256, and they are the pinned 20', () => {
  const docsPages = [...new Set(inv.tags.tags.map(t => t.page).filter(Boolean))].sort();
  assert.equal(docsPages.length, 20);
  assert.deepEqual(Object.keys(PAGE_HASHES).sort(), docsPages);
  assert.deepEqual(Object.keys(committed.pages).sort(), docsPages);
  for (const [page, entry] of Object.entries(committed.pages)) {
    assert.deepEqual(entry, { commit: COMMIT, path: `docs/components/${page}.md`, sha256: PAGE_HASHES[page] }, page);
    assert.match(entry.sha256, /^sha256:[0-9a-f]{64}$/, page);
  }
});

test('the tags are the 41 with a docs page, each with its inventory class and page, in the recorded shape', () => {
  const withPage = inv.tags.tags.filter(t => t.page);
  assert.equal(committed.count, 41);
  assert.deepEqual(Object.keys(committed.tags).sort(), withPage.map(t => t.tag).sort());
  const sortedUnique = list => JSON.stringify(list) === JSON.stringify([...new Set(list)].sort());
  for (const t of withPage) {
    const e = committed.tags[t.tag];
    const keys = ['api', 'class', 'cssParts', 'cssProperties', 'events', 'methods', 'page', 'properties', 'slots'];
    assert.deepEqual(Object.keys(e).filter(k => k !== 'documentedUnread'), keys, t.tag);
    assert.equal(e.class, t.class);
    assert.equal(e.page, t.page);
    assert.equal(typeof e.api, 'boolean');
    for (const k of ['slots', 'cssParts', 'cssProperties']) assert.ok(sortedUnique(e[k]), `${t.tag} ${k}`);
    for (const ev of e.events) {
      assert.deepEqual(Object.keys(ev), ['bubbles', 'composed', 'name', 'type']);
      assert.equal(typeof ev.bubbles, 'boolean');
      assert.equal(typeof ev.composed, 'boolean');
    }
    for (const p of e.properties) assert.deepEqual(Object.keys(p), ['attribute', 'default', 'name', 'type']);
    for (const m of e.methods) assert.deepEqual(Object.keys(m), ['name', 'parameters', 'returns']);
  }
  // The pages whose API section is empty (elevation, icon) document no table.
  assert.deepEqual(Object.entries(committed.tags).filter(([, e]) => !e.api).map(([k]) => k).sort(), ['md-elevation', 'md-icon']);
});

test('cross-check: every CSS property is a token its tag reads; the unread names are exactly UNREAD, read by nothing', () => {
  const tokensByTag = new Map(Object.values(inv.tokens.components).map(c => [c.tag, c.tokens]));
  const read = new Set(Object.values(inv.tokens.components).flatMap(c => Object.keys(c.tokens)));
  for (const [tag, e] of Object.entries(committed.tags)) {
    for (const name of e.cssProperties) assert.ok(Object.hasOwn(tokensByTag.get(tag), name), `${tag} ${name}`);
  }
  assert.deepEqual(Object.entries(committed.tags).filter(([, e]) => e.documentedUnread).map(([k]) => k), ['md-list-item']);
  assert.deepEqual(committed.tags['md-list-item'].documentedUnread, [...UNREAD['md-list-item']].sort());
  assert.equal(UNREAD['md-list-item'].length, 11);
  for (const name of UNREAD['md-list-item']) assert.ok(!read.has(name), name);
});

test('cross-check: the events equal @material/web 2.5.0\'s own manifest, tag by tag (name and type text)', () => {
  const manifest = JSON.parse(readFileSync(path.join(root, 'node_modules/@material/web/custom-elements.json'), 'utf8'));
  const material = prepareMaterial(manifest, []);
  let n = 0;
  for (const [tag, e] of Object.entries(committed.tags)) {
    const want = flattenMaterial(material, tag).events.map(x => `${x.name}: ${x.type?.text}`).sort();
    assert.deepEqual(e.events.map(x => `${x.name}: ${x.type}`).sort(), want, tag);
    n += e.events.length;
  }
  assert.ok(n > 40);
});

test('the script takes only --check or --write (a bad argument fails before reading anything)', () => {
  for (const args of [['check'], ['--bogus'], ['--check', '--write']]) {
    const r = spawnSync(process.execPath, [SCRIPT, ...args], { cwd: root, encoding: 'utf8', timeout: 30_000 });
    assert.equal(r.status, 2, args.join(' '));
    assert.equal(r.stderr, 'docs-contract: usage: material-web-docs.mjs [--check|--write]\n');
  }
});

// ---------------------------------------------------------------------------------------------------------------------
// Synthetic fixture pages for the extraction rules.

const EVENTS_HEAD = '| Event | Type | [Bubbles](https://developer.mozilla.org/en-US/docs/Web/API/Event/bubbles) | '
  + '[Composed](https://developer.mozilla.org/en-US/docs/Web/API/Event/composed) | Description |\n| --- | --- | --- | --- | --- |';
const PROPS_HEAD = '| Property | Attribute | Type | Default | Description |\n| --- | --- | --- | --- | --- |';
const METHODS_HEAD = '| Method | Parameters | Returns | Description |\n| --- | --- | --- | --- |';
const api = body => `<!-- auto-generated API docs start -->\n\n## API\n\n${body}\n<!-- auto-generated API docs end -->\n`;
const fence = (info, body) => `\`\`\`${info}\n${body}\n\`\`\`\n`;

const THING = [
  '# Thing', '', '## Usage', '',
  fence('html', [
    '<md-thing>',
    '  Label',
    '  <!-- <span slot="commented"></span> -->',
    '  <md-icon slot="icon">star</md-icon>',
    '  <md-thing-item slot="item"><span slot="start">a</span>Item</md-thing-item>',
    '</md-thing>',
  ].join('\n')),
  'Use the `icon` slot, or `slot="item"` for items.', '',
  '<md-thing><span slot="figure-only"></span></md-thing>', '',
  fence('ts', 'const thing = html`<md-thing><b slot="ts-only"></b></md-thing>`;'),
  '## Theming', '',
  'Token | Default value', '----- | -------------',
  '`--md-thing-color` | `red`', '`--md-thing-item-size` | `4px`', '',
  fence('css', 'md-thing::part(menu) {\n  --md-thing-color: blue;\n}'),
  'To theme the menu, use the `::part(menu)` selector.', '',
  api([
    '### MdThing <code>&lt;md-thing&gt;</code>', '',
    '#### Properties', '', PROPS_HEAD,
    '| `target` | `target` | `"" \\| "_blank"` | `\'\'` | Where to go; an `extra` slot is shown. |',
    '| `count` |  | `number` | `0` | No attribute. |', '',
    '#### Methods', '', METHODS_HEAD,
    '| `attach` | `control` | `void` | Attaches. |',
    '| `detach` | _None_ | `void` | Detaches. |', '',
    '#### Events', '', EVENTS_HEAD,
    '| `close-menu` | `CustomEvent<{a: string}>` | Yes | No | Closes. |', '',
    '### MdThingOutlined <code>&lt;md-thing-outlined&gt;</code>', '',
    '#### Properties', '', PROPS_HEAD,
    '| `count` |  | `number` | `0` | No attribute. |',
    '| `target` | `target` | `"" \\| "_blank"` | `\'\'` | Where to go. |', '',
    '### MdThingItem <code>&lt;md-thing-item&gt;</code>', '',
    '#### Events', '', EVENTS_HEAD,
    '| `pick` | `Event` | No | Yes | Picks. |',
  ].join('\n')),
].join('\n');

const LIST = [
  '# List', '', fence('html', '<md-list-item>One</md-list-item>'),
  '## Theming', '', 'Token | Default value', '----- | -------------',
  '`--md-list-item-label-text-color` | `x`',
  ...UNREAD['md-list-item'].map(n => `\`${n}\` | \`x\``), '',
  api('### MdListItem <code>&lt;md-list-item&gt;</code>\n'),
].join('\n');

const BARE = ['# Bare', '', fence('html', '<md-bare></md-bare>'), '## Theming', '', 'Token | Default value',
  '----- | -------------', '`--md-bare-level` | `0`', '', api('')].join('\n');

const FIXTURE_INV = {
  tags: { tags: [
    { tag: 'md-bare', class: 'MdBare', page: 'bare' },
    { tag: 'md-field', class: 'MdField', page: null },
    { tag: 'md-icon', class: 'MdIcon', page: 'icon' },
    { tag: 'md-list-item', class: 'MdListItem', page: 'list' },
    { tag: 'md-thing', class: 'MdThing', page: 'thing' },
    { tag: 'md-thing-item', class: 'MdThingItem', page: 'thing' },
    { tag: 'md-thing-outlined', class: 'MdThingOutlined', page: 'thing' },
  ] },
  tokens: { components: {
    bare: { tag: 'md-bare', tokens: { '--md-bare-level': '0' } },
    'list-item': { tag: 'md-list-item', tokens: { '--md-list-item-label-text-color': 'x' } },
    thing: { tag: 'md-thing', tokens: { '--md-thing-color': 'red', '--md-ripple-hover-color': 'x' } },
    'thing-item': { tag: 'md-thing-item', tokens: { '--md-thing-item-size': '4px' } },
  } },
};
const ICON = ['# Icon', '', fence('html', '<md-icon>settings</md-icon>'), api('')].join('\n');
const FIXTURE = new Map([['bare', BARE], ['icon', ICON], ['list', LIST], ['thing', THING]]);
const edited = (page, edit) => new Map([...FIXTURE].map(([p, t]) => [p, p === page ? edit(t) : t]));
const problemsOf = pages => analyse(pages, FIXTURE_INV).problems;
const replaced = (text, from, to) => { assert.ok(text.includes(from), from); return text.replace(from, to); };

const EXPECTED = {
  'md-bare': { page: 'bare', class: 'MdBare', api: false, properties: [], methods: [], events: [], slots: [], cssParts: [],
    cssProperties: ['--md-bare-level'] },
  'md-icon': { page: 'icon', class: 'MdIcon', api: false, properties: [], methods: [], events: [], slots: [''], cssParts: [],
    cssProperties: [] },
  'md-list-item': { page: 'list', class: 'MdListItem', api: true, properties: [], methods: [], events: [], slots: [''],
    cssParts: [], cssProperties: ['--md-list-item-label-text-color'], documentedUnread: [...UNREAD['md-list-item']].sort() },
  'md-thing': {
    page: 'thing', class: 'MdThing', api: true,
    properties: [{ name: 'target', attribute: 'target', type: '"" | "_blank"', default: '\'\'' },
      { name: 'count', attribute: null, type: 'number', default: '0' }],
    methods: [{ name: 'attach', parameters: ['control'], returns: 'void' }, { name: 'detach', parameters: [], returns: 'void' }],
    events: [{ name: 'close-menu', type: 'CustomEvent<{a: string}>', bubbles: true, composed: false }],
    slots: ['', 'extra', 'icon', 'item'], cssParts: ['menu'], cssProperties: ['--md-thing-color'],
  },
  // A variant of md-thing (the same property names): it shares md-thing's markup slots, not its API-table slot `extra`.
  'md-thing-outlined': { page: 'thing', class: 'MdThingOutlined', api: true,
    properties: [{ name: 'count', attribute: null, type: 'number', default: '0' },
      { name: 'target', attribute: 'target', type: '"" | "_blank"', default: '\'\'' }],
    methods: [], events: [], slots: ['', 'icon', 'item'], cssParts: [], cssProperties: [] },
  'md-thing-item': { page: 'thing', class: 'MdThingItem', api: true, properties: [], methods: [],
    events: [{ name: 'pick', type: 'Event', bubbles: false, composed: true }], slots: ['', 'start'], cssParts: [],
    cssProperties: ['--md-thing-item-size'] },
};

test('fixture: the pages extract to exactly the expected contract', () => {
  assert.deepEqual(problemsOf(FIXTURE), []);
  assert.deepEqual(buildContract(FIXTURE, FIXTURE_INV), EXPECTED);
});

test('rule: API tables split on unescaped pipes, unescape \\|, drop code backticks and record no descriptions', () => {
  assert.deepEqual(cells('| `t` | `t` | `"" \\| "_blank"` | `\'\'` | Where |'), ['`t`', '`t`', '`"" | "_blank"`', '`\'\'`', 'Where']);
  assert.deepEqual(cells('a | b'), ['a', 'b']);
  const { tags, descriptions } = apiSection('thing', THING);
  assert.deepEqual(Object.keys(tags), ['md-thing', 'md-thing-outlined', 'md-thing-item']);
  assert.ok(Object.values(tags).every(t => t.properties.every(p => !Object.hasOwn(p, 'description'))));
  assert.equal(descriptions.length, 8);
  assert.deepEqual(descriptions[0], { tag: 'md-thing', line: descriptions[0].line, text: 'Where to go; an `extra` slot is shown.' });
});

test('negative: an API section with an unknown table or header, a stray heading, a repeated tag or a bad Yes/No fails', () => {
  const head = '### MdX <code>&lt;md-x&gt;</code>\n\n';
  assert.throws(() => apiSection('x', api(`${head}#### Events\n\n${EVENTS_HEAD}\n| \`a\` | \`Event\` | Maybe | No | d |`)), /expected Yes or No/);
  assert.throws(() => apiSection('x', api(`${head}#### Slots\n`)), /unknown API table Slots/);
  assert.throws(() => apiSection('x', api(`${head}#### Events\n\n| Event | Type | Description |\n`)), /unexpected Events header/);
  assert.throws(() => apiSection('x', api(`${head}${head}`)), /md-x documented twice/);
  assert.throws(() => apiSection('x', api(`${head}## Other\n`)), /unexpected heading in the API section/);
  assert.throws(() => apiSection('x', api(`${head}#### Events\n\n${EVENTS_HEAD}\n| \`a\` | Yes |`)), /2 cells, expected 5/);
  assert.throws(() => apiSection('x', '# no section\n'), /one API section expected/);
  assert.throws(() => apiSection('x', `${api('')}${api('')}`), /one API section expected/);
  const renamed = edited('thing', t => replaced(t, '&lt;md-thing-item&gt;', '&lt;md-thing-items&gt;'));
  assert.match(problemsOf(renamed).join('\n'), /thing: the API section documents md-thing md-thing-items md-thing-outlined, not the inventory's tags/);
  const reclassed = edited('thing', t => replaced(t, '### MdThingItem', '### MdOther'));
  assert.match(problemsOf(reclassed).join('\n'), /thing: md-thing-item is documented as MdOther, not MdThingItem/);
});

test('rule: slots are the direct children of the page\'s own tags in html fences; unnamed children are the default slot', () => {
  const own = new Set(['md-x']);
  const all = new Set(['md-x', 'md-y']);
  const slots = text => Object.fromEntries([...markupSlots('x', text, own, all).slots].map(([k, v]) => [k, [...v].sort()]));
  const html = body => fence('html', body);
  assert.deepEqual(slots(html('<md-x>Label<span slot="icon"></span></md-x>')), { 'md-x': ['', 'icon'] });
  assert.deepEqual(slots(html('<md-x>\n  <!-- c -->\n  <img slot="start">\n</md-x>')), { 'md-x': ['start'] });
  assert.deepEqual(slots(html('<md-x><md-y slot="a"><i slot="b"></i></md-y></md-x>')), { 'md-x': ['a'] });
  assert.deepEqual(slots(html('<md-x><style>i[slot] {}</style><script>"<i slot=\'s\'>"</script><br></md-x>')), { 'md-x': [''] });
  assert.deepEqual(slots(html('<md-x><input><span slot="after"></span></md-x>')), { 'md-x': ['', 'after'] });
  assert.deepEqual(slots(html('<md-x>   \n  </md-x>')), { 'md-x': [] });
  // Markup outside html fences is not read.
  assert.deepEqual(slots('<md-x><span slot="nope"></span></md-x>\n' + fence('ts', '<md-x><b slot="no"></b></md-x>')), {});
  assert.deepEqual(fencedBlocks(`${fence('html', 'a')}${fence('ts', 'b')}`, 'html'), [{ line: 2, text: 'a' }]);
  assert.throws(() => parseHtml('<a></b>'), /<\/b> closes nothing/);
  assert.throws(() => parseHtml('<a><!-- open'), /unclosed comment/);
  assert.deepEqual(parseHtml('<p>a<i>b</p>c').map(n => n.tag ?? n.text), ['p', 'c']);
});

test('rule: tags of one page with the same non-empty Properties names are variants and share their markup slots', () => {
  const tags = props => ({ properties: props.map(name => ({ name })) });
  assert.deepEqual(variantGroups({ 'md-b': tags(['x', 'y']), 'md-a': tags(['y', 'x']), 'md-c': tags(['x']), 'md-d': tags([]),
    'md-e': tags([]) }), [['md-a', 'md-b']]);
  // The real pages: the slot an example shows on one button or text field is documented for every variant.
  for (const tag of ['md-elevated-button', 'md-filled-button', 'md-filled-tonal-button', 'md-outlined-button', 'md-text-button']) {
    assert.deepEqual(committed.tags[tag].slots, ['', 'icon'], tag);
  }
  for (const tag of ['md-filled-text-field', 'md-outlined-text-field']) {
    assert.ok(['leading-icon', 'trailing-icon'].every(s => committed.tags[tag].slots.includes(s)), tag);
  }
  // Not variants: the chip set does not get its chips' icon slot.
  assert.ok(!committed.tags['md-chip-set'].slots.includes('icon'));
  // Negative: a different property name ends the variance, and with it the shared slots.
  const renamed = edited('thing', t => t.replace(/(### MdThingOutlined[\s\S]*?)\| `count` \|/, '$1| `total` |'));
  assert.deepEqual(buildContract(renamed, FIXTURE_INV)['md-thing-outlined'].slots, []);
  assert.deepEqual(buildContract(FIXTURE, FIXTURE_INV)['md-thing-item'].slots, ['', 'start']);
});

test('negative: a slotted element nested below an element that is not its own fails generation', () => {
  const { ambiguous } = markupSlots('x', fence('html', '<md-x><div><span slot="deep"></span></div></md-x>'), new Set(['md-x']), new Set(['md-x']));
  assert.deepEqual(ambiguous, ['x.md:2+:1: <span slot="deep"> is not a direct child of an md- element']);
  const nested = edited('thing', t => replaced(t, '<md-icon slot="icon">star</md-icon>', '<div><md-icon slot="icon">star</md-icon></div>'));
  assert.match(problemsOf(nested).join('\n'), /<md-icon slot="icon"> is not a direct child of an md- element/);
  assert.throws(() => buildContract(nested, FIXTURE_INV), /docs-contract: ambiguous or unexpected documentation/);
});

test('rule: prose slot names must be slots the markup documents, except in a tag\'s API table, which attributes them', () => {
  assert.deepEqual(proseSlots('Use `slot="icon"` or the `start` slot.\n' + fence('html', '`slot="x"`')).map(p => p.name), ['icon', 'start']);
  assert.deepEqual(proseSlots('', [{ tag: 'md-x', line: 3, text: 'with `slot="selected-icon"`' }]), [{ line: 3, name: 'selected-icon', tag: 'md-x' }]);
  const unknown = edited('thing', t => replaced(t, 'Use the `icon` slot', 'Use the `badge` slot'));
  assert.match(problemsOf(unknown).join('\n'), /thing.md:\d+: prose names slot "badge", which no markup on the page documents/);
  // The API-table mention documents the slot for its own tag only (md-thing, not md-thing-item).
  const contract = buildContract(FIXTURE, FIXTURE_INV);
  assert.ok(contract['md-thing'].slots.includes('extra'));
  assert.ok(!contract['md-thing-item'].slots.includes('extra'));
});

test('rule: parts are `md-tag::part(name)`; a bare ::part() must name one, and only the page\'s own tags have parts', () => {
  const { parts, loose } = pageParts('md-x::part(a) b\n`::part(a)` and ::part( c )\n');
  assert.deepEqual([...parts].map(([k, v]) => [k, [...v]]), [['md-x', ['a']]]);
  assert.deepEqual(loose, [{ line: 2, name: 'a' }, { line: 2, name: 'c' }]);
  const bare = edited('thing', t => replaced(t, 'use the `::part(menu)` selector', 'use the `::part(list)` selector'));
  assert.match(problemsOf(bare).join('\n'), /thing.md:\d+: ::part\(list\) names no part the page attributes to a tag/);
  const foreign = edited('thing', t => replaced(t, 'md-thing::part(menu) {', 'md-thing::part(menu), md-bare::part(x) {'));
  assert.match(problemsOf(foreign).join('\n'), /thing: documents a part of md-bare, which is not on this page/);
});

test('rule: CSS properties are the `--md-*` rows of ## Theming, each recorded for the page\'s tags that read it', () => {
  const t = pageTokens(`## Usage\n| \`--md-a\` | x |\n## Theming\n### Tokens\nT | v\n\`--md-b\` | x\n${fence('css', '`--md-c` | x')}## API\n\`--md-d\` | x\n`);
  assert.deepEqual(t.tokens.map(x => x.name), ['--md-b']);
  assert.deepEqual(t.stray.map(x => x.name), ['--md-a', '--md-d']);
});

test('negative: a listed token no tag of the page reads, or a token row outside ## Theming, fails generation', () => {
  const add = (from, row) => edited('thing', t => replaced(t, from, `${from}\n${row}`));
  assert.match(problemsOf(add('`--md-thing-item-size` | `4px`', '`--md-thing-gap` | `1px`')).join('\n'),
    /thing.md:\d+: --md-thing-gap is not in inventory\/tokens.json for a tag of this page/);
  // A token another page's tag reads is not this page's.
  assert.match(problemsOf(add('`--md-thing-item-size` | `4px`', '`--md-bare-level` | `0`')).join('\n'),
    /--md-bare-level is not in inventory\/tokens.json for a tag of this page/);
  assert.match(problemsOf(add('## Usage\n', '\nT | v\n--- | ---\n`--md-thing-color` | x\n')).join('\n'),
    /thing.md:\d+: --md-thing-color is listed outside the Theming section/);
});

test('rule and negatives: UNREAD is exact, recorded as documentedUnread data, never as CSS properties', () => {
  assert.ok(!EXPECTED['md-list-item'].cssProperties.some(n => UNREAD['md-list-item'].includes(n)));
  const dropped = edited('list', t => replaced(t, '`--md-list-item-leading-image-shape` | `x`\n', ''));
  assert.match(problemsOf(dropped).join('\n'), /list: --md-list-item-leading-image-shape is in UNREAD but the page does not list it/);
  const another = edited('list', t => replaced(t, '`--md-list-item-trailing-icon-size`', '`--md-list-item-trailing-icon-size-x`'));
  assert.match(problemsOf(another).join('\n'), /--md-list-item-trailing-icon-size-x is not in inventory\/tokens.json/);
  const nowRead = structuredClone(FIXTURE_INV);
  nowRead.tokens.components['list-item'].tokens['--md-list-item-container-shape'] = '0';
  assert.match(analyse(FIXTURE, nowRead).problems.join('\n'), /--md-list-item-container-shape is in UNREAD but a tag of this page reads it/);
});

test('negative: the pages must be exactly the inventory\'s docs pages', () => {
  const missing = new Map(FIXTURE);
  missing.delete('bare');
  assert.throws(() => analyse(missing, FIXTURE_INV), /the pages are not the inventory's 4 docs pages/);
  assert.throws(() => analyse(new Map([...FIXTURE, ['extra', '# x\n']]), FIXTURE_INV), /not the inventory's 4 docs pages/);
});

// A ustar archive in memory, laid out like GitHub's commit archives (pax global header naming the commit, one top
// directory, long paths split into the prefix field).
function block(name, size, type) {
  const h = Buffer.alloc(512);
  let prefix = '';
  if (name.length > 100) { const i = name.lastIndexOf('/', name.length - 2); prefix = name.slice(0, i); name = name.slice(i + 1); }
  h.write(name, 0, 'utf8');
  h.write('0000644\0', 100); h.write('0000000\0', 108); h.write('0000000\0', 116);
  h.write(`${size.toString(8).padStart(11, '0')}\0`, 124); h.write('00000000000\0', 136);
  h.write('        ', 148); h.write(type, 156); h.write('ustar\0', 257); h.write('00', 263); h.write(prefix, 345, 'utf8');
  let sum = 0;
  for (const b of h) sum += b;
  h.write(`${sum.toString(8).padStart(6, '0')}\0 `, 148);
  return h;
}
const pad = b => Buffer.concat([b, Buffer.alloc((512 - (b.length % 512)) % 512)]);
function paxRecord(key, value) {
  const body = ` ${key}=${value}\n`;
  let n = body.length + 1;
  while (`${n}${body}`.length !== n) n = `${n}${body}`.length;
  return `${n}${body}`;
}
function archive(files, { comment = COMMIT } = {}) {
  const top = `material-web-${COMMIT}`;
  const g = Buffer.from(paxRecord('comment', comment));
  const parts = [block('pax_global_header', g.length, 'g'), pad(g), block(`${top}/`, 0, '5')];
  for (const [name, text] of Object.entries(files)) {
    const data = Buffer.from(text);
    parts.push(block(`${top}/${name}`, data.length, '0'), pad(data));
  }
  parts.push(Buffer.alloc(1024));
  return gzipSync(Buffer.concat(parts));
}

test('source: the archive reader takes exactly the pinned pages of the pinned commit and fails closed on any change', () => {
  const hashes = Object.fromEntries([...FIXTURE].map(([p, t]) => [p, sha256(Buffer.from(t))]));
  const files = (edit = {}) => Object.fromEntries([...FIXTURE].map(([p, t]) => [`docs/components/${p}.md`, edit[p] ?? t]));
  const extra = { ...files(), 'docs/components/images/x.md': 'x', 'README.md': '# x\n', 'docs/intro.md': 'x' };
  assert.deepEqual([...pagesFromArchive(archive(extra), hashes)], [...FIXTURE].sort(([a], [b]) => (a < b ? -1 : 1)));
  assert.throws(() => pagesFromArchive(archive(files(), { comment: 'f'.repeat(40) }), hashes), /does not name the pinned commit/);
  assert.throws(() => pagesFromArchive(archive(files({ bare: `${BARE} ` })), hashes), /docs\/components\/bare.md does not match its pinned SHA-256/);
  const missing = files();
  delete missing['docs/components/icon.md'];
  assert.throws(() => pagesFromArchive(archive(missing), hashes), /the source pages are not the pinned 4/);
  assert.throws(() => pagesFromArchive(archive({ ...files(), 'docs/components/carousel.md': '# x\n' }), hashes), /not the pinned 4/);
  const bytes = new Map([...FIXTURE].map(([p, t]) => [p, Buffer.from(t)]));
  bytes.set('icon', Buffer.from(`${ICON}\n`));
  assert.throws(() => checkPages(bytes, hashes), /icon.md does not match its pinned SHA-256/);
  // The real pins: one per docs page, each a SHA-256.
  assert.ok(Object.values(PAGE_HASHES).every(h => /^sha256:[0-9a-f]{64}$/.test(h)));
});
