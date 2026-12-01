// The inventories under inventory/ are exactly what scripts/inventory/material-web.mjs derives from the installed
// @material/web 2.5.0 package, byte for byte, and hold the counts the spec states (43 tags, 65 import-surface modules,
// 1,658 distinct --md-* tokens). Each extraction is also checked against an independent source: the tags against a
// plain scan of the package and its custom elements manifest, the runtime exports against the modules' own namespaces
// (Node imports them), the declared exports against the TypeScript checker, and the token names against a plain scan
// of the compiled stylesheets. Negative controls, run in temporary copies, prove that a changed count, an edited entry,
// a changed package and an unrecognised source form all fail.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  FILES, LICENSE, PAGES, SOURCE, VERSION, buildInventories, exportNames, generate, listFiles, normaliseFallback,
  packageDir, serialize, stale, stylesheetText, varReads,
} from '../../scripts/inventory/material-web.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const SCRIPT = 'scripts/inventory/material-web.mjs';
const read = rel => JSON.parse(readFileSync(path.join(root, rel), 'utf8'));
const committed = { tags: read(FILES.tags), importSurface: read(FILES.importSurface), tokens: read(FILES.tokens) };
const pkg = packageDir(root);
const dirs = [];
after(() => dirs.forEach(d => rmSync(d, { recursive: true, force: true })));
const scratch = () => {
  const d = mkdtempSync(path.join(tmpdir(), 'substance-inventory-'));
  dirs.push(d);
  return d;
};

// Spec section 3: the docs pages and their tags.
const SPEC_PAGES = {
  button: ['md-elevated-button', 'md-filled-button', 'md-filled-tonal-button', 'md-outlined-button', 'md-text-button'],
  checkbox: ['md-checkbox'],
  chip: ['md-chip-set', 'md-assist-chip', 'md-filter-chip', 'md-input-chip', 'md-suggestion-chip'],
  dialog: ['md-dialog'], divider: ['md-divider'], elevation: ['md-elevation'], fab: ['md-fab', 'md-branded-fab'],
  'focus-ring': ['md-focus-ring'], icon: ['md-icon'],
  'icon-button': ['md-icon-button', 'md-filled-icon-button', 'md-filled-tonal-icon-button', 'md-outlined-icon-button'],
  list: ['md-list', 'md-list-item'], menu: ['md-menu', 'md-menu-item', 'md-sub-menu'],
  progress: ['md-circular-progress', 'md-linear-progress'], radio: ['md-radio'], ripple: ['md-ripple'],
  select: ['md-filled-select', 'md-outlined-select', 'md-select-option'], slider: ['md-slider'], switch: ['md-switch'],
  tabs: ['md-tabs', 'md-primary-tab', 'md-secondary-tab'], 'text-field': ['md-filled-text-field', 'md-outlined-text-field'],
};
const FIELD_TAGS = ['md-filled-field', 'md-outlined-field'];

/** The count rules, applied to inventory content (never to its own count fields alone). */
function countProblems({ tags, importSurface, tokens }) {
  const problems = [];
  const groups = [...Object.values(tokens.components), ...Object.values(tokens.styleModules)];
  const names = new Set(groups.flatMap(g => Object.keys(g.tokens)));
  const modules = Object.keys(importSurface.modules);
  if (tags.tags.length !== 43 || tags.count !== 43) problems.push('tags');
  if (modules.length !== 65 || importSurface.count !== 65) problems.push('import-surface');
  if (modules.filter(m => !m.startsWith('testing/')).length !== 63) problems.push('public-modules');
  if (names.size !== 1658 || tokens.distinctNames !== 1658) problems.push('tokens');
  return problems;
}

/** A scratch repository root holding the given inventory texts and a link to the installed package. */
function scratchRoot(texts, packagePath = pkg) {
  const dir = scratch();
  mkdirSync(path.join(dir, 'node_modules', '@material'), { recursive: true });
  symlinkSync(packagePath, path.join(dir, 'node_modules', '@material', 'web'), 'dir');
  mkdirSync(path.join(dir, 'inventory'));
  for (const [rel, text] of texts) writeFileSync(path.join(dir, rel), text);
  return dir;
}

test('the installed package is @material/web 2.5.0, and a different version fails closed', () => {
  assert.equal(VERSION, '2.5.0');
  assert.equal(SOURCE, '@material/web 2.5.0');
  assert.equal(JSON.parse(readFileSync(path.join(pkg, 'package.json'), 'utf8')).version, '2.5.0');
  const fake = scratch();
  writeFileSync(path.join(fake, 'package.json'), JSON.stringify({ name: '@material/web', version: '2.4.1' }));
  const other = scratchRoot([], fake);
  assert.throws(() => packageDir(other), /inventory: package-version/);
  assert.throws(() => buildInventories(other), /inventory: package-version/);
  assert.throws(() => packageDir(scratch()), /inventory: package-missing/);
});

test('regenerating from the installed package reproduces the committed inventories byte for byte', () => {
  for (const [rel, text] of generate(root)) assert.equal(readFileSync(path.join(root, rel), 'utf8'), text, rel);
  assert.deepEqual(stale(root), []);
  const r = spawnSync(process.execPath, [path.join(root, SCRIPT), 'check'], { cwd: root, encoding: 'utf8' });
  assert.equal(r.stderr, '');
  assert.equal(r.status, 0);
  assert.equal(r.stdout, 'inventory: 3 files match @material/web 2.5.0\n');
});

test('the output is canonical: sorted keys, trailing newline, licence header, no paths or timestamps', () => {
  for (const [key, rel] of Object.entries(FILES)) {
    const text = readFileSync(path.join(root, rel), 'utf8');
    assert.equal(text, serialize(JSON.parse(text)), rel);
    assert.ok(text.endsWith('}\n') && !text.endsWith('\n\n'), rel);
    assert.equal(committed[key].source, '@material/web 2.5.0');
    assert.equal(committed[key].license, LICENSE);
    assert.equal(LICENSE, 'Apache-2.0');
    assert.doesNotMatch(text, /node_modules|\.pnpm|\d{4}-\d{2}-\d{2}T/, rel);
  }
  assert.deepEqual(committed.tags.tags.map(t => t.tag), committed.tags.tags.map(t => t.tag).sort());
  for (const m of Object.values(committed.importSurface.modules)) assert.deepEqual(m.exports, [...m.exports].sort());
});

test('the counts are exactly 43 tags, 65 import-surface modules (63 public + 2 testing) and 1,658 token names', () => {
  assert.deepEqual(countProblems(committed), []);
  assert.deepEqual(Object.keys(committed.importSurface.modules).filter(m => m.startsWith('testing/')),
    ['testing/harness.js', 'testing/transform-pseudo-classes.js']);
});

test('tags: the spec section 3 table, each with its Md* class, defining module and docs page', () => {
  const { tags } = committed.tags;
  const byPage = {};
  for (const t of tags) {
    assert.deepEqual(Object.keys(t), ['class', 'module', 'page', 'tag']);
    assert.match(t.class, /^Md[A-Z]\w+$/);
    assert.equal(t.page, PAGES[t.module.split('/')[0]]);
    if (t.page !== null) (byPage[t.page] ??= []).push(t.tag);
  }
  for (const page of Object.keys(SPEC_PAGES)) byPage[page]?.sort();
  assert.deepEqual(byPage, Object.fromEntries(Object.entries(SPEC_PAGES).map(([p, t]) => [p, [...t].sort()])));
  assert.equal(Object.keys(SPEC_PAGES).length, 20);
  assert.deepEqual(tags.filter(t => t.page === null).map(t => t.tag), FIELD_TAGS);
  // Independent sources: a plain text scan of every non-labs module and the package's custom elements manifest.
  const scanned = [];
  for (const rel of listFiles(pkg)) {
    if (!rel.endsWith('.js') || rel.startsWith('labs/')) continue;
    const src = readFileSync(path.join(pkg, rel), 'utf8');
    for (const m of src.matchAll(/customElement\('([^']+)'\)|customElements\.define\(\s*'([^']+)'/g)) scanned.push([m[1] ?? m[2], rel]);
  }
  assert.deepEqual(scanned.sort(), tags.map(t => [t.tag, t.module]).sort());
  const manifest = JSON.parse(readFileSync(path.join(pkg, 'custom-elements.json'), 'utf8'));
  const declared = manifest.modules.filter(m => !m.path.startsWith('labs/'))
    .flatMap(m => (m.declarations ?? []).filter(d => d.tagName).map(d => [d.tagName, d.name, m.path]));
  assert.deepEqual(declared.sort(), tags.map(t => [t.tag, t.class, t.module]).sort());
});

test('import surface: every published public module and its runtime exports, matching the module namespace', async () => {
  const expected = listFiles(pkg).filter(rel => {
    const parts = rel.split('/');
    return rel.endsWith('.js') && ((!['labs', 'testing', 'tokens', 'sass', 'migrations'].includes(parts[0])
      && !parts.includes('internal')) || (parts[0] === 'testing' && parts.length === 2));
  });
  const modules = committed.importSurface.modules;
  assert.deepEqual(Object.keys(modules), expected);
  for (const p of ['all.js', 'common.js', 'button/harness.js', 'typography/md-typescale-styles.js',
    'typography/md-typescale-styles.cssresult.js', 'focus/md-focus-ring.js']) assert.ok(modules[p], p);
  for (const [rel, entry] of Object.entries(modules)) {
    const namespace = await import(`@material/web/${rel}`);
    assert.deepEqual(entry.exports, Object.keys(namespace).sort(), rel);
    assert.ok(entry.exports.length > 0 || rel === 'all.js', rel);
    if (entry.declarationsDiffer) assert.notDeepEqual(entry.declarationExports, entry.exports, rel);
    else assert.deepEqual(Object.keys(entry), ['exports'], rel);
  }
  assert.ok(modules['all.js'].exports.includes('MdFilledButton'));
  assert.deepEqual(modules['typography/md-typescale-styles.js'].exports, ['styles']);
});

test('import surface: the declared (.d.ts) exports match the TypeScript checker', () => {
  const ts = createRequire(import.meta.url)('typescript');
  const modules = committed.importSurface.modules;
  const files = Object.keys(modules).map(rel => path.join(pkg, rel.replace(/\.js$/, '.d.ts')));
  const program = ts.createProgram(files, { noEmit: true, skipLibCheck: true, module: ts.ModuleKind.NodeNext,
    moduleResolution: ts.ModuleResolutionKind.NodeNext, target: ts.ScriptTarget.ES2022 });
  const checker = program.getTypeChecker();
  let differing = 0;
  for (const [rel, entry] of Object.entries(modules)) {
    const sf = program.getSourceFile(path.join(pkg, rel.replace(/\.js$/, '.d.ts')));
    assert.ok(sf, rel);
    const symbol = checker.getSymbolAtLocation(sf);
    const names = symbol ? checker.getExportsOfModule(symbol).map(s => s.name).sort() : [];
    assert.deepEqual(entry.declarationExports ?? entry.exports, names, rel);
    if (entry.declarationsDiffer) differing++;
  }
  assert.ok(differing > 0, 'some modules export types beyond their runtime names');
});

test('tokens: per component, every public --md-* read with its fallback, matching a plain scan of the styles', () => {
  const { components, styleModules } = committed.tokens;
  assert.deepEqual(Object.keys(components), committed.tags.tags.map(t => t.tag.slice(3)));
  for (const [key, c] of Object.entries(components)) {
    assert.equal(c.tag, `md-${key}`);
    assert.equal(c.module, committed.tags.tags.find(t => t.tag === c.tag).module);
  }
  assert.ok(components.divider);
  assert.deepEqual(Object.keys(styleModules), ['typography/md-typescale-styles.js']);
  const all = new Set();
  const multi = [];
  for (const [owner, group] of Object.entries({ ...components, ...styleModules })) {
    assert.ok(group.stylesheets.length > 0, owner);
    const plain = new Set(group.stylesheets.flatMap(s => [...readFileSync(path.join(pkg, s.replace(/\.cssresult\.js$/, '.css')),
      'utf8').matchAll(/\bvar\(\s*(--md-[A-Za-z0-9_-]+)/g)].map(m => m[1])));
    assert.deepEqual(Object.keys(group.tokens), [...plain].sort(), owner);
    for (const [name, fallback] of Object.entries(group.tokens)) {
      assert.ok(name.startsWith('--md-'), name);
      const values = Array.isArray(fallback) ? fallback : [fallback];
      assert.ok(values.every(v => v === null || (typeof v === 'string' && v === v.trim())), name);
      if (Array.isArray(fallback)) {
        assert.ok(fallback.length > 1 && new Set(fallback).size === fallback.length, name);
        multi.push(`${owner} ${name}`);
      }
      all.add(name);
    }
  }
  assert.equal(all.size, 1658);
  // Every --md-* name the non-labs compiled styles read at all is in the inventory, and no private --_* property is.
  const scanned = new Set(listFiles(pkg).filter(r => r.endsWith('.css') && !/^(labs|tokens|sass)\//.test(r))
    .flatMap(r => [...readFileSync(path.join(pkg, r), 'utf8').matchAll(/\bvar\(\s*(--md-[A-Za-z0-9_-]+)/g)].map(m => m[1])));
  assert.deepEqual([...all].sort(), [...scanned].sort());
  assert.ok(![...all].some(n => n.startsWith('--_')));
  assert.equal(components['filled-button'].tokens['--md-filled-button-container-color'],
    'var(--md-sys-color-primary, #6750a4)');
  assert.deepEqual(components['filled-button'].stylesheets, ['button/internal/shared-styles.cssresult.js',
    'button/internal/shared-elevation-styles.cssresult.js', 'button/internal/filled-styles.cssresult.js']);
  assert.match(committed.tokens.fallbackRule, /whitespace/);
  // Upstream quirk: a few shape tokens are read with a different fallback per corner, so they record every fallback.
  assert.deepEqual(multi, ['filled-field --md-filled-field-container-shape',
    'filled-select --md-filled-select-text-field-container-shape',
    'filled-text-field --md-filled-text-field-container-shape', 'input-chip --md-input-chip-container-shape',
    'input-chip --md-input-chip-container-shape-end-end', 'input-chip --md-input-chip-container-shape-end-start',
    'input-chip --md-input-chip-container-shape-start-end', 'input-chip --md-input-chip-container-shape-start-start']);
  assert.deepEqual(components['filled-field'].tokens['--md-filled-field-container-shape'],
    ['var(--md-sys-shape-corner-extra-small, 4px)', 'var(--md-sys-shape-corner-none, 0px)']);
});

test('fallback parsing: nesting, quoted strings, whitespace normalisation and a missing fallback', () => {
  assert.deepEqual(varReads(':host{a:var(--md-x,  var(--md-y , calc(1px + 2px) ) );b:var( --_z );c:var(--md-f, "a  ) b")}'), [
    ['--md-x', 'var(--md-y , calc(1px + 2px) )'], ['--md-y', 'calc(1px + 2px)'], ['--_z', null], ['--md-f', '"a  ) b"'],
  ]);
  assert.equal(normaliseFallback('  a \n\t b  \'x  y\' '), 'a b \'x  y\'');
  assert.throws(() => varReads('a:var(--md-x, 1px'), /inventory: unterminated-var/);
  assert.throws(() => varReads('a:var(md-x)'), /inventory: unparsed-var/);
});

test('negative control: a changed count fails the count rules and the byte-for-byte check', () => {
  const tags = structuredClone(committed.tags);
  tags.tags.pop();
  tags.count = 42;
  assert.deepEqual(countProblems({ ...committed, tags }), ['tags']);
  const surface = structuredClone(committed.importSurface);
  delete surface.modules['testing/harness.js'];
  assert.deepEqual(countProblems({ ...committed, importSurface: surface }), ['import-surface']);
  const tokens = structuredClone(committed.tokens);
  delete tokens.components['filled-button'].tokens['--md-filled-button-container-height'];
  assert.deepEqual(countProblems({ ...committed, tokens }), ['tokens']);
  const texts = generate(root).map(([rel, text]) => [rel, rel === FILES.tags ? serialize(tags) : text]);
  assert.deepEqual(stale(scratchRoot(texts)), [FILES.tags]);
});

test('negative control: an edited entry, a missing file and a changed package all fail the check', () => {
  const texts = generate(root);
  const edit = (rel, from, to) => texts.map(([r, t]) => {
    if (r !== rel) return [r, t];
    assert.ok(t.includes(from), from);
    return [r, t.replace(from, to)];
  });
  const fallback = '"--md-filled-button-container-height": "40px"';
  assert.deepEqual(stale(scratchRoot(edit(FILES.tokens, fallback, '"--md-filled-button-container-height": "41px"'))), [FILES.tokens]);
  assert.deepEqual(stale(scratchRoot(edit(FILES.tags, '"MdFilledButton"', '"MdFilledButon"'))), [FILES.tags]);
  assert.deepEqual(stale(scratchRoot(edit(FILES.importSurface, '"MdFilledButton"', '"MdFilledButtons"'))), [FILES.importSurface]);
  assert.deepEqual(stale(scratchRoot(texts.filter(([r]) => r !== FILES.tokens))), [FILES.tokens]);
  const cli = spawnSync(process.execPath, [path.join(root, SCRIPT), 'check', 'extra'], { cwd: root, encoding: 'utf8' });
  assert.equal(cli.status, 2);

  // A copy of the package with one fallback changed regenerates a different token inventory.
  const copy = path.join(scratch(), 'web');
  cpSync(pkg, copy, { recursive: true });
  for (const ext of ['.css', '.cssresult.js']) {
    const f = path.join(copy, `button/internal/filled-styles${ext}`);
    const text = readFileSync(f, 'utf8');
    assert.ok(text.includes('--md-filled-button-container-height, 40px)'));
    writeFileSync(f, text.replace('--md-filled-button-container-height, 40px)', '--md-filled-button-container-height, 41px)'));
  }
  assert.deepEqual(stale(scratchRoot(texts, copy)), [FILES.tokens]);
});

test('negative control: unrecognised package content fails closed instead of being skipped', () => {
  const dir = scratch();
  const write = (rel, text) => { mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true }); writeFileSync(path.join(dir, rel), text); };
  write('a.js', 'export = foo;\n');
  assert.throws(() => exportNames(dir, 'a.js'), /inventory: unparsed-export a\.js/);
  write('b.js', "export * from 'lit';\n");
  assert.throws(() => exportNames(dir, 'b.js'), /inventory: non-relative-export/);
  write('c.js', "export * from './d.js';\nexport * from './e.js';\n");
  write('d.js', 'export const x = 1;\n');
  write('e.js', 'export const x = 2;\n');
  assert.throws(() => exportNames(dir, 'c.js'), /inventory: ambiguous-star-export c\.js x/);
  write('f.js', "export * from './d.js';\nexport { x } from './d.js';\nexport { y as default };\n");
  assert.deepEqual(exportNames(dir, 'f.js'), ['default', 'x']);
  write('s.cssresult.js', "\nexport const styles = css `:host{a:${b}}\n`;\nexport default styles.styleSheet;\n");
  assert.throws(() => stylesheetText(dir, 's.cssresult.js'), /inventory: interpolated-stylesheet/);
  write('t.cssresult.js', '\nexport const styles = css `:host{a:var(--md-a, 1px)}\n`;\nexport default styles.styleSheet;\n');
  write('t.css', ':host{a:var(--md-a, 2px)}/*# sourceMappingURL=t.css.map */\n');
  assert.throws(() => stylesheetText(dir, 't.cssresult.js'), /inventory: stylesheet-mismatch/);
  write('t.css', ':host{a:var(--md-a, 1px)}/*# sourceMappingURL=t.css.map */\n');
  assert.equal(stylesheetText(dir, 't.cssresult.js'), ':host{a:var(--md-a, 1px)}\n');
});
