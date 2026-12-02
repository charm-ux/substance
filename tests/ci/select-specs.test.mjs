// scripts/ci/select-specs.mjs (which product specs a pull request's full run needs) and scripts/ci/product-matrix.mjs
// (the browser matrix for a selection), against the real tree: the component map is closed and exact, the neutral and
// registration files are read by no product spec, the manifest configuration writes nothing but custom-elements.json,
// and each rule selects what it should, with every negative selecting every spec.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { ALWAYS, CEM_CONFIG, CEM_IMPORTS, CEM_OPTIONS, MAP_FILE, NEUTRAL, REGISTRATION, cemWritesOnlyManifest, closureOf, componentOf, covers, loadedSources,
  mapAdditions, mapProblems, parseMap, select } from '../../scripts/ci/select-specs.mjs';
import { FULL, countTests, legs, parseSelection, plan, shardsFor } from '../../scripts/ci/product-matrix.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const read = p => readFileSync(path.join(root, p), 'utf8');
const map = parseMap(read(MAP_FILE));
const specs = readdirSync(path.join(root, 'tests/product')).filter(f => f.endsWith('.spec.mjs')).sort();
const specsOf = (...components) => specs.filter(f => ALWAYS.includes(f) || components.includes(componentOf(f, map)));
// Each case's changed paths against the real tree; the base is the tree itself unless given.
const run = (changed, { head = {}, base = {} } = {}) => select({ root, changed: changed.map(c => (typeof c === 'string' ? { path: c, status: 'M' } : c)),
  readBase: p => (Object.hasOwn(base, p) ? base[p] : read(p)), readHead: p => (Object.hasOwn(head, p) ? head[p] : read(p)) });
const effect = (changed, options) => { const r = run(changed, options); return r.all ? 'all' : r.specs; };

test('the component map is closed and exact: every spec has one owner, every entry is loaded and exists', () => {
  for (const f of specs) {
    const owners = Object.keys(map).filter(c => componentOf(f, map) === c);
    assert.equal(owners.length + (ALWAYS.includes(f) ? 1 : 0), 1, `${f}: exactly one component or the always set`);
  }
  for (const f of ALWAYS) assert.ok(specs.includes(f), `${f} exists`);
  assert.deepEqual(mapProblems(root, map), []);
  for (const [c, entries] of Object.entries(map)) {
    assert.ok(specs.some(f => componentOf(f, map) === c), `${c} has spec files`);
    const loaded = [...loadedSources(root, map, c)];
    for (const e of entries) {
      assert.ok(loaded.some(s => covers(e, s)), `${c}: ${e} is loaded by its specs`);
      const p = `packages/substance/src/${e}`;
      assert.ok(existsSync(path.join(root, `${p}.ts`)) || statSync(path.join(root, p)).isDirectory(), `${c}: ${e} exists`);
    }
  }
  // The detection sees each kind of load, as a module: a helper call with a literal (`substanceUrl('progress/harness')`) or
  // a literal array (`substanceUrl(['list/list', 'list/list-item', 'labs/item/item'])`), and a fixture's literal import
  // (also `.cssresult` modules).
  assert.ok(loadedSources(root, map, 'list').has('labs/item/item'));
  assert.ok(loadedSources(root, map, 'list').has('labs/item/internal/item-styles.cssresult'));
  assert.ok(loadedSources(root, map, 'chip').has('textfield/outlined-text-field'));
  assert.deepEqual([...loadedSources(root, map, 'button')].sort(), ['button/class', 'button/elevated-button', 'button/filled-button',
    'button/filled-tonal-button', 'button/outlined-button', 'button/text-button']);
  assert.ok(loadedSources(root, map, 'progress').has('progress/harness'));
  // Reachability follows what is loaded, never a whole directory: the closure holds the fixtures the specs name and the
  // modules they load, not every file in a mapped directory.
  assert.ok(closureOf(root, map, 'switch').has('tests/product/fixtures/switch-wrong-hover.js'));
  assert.ok(closureOf(root, map, 'chip').has('packages/substance/src/chips/internal/chip.ts'));
  assert.ok(!closureOf(root, map, 'chip').has('packages/substance/src/textfield/filled-text-field.ts'));
  // An entry missing from the map, a spec of no component, or a map that is not the documented shape is a problem.
  assert.ok(mapProblems(root, { ...map, chip: map.chip.filter(e => e !== 'icon/icon') }).some(p => /^chip: loads icon\/icon/.test(p)));
  const { icon: _icon, ...withoutIcon } = map;
  assert.ok(mapProblems(root, withoutIcon).some(p => /^icon\.api\.spec\.mjs: no component/.test(p)));
  assert.ok(mapProblems(root, { ...map, switch: ['switch', 'divider'] }).includes('switch: entry divider covers nothing its specs load'));
  for (const bad of ['', '[]', 'null', '{"x":[]}', '{"X":["x"]}', '{"x":["../x"]}', '{"x":["x","x"]}', '{"x":"x"}', '{"x":[1]}']) {
    assert.throws(() => parseMap(bad), undefined, bad);
  }
});

// Code under tests/product/ (spec, diff, support and fixture modules), the Substance sources and the docs package name no
// neutral file, no tests/api or tests/upstream path and no manifest in any import or string literal, so no product spec
// and nothing a product spec loads reads them.
test('no product spec, source or docs module names a neutral file or the manifest', () => {
  const skip = new Set(['node_modules', 'dist', 'public', '.litro', '.output']);
  const walk = d => readdirSync(path.join(root, d)).flatMap(n => {
    const p = `${d}/${n}`;
    if (skip.has(n)) return [];
    return statSync(path.join(root, p)).isDirectory() ? walk(p) : [p];
  });
  const files = ['tests/product', 'packages/substance/src', 'packages/docs'].flatMap(walk).filter(f => /\.(?:m?[jt]sx?|cjs)$/.test(f));
  assert.ok(files.length > 100 && files.some(f => f.startsWith('tests/product/support/')) && files.some(f => f.startsWith('tests/product/fixtures/')));
  const named = [/events\.json|pending\.json|provenance|custom-elements|\.changeset/, /(?:^|\/)(?:api|upstream)(?:\/|$)/];
  const found = [];
  let literals = 0;
  for (const f of files) {
    const sf = ts.createSourceFile(f, read(f), ts.ScriptTarget.Latest, true);
    const visit = node => {
      if (ts.isStringLiteralLike(node) || ts.isTemplateHead(node) || ts.isTemplateMiddle(node) || ts.isTemplateTail(node)) {
        literals++;
        if (named.some(r => r.test(node.text))) found.push(`${f}: ${node.text}`);
      }
      ts.forEachChild(node, visit);
    };
    visit(sf);
  }
  assert.ok(literals > 1000);
  assert.deepEqual(found, []);
  // The patterns catch each neutral path and the manifest as a literal would name it.
  for (const p of ['../api/pending.json', 'tests/upstream/x', '../../provenance.json', './events.json', '.changeset', 'custom-elements.json', 'upstream']) {
    assert.ok(named.some(r => r.test(p)), p);
  }
  for (const p of ['tests/api/pending.json', 'tests/upstream/conformance.test.mjs', 'tests/product/events.json', 'provenance.json', '.changeset/a.md']) {
    assert.ok(NEUTRAL.some(r => r.test(p)), p);
  }
  assert.ok(!NEUTRAL.some(r => r.test('.changeset/config.json')));
});

// The analyzer, run with the committed configuration on a copy of the package, writes custom-elements.json and nothing
// else; with a plugin that writes another file the same run sees it, and the static check rejects that configuration.
test('the manifest configuration writes only custom-elements.json; another output makes it select every spec', () => {
  const config = read(CEM_CONFIG);
  const outputs = text => {
    const dir = mkdtempSync(path.join(tmpdir(), 'substance-cem-'));
    try {
      const pkg = path.join(dir, 'pkg');
      mkdirSync(pkg);
      mkdirSync(path.join(dir, 'home'));
      for (const f of ['src', 'package.json', 'tsconfig.json']) cpSync(path.join(root, 'packages/substance', f), path.join(pkg, f), { recursive: true });
      writeFileSync(path.join(pkg, 'custom-elements-manifest.config.mjs'), text);
      symlinkSync(path.join(root, 'packages/substance/node_modules'), path.join(pkg, 'node_modules'));
      const list = d => readdirSync(d, { recursive: true }).filter(f => !f.startsWith('pkg/node_modules')).sort();
      const before = list(dir);
      const r = spawnSync(path.join(pkg, 'node_modules/.bin/cem'), ['analyze'], { cwd: pkg, encoding: 'utf8', timeout: 120000,
        env: { ...process.env, HOME: path.join(dir, 'home'), XDG_CACHE_HOME: path.join(dir, 'home') } });
      assert.equal(r.status, 0, 'the analyzer runs');
      return list(dir).filter(f => !before.includes(f));
    } finally { rmSync(dir, { recursive: true, force: true }); }
  };
  assert.deepEqual(outputs(config), ['pkg/custom-elements.json']);
  assert.equal(cemWritesOnlyManifest(config), true);
  const imports = [...config.matchAll(/^import .* from '([^']+)';$/gm)].map(m => m[1]).sort();
  assert.deepEqual(imports, [...CEM_IMPORTS].sort(), 'the allowed imports are exactly the configuration\'s');
  // A plugin writing another file (as a React-wrapper plugin writes dist/react): the run sees it, the check rejects it.
  const writer = `import { mkdirSync, writeFileSync } from 'node:fs';\n${config.replace('  plugins: [\n',
    "  plugins: [\n    { name: 'react', packageLinkPhase() { mkdirSync('dist/react', { recursive: true }); writeFileSync('dist/react/index.js', ''); } },\n")}`;
  assert.notEqual(writer, config);
  assert.deepEqual(outputs(writer), ['pkg/custom-elements.json', 'pkg/dist', 'pkg/dist/react', 'pkg/dist/react/index.js']);
  assert.equal(cemWritesOnlyManifest(writer), false);
  // A computed output key: the analyzer honours it (the manifest goes to dist/react), the check rejects it.
  const computed = config.replace('  litelement: true,', "  ['outdir']: 'dist/react',\n  litelement: true,");
  assert.notEqual(computed, config);
  assert.deepEqual(outputs(computed), ['pkg/dist', 'pkg/dist/react', 'pkg/dist/react/custom-elements.json']);
  assert.equal(cemWritesOnlyManifest(computed), false);
  const options = /^export default \{\n((?: {2}[a-z]+:.*\n|(?: {2}\/\/.*| {4}.*| {2}\],)\n)*)\};$/m.exec(config);
  assert.deepEqual([...options[1].matchAll(/^ {2}([a-z]+):/gm)].map(m => m[1]), [...CEM_OPTIONS], 'the allowed options are exactly the configuration\'s');
  for (const [label, text] of [
    ['react wrapper plugin', `import { reactWrapperPlugin } from '@wc-toolkit/react-wrappers';\n${config}`],
    ['output directory', config.replace('cemSorterPlugin({ hideLogs: true })', "cemSorterPlugin({ hideLogs: true, outdir: 'dist/react' })")],
    ['file name', config.replace('cemSorterPlugin({ hideLogs: true })', "cemSorterPlugin({ hideLogs: true, fileName: 'x.json' })")],
    ['inheritance writes', config.replace('hideLogs: true }),\n    coreInheritance()', 'hideLogs: true, usedByPlugin: false }),\n    coreInheritance()')],
    ['file system', `import * as fs from 'node:fs';\n${config}`],
    ['aliased require', config.replace('const require = createRequire', 'const load = createRequire')],
    ['require of a module', `${config}\nrequire('node:fs');\n`],
    ['dynamic import', `${config}\nawait import('node:fs');\n`],
    ['process', `${config}\nprocess.stdout.write('');\n`],
    ['global object', `${config}\nglobalThis.x = 1;\n`],
    ['syntax error', `${config}\n}`],
    ['computed key', computed],
    ['computed key in a plugin', config.replace('cemSorterPlugin({ hideLogs: true })', "cemSorterPlugin({ hideLogs: true, ['out' + 'dir']: 'dist/react' })")],
    ['spread options', config.replace('  litelement: true,', '  ...extra,\n  litelement: true,')],
    ['spread plugin options', config.replace('cemSorterPlugin({ hideLogs: true })', 'cemSorterPlugin({ hideLogs: true, ...extra })')],
    ['output key by assignment', `${config}\nconst o = {};\no.outdir = 'dist/react';\n`],
    ['output key as a string', `${config}\nconst key = 'outdir';\n`],
    ['output key as an accessor', config.replace('  litelement: true,', "  get outdir() { return 'dist/react'; },\n  litelement: true,")],
    ['another option', config.replace('  litelement: true,', '  dev: true,\n  litelement: true,')],
    ['options by name', config.replace('export default {', 'const options = {').replace(/\n\};\n?$/, '\n};\nexport default options;\n')],
    ['no default export', config.replace('export default {', 'export const options = {')],
    ['Object.assign', `${config}\nObject.assign({}, {});\n`],
  ]) {
    assert.notEqual(text, config, label);
    assert.equal(cemWritesOnlyManifest(text), false, label);
    assert.equal(effect([CEM_CONFIG], { head: { [CEM_CONFIG]: text } }), 'all', label);
  }
  assert.deepEqual(effect([CEM_CONFIG]), specsOf());
  assert.equal(effect([{ path: CEM_CONFIG, status: 'D' }]), 'all');
});

test('a component\'s own files select its specs and the always set', () => {
  assert.deepEqual(effect(['packages/substance/src/button/internal/outlined-button.ts']), specsOf('button'));
  // The shared button base is also loaded by the menu specs (its filled button): both claim it, so every spec runs.
  assert.equal(effect(['packages/substance/src/button/internal/button.ts']), 'all');
  assert.deepEqual(effect(['packages/substance/src/chips/internal/chip.ts', 'tests/product/chip.api.spec.mjs']), specsOf('chip'));
  assert.deepEqual(effect([{ path: 'packages/substance/src/progress/internal/new-part.ts', status: 'A' }]), 'all', 'an added file nothing reaches');
  assert.deepEqual(effect(['tests/product/switch.visual.spec.mjs', 'tests/product/switch.diff.mjs']), specsOf('switch'));
  assert.deepEqual(effect(['tests/product/fixtures/assist-chip-wrong-outline-color.js']), specsOf('chip'));
  assert.deepEqual(effect(['packages/docs/pages/components/button.ts', 'packages/docs/src/examples/button.ts']), specsOf('button'));
  // Two components: both are selected.
  assert.deepEqual(effect(['packages/substance/src/radio/internal/radio.ts', 'packages/substance/src/switch/internal/switch.ts']), specsOf('radio', 'switch'));
  // A test count of every selection above stays a subset of every spec.
  assert.ok(specsOf('button').length < specs.length);
});

test('neutral and registration files select only the always set', () => {
  const neutral = ['.changeset/substance-x.md', 'tests/api/pending.json', 'tests/api/substance-element.test.mjs', 'tests/upstream/pending.json',
    'tests/upstream/conformance.test.mjs', 'tests/product/events.json', 'provenance.json'];
  for (const p of [...neutral, ...REGISTRATION]) assert.deepEqual(effect([p]), specsOf(), p);
  assert.deepEqual(effect([...neutral, ...REGISTRATION, 'packages/substance/src/switch/internal/switch.ts']), specsOf('switch'));
  for (const f of ALWAYS) assert.deepEqual(effect([`tests/product/${f}`]), specsOf(), f);
});

// R1: an added source file under a shared directory counts only when the import graph reaches it from exactly one
// component; reached by none (an orphan) or by more than one, every spec runs. A modified or deleted shared file always
// runs every spec.
test('an added shared source file selects its one importing component; an orphan or a shared import selects every spec', () => {
  const validator = 'packages/substance/src/labs/behaviors/validators/select-validator.ts';
  assert.deepEqual(effect([{ path: validator, status: 'A' }]), specsOf('select'));
  // Imported by the checkbox and the switch: both claim it, never one of them.
  assert.equal(effect([{ path: 'packages/substance/src/labs/behaviors/validators/checkbox-validator.ts', status: 'A' }]), 'all');
  assert.equal(effect([{ path: validator, status: 'M' }]), 'all');
  assert.equal(effect([{ path: validator, status: 'D' }]), 'all');
  assert.equal(effect([{ path: 'packages/substance/src/labs/behaviors/orphan.ts', status: 'A' }]), 'all', 'orphan');
  assert.equal(effect([{ path: 'packages/substance/src/internal/orphan.ts', status: 'A' }]), 'all', 'orphan');
  // labs/item is imported by the list, menu and select specs' sources: never just one of them.
  const item = 'packages/substance/src/labs/item/item.ts';
  assert.equal(effect([{ path: item, status: 'A' }]), 'all');
  const r = run([{ path: item, status: 'A' }]);
  assert.match(r.reasons.find(x => x.path === item).reason, /claimed by .*list.*menu/);
  // A non-source file added under a shared directory is shared.
  assert.equal(effect([{ path: 'packages/substance/src/labs/behaviors/notes.md', status: 'A' }]), 'all');
});

test('shared, unknown, deleted and unreadable inputs select every spec', () => {
  for (const p of ['packages/substance/src/internal/substance-element.ts', 'packages/substance/src/testing/harness.ts', 'packages/substance/src/labs/item/item.ts',
    'packages/substance/src/field/internal/field.ts', 'packages/substance/src/focus/internal/focus-ring.ts', 'inventory/tokens.json',
    'tests/product/support/serve.mjs', 'tests/product/playwright.config.mjs', 'package.json', 'pnpm-lock.yaml', 'packages/substance/package.json',
    'packages/substance/tsconfig.json', '.github/workflows/ci.yml', 'scripts/ci/select-specs.mjs', 'scripts/sync.mjs', 'packages/docs/app.ts',
    'packages/docs/scripts/build-prefixed.mjs', 'packages/docs/pages/components/nothing.ts', '.changeset/config.json', '.nvmrc', 'README.md',
    'tests/product/fixtures/nobody-uses-this.js', 'tests/product/nothing.api.spec.mjs', 'tests/bootstrap/ci.test.mjs']) {
    assert.equal(effect([p, 'packages/substance/src/switch/internal/switch.ts']), 'all', p);
  }
  assert.equal(effect([{ path: 'packages/substance/src/switch/internal/switch.ts', status: 'D' }]), 'all');
  assert.equal(effect([]), 'all');
  // The field sources are reached from four components' specs (docs/contributing.md names them).
  const field = 'packages/substance/src/field/internal/field.ts';
  assert.equal(run([field]).reasons[0].reason, "reached from these components' specs: claimed by chip, field, select, text-field");
  const one = ['packages/substance/src/switch/internal/switch.ts'];
  for (const text of ['', '{', '[]', JSON.stringify({ ...map, chip: ['chips'] }), JSON.stringify((({ icon: _, ...rest }) => rest)(map))]) {
    assert.equal(effect(one, { head: { [MAP_FILE]: text } }), 'all', text);
  }
  // A map that does not match the tree selects every spec also when the base has the same map.
  for (const bad of [{ ...map, chip: ['chips'] }, (({ icon: _, ...rest }) => rest)(map)]) {
    const text = JSON.stringify(bad);
    assert.equal(effect(one, { head: { [MAP_FILE]: text }, base: { [MAP_FILE]: text } }), 'all');
    assert.match(run(one, { head: { [MAP_FILE]: text }, base: { [MAP_FILE]: text } }).reasons.at(-1).reason, /^the component map does not match the specs/);
  }
});

test('the visual tolerances select the components whose entries changed', () => {
  const vd = 'tests/product/visual-diff.config.json';
  const config = JSON.parse(read(vd));
  const withPage = (page, value) => JSON.stringify({ ...config, pages: { ...config.pages, [page]: value } });
  assert.deepEqual(effect([vd], { head: { [vd]: withPage('button', { maxDiffPixels: 7 }) } }), specsOf('button'));
  assert.deepEqual(effect([vd], { base: { [vd]: JSON.stringify({ pages: (({ switch: _, ...rest }) => rest)(config.pages) }) } }), specsOf('switch'), 'a new page');
  assert.equal(effect([vd], { head: { [vd]: withPage('nothing', { maxDiffPixels: 1 }) } }), 'all', 'a page of no component');
  assert.equal(effect([vd], { head: { [vd]: JSON.stringify({ ...config, defaults: {} }) } }), 'all', 'another key');
  assert.equal(effect([vd], { head: { [vd]: '{' } }), 'all');
  assert.equal(effect([vd]), 'all', 'nothing differs: claimed by no component');
  assert.equal(effect([vd], { head: { [vd]: withPage('button', 1) }, base: { [vd]: withPage('chip', 1) } }), 'all', 'two pages');
});

// The map is data in the head, so a pull request could narrow its own selection by editing it. The head's map may only
// add entries to the base's: any change to an entry the base has selects every spec, and a component new to the map may
// claim only what is new in the change (added files, its own new entries), never a file the base already has.
test('the map may only grow: an edited, reordered or removed base entry, or a new entry claiming a base file, selects every spec', () => {
  const { progress: _p, ...withoutProgress } = map;
  const base = { [MAP_FILE]: JSON.stringify(withoutProgress) };
  // Adding only a new component (here progress, as if new): its added spec, diff, source and docs files, its new entry
  // and its new tolerance page select it, with the registration and neutral files it touches.
  const vd = 'tests/product/visual-diff.config.json';
  const config = JSON.parse(read(vd));
  const add = p => ({ path: p, status: 'A' });
  const progressFiles = [...specs.filter(f => f.startsWith('progress.')), 'progress.diff.mjs'].map(f => add(`tests/product/${f}`));
  const files = d => readdirSync(path.join(root, d), { recursive: true }).map(f => `${d}/${f}`).filter(f => statSync(path.join(root, f)).isFile());
  const sources = files('packages/substance/src/progress').map(add);
  assert.ok(sources.length > 5);
  const newComponent = [...progressFiles, ...sources, add('packages/docs/pages/components/progress.ts'), add('packages/docs/src/examples/progress.ts'),
    MAP_FILE, vd, 'packages/substance/src/all.ts', 'tests/upstream/pending.json', add('.changeset/substance-progress.md')];
  const withProgressPage = JSON.stringify({ pages: { ...config.pages, progress: { maxDiffPixels: 2, reason: 'r' } } });
  const withoutProgressPage = JSON.stringify({ pages: (({ progress: _q, ...rest }) => rest)(config.pages) });
  assert.deepEqual(effect(newComponent, { base: { ...base, [vd]: withoutProgressPage }, head: { [vd]: withProgressPage } }), specsOf('progress'));
  assert.deepEqual(effect([MAP_FILE, ...sources], { base }), specsOf('progress'), 'the new entry and its new sources');
  // The new entry may load sources the base has while this change leaves them alone.
  assert.deepEqual(effect([MAP_FILE], { base }), specsOf('progress'), 'the new entry over unchanged base sources');
  assert.deepEqual(effect([MAP_FILE, ...sources.slice(1)], { base }), specsOf('progress'));
  // A base source the new entry reaches that this change modifies: every spec.
  for (const changed of [[MAP_FILE, sources[0].path], [MAP_FILE, ...sources.slice(1), sources[0].path]]) {
    assert.equal(effect(changed, { base }), 'all');
    assert.match(run(changed, { base }).reasons.at(-1).reason, new RegExp(`^${MAP_FILE.replaceAll('.', '\\.')}: the new entry progress reaches packages/substance/src/progress/\\S+, which the base has and this change modifies$`));
  }
  // The new entry claims product or docs files the base has: every spec.
  for (const p of ['tests/product/progress.api.spec.mjs', 'packages/docs/pages/components/progress.ts']) {
    assert.equal(effect([MAP_FILE, ...sources, p], { base }), 'all', p);
    assert.match(run([MAP_FILE, ...sources, p], { base }).reasons.at(-1).reason, /claimed by progress, new to the map, but in the base$/);
  }
  assert.equal(effect([MAP_FILE, ...sources, vd], { base: { ...base, [vd]: JSON.stringify({ pages: { ...config.pages, progress: { maxDiffPixels: 1, reason: 'r' } } }) },
    head: { [vd]: withProgressPage } }), 'all', 'a tolerance page the base has');
  assert.equal(effect([MAP_FILE, ...sources, vd], { base, head: { [vd]: '{' } }), 'all');
  // An existing component's files still select it next to a new one; an existing component never needs fresh files.
  assert.deepEqual(effect([MAP_FILE, ...sources, 'packages/substance/src/switch/internal/switch.ts'], { base }), specsOf('progress', 'switch'));
  // Any change to the base's entries: every spec, whatever else changed.
  const variants = {
    'an edited entry': { ...map, switch: ['switch', 'divider'] },
    'an entry with its sources reordered': { ...map, list: [...map.list].reverse() },
    'a removed entry': { ...map, gone: ['gone'] },
    'reordered keys': Object.fromEntries(Object.entries(map).reverse()),
  };
  for (const [label, baseMap] of Object.entries(variants)) {
    assert.notEqual(JSON.stringify(baseMap), JSON.stringify(map), label);
    assert.equal(effect([MAP_FILE], { base: { [MAP_FILE]: JSON.stringify(baseMap) } }), 'all', label);
    assert.equal(effect([MAP_FILE, 'packages/substance/src/switch/internal/switch.ts'], { base: { [MAP_FILE]: JSON.stringify(baseMap) } }), 'all', label);
    assert.equal(mapAdditions(map, JSON.stringify(baseMap)), null, label);
  }
  // Also when the map file is not among the listed paths, and when the base has no readable map.
  assert.equal(effect(['packages/substance/src/switch/internal/switch.ts'], { base: { [MAP_FILE]: JSON.stringify(variants['an edited entry']) } }), 'all');
  for (const text of ['', '{', '[]']) assert.equal(effect(['packages/substance/src/switch/internal/switch.ts'], { base: { [MAP_FILE]: text } }), 'all', text);
  assert.equal(run(['packages/substance/src/switch/internal/switch.ts'], { base: { [MAP_FILE]: '' } }).reasons.at(-1).reason,
    `${MAP_FILE} changes, reorders or removes an entry of the base's, or the base has none`);
  // A change of format alone (the same entries) adds nothing and claims nothing: the map file then selects every spec.
  assert.deepEqual(mapAdditions(map, JSON.stringify(map, null, 4)), []);
  assert.equal(effect([MAP_FILE], { base: { [MAP_FILE]: JSON.stringify(map, null, 4) } }), 'all');
  // New keys may sit anywhere among the base's.
  assert.deepEqual(mapAdditions({ a: ['a'], ...map, z: ['z'] }, JSON.stringify(map)), ['a', 'z']);
});

// A scratch copy of the tree the selector reads, with files added or changed in the head; the base is the real tree.
function scratch(write, changed, { head = {}, base = {} } = {}) {
  const dir = mkdtempSync(path.join(tmpdir(), 'substance-select-'));
  try {
    for (const d of ['tests/product', 'packages/substance/src', 'packages/docs/src', 'packages/docs/pages']) cpSync(path.join(root, d), path.join(dir, d), { recursive: true });
    for (const [p, text] of Object.entries(write)) {
      mkdirSync(path.dirname(path.join(dir, p)), { recursive: true });
      writeFileSync(path.join(dir, p), typeof text === 'function' ? text(read(p)) : text);
    }
    for (const [p, text] of Object.entries(head)) writeFileSync(path.join(dir, p), text);
    const scratchMap = parseMap(readFileSync(path.join(dir, MAP_FILE), 'utf8'));
    const r = select({ root: dir, changed: changed.map(c => (typeof c === 'string' ? { path: c, status: 'M' } : c)),
      readBase: p => (Object.hasOwn(base, p) ? base[p] : read(p)) });
    return { ...r, effect: r.all ? 'all' : r.specs, problems: mapProblems(dir, scratchMap) };
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
const withEntries = extra => JSON.stringify(Object.fromEntries(Object.entries(map).map(([k, v]) => [k, [...v, ...(extra[k] ?? [])]])));
const add = p => ({ path: p, status: 'A' });

// Ownership comes from what the specs actually load and import, never from directory membership; an added file that
// nothing loads is an orphan, also inside a mapped directory.
test('an added orphan inside a mapped directory selects every spec; one its component imports selects that component', () => {
  const orphan = 'packages/substance/src/progress/internal/orphan.ts';
  const r = scratch({ [orphan]: 'export const orphan = 1;\n' }, [add(orphan)]);
  assert.equal(r.effect, 'all');
  assert.equal(r.reasons.at(-1).reason, "added; reached from these components' specs: claimed by no component");
  assert.equal(effect([add('packages/substance/src/chips/internal/orphan.ts')]), 'all');
  const progress = 'packages/substance/src/progress/internal/progress.ts';
  const used = scratch({ [orphan]: 'export const orphan = 1;\n', [progress]: t => `import './orphan.js';\n${t}` }, [add(orphan), progress]);
  assert.deepEqual(used.problems, []);
  assert.deepEqual(used.effect, specsOf('progress'));
});

// A new entry may load sources the base has while the change leaves them alone; a base source it reaches that the change
// modifies selects every spec, also one no other component loads.
test('a new entry may load unchanged base sources; one reaching a base source the change modifies selects every spec', () => {
  const spec = 'tests/product/probe.api.spec.mjs';
  const probe = m => `import { substanceUrl, test } from './support/fixtures.mjs';\ntest('probe', async ({ page }) => { await page.addScriptTag({ type: 'module', url: substanceUrl('${m}') }); });\n`;
  const probeSpecs = specsOf('probe');
  const shared = { head: { [MAP_FILE]: JSON.stringify({ ...map, probe: ['labs/behaviors/element-internals'] }) } };
  const loadsShared = { [spec]: probe('labs/behaviors/element-internals') };
  const unchanged = scratch(loadsShared, [MAP_FILE, add(spec)], shared);
  assert.deepEqual(unchanged.problems, []);
  assert.deepEqual(unchanged.effect, [...probeSpecs, 'probe.api.spec.mjs'].sort());
  // The same entry, with the base file it loads modified in the same change: every spec, for the new entry's sake.
  const ei = 'packages/substance/src/labs/behaviors/element-internals.ts';
  const modified = scratch(loadsShared, [MAP_FILE, add(spec), ei], shared);
  assert.equal(modified.effect, 'all');
  assert.equal(modified.reasons.at(-1).reason, `${MAP_FILE}: the new entry probe reaches ${ei}, which the base has and this change modifies`);
  // A base file only the new entry reaches (an import of the module it loads), modified: every spec.
  const lone = 'packages/substance/src/probe/lone.ts';
  const own = 'packages/substance/src/probe/probe.ts';
  const loneBase = { [spec]: probe('probe/probe'), [own]: "import './lone.js';\nexport const probe = 1;\n", [lone]: 'export const lone = 1;\n' };
  // A module entry, so only the import graph reaches lone.ts.
  const fresh = { head: { [MAP_FILE]: JSON.stringify({ ...map, probe: ['probe/probe'] }) } };
  assert.deepEqual(scratch(loneBase, [MAP_FILE, add(spec), add(own), add(lone)], fresh).effect, [...probeSpecs, 'probe.api.spec.mjs'].sort());
  assert.deepEqual(scratch(loneBase, [MAP_FILE, add(spec), add(own)], fresh).effect, [...probeSpecs, 'probe.api.spec.mjs'].sort(), 'lone unchanged');
  const loneChanged = scratch(loneBase, [MAP_FILE, add(spec), add(own), lone], fresh);
  assert.equal(loneChanged.effect, 'all');
  assert.equal(loneChanged.reasons.at(-1).reason, `${MAP_FILE}: the new entry probe reaches ${lone}, which the base has and this change modifies`);
  // A directory entry covers every file in it: one of them modified, even one the specs do not load, is every spec.
  const inBaseDir = 'packages/substance/src/progress/probe.ts';
  const dirMap = { head: { [MAP_FILE]: JSON.stringify({ ...map, probe: ['progress'] }) } };
  const dirFiles = { [spec]: probe('progress/probe'), [inBaseDir]: 'export const probe = 1;\n' };
  const dirEntry = scratch(dirFiles, [MAP_FILE, add(spec), add(inBaseDir)], dirMap);
  assert.deepEqual(dirEntry.problems, []);
  assert.deepEqual(dirEntry.effect, [...probeSpecs, 'probe.api.spec.mjs'].sort());
  const dirChanged = scratch(dirFiles, [MAP_FILE, add(spec), add(inBaseDir), 'packages/substance/src/progress/internal/linear-progress.ts'], dirMap);
  assert.equal(dirChanged.effect, 'all');
  assert.match(dirChanged.reasons.at(-1).reason, /the new entry probe reaches packages\/substance\/src\/progress\/\S+, which the base has and this change modifies$/);
});

// An added harness.ts that no spec loads is the upstream tests' helper: its component's own, if nothing else uses it.
test('an added harness only the upstream tests use is claimed by its component; any other harness selects every spec', () => {
  const h = 'packages/substance/src/progress/internal/probe/harness.ts';
  const body = "import { Harness } from '../../../testing/harness.js';\nexport class ProbeHarness extends Harness {}\n";
  const progress = 'packages/substance/src/progress/internal/progress.ts';
  // With a change that claims progress: progress.
  const ok = scratch({ [h]: body }, [add(h), progress]);
  assert.deepEqual(ok.effect, specsOf('progress'));
  assert.deepEqual(ok.reasons.find(r => r.path === h), { path: h, effect: 'progress', reason: 'an added harness only the upstream tests use' });
  // Imported by another added harness (as list's imports its list item's): still progress.
  const outer = 'packages/substance/src/progress/internal/outer/harness.ts';
  const outerBody = "import '../probe/harness.js';\nexport const outer = 1;\n";
  assert.deepEqual(scratch({ [h]: body, [outer]: outerBody }, [add(h), add(outer), progress]).effect, specsOf('progress'));
  // A harness a spec loads (progress's own) is a source like any other: reached by progress, so progress.
  assert.deepEqual(effect(['packages/substance/src/progress/harness.ts']), specsOf('progress'));
  // Negatives: every spec.
  const all = (label, write, changed, reason) => {
    const r = scratch(write, changed);
    assert.equal(r.effect, 'all', label);
    assert.ok(r.reasons.some(x => x.path === (changed[0].path ?? changed[0]) && x.effect === 'all' && reason.test(x.reason)), `${label}: ${JSON.stringify(r.reasons)}`);
  };
  all('alone, its component not otherwise claimed', { [h]: body }, [add(h)], /in progress's directory, which this change does not otherwise claim$/);
  const other = 'packages/substance/src/switch/internal/harness.ts';
  all("in another component's directory", { [other]: body }, [add(other), progress], /in switch's directory, which this change does not otherwise claim$/);
  const nobody = 'packages/substance/src/probe/harness.ts';
  all('in no component\'s own directory', { [nobody]: body }, [add(nobody), progress], /in the own directory of no single component$/);
  // Under a shared root, whatever the map says.
  for (const shared of ['packages/substance/src/labs/probe/harness.ts', 'packages/substance/src/testing/probe/harness.ts', 'packages/substance/src/internal/probe/harness.ts']) {
    all(`under ${shared}`, { [shared]: body }, [add(shared), progress], /under a shared root \(internal, labs, testing\)$/);
  }
  const lonely = 'packages/substance/src/progress/internal/lonely.ts';
  all('imported by a source module', { [h]: body, [lonely]: "import './probe/harness.js';\n" }, [add(h), progress],
    /imported by packages\/substance\/src\/progress\/internal\/lonely\.ts$/);
  all('imported through a harness by a source module', { [h]: body, [outer]: outerBody, [lonely]: "import './outer/harness.js';\n" },
    [add(h), add(outer), progress], /imported by packages\/substance\/src\/progress\/internal\/lonely\.ts$/);
  all('named by a docs file', { [h]: body, 'packages/docs/src/examples/progress.ts': t => `${t}\n// progress/internal/probe/harness\n` }, [add(h), progress],
    /named by a docs or product file$/);
  all('named by a product file', { [h]: body, 'tests/product/progress.diff.mjs': t => `${t}\n// progress/internal/probe/harness\n` }, [add(h), progress],
    /named by a docs or product file$/);
  // A directory that two components' entries own, and a nested directory entry (list's labs/item), own no harness.
  const radioDocs = 'packages/docs/pages/components/radio.ts';
  const twoOwners = withEntries({ switch: ['radio'] });
  const inRadio = 'packages/substance/src/radio/internal/probe/harness.ts';
  const shared = scratch({ [inRadio]: body, 'tests/product/fixtures/switch-wrong-hover.js': t => `import '/lib/substance/radio/class.js';\n${t}` },
    [add(inRadio), radioDocs], { head: { [MAP_FILE]: twoOwners }, base: { [MAP_FILE]: twoOwners } });
  assert.deepEqual(shared.problems, []);
  assert.equal(shared.effect, 'all');
  assert.ok(shared.reasons.some(x => x.path === inRadio && x.reason === 'an added harness in the own directory of no single component'), JSON.stringify(shared.reasons));
  // Only top-level directory entries own a harness: another component's nested entry (switch's radio/internal) does not
  // make radio's harness shared.
  const nested = withEntries({ switch: ['radio/internal'] });
  const inRadioInternal = 'packages/substance/src/radio/internal/probe/harness.ts';
  const own = scratch({ [inRadioInternal]: body, 'tests/product/fixtures/switch-wrong-hover.js': t => `import '/lib/substance/radio/internal/radio.js';\n${t}` },
    [add(inRadioInternal), radioDocs], { head: { [MAP_FILE]: nested }, base: { [MAP_FILE]: nested } });
  assert.deepEqual(own.problems, []);
  assert.deepEqual(own.effect, specsOf('radio'));
  const inItem = 'packages/substance/src/labs/item/internal/probe/harness.ts';
  all('in a nested directory entry', { [inItem]: body }, [add(inItem), 'packages/docs/pages/components/list.ts'], /under a shared root \(internal, labs, testing\)$/);
  // A new component whose entry is the whole shared root (as its own top-level directory) and a harness added there.
  const probeSpec = 'tests/product/probe.api.spec.mjs';
  const inLabs = 'packages/substance/src/labs/probe/harness.ts';
  const labsEntry = scratch({ [probeSpec]: "import { substanceUrl, test } from './support/fixtures.mjs';\ntest('probe', async ({ page }) => { await page.addScriptTag({ type: 'module', url: substanceUrl('labs/behaviors/element-internals') }); });\n",
    [inLabs]: body }, [MAP_FILE, add(probeSpec), add(inLabs)], { head: { [MAP_FILE]: JSON.stringify({ ...map, probe: ['labs'] }) } });
  assert.deepEqual(labsEntry.problems, []);
  assert.equal(labsEntry.effect, 'all');
  assert.ok(labsEntry.reasons.some(x => x.path === inLabs && x.reason === 'an added harness under a shared root (internal, labs, testing)'), JSON.stringify(labsEntry.reasons));
  // A spec loads it: it is in the closure, so it is claimed by reachability like any source (and must be in the map).
  const existing = 'packages/substance/src/switch/harness.ts';
  all('a modified existing harness', {}, [existing, 'packages/substance/src/switch/internal/switch.ts'], /claimed by no component$/);
  all('a deleted harness', {}, [{ path: existing, status: 'D' }, 'packages/substance/src/switch/internal/switch.ts'], /^deleted$/);
});

// A product module imported by another component's specs, and a fixture loading another component's module, are seen:
// the map must cover those loads, and a change reached by both components selects every spec, never one.
test('product modules and fixtures shared across components are claimed by every component that loads them', () => {
  const menuSpec = 'tests/product/menu.api.spec.mjs';
  const importsSelect = { [menuSpec]: t => `import './select.diff.mjs';\n${t}` };
  // Without a map entry for the loads, the map is not exact: every spec.
  const unmapped = scratch(importsSelect, ['tests/product/select.diff.mjs']);
  assert.ok(unmapped.problems.some(p => /^menu: loads select\//.test(p)), unmapped.problems.join('; '));
  assert.equal(unmapped.effect, 'all');
  assert.match(unmapped.reasons.at(-1).reason, /^the component map does not match the specs/);
  // With the entry (in the base too), the module and the select sources are reached by both: every spec.
  const mapped = withEntries({ menu: ['select'] });
  for (const p of ['tests/product/select.diff.mjs', 'packages/substance/src/select/filled-select.ts', 'packages/substance/src/select/internal/select.ts']) {
    const r = scratch(importsSelect, [p], { head: { [MAP_FILE]: mapped }, base: { [MAP_FILE]: mapped } });
    assert.deepEqual(r.problems, []);
    assert.equal(r.effect, 'all', p);
    assert.match(r.reasons.at(-1).reason, /claimed by menu, select$/, p);
  }
  // Only what menu's specs load is shared: select's class entry, which only select's fixtures load, stays select's.
  assert.deepEqual(scratch(importsSelect, ['packages/substance/src/select/class.ts'], { head: { [MAP_FILE]: mapped }, base: { [MAP_FILE]: mapped } }).effect,
    specsOf('select'));
  // A fixture that also loads another component's module.
  const fixture = 'tests/product/fixtures/switch-wrong-hover.js';
  const loadsRadio = { [fixture]: t => `import '/lib/substance/radio/class.js';\n${t}` };
  const fixtureUnmapped = scratch(loadsRadio, ['packages/substance/src/radio/class.ts']);
  assert.ok(fixtureUnmapped.problems.includes('switch: loads radio/class, not in its entries'), fixtureUnmapped.problems.join('; '));
  assert.equal(fixtureUnmapped.effect, 'all');
  const switchMap = withEntries({ switch: ['radio/class'] });
  const both = scratch(loadsRadio, ['packages/substance/src/radio/class.ts'], { head: { [MAP_FILE]: switchMap }, base: { [MAP_FILE]: switchMap } });
  assert.deepEqual(both.problems, []);
  assert.equal(both.effect, 'all');
  assert.match(both.reasons.at(-1).reason, /claimed by radio, switch$/);
  // The fixture itself is claimed by the component naming it; a fixture named by two components' specs, by both.
  assert.deepEqual(scratch(loadsRadio, [fixture], { head: { [MAP_FILE]: switchMap }, base: { [MAP_FILE]: switchMap } }).effect, specsOf('switch'));
  const radioSpec = 'tests/product/radio.api.spec.mjs';
  const borrows = { [radioSpec]: t => `${t}\nexport const borrowed = 'switch-wrong-hover.js';\n` };
  assert.ok(scratch(borrows, [fixture]).problems.includes('radio: loads switch/class, not in its entries'));
  const radioMap = withEntries({ radio: ['switch/class'] });
  const twice = scratch(borrows, [fixture], { head: { [MAP_FILE]: radioMap }, base: { [MAP_FILE]: radioMap } });
  assert.deepEqual(twice.problems, []);
  assert.equal(twice.effect, 'all');
  assert.match(twice.reasons.at(-1).reason, /claimed by radio, switch$/);
  // A product module of no component, imported by one: that component; by none: every spec.
  const helper = 'tests/product/switch-helper.mjs';
  const switchSpec = 'tests/product/switch.api.spec.mjs';
  assert.deepEqual(scratch({ [helper]: 'export const x = 1;\n', [switchSpec]: t => `import './switch-helper.mjs';\n${t}` }, [add(helper)]).effect, specsOf('switch'));
  assert.equal(scratch({ [helper]: 'export const x = 1;\n' }, [add(helper)]).effect, 'all');
});

// Specs name Substance modules only through support/fixtures.mjs's substanceUrl with literals, fixtures only by a literal
// import; any other mention of the library path, the helper or SUBSTANCE makes the map unusable.
test('a load other than a literal helper call or a fixture\'s literal import, or a fixture no spec names, makes the map unusable: every spec', () => {
  const spec = 'tests/product/switch.api.spec.mjs';
  const helper = "import { substanceUrl as su } from './support/fixtures.mjs';";
  for (const [label, line] of [
    ['a literal library URL', "export const u = '/lib/substance/radio/radio.js';"],
    ['a concatenated base', "export const u = '/lib/substance/' + 'radio/radio.js';"],
    ['the base as a value', "const base = '/lib/substance/';\nexport const b = base;"],
    ['a template on the base', "export const u = m => `/lib/substance/${m}.js`;"],
    ['a library path inside a string', "export const u = 'x/lib/substance/radio/radio.js';"],
    ['an escaped library path', "export const u = '/lib\\u002fsubstance/switch/switch.js';"],
    ['another export renamed to the helper', "import { MATERIAL as substanceUrl } from './support/fixtures.mjs';\nexport const u = substanceUrl('switch/switch');"],
    ['the library path in a comment', '// loads /lib/substance/radio/radio.js elsewhere'],
    ['SUBSTANCE', "const SUBSTANCE = 'x';\nexport const u = SUBSTANCE;"],
    ['a renamed import of the helper', helper],
    ['a namespace import of the fixtures module', "import * as fx from './support/fixtures.mjs';\nexport const f = fx;"],
    ['the helper as a value', 'export const f = substanceUrl;'],
    ['the helper by a computed name', "export const f = { substanceUrl }['substanceUrl'];"],
    ['a computed argument', "const m = 'switch/switch';\nexport const u = substanceUrl(m);"],
    ['a concatenated argument', "export const u = substanceUrl('switch/' + 'switch');"],
    ['a template argument', 'export const u = substanceUrl(`switch/switch`);'],
    ['an array variable', "const A = ['switch/switch'];\nexport const u = substanceUrl(A);"],
    ['a spread in the array', "const A = ['switch/switch'];\nexport const u = substanceUrl([...A]);"],
    ['a mutated array', "const A = ['switch/switch'];\nA.push('radio/radio');\nexport const u = substanceUrl(A);"],
    ['an empty array', 'export const u = substanceUrl([]);'],
    ['two arguments', "export const u = substanceUrl('switch/switch', 'radio/radio');"],
    ['a module with no source', "export const u = substanceUrl('switch/missing');"],
    ['a module path with .js', "export const u = substanceUrl('switch/switch.js');"],
  ]) {
    const r = scratch({ [spec]: t => `${t}\n${line}\n` }, ['packages/substance/src/switch/internal/switch.ts']);
    assert.ok(r.problems.length > 0, label);
    // Each is a breach of the loading rule itself, not only a load outside switch's entry.
    assert.ok(r.problems.some(p => !/: loads radio\//.test(p) && !/not in its entries$/.test(p)), `${label}: ${r.problems.join('; ')}`);
    if (/argument|array variable|spread|mutated|empty array|two arguments/.test(label)) {
      assert.ok(r.problems.some(p => p.includes('calls substanceUrl with other than a string literal or a literal array of them')), label);
    }
    assert.equal(r.effect, 'all', label);
    assert.match(r.reasons.at(-1).reason, /^the component map does not match the specs/, label);
  }
  // A fixture names a module only by a literal import (static, or import() with a literal).
  const fixture = 'tests/product/fixtures/switch-wrong-hover.js';
  for (const [label, line] of [
    ['a library URL as a value', "export const u = '/lib/substance/radio/radio.js';"],
    ['import() on a concatenation', "await import('/lib/substance/' + 'radio/radio.js');"],
    ['import() on a template', 'await import(`/lib/substance/switch/switch.js`);'],
    ['the library path in a comment', '// /lib/substance/radio/radio.js'],
  ]) {
    const r = scratch({ [fixture]: t => `${t}\n${line}\n` }, ['packages/substance/src/switch/internal/switch.ts']);
    assert.ok(r.problems.length > 0, label);
    assert.equal(r.effect, 'all', label);
  }
  // A literal call or a literal array call resolves (each module must exist); so does a fixture's literal import().
  const ok = scratch({ [spec]: t => `${t}\nexport const u = [substanceUrl('switch/switch'), ...substanceUrl(['switch/class', 'switch/switch'])];\n`,
    [fixture]: t => `${t}\nawait import('/lib/substance/switch/switch.js');\n` }, ['packages/substance/src/switch/internal/switch.ts']);
  assert.deepEqual(ok.problems, []);
  assert.deepEqual(ok.effect, specsOf('switch'));
  const orphanFixture = 'tests/product/fixtures/nobody-wrong.js';
  const r = scratch({ [orphanFixture]: "import '/lib/substance/radio/class.js';\n" }, ['packages/substance/src/switch/internal/switch.ts']);
  assert.ok(r.problems.includes('fixtures/nobody-wrong.js: named by no spec'));
  assert.equal(r.effect, 'all');
  // No real product module names the library path but through the helper or a fixture's literal import.
  assert.deepEqual(mapProblems(root, map), []);
});

// The command line in a scratch repository holding the files the selection reads: a change to one component selects it;
// anything it cannot read selects every spec. The result goes to --out; the log names each path's effect.
test('the command line diffs the merge base and writes the selection, or every spec when it cannot', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'substance-select-cli-'));
  try {
    for (const d of ['tests/product', 'packages/substance/src', 'packages/docs/src', 'packages/docs/pages']) cpSync(path.join(root, d), path.join(dir, d), { recursive: true });
    const git = (...a) => spawnSync('git', ['-C', dir, '-c', 'user.name=t', '-c', `user.email=${['t', 'users.noreply.github.com'].join('@')}`, ...a], { encoding: 'utf8' });
    git('init', '-q'); git('add', '-A'); git('commit', '-qm', 'base');
    const base = git('rev-parse', 'HEAD').stdout.trim();
    writeFileSync(path.join(dir, 'packages/substance/src/switch/internal/switch.ts'), `${read('packages/substance/src/switch/internal/switch.ts')}// changed\n`);
    writeFileSync(path.join(dir, 'provenance.json'), '{}\n');
    git('add', '-A'); git('commit', '-qm', 'head');
    const head = git('rev-parse', 'HEAD').stdout.trim();
    const cli = args => {
      const out = path.join(dir, 'selection.json');
      rmSync(out, { force: true });
      const r = spawnSync(process.execPath, [path.join(root, 'scripts/ci/select-specs.mjs'), ...args, '--out', out], { cwd: dir, encoding: 'utf8' });
      assert.equal(r.status, 0);
      return { log: r.stdout, selection: JSON.parse(readFileSync(out, 'utf8')) };
    };
    const ok = cli(['--base', base, '--head', head]);
    assert.deepEqual(ok.selection, { all: false, specs: specsOf('switch') });
    assert.match(ok.log, /^select: packages\/substance\/src\/switch\/internal\/switch\.ts: switch \(reached from these components' specs\)\nselect: provenance\.json: none \(read by no product spec\)\nselect: \d+ specs: /);
    for (const args of [['--base', base, '--head', base], ['--base', head, '--head', base], ['--base', 'f'.repeat(40), '--head', head],
      ['--base', base.toUpperCase(), '--head', head], ['--base', base], ['--head', head, '--base', base]]) {
      assert.deepEqual(cli(args).selection, { all: true }, args.join(' '));
    }
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('product matrix: every spec is twenty legs, Firefox eight and Chromium and WebKit six, named as the jobs are', () => {
  const all = legs(FULL).include;
  assert.equal(all.length, 20);
  assert.deepEqual(all.map(l => `browser (${l.engine}, shard ${l.shard} of ${l.of})`), [
    ...[1, 2, 3, 4, 5, 6].map(s => `browser (chromium, shard ${s} of 6)`),
    ...[1, 2, 3, 4, 5, 6, 7, 8].map(s => `browser (firefox, shard ${s} of 8)`),
    ...[1, 2, 3, 4, 5, 6].map(s => `browser (webkit, shard ${s} of 6)`),
  ]);
  for (const l of all) assert.deepEqual(Object.keys(l), ['engine', 'shard', 'of']);
  assert.deepEqual(plan(null, {}), { matrix: legs(FULL), specs: '' });
  const r = spawnSync(process.execPath, [path.join(root, 'scripts/ci/product-matrix.mjs')], { cwd: root, encoding: 'utf8' });
  assert.equal(r.status, 0);
  assert.equal(r.stdout, `matrix=${JSON.stringify(legs(FULL))}\nspecs=\n`);
  assert.equal(r.stderr, 'product-matrix: every spec; shards chromium 6, firefox 8, webkit 6\n');
});

test('product matrix: a selection runs no shard longer than a full run\'s, at least one per engine and none below the minimum', () => {
  assert.equal(shardsFor(17, 5000, 6), 1);
  assert.equal(shardsFor(900, 5000, 6), 2);
  assert.equal(shardsFor(834, 5000, 6), 1);
  assert.equal(shardsFor(835, 5000, 6), 2);
  assert.equal(shardsFor(4999, 5000, 8), 8);
  assert.equal(shardsFor(5000, 5000, 6), 6);
  assert.equal(shardsFor(16, 20, 8), 2, 'never below eight tests a shard');
  for (const [selected, total] of [[0, 10], [11, 10], [1.5, 10], [-1, 10]]) assert.equal(shardsFor(selected, total, 6), 6);
  const counts = Object.fromEntries(['chromium', 'firefox', 'webkit'].map(e => [e, { 'a.spec.mjs': 400, 'b.spec.mjs': 4600 }]));
  const p = plan(['a.spec.mjs'], counts);
  assert.equal(p.specs, 'a.spec.mjs');
  assert.deepEqual(p.matrix.include.map(l => `${l.engine} ${l.shard}/${l.of}`), ['chromium 1/1', 'firefox 1/1', 'webkit 1/1']);
  // Too few tests for one shard: every spec, in the full matrix.
  assert.deepEqual(plan(['a.spec.mjs'], { ...counts, webkit: { 'a.spec.mjs': 7, 'b.spec.mjs': 4600 } }), { matrix: legs(FULL), specs: '' });
  const report = { suites: [{ file: 'a.spec.mjs', specs: [{ file: 'a.spec.mjs', tests: [{ projectName: 'webkit' }, { projectName: 'chromium' }] }],
    suites: [{ specs: [{ file: 'b.spec.mjs', tests: [{ projectName: 'webkit' }] }] }] }] };
  assert.deepEqual(countTests(report), { chromium: { 'a.spec.mjs': 1 }, firefox: {}, webkit: { 'a.spec.mjs': 1, 'b.spec.mjs': 1 } });
  assert.throws(() => countTests({ suites: [{ specs: [{ file: 'a.spec.mjs', tests: [{ projectName: 'opera' }] }] }] }));
  assert.throws(() => countTests({ suites: [{ specs: [{ tests: [{ projectName: 'webkit' }] }] }] }));
  // A selection is used only when it is a valid partial selection of existing specs with the always set.
  const existing = ['a.spec.mjs', 'b.spec.mjs', ...ALWAYS];
  const good = { all: false, specs: ['a.spec.mjs', ...ALWAYS] };
  assert.deepEqual(parseSelection(JSON.stringify(good), existing), [...good.specs].sort());
  // An always-run spec that does not exist (yet) is not required.
  const fewer = existing.filter(n => n !== ALWAYS[0]);
  assert.deepEqual(parseSelection(JSON.stringify({ all: false, specs: ['a.spec.mjs', ...ALWAYS.slice(1)] }), fewer), ['a.spec.mjs', ...ALWAYS.slice(1)].sort());
  assert.equal(parseSelection(JSON.stringify({ all: false, specs: ['a.spec.mjs', ...ALWAYS.slice(2)] }), existing), null);
  for (const bad of ['', '{', 'null', JSON.stringify({ all: true }), JSON.stringify({ ...good, all: 'false' }), JSON.stringify({ ...good, extra: 1 }),
    JSON.stringify({ all: false, specs: [] }), JSON.stringify({ all: false, specs: ['a.spec.mjs'] }), JSON.stringify({ all: false, specs: existing }),
    JSON.stringify({ all: false, specs: ['c.spec.mjs', ...ALWAYS] }), JSON.stringify({ all: false, specs: ['a.spec.mjs', 'a.spec.mjs', ...ALWAYS] }),
    JSON.stringify({ all: false, specs: ['../a.spec.mjs', ...ALWAYS] }), JSON.stringify({ all: false, specs: 'a.spec.mjs' })]) {
    assert.equal(parseSelection(bad, existing), null, bad);
  }
});
