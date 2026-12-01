// Generates inventory/docs-contract.json: what @material/web 2.5.0's docs pages (docs/components/<page>.md at the pinned
// v2.5.0 commit) document for each of their tags. Spec D7: Substance's custom elements manifest documents every event,
// slot, CSS part and token-backed CSS property these pages list, and tests/api/docs-contract.test.mjs gates it.
//
//   node scripts/inventory/material-web-docs.mjs --check   (default) the committed file equals a fresh generation, byte for byte
//   node scripts/inventory/material-web-docs.mjs --write   regenerate the committed file
//
// Both need the network on a cold cache, so neither is part of `pnpm test` or verify: the Node tests check the committed
// file offline (its shape, the pinned page hashes and commit, cross-checks with the other inventories and Material's
// manifest) and test the extraction rules on synthetic fixture pages. Run `--check` by hand whenever this script, the
// pinned pages or the inventories change; reviewers run it too.
//
// Source. The 20 pages are read from the upstream repository's source archive at one pinned commit, addressed by its full
// SHA (scripts/vendor/material-web.mjs's archive URL and tar reader; the archive must name that commit in its pax global
// header). The pages are not vendored into this repository. A downloaded archive's 20 pages are kept in ignored scratch
// (.airig/docs/<commit>/) and every read, cached or fresh, is checked against the SHA-256 of each page pinned in
// PAGE_HASHES below, so a changed page fails closed instead of changing the contract.
//
// Extraction rules (each has a test on synthetic fixture pages in tests/inventory/docs-contract.test.mjs):
//   API: the page's auto-generated section (between `<!-- auto-generated API docs start -->` and `... end -->`) has one
//     `### Md<Class> <code>&lt;md-<tag>&gt;</code>` heading per tag, each with optional `#### Properties`, `#### Methods`
//     and `#### Events` tables whose header rows are exactly the generator's. Cells are split on unescaped `|`, `\|` is
//     unescaped and the surrounding backticks of a code cell are removed. Descriptions are not recorded.
//   Slots (markup): in every fenced code block whose info string is `html`, the markup is tokenised (comments, <script> and
//     <style> contents skipped; void elements and self-closing tags have no children). For each element whose tag is one
//     of the page's own tags, each direct child documents a slot: an element child with a `slot` attribute documents that
//     slot by name, and an element child without one, or a text child that is not only whitespace, documents the default
//     slot (recorded as ""). Markup outside `html` fences (the catalog's figures) is not read. An element with a `slot`
//     attribute whose parent is not one of the 43 tags is not attributed to anything; if one of its ancestors is one of
//     the 43 tags, it is listed as ambiguous and generation fails.
//   Slots (variants): tags of one page whose API sections have Properties tables listing the same, non-empty set of
//     property names are variants of one component (the five buttons, the two text fields). A slot the page's markup
//     documents for one variant is documented for all of them: the examples show a slot on whichever variant they use.
//     Only markup slots are shared this way, not ones named in a tag's own API table (below).
//   Slots (prose): outside code fences, and in the API tables' description cells, `` `slot="<name>"` `` and
//     `` `<name>` slot `` mention a slot by name. Prose never attributes a slot to a tag; each mentioned name must be a slot
//     the page's markup documents for one of its tags, otherwise generation fails (an ambiguous page).
//   CSS parts: `<md-tag>::part(<name>)` anywhere in the page documents part <name> of that tag (one of the page's own tags).
//     A `::part(<name>)` not directly preceded by a tag name must name a part the page documents for one of its tags in
//     that form, otherwise generation fails. A `part="..."` attribute in example markup documents nothing.
//   CSS properties: in the page's `## Theming` section (up to the next level-2 heading), outside code fences, a table row
//     whose first cell is a backticked `--md-*` name lists that token. It is recorded for every tag of the page whose entry in
//     inventory/tokens.json reads it. A listed name no tag of the page reads fails generation, except the names in UNREAD:
//     the list page documents them, but no 2.5.0 stylesheet reads them (they are only in the package's SCSS token files,
//     so they are not in inventory/tokens.json); they are recorded as `documentedUnread` and are not CSS properties. A
//     `--md-*` table row outside the page's `## Theming` section fails generation.
//
// The output is derived data from @material/web 2.5.0's documentation (Apache-2.0, Copyright Google LLC). Deterministic:
// sorted keys (code-point order); slot, part and CSS property arrays sorted; table rows (properties, methods, events) in
// page order; two-space JSON with a trailing newline.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { COMMIT, REPOSITORY, TAG, archiveUrl, readTar } from '../vendor/material-web.mjs';

export const FILE = 'inventory/docs-contract.json';
export const LICENSE = 'Apache-2.0';
export const SOURCE = `${REPOSITORY} ${TAG} docs/components`;
export const SCRATCH = '.airig/docs';
const MAX_ARCHIVE = 64 * 1024 * 1024;
const MAX_TAR = 256 * 1024 * 1024;

// The 20 pages at the pinned commit, by SHA-256 of their bytes.
export const PAGE_HASHES = Object.freeze({
  button: 'sha256:af7c8197f4c02aebffadca8e0e77c83699fb2cbe82011abbfa474f18286c45bf',
  checkbox: 'sha256:bbe2bc3eb3ec21a3228c0d6e7855da87a37957a3fd3a536eef55342019c688b4',
  chip: 'sha256:96c9a6ba5878b4093f5c9a4914bcfc58f6f2c93810a06d524d527730f6022fa9',
  dialog: 'sha256:ffd5b213078a177b41a69a24fb1b6779fa3289567c80349b70d50cac24b5d11a',
  divider: 'sha256:2f76dfacdd98fd2e24b4a970b204b02097125d6668e0b2cfce6f4d850b90f3bc',
  elevation: 'sha256:8712b4a6f65e44b7d9e5429460f6fdbad999a1000d0f196474a283d78d595c84',
  fab: 'sha256:531875282d9568c3e4b0bfc10c669d4b50608784fb6bfca798ec5e501ca25ac1',
  'focus-ring': 'sha256:a117d47c06dc1fcf20ea22a6816956d1773ed67853cab553a3328aae1f172717',
  'icon-button': 'sha256:1b25a5610575fb4a8331bbc062dd6d3d81439f5e04de0173e5f133510131f654',
  icon: 'sha256:61ab58570bc21cc61fc398ffdc47042751fc3761549fe1c37bdb275a93c92d79',
  list: 'sha256:683fc9179a338ecc6d8d9c65c66afa66873e26550929b272df2ee9491f8788cb',
  menu: 'sha256:03c4930637debf93f305de84badf1c9a8739884117f35025ae3a3dd0a7562caf',
  progress: 'sha256:119cc80162c1d7a6a96222f292fbcc9edccb7418036666ad0fb768232379c9b5',
  radio: 'sha256:766e421abd714f62b718ce588b0f61e7e1c38437fcab5f15b41948e098e64812',
  ripple: 'sha256:7cd50300f3d58b3944577c0b644352e51c90179bb6961439822150f38b9d6ef0',
  select: 'sha256:ac47fb22a5b17ae433430b76908fa87bd5b1a56beace1e905a41864a24a862f5',
  slider: 'sha256:0c5aa2b9aa18294fb4d86162aae206ac8feb149bc1ed269a59340b02e68745f2',
  switch: 'sha256:098ec191a5aecdb917422beeb9ee1011d76497ff7876e2abdc4c1ee15ec8324d',
  tabs: 'sha256:c6d25d8046d246d16cbae515dd6aab727cc0ba9d331dd3380e5dbb417ebfe777',
  'text-field': 'sha256:27f9d46062257c5812c89845390ed7b1243ce03b789cf12983542d333938336f',
});

// Listed by docs/components/list.md for list items, read by no 2.5.0 stylesheet (see the rule above): tag -> names.
export const UNREAD = Object.freeze({
  'md-list-item': Object.freeze([
    '--md-list-item-container-shape', '--md-list-item-leading-avatar-color', '--md-list-item-leading-avatar-label-color',
    '--md-list-item-leading-avatar-label-font', '--md-list-item-leading-avatar-shape', '--md-list-item-leading-avatar-size',
    '--md-list-item-leading-icon-size', '--md-list-item-leading-image-height', '--md-list-item-leading-image-shape',
    '--md-list-item-leading-image-width', '--md-list-item-trailing-icon-size',
  ]),
});

export const UNREAD_REASON = 'A tag\'s documentedUnread names are listed by Material\'s docs page but read by no @material/web '
  + '2.5.0 stylesheet (they are only in the package\'s SCSS token files). They are data, not CSS properties: Substance '
  + 'does not document properties that do nothing.';

const root = fileURLToPath(new URL('../../', import.meta.url));
const fail = message => { throw new Error(`docs-contract: ${message}`); };
const byCodePoint = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const sortedUnique = list => [...new Set(list)].sort(byCodePoint);
export const sha256 = bytes => `sha256:${createHash('sha256').update(bytes).digest('hex')}`;

// ---------------------------------------------------------------------------------------------------------------------
// Source.

/** The 20 docs pages from a gzipped commit archive: Map(page -> text). Checks the pax commit and the pinned hashes. */
export function pagesFromArchive(gz, hashes = PAGE_HASHES, commit = COMMIT) {
  const { global, entries } = readTar(gunzipSync(gz, { maxOutputLength: MAX_TAR }));
  if (global.comment !== commit) fail('the archive does not name the pinned commit');
  const top = `${REPOSITORY.split('/')[1]}-${commit}/docs/components/`;
  const pages = new Map();
  for (const [name, entry] of entries) {
    const m = name.startsWith(top) ? /^([a-z-]+)\.md$/.exec(name.slice(top.length)) : null;
    if (m && entry.type === '0') pages.set(m[1], Buffer.from(entry.data));
  }
  return checkPages(pages, hashes);
}

/** Checks page bytes against the pinned hashes (exactly the pinned pages, each matching): Map(page -> text). */
export function checkPages(pages, hashes = PAGE_HASHES) {
  const want = Object.keys(hashes).sort(byCodePoint);
  const got = [...pages.keys()].sort(byCodePoint);
  if (JSON.stringify(want) !== JSON.stringify(got)) fail(`the source pages are not the pinned ${want.length}: ${got.join(' ')}`);
  const out = new Map();
  for (const page of want) {
    if (sha256(pages.get(page)) !== hashes[page]) fail(`docs/components/${page}.md does not match its pinned SHA-256`);
    out.set(page, pages.get(page).toString('utf8'));
  }
  return out;
}

async function download(url) {
  let lastError;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(180_000) });
      if (res.status !== 200) throw new Error(`HTTP ${res.status}`);
      const chunks = [];
      let total = 0;
      for await (const chunk of res.body) {
        total += chunk.length;
        if (total > MAX_ARCHIVE) fail('the archive is too large');
        chunks.push(chunk);
      }
      return Buffer.concat(chunks);
    } catch (error) {
      if (error.message.startsWith('docs-contract:')) throw error;
      lastError = error;
    }
  }
  fail(`could not download the pinned archive (${lastError?.message ?? 'unknown error'})`);
}

/** The pinned pages: from the scratch cache when every cached page matches its hash, else from the commit archive. */
export async function loadPages(repoRoot = root) {
  const dir = path.join(repoRoot, SCRATCH, COMMIT);
  const cached = new Map();
  for (const page of Object.keys(PAGE_HASHES)) {
    const file = path.join(dir, `${page}.md`);
    if (existsSync(file)) cached.set(page, readFileSync(file));
  }
  try {
    if (cached.size === Object.keys(PAGE_HASHES).length) return checkPages(cached);
  } catch { /* a stale or altered cache is replaced below */ }
  const pages = pagesFromArchive(await download(archiveUrl(COMMIT)));
  const tmp = `${dir}.tmp-${process.pid}`;
  rmSync(tmp, { recursive: true, force: true });
  mkdirSync(tmp, { recursive: true, mode: 0o700 });
  for (const [page, text] of pages) writeFileSync(path.join(tmp, `${page}.md`), text);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(path.dirname(dir), { recursive: true, mode: 0o700 });
  renameSync(tmp, dir);
  return pages;
}

// ---------------------------------------------------------------------------------------------------------------------
// Markdown structure.

/** The page's lines, each with {text, line (1-based), fence: null | info string of the enclosing fenced block}. */
export function lines(text) {
  const out = [];
  let fence = null;
  text.split('\n').forEach((t, i) => {
    const m = /^\s*```\s*([A-Za-z0-9_-]*)\s*$/.exec(t);
    if (m) { fence = fence === null ? m[1] : null; out.push({ text: t, line: i + 1, fence: 'marker' }); return; }
    out.push({ text: t, line: i + 1, fence });
  });
  if (fence !== null) fail('an unclosed code fence');
  return out;
}

/** The fenced code blocks with the given info string: [{line (first content line), text}]. */
export function fencedBlocks(text, info) {
  const blocks = [];
  let current = null;
  for (const l of lines(text)) {
    if (l.fence === 'marker') {
      if (current) { blocks.push(current); current = null; } else {
        current = { info: /^\s*```\s*([A-Za-z0-9_-]*)/.exec(l.text)[1], line: l.line + 1, rows: [] };
      }
      continue;
    }
    if (current) current.rows.push(l.text);
  }
  return blocks.filter(b => b.info === info).map(b => ({ line: b.line, text: b.rows.join('\n') }));
}

/** Splits a Markdown table row into cells on unescaped `|`; `\|` becomes `|`. */
export function cells(row) {
  let t = row.trim();
  if (t.startsWith('|')) t = t.slice(1);
  if (t.endsWith('|') && !t.endsWith('\\|')) t = t.slice(0, -1);
  const out = [];
  let cur = '';
  for (let i = 0; i < t.length; i++) {
    if (t[i] === '\\' && t[i + 1] === '|') { cur += '|'; i++; continue; }
    if (t[i] === '|') { out.push(cur.trim()); cur = ''; continue; }
    cur += t[i];
  }
  out.push(cur.trim());
  return out;
}
const code = cell => (/^`[^`]*`$/.test(cell) ? cell.slice(1, -1) : cell);

const API_START = '<!-- auto-generated API docs start -->';
const API_END = '<!-- auto-generated API docs end -->';
const HEADERS = {
  Properties: ['Property', 'Attribute', 'Type', 'Default', 'Description'],
  Methods: ['Method', 'Parameters', 'Returns', 'Description'],
  Events: ['Event', 'Type', '[Bubbles](https://developer.mozilla.org/en-US/docs/Web/API/Event/bubbles)',
    '[Composed](https://developer.mozilla.org/en-US/docs/Web/API/Event/composed)', 'Description'],
};
const yesNo = (v, where) => (v === 'Yes' ? true : v === 'No' ? false : fail(`${where}: expected Yes or No, got ${v}`));

/** The auto-generated API section: tag -> {class, properties, methods, events}, and the description cells. */
export function apiSection(page, text) {
  const start = text.indexOf(API_START);
  const end = text.indexOf(API_END);
  if (start === -1 || end === -1 || end < start || text.indexOf(API_START, start + 1) !== -1) fail(`${page}: one API section expected`);
  const tags = {};
  const descriptions = [];
  let tag = null;
  let table = null;
  let header = null;
  const body = text.slice(start, end).split('\n');
  const first = text.slice(0, start).split('\n').length;
  body.forEach((row, i) => {
    const where = `${page}.md:${first + i}`;
    const h3 = /^### (Md[A-Za-z]+) <code>&lt;(md-[a-z-]+)&gt;<\/code>$/.exec(row);
    if (h3) {
      tag = h3[2];
      if (tags[tag]) fail(`${where}: ${tag} documented twice`);
      tags[tag] = { class: h3[1], properties: [], methods: [], events: [] };
      table = null;
      return;
    }
    if (/^###? /.test(row) && !/^## API$/.test(row)) fail(`${where}: unexpected heading in the API section: ${row}`);
    const h4 = /^#### (.+)$/.exec(row);
    if (h4) {
      if (!tag) fail(`${where}: a table heading before any tag`);
      if (!HEADERS[h4[1]]) fail(`${where}: unknown API table ${h4[1]}`);
      table = h4[1];
      header = null;
      return;
    }
    if (!row.startsWith('|')) return;
    if (!table) fail(`${where}: a table row outside a table`);
    const c = cells(row);
    if (!header) {
      if (JSON.stringify(c) !== JSON.stringify(HEADERS[table])) fail(`${where}: unexpected ${table} header`);
      header = c;
      return;
    }
    if (c.every(x => x === '---')) return;
    if (c.length !== header.length) fail(`${where}: ${c.length} cells, expected ${header.length}`);
    descriptions.push({ tag, line: first + i, text: c.at(-1) });
    if (table === 'Properties') {
      tags[tag].properties.push({ name: code(c[0]), attribute: c[1] ? code(c[1]) : null, type: code(c[2]), default: code(c[3]) });
    } else if (table === 'Methods') {
      tags[tag].methods.push({ name: code(c[0]), parameters: c[1] === '_None_' ? [] : c[1].split(',').map(p => code(p.trim())), returns: code(c[2]) });
    } else {
      tags[tag].events.push({ name: code(c[0]), type: code(c[1]), bubbles: yesNo(c[2], where), composed: yesNo(c[3], where) });
    }
  });
  return { tags, descriptions };
}

// ---------------------------------------------------------------------------------------------------------------------
// Markup.

const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
const RAW = new Set(['script', 'style']);
const ATTR = /([^\s"'>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;

/**
 * A small HTML tree builder for documentation markup: [{tag, attrs, children, line}] roots, where a child is an element
 * or {text}. Comments and the contents of <script> and <style> are dropped. An end tag closes the nearest open element
 * of that name (and any left open inside it, as HTML's optional end tags do); an end tag with no open element of that
 * name fails.
 */
export function parseHtml(source, where = 'markup') {
  const rootNode = { tag: '#root', attrs: {}, children: [] };
  const stack = [rootNode];
  let i = 0;
  const lineAt = at => source.slice(0, at).split('\n').length;
  while (i < source.length) {
    if (source.startsWith('<!--', i)) {
      const end = source.indexOf('-->', i + 4);
      if (end === -1) fail(`${where}: unclosed comment`);
      i = end + 3;
      continue;
    }
    const close = /^<\/([a-zA-Z][\w-]*)\s*>/.exec(source.slice(i));
    if (close) {
      const name = close[1].toLowerCase();
      const at = stack.findLastIndex(e => e.tag === name);
      if (at < 1) fail(`${where}:${lineAt(i)}: </${name}> closes nothing`);
      stack.length = at;
      i += close[0].length;
      continue;
    }
    const open = /^<([a-zA-Z][\w-]*)((?:\s+[^\s"'>/=]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+))?)*)\s*(\/?)>/.exec(source.slice(i));
    if (open) {
      const tag = open[1].toLowerCase();
      const attrs = {};
      for (const m of open[2].matchAll(ATTR)) attrs[m[1].toLowerCase()] = m[2] ?? m[3] ?? m[4] ?? '';
      const el = { tag, attrs, children: [], line: lineAt(i) };
      stack.at(-1).children.push(el);
      i += open[0].length;
      if (RAW.has(tag)) {
        const end = source.toLowerCase().indexOf(`</${tag}`, i);
        if (end === -1) fail(`${where}: unclosed <${tag}>`);
        i = source.indexOf('>', end) + 1;
        continue;
      }
      if (!VOID.has(tag) && !open[3]) stack.push(el);
      continue;
    }
    if (source[i] === '<' && /[a-zA-Z/!]/.test(source[i + 1] ?? '')) fail(`${where}:${lineAt(i)}: unparsed markup`);
    const next = source.indexOf('<', i + 1);
    const text = source.slice(i, next === -1 ? source.length : next);
    stack.at(-1).children.push({ text });
    i += text.length;
  }
  return rootNode.children;
}

/**
 * The slots a page's html blocks document for its own tags: {slots: Map(tag -> Set(name)), ambiguous: [text]}.
 * `own`: the page's tags; `all`: the 43 tags.
 */
export function markupSlots(page, text, own, all) {
  const slots = new Map();
  const ambiguous = [];
  const visit = (node, parent, ancestors, where) => {
    if (!node.tag) return;
    if (Object.hasOwn(node.attrs, 'slot') && !all.has(parent?.tag) && ancestors.some(a => all.has(a))) {
      ambiguous.push(`${where}:${node.line}: <${node.tag} slot="${node.attrs.slot}"> is not a direct child of an md- element`);
    }
    if (own.has(node.tag)) {
      if (!slots.has(node.tag)) slots.set(node.tag, new Set());
      for (const child of node.children) {
        if (child.tag) slots.get(node.tag).add(child.attrs.slot ?? '');
        else if (child.text.trim()) slots.get(node.tag).add('');
      }
    }
    for (const child of node.children) visit(child, node, [...ancestors, node.tag], where);
  };
  for (const block of fencedBlocks(text, 'html')) {
    const where = `${page}.md:${block.line}+`;
    for (const node of parseHtml(block.text, where)) visit(node, null, [], where);
  }
  return { slots, ambiguous };
}

/**
 * Variants: groups (two or more tags) of a page's API tags whose Properties tables list the same, non-empty set of
 * property names. `apiTags`: apiSection(...).tags.
 */
export function variantGroups(apiTags) {
  const byNames = new Map();
  for (const [tag, entry] of Object.entries(apiTags)) {
    if (!entry.properties.length) continue;
    const key = JSON.stringify(sortedUnique(entry.properties.map(p => p.name)));
    if (!byNames.has(key)) byNames.set(key, []);
    byNames.get(key).push(tag);
  }
  return [...byNames.values()].filter(group => group.length > 1).map(group => group.sort(byCodePoint));
}

/**
 * Slot names prose mentions: [{line, name, tag}], outside fences and in the API tables' description cells. A mention in a
 * description cell carries the tag whose table it is in; any other has tag null.
 */
export function proseSlots(text, descriptions = []) {
  const found = [];
  const scan = (t, line, tag) => {
    for (const m of t.matchAll(/`slot="([^"`]*)"`/g)) found.push({ line, name: m[1], tag });
    for (const m of t.matchAll(/`([a-z][a-z0-9-]*)` slot\b/g)) found.push({ line, name: m[1], tag });
  };
  for (const l of lines(text)) if (l.fence === null && !l.text.startsWith('|')) scan(l.text, l.line, null);
  for (const d of descriptions) scan(d.text, d.line, d.tag);
  return found;
}

/** The CSS parts a page documents: {parts: Map(tag -> Set(name)), loose: [{line, name}]}. */
export function pageParts(text) {
  const parts = new Map();
  const loose = [];
  text.split('\n').forEach((t, i) => {
    for (const m of t.matchAll(/(md-[a-z0-9-]+)?::part\(\s*([A-Za-z0-9_-]+)\s*\)/g)) {
      if (m[1]) {
        if (!parts.has(m[1])) parts.set(m[1], new Set());
        parts.get(m[1]).add(m[2]);
      } else loose.push({ line: i + 1, name: m[2] });
    }
  });
  return { parts, loose };
}

/** The tokens a page lists: [{line, name}], and `--md-*` table rows outside the Theming section ({line, name}). */
export function pageTokens(text) {
  const tokens = [];
  const stray = [];
  let theming = false;
  for (const l of lines(text)) {
    if (l.fence !== null) continue;
    const h2 = /^##\s+(.*?)\s*$/.exec(l.text);
    if (h2) { theming = h2[1] === 'Theming'; continue; }
    const row = /^\|?\s*`(--md-[A-Za-z0-9-]+)`\s*\|/.exec(l.text);
    if (!row) continue;
    (theming ? tokens : stray).push({ line: l.line, name: row[1] });
  }
  return { tokens, stray };
}

// ---------------------------------------------------------------------------------------------------------------------
// The contract.

/**
 * The contract and the problems found building it, from the pages (Map(page -> text)) and the committed tag and token
 * inventories: { contract, problems }. Generation fails on any problem (`buildContract`).
 */
export function analyse(pages, { tags, tokens }) {
  const all = new Set(tags.tags.map(t => t.tag));
  const tokensByTag = new Map(Object.values(tokens.components).map(c => [c.tag, new Set(Object.keys(c.tokens))]));
  const out = {};
  const problems = [];
  const pageNames = sortedUnique(tags.tags.map(t => t.page).filter(Boolean));
  if (JSON.stringify(pageNames) !== JSON.stringify([...pages.keys()].sort(byCodePoint))) {
    fail(`the pages are not the inventory's ${pageNames.length} docs pages`);
  }
  for (const page of pageNames) {
    const text = pages.get(page);
    const ownTags = tags.tags.filter(t => t.page === page);
    const own = new Set(ownTags.map(t => t.tag));
    const api = apiSection(page, text);
    const apiTags = Object.keys(api.tags).sort(byCodePoint);
    if (apiTags.length && JSON.stringify(apiTags) !== JSON.stringify([...own].sort(byCodePoint))) {
      problems.push(`${page}: the API section documents ${apiTags.join(' ')}, not the inventory's tags`);
    }
    const { slots, ambiguous } = markupSlots(page, text, own, all);
    problems.push(...ambiguous);
    for (const group of variantGroups(api.tags)) {
      const shared = new Set(group.flatMap(tag => [...(slots.get(tag) ?? [])]));
      for (const tag of group) slots.set(tag, new Set(shared));
    }
    const slotNames = new Set([...slots.values()].flatMap(s => [...s]));
    for (const p of proseSlots(text, api.descriptions)) {
      if (p.tag && own.has(p.tag)) { if (!slots.has(p.tag)) slots.set(p.tag, new Set()); slots.get(p.tag).add(p.name); continue; }
      if (!slotNames.has(p.name)) problems.push(`${page}.md:${p.line}: prose names slot "${p.name}", which no markup on the page documents`);
    }
    const { parts, loose } = pageParts(text);
    for (const tag of parts.keys()) if (!own.has(tag)) problems.push(`${page}: documents a part of ${tag}, which is not on this page`);
    const partNames = new Set([...parts.values()].flatMap(s => [...s]));
    for (const p of loose) {
      if (!partNames.has(p.name)) problems.push(`${page}.md:${p.line}: ::part(${p.name}) names no part the page attributes to a tag`);
    }
    const { tokens: listed, stray } = pageTokens(text);
    for (const s of stray) problems.push(`${page}.md:${s.line}: ${s.name} is listed outside the Theming section`);
    const cssProperties = new Map(ownTags.map(t => [t.tag, new Set()]));
    const unread = new Map(ownTags.map(t => [t.tag, new Set()]));
    for (const t of listed) {
      const readers = ownTags.filter(x => tokensByTag.get(x.tag)?.has(t.name));
      const known = ownTags.filter(x => (UNREAD[x.tag] ?? []).includes(t.name));
      if (readers.length && known.length) problems.push(`${page}.md:${t.line}: ${t.name} is in UNREAD but a tag of this page reads it`);
      else if (!readers.length && !known.length) problems.push(`${page}.md:${t.line}: ${t.name} is not in inventory/tokens.json for a tag of this page`);
      for (const r of readers) cssProperties.get(r.tag).add(t.name);
      for (const k of known) unread.get(k.tag).add(t.name);
    }
    for (const t of ownTags) {
      for (const name of UNREAD[t.tag] ?? []) {
        if (!unread.get(t.tag).has(name)) problems.push(`${page}: ${name} is in UNREAD but the page does not list it`);
      }
    }
    for (const t of ownTags) {
      const a = api.tags[t.tag] ?? { class: null, properties: [], methods: [], events: [] };
      // An empty API section (elevation, icon) documents no table for any tag of its page.
      if (a.class && a.class !== t.class) problems.push(`${page}: ${t.tag} is documented as ${a.class}, not ${t.class}`);
      out[t.tag] = {
        page,
        class: t.class,
        api: Object.hasOwn(api.tags, t.tag),
        properties: a.properties,
        methods: a.methods,
        events: a.events,
        slots: sortedUnique([...(slots.get(t.tag) ?? [])]),
        cssParts: sortedUnique([...(parts.get(t.tag) ?? [])]),
        cssProperties: sortedUnique([...cssProperties.get(t.tag)]),
      };
      if (unread.get(t.tag).size) out[t.tag].documentedUnread = sortedUnique([...unread.get(t.tag)]);
    }
  }
  return { contract: out, problems };
}

/** The contract; fails on any ambiguous or unexpected documentation. */
export function buildContract(pages, inventories) {
  const { contract, problems } = analyse(pages, inventories);
  if (problems.length) fail(`ambiguous or unexpected documentation:\n  ${problems.join('\n  ')}`);
  return contract;
}

// ---------------------------------------------------------------------------------------------------------------------
// The committed file.

/** The committed inventories this contract is checked against. */
export const inventories = (repoRoot = root) => ({
  tags: JSON.parse(readFileSync(path.join(repoRoot, 'inventory/tags.json'), 'utf8')),
  tokens: JSON.parse(readFileSync(path.join(repoRoot, 'inventory/tokens.json'), 'utf8')),
});

/** Canonical JSON: object keys sorted by code point (arrays keep their order), two-space indent, trailing newline. */
export function serialize(value) {
  const sort = v => (Array.isArray(v) ? v.map(sort)
    : v && typeof v === 'object'
      ? Object.fromEntries(Object.keys(v).sort(byCodePoint).map(k => [k, sort(v[k])]))
      : v);
  return `${JSON.stringify(sort(value), null, 2)}\n`;
}

/** The committed file's expected text for the pages (Map(page -> text)). */
export function generate(pages, repoRoot = root) {
  const tags = buildContract(pages, inventories(repoRoot));
  return serialize({
    source: SOURCE,
    commit: COMMIT,
    license: LICENSE,
    pages: Object.fromEntries(Object.entries(PAGE_HASHES).map(([page, hash]) => [page, { path: `docs/components/${page}.md`, commit: COMMIT, sha256: hash }])),
    count: Object.keys(tags).length,
    documentedUnread: UNREAD_REASON,
    tags,
  });
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const mode = process.argv[2] ?? '--check';
    if (process.argv.length > 3 || !['--check', '--write'].includes(mode)) fail('usage: material-web-docs.mjs [--check|--write]');
    const text = generate(await loadPages());
    if (mode === '--write') {
      writeFileSync(path.join(root, FILE), text);
      process.stdout.write(`docs-contract: wrote ${FILE} from ${SOURCE}\n`);
    } else {
      let committed = null;
      try { committed = readFileSync(path.join(root, FILE), 'utf8'); } catch { /* missing counts as stale */ }
      if (committed !== text) {
        process.stderr.write(`docs-contract: stale ${FILE}; run node scripts/inventory/material-web-docs.mjs --write\n`);
        process.exitCode = 1;
      } else process.stdout.write(`docs-contract: ${FILE} matches ${SOURCE}\n`);
    }
  } catch (error) {
    process.stderr.write(`${error.message.startsWith('docs-contract:') ? error.message : 'docs-contract: failure'}\n`);
    process.exitCode = 2;
  }
}
