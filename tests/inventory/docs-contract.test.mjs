// inventory/docs-contract.json is exactly what scripts/inventory/material-web-docs.mjs derives from @material/web 2.5.0's
// docs pages at the pinned commit, byte for byte (the pages are read through the pinned archive, each checked against its
// pinned SHA-256). Every extraction rule the script states has a test here, on the real pages and on small edited pages;
// negative controls prove that a changed page, a page from another commit, an unknown or unread token, an unattributable
// slot or part, and an edited committed file all fail.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import {
  FILE, PAGE_HASHES, UNREAD, analyse, apiSection, buildContract, cells, checkPages, fencedBlocks, generate, inventories,
  loadPages, markupSlots, pageParts, pageTokens, pagesFromArchive, parseHtml, proseSlots, sha256,
} from '../../scripts/inventory/material-web-docs.mjs';
import { COMMIT } from '../../scripts/vendor/material-web.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const SCRIPT = 'scripts/inventory/material-web-docs.mjs';
const committedText = readFileSync(path.join(root, FILE), 'utf8');
const committed = JSON.parse(committedText);
const pages = await loadPages(root);
const inv = inventories(root);
const withPage = (page, edit) => new Map([...pages].map(([p, t]) => [p, p === page ? edit(t) : t]));
const problemsOf = edited => analyse(edited, inv).problems;

test('the committed contract equals a fresh generation from the pinned pages, byte for byte', () => {
  assert.equal(generate(pages, root), committedText);
  const r = spawnSync(process.execPath, [SCRIPT, 'check'], { cwd: root, encoding: 'utf8', timeout: 300_000 });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /docs-contract: inventory\/docs-contract.json matches/);
});

test('the source is the 20 docs pages at the pinned commit, each pinned by SHA-256', () => {
  assert.equal(committed.commit, COMMIT);
  assert.equal(Object.keys(PAGE_HASHES).length, 20);
  for (const [page, text] of pages) assert.equal(sha256(Buffer.from(text)), PAGE_HASHES[page], page);
  const docsPages = [...new Set(inv.tags.tags.map(t => t.page).filter(Boolean))].sort();
  assert.deepEqual(Object.keys(PAGE_HASHES).sort(), docsPages);
  assert.deepEqual(Object.keys(committed.pages).sort(), docsPages);
  // 41 tags: the 43 less the two field tags, which have no page of their own.
  assert.equal(committed.count, 41);
  assert.deepEqual(Object.keys(committed.tags).sort(), inv.tags.tags.filter(t => t.page).map(t => t.tag).sort());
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
const docsFiles = (edit = {}) => Object.fromEntries([...pages].map(([p, t]) => [`docs/components/${p}.md`, edit[p] ?? t]));

test('the archive reader takes exactly the pinned pages of the pinned commit and fails closed on any change', () => {
  const extra = { ...docsFiles(), 'docs/components/images/x.md': 'x', 'README.md': '# x\n', 'docs/intro.md': 'x' };
  assert.deepEqual([...pagesFromArchive(archive(extra))], [...pages].sort(([a], [b]) => (a < b ? -1 : 1)));
  assert.throws(() => pagesFromArchive(archive(docsFiles(), { comment: 'f'.repeat(40) })), /does not name the pinned commit/);
  assert.throws(() => pagesFromArchive(archive(docsFiles({ divider: `${pages.get('divider')} ` }))),
    /docs\/components\/divider.md does not match its pinned SHA-256/);
  const missing = docsFiles();
  delete missing['docs/components/ripple.md'];
  assert.throws(() => pagesFromArchive(archive(missing)), /the source pages are not the pinned 20/);
  assert.throws(() => pagesFromArchive(archive({ ...docsFiles(), 'docs/components/carousel.md': '# x\n' })), /not the pinned 20/);
  const bytes = new Map([...pages].map(([p, t]) => [p, Buffer.from(t)]));
  bytes.set('icon', Buffer.from(`${pages.get('icon')}\n`));
  assert.throws(() => checkPages(bytes), /icon.md does not match its pinned SHA-256/);
});

test('negative: an edited committed file, or a page that would change the contract, is stale', () => {
  const edited = JSON.parse(committedText);
  edited.tags['md-dialog'].events.pop();
  assert.notEqual(generate(pages, root), `${JSON.stringify(edited, null, 2)}\n`);
  // A page whose bytes change cannot reach generation (its hash is pinned); the extraction itself does change.
  const more = withPage('divider', t => t.replace('`--md-divider-thickness` | `1px`', '`--md-divider-thickness` | `1px`\n`--md-divider-color-x` | `x`'));
  assert.notDeepEqual(analyse(more, inv).problems, []);
});

test('rule: API tables split on unescaped pipes, unescape \\|, drop code backticks, and record no descriptions', () => {
  assert.deepEqual(cells('| `target` | `target` | `"" \\| "_blank"` | `\'\'` | Where |'), ['`target`', '`target`', '`"" | "_blank"`', '`\'\'`', 'Where']);
  const button = committed.tags['md-filled-button'];
  assert.deepEqual(button.properties.find(p => p.name === 'target'),
    { name: 'target', attribute: 'target', type: '"" | "_blank" | "_parent" | "_self" | "_top"', default: '\'\'' });
  assert.ok(button.properties.every(p => !Object.hasOwn(p, 'description')));
  assert.deepEqual(committed.tags['md-dialog'].events.map(e => e.name), ['open', 'opened', 'close', 'closed', 'cancel']);
  assert.deepEqual(committed.tags['md-menu-item'].events, [{ name: 'close-menu',
    type: 'CustomEvent<{initiator: SelectOption, reason: Reason, itemPath: SelectOption[]}>', bubbles: true, composed: true }]);
  // As documented, quirks included: the switch's table says neither event bubbles; the radio's swaps composed.
  assert.deepEqual(committed.tags['md-switch'].events.map(e => [e.name, e.bubbles, e.composed]), [['input', false, false], ['change', false, false]]);
  assert.deepEqual(committed.tags['md-radio'].events.map(e => [e.name, e.bubbles, e.composed]), [['input', true, false], ['change', true, true]]);
  assert.deepEqual(committed.tags['md-ripple'].methods, [{ name: 'attach', parameters: ['control'], returns: 'void' },
    { name: 'detach', parameters: [], returns: 'void' }]);
  // Pages whose API section is empty (elevation, icon) document no table.
  for (const tag of ['md-elevation', 'md-icon']) assert.equal(committed.tags[tag].api, false, tag);
  assert.equal(Object.values(committed.tags).filter(t => t.api).length, 39);
});

test('negative: an API section with an unknown table, another header, a stray tag or a bad Yes/No fails', () => {
  const page = t => `x\n<!-- auto-generated API docs start -->\n\n## API\n\n${t}\n<!-- auto-generated API docs end -->\n`;
  const ev = '#### Events\n\n| Event | Type | [Bubbles](https://developer.mozilla.org/en-US/docs/Web/API/Event/bubbles) | '
    + '[Composed](https://developer.mozilla.org/en-US/docs/Web/API/Event/composed) | Description |\n| --- | --- | --- | --- | --- |\n';
  const head = '### MdX <code>&lt;md-x&gt;</code>\n\n';
  assert.deepEqual(apiSection('x', page(`${head}${ev}| \`a\` | \`Event\` | Yes | No | d |`)).tags['md-x'].events,
    [{ name: 'a', type: 'Event', bubbles: true, composed: false }]);
  assert.throws(() => apiSection('x', page(`${head}${ev}| \`a\` | \`Event\` | Maybe | No | d |`)), /expected Yes or No/);
  assert.throws(() => apiSection('x', page(`${head}#### Slots\n`)), /unknown API table Slots/);
  assert.throws(() => apiSection('x', page(`${head}#### Events\n\n| Event | Type | Description |\n`)), /unexpected Events header/);
  assert.throws(() => apiSection('x', page(`${head}${head}`)), /md-x documented twice/);
  assert.throws(() => apiSection('x', 'no section'), /one API section expected/);
  assert.match(problemsOf(withPage('divider', t => t.replace('### MdDivider <code>&lt;md-divider&gt;</code>',
    '### MdDivider <code>&lt;md-divider-x&gt;</code>'))).join('\n'), /divider: the API section documents md-divider-x/);
});

test('rule: slots come from the direct children of the page\'s own tags in html fences; text is the default slot', () => {
  const own = new Set(['md-x']);
  const all = new Set(['md-x', 'md-y']);
  const html = body => `\`\`\`html\n${body}\n\`\`\`\n`;
  const slots = text => Object.fromEntries([...markupSlots('x', text, own, all).slots].map(([k, v]) => [k, [...v].sort()]));
  assert.deepEqual(slots(html('<md-x>Label<span slot="icon"></span></md-x>')), { 'md-x': ['', 'icon'] });
  assert.deepEqual(slots(html('<md-x>\n  <!-- c -->\n  <img slot="start">\n</md-x>')), { 'md-x': ['start'] });
  assert.deepEqual(slots(html('<md-x><div><span slot="deep"></span></div></md-x>'))['md-x'], ['']);
  // Grandchildren documenting another page's tag (md-y) are md-y's, not this page's.
  assert.deepEqual(slots(html('<md-x><md-y slot="a"><i slot="b"></i></md-y></md-x>')), { 'md-x': ['a'] });
  // Markup outside html fences (the catalog's figures, other fence languages) is not read.
  assert.deepEqual(slots('<md-x><span slot="nope"></span></md-x>\n```css\nmd-x { }\n```\n'), {});
  // Script and style contents are not markup (their elements are default-slot children); void elements have no children.
  assert.deepEqual(slots(html('<md-x><style>i[slot] {}</style><script>"<i slot=\'s\'>"</script><br></md-x>')), { 'md-x': [''] });
  assert.deepEqual(slots(html('<md-x><input><span slot="after"></span></md-x>')), { 'md-x': ['', 'after'] });
  const { ambiguous } = markupSlots('x', html('<md-x><div><span slot="deep"></span></div></md-x>'), own, all);
  assert.equal(ambiguous.length, 1);
  assert.match(ambiguous[0], /<span slot="deep"> is not a direct child of an md- element/);
  assert.throws(() => parseHtml('<a></b>'), /<\/b> closes nothing/);
  assert.equal(fencedBlocks('```html\na\n```\n```ts\nb\n```\n', 'html').length, 1);
});

test('rule: prose slot mentions must name slots the page\'s markup documents; API descriptions attribute to their tag', () => {
  assert.deepEqual(proseSlots('Use `slot="icon"` or the `start` slot.\n```html\n`slot="x"`\n```\n').map(p => p.name), ['icon', 'start']);
  assert.deepEqual(proseSlots('', [{ tag: 'md-x', line: 3, text: 'when it has a `slot="selected-icon"`' }]),
    [{ line: 3, name: 'selected-icon', tag: 'md-x' }]);
  assert.match(problemsOf(withPage('list', t => t.replace('## Usage', '## Usage\n\nUse the `overline` slot.\n'))).join('\n'),
    /prose names slot "overline", which no markup on the page documents/);
  // The filter chip's selected-icon slot is documented only in its Properties table.
  assert.deepEqual(committed.tags['md-filter-chip'].slots, ['icon', 'selected-icon']);
  assert.deepEqual(committed.tags['md-sub-menu'].slots, ['item', 'menu']);
  assert.deepEqual(committed.tags['md-icon'].slots, ['']);
});

test('negative: an unattributable slot in a page\'s markup fails generation', () => {
  const nested = withPage('dialog', t => t.replace('<div slot="headline">', '<div><div slot="headline">').replace(/(<div slot="headline">[^<]*<\/div>)/, '$1</div>'));
  assert.match(problemsOf(nested).join('\n'), /is not a direct child of an md- element/);
});

test('rule: parts are `md-tag::part(name)`; a bare ::part() must name a part the page attributes to a tag', () => {
  const { parts, loose } = pageParts('md-x::part(a) b\n`::part(a)` and ::part( c )\n');
  assert.deepEqual([...parts].map(([k, v]) => [k, [...v]]), [['md-x', ['a']]]);
  assert.deepEqual(loose, [{ line: 2, name: 'a' }, { line: 2, name: 'c' }]);
  assert.deepEqual(committed.tags['md-filled-select'].cssParts, ['menu']);
  assert.deepEqual(committed.tags['md-menu-item'].cssParts, ['focus-ring']);
  assert.deepEqual(Object.entries(committed.tags).filter(([, t]) => t.cssParts.length).map(([k]) => k).sort(),
    ['md-filled-select', 'md-menu-item', 'md-outlined-select']);
  assert.match(problemsOf(withPage('select', t => t.replace('`::part(menu)` selector', '`::part(list)` selector'))).join('\n'),
    /::part\(list\) names no part the page attributes to a tag/);
  assert.match(problemsOf(withPage('ripple', t => t.replace('.container {', 'md-divider::part(x), .container {'))).join('\n'),
    /ripple: documents a part of md-divider, which is not on this page/);
});

test('rule: CSS properties are the `--md-*` rows of the Theming section, each read by a tag of the page', () => {
  const t = pageTokens('## Usage\n| `--md-a` | x |\n## Theming\n### Tokens\nToken | v\n`--md-b` | x\n```css\n`--md-c` | x\n```\n## API\n');
  assert.deepEqual(t.tokens.map(x => x.name), ['--md-b']);
  assert.deepEqual(t.stray.map(x => x.name), ['--md-a']);
  assert.deepEqual(committed.tags['md-divider'].cssProperties, ['--md-divider-color', '--md-divider-thickness']);
  assert.deepEqual(committed.tags['md-ripple'].cssProperties, ['--md-ripple-hover-color', '--md-ripple-pressed-color']);
  const tokensByTag = new Map(Object.values(inv.tokens.components).map(c => [c.tag, c.tokens]));
  for (const [tag, entry] of Object.entries(committed.tags)) {
    for (const name of entry.cssProperties) assert.ok(Object.hasOwn(tokensByTag.get(tag), name), `${tag} ${name}`);
  }
  // Plain scan: every backticked `--md-*` first cell of a page's table rows is a property of a tag of its page or unread.
  for (const [page, text] of pages) {
    const rows = [...text.matchAll(/^`(--md-[a-z0-9-]+)`\s*\|/gm)].map(m => m[1]);
    const tags = Object.values(committed.tags).filter(e => e.page === page);
    const got = new Set(tags.flatMap(e => [...e.cssProperties, ...(e.documentedUnread ?? [])]));
    assert.deepEqual([...new Set(rows)].sort(), [...got].sort(), page);
  }
});

test('negative: a listed token that is not read by a tag of its page, or listed outside Theming, fails generation', () => {
  const unknown = withPage('divider', t => t.replace('`--md-divider-thickness` | `1px`', '`--md-divider-thickness` | `1px`\n`--md-divider-gap` | `1px`'));
  assert.match(problemsOf(unknown).join('\n'), /--md-divider-gap is not in inventory\/tokens.json for a tag of this page/);
  const other = withPage('divider', t => t.replace('`--md-divider-thickness` | `1px`', '`--md-divider-thickness` | `1px`\n`--md-ripple-hover-color` | `x`'));
  assert.match(problemsOf(other).join('\n'), /--md-ripple-hover-color is not in inventory\/tokens.json for a tag of this page/);
  const stray = withPage('divider', t => t.replace('## Usage', '## Usage\n\nToken | v\n--- | ---\n`--md-divider-color` | x\n'));
  assert.match(problemsOf(stray).join('\n'), /--md-divider-color is listed outside the Theming section/);
  assert.throws(() => buildContract(unknown, inv), /docs-contract: ambiguous or unexpected documentation/);
});

test('rule: the list page\'s 11 unread names are data on md-list-item, never CSS properties; any other unread name fails', () => {
  assert.deepEqual(committed.tags['md-list-item'].documentedUnread, [...UNREAD['md-list-item']].sort());
  assert.equal(UNREAD['md-list-item'].length, 11);
  assert.match(committed.documentedUnread, /read by no @material\/web 2.5.0 stylesheet/);
  assert.deepEqual(Object.entries(committed.tags).filter(([, e]) => e.documentedUnread).map(([k]) => k), ['md-list-item']);
  const readNames = new Set(Object.values(inv.tokens.components).flatMap(c => Object.keys(c.tokens)));
  for (const name of UNREAD['md-list-item']) {
    assert.ok(!readNames.has(name), name);
    assert.ok(!committed.tags['md-list-item'].cssProperties.includes(name), name);
  }
  const dropped = withPage('list', t => t.replace(/^`--md-list-item-leading-image-shape`.*\n/m, ''));
  assert.match(problemsOf(dropped).join('\n'), /--md-list-item-leading-image-shape is in UNREAD but the page does not list it/);
  const another = withPage('list', t => t.replace('`--md-list-item-trailing-icon-size`', '`--md-list-item-trailing-icon-size-x`'));
  assert.match(problemsOf(another).join('\n'), /--md-list-item-trailing-icon-size-x is not in inventory\/tokens.json/);
});

test('every page extracts without a problem and the contract holds every tag of every page', () => {
  assert.deepEqual(analyse(pages, inv).problems, []);
  for (const t of inv.tags.tags.filter(x => x.page)) {
    const e = committed.tags[t.tag];
    assert.equal(e.class, t.class);
    assert.equal(e.page, t.page);
  }
});
