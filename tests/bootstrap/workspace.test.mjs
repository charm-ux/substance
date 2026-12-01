import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { devNull, tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = rel => readFileSync(join(root, rel), 'utf8');
const json = rel => JSON.parse(read(rel));

test('root package is private and pins tooling', () => {
  const pkg = json('package.json');
  assert.equal(pkg.private, true);
  assert.equal(pkg.packageManager, 'pnpm@9.15.9');
  assert.equal(pkg.engines.node, '24.22.1');
  assert.equal(pkg.devDependencies['@changesets/cli'], '2.29.8');
  assert.equal(pkg.devDependencies.typescript, '5.9.3');
  assert.equal(pkg.devDependencies['@playwright/test'], '1.64.1');
  assert.equal(pkg.license, 'Apache-2.0');
});

test('root scripts are limited and have no lifecycle or publish hooks', () => {
  const { scripts } = json('package.json');
  assert.match(scripts.test, /node --test/);
  assert.match(scripts.test, /tests/);
  assert.match(scripts.changeset, /changeset/);
  assert.match(scripts['changeset:status'], /changeset status/);
  assert.match(scripts['changeset:version'], /changeset version/);
  for (const [name, cmd] of Object.entries(scripts)) {
    assert.doesNotMatch(name, /^(pre|post)|^(prepare|prepublish|publish|release|version)$/);
    assert.doesNotMatch(cmd, /publish|changeset tag|npm version/);
  }
});

test('.nvmrc pins Node', () => {
  assert.equal(read('.nvmrc').trim(), '24.22.1');
});

test('workspace file lists packages', () => {
  assert.match(read('pnpm-workspace.yaml'), /packages\/\*/);
});

test('lockfile exists', () => {
  assert.ok(existsSync(join(root, 'pnpm-lock.yaml')));
});

// The package's import surface follows @material/web 2.5.0, which has no exports map and publishes every module by path:
// each module is importable as @charm-ux/substance/<path>.js. The package root (the generated barrel re-exporting all.js) is
// a Substance extension; @material/web has no root entry.
const substanceExports = {
  '.': { types: './dist/index.d.ts', import: './dist/index.js' },
  './*.js': { types: './dist/*.d.ts', import: './dist/*.js' },
  './custom-elements.json': './custom-elements.json',
  './package.json': './package.json',
};

function checkSubstancePackage(pkg) {
  assert.equal(pkg.name, '@charm-ux/substance');
  assert.equal(pkg.private, true);
  assert.equal(pkg.license, 'Apache-2.0');
  assert.equal(pkg.type, 'module');
  assert.equal(pkg.bin, undefined);
  assert.equal(pkg.main, './dist/index.js');
  assert.equal(pkg.types, './dist/index.d.ts');
  assert.deepEqual(pkg.exports, substanceExports);
  assert.deepEqual(pkg.files, ['dist', 'custom-elements.json', 'THIRD_PARTY_NOTICES.md']);
  // Exact pins. @lit/context (@material/web 2.5.0 depends on it) and lit 3.3.3 (the components import lit directly, as
  // @material/web does; the same version core resolves, so one copy) are the approved additions to core.
  // @material/web declares no side-effect-free modules, so neither does Substance.
  assert.deepEqual(pkg.dependencies, { '@charm-ux/core': '0.5.2', '@lit/context': '1.1.6', lit: '3.3.3' });
  assert.equal(pkg.sideEffects, undefined);
  for (const [name, version] of Object.entries(pkg.devDependencies ?? {})) assert.match(version, /^\d+\.\d+\.\d+$/, name);
  for (const [name, command] of Object.entries(pkg.scripts ?? {})) {
    assert.doesNotMatch(name, /^(pre|post)|^(prepare|publish|release|version)$/);
    assert.doesNotMatch(command, /publish|changeset tag|npm version/);
  }
}

test('substance package keeps identity, privacy, license, import surface and publication locks', () => {
  const pkg = json('packages/substance/package.json');
  checkSubstancePackage(pkg);
  for (const unsafe of [{ private: false }, { license: 'MIT' }, { name: '@material/web' },
    { exports: { ...substanceExports, './scratch': './.airig/private.txt' } }, { exports: { ...substanceExports, './react': './dist/react/index.js' } },
    { files: ['dist', '.airig'] }, { scripts: { publish: 'npm publish' } },
    { dependencies: { '@charm-ux/core': '^0.5.2', '@lit/context': '1.1.6', lit: '3.3.3' } },
    { dependencies: { '@charm-ux/core': '0.5.2', '@lit/context': '^1.1.6', lit: '3.3.3' } },
    { dependencies: { '@charm-ux/core': '0.5.2', '@lit/context': '1.1.6', lit: '^3.3.3' } },
    { dependencies: { '@charm-ux/core': '0.5.2', '@lit/context': '1.1.6' } },
    { dependencies: { '@charm-ux/core': '0.5.2', '@lit/context': '1.1.6', lit: '3.3.3', react: '19.2.0' } },
    { dependencies: { '@charm-ux/core': '0.5.2', '@lit/context': '1.1.6', lit: '3.3.3', tslib: '2.8.1' } }, { sideEffects: false }]) {
    assert.throws(() => checkSubstancePackage({ ...pkg, ...unsafe }), undefined, JSON.stringify(unsafe));
  }
});

test('substance builds only the Material surface: no React, CDN, autoloader, translations or theme CSS outputs', () => {
  const pkg = json('packages/substance/package.json');
  const text = [JSON.stringify(pkg), read('packages/substance/custom-elements-manifest.config.mjs')].join('\n');
  assert.doesNotMatch(text, /react|jsx|cdn|autoload|translations|themes\//i);
  assert.match(pkg.scripts.build, /sync\.mjs barrel && tsc -p tsconfig\.json && pnpm run analyze && node \.\.\/\.\.\/scripts\/sync\.mjs notices packages\/substance\/THIRD_PARTY_NOTICES\.md$/);
});

// all.ts and common.ts import and re-export each landed component module, as @material/web/all.js and common.js do (only
// modules the Material entry has).
test('all.ts and common.ts register and re-export landed components as @material/web/all.js and common.js do', () => {
  const code = f => read(`packages/substance/src/${f}`).replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '').trim();
  for (const entry of ['all', 'common']) {
    const statements = code(`${entry}.ts`).split(';').map(x => x.trim()).filter(Boolean);
    const imports = statements.filter(x => x.startsWith('import ')).map(x => /^import '(\.\/[\w/-]+\.js)'$/.exec(x)?.[1]);
    const exports = statements.filter(x => x.startsWith('export ')).map(x => /^export \* from '(\.\/[\w/-]+\.js)'$/.exec(x)?.[1]);
    assert.equal(imports.length + exports.length, statements.length, `${entry}: only side-effect imports and star re-exports`);
    assert.ok(imports.length > 0 && imports.every(Boolean) && exports.every(Boolean), entry);
    assert.deepEqual(exports, imports, entry);
    const material = read(`node_modules/@material/web/${entry}.js`);
    for (const m of imports) assert.ok(material.includes(`import '${m}';`) && material.includes(`export * from '${m}';`), `${entry}: ${m}`);
  }
});

test('docs package is private, builds the library first, and depends on the workspace package', () => {
  const pkg = json('packages/docs/package.json');
  assert.equal(pkg.name, '@substance/docs');
  assert.equal(pkg.private, true);
  assert.equal(pkg.license, 'Apache-2.0');
  assert.equal(pkg.dependencies['@charm-ux/substance'], 'workspace:*');
  assert.match(pkg.scripts.build, /^pnpm --filter @charm-ux\/substance run build && /);
  for (const [name, version] of Object.entries({ ...pkg.dependencies, ...pkg.devDependencies })) {
    if (name !== '@charm-ux/substance') assert.match(version, /^\d+\.\d+\.\d+$/, name);
  }
  assert.match(read('packages/docs/pages/index.ts'), /<h1>Substance<\/h1>/);
});

test('changelog is heading-only', () => {
  assert.equal(read('packages/substance/CHANGELOG.md').trim(), '# @charm-ux/substance');
});

test('gitignore ignores scratch and does not conceal tracked security files', () => {
  const scratch = mkdtempSync(join(tmpdir(), 'substance-ws-'));
  const env = { ...process.env, HOME: scratch, XDG_CONFIG_HOME: scratch, GIT_CONFIG_GLOBAL: devNull, GIT_CONFIG_SYSTEM: devNull, GIT_CONFIG_NOSYSTEM: '1' };
  const ignored = p => {
    const res = spawnSync('git', ['check-ignore', '--no-index', '-q', p], { cwd: root, env });
    assert.equal(res.error, undefined);
    assert.ok(res.status === 0 || res.status === 1, 'git check-ignore failed');
    return res.status === 0;
  };
  for (const p of ['.airig/x.md', '.worktrees/x/y', 'node_modules/x/y.js', 'dist/x.js', 'coverage/x', '.env', '.env.local', 'pkg.tgz', '.cache/x']) {
    assert.ok(ignored(p), `${p} should be ignored`);
  }
  // Build output derived from the component sources; never committed, so parallel component branches never edit them.
  for (const p of ['packages/substance/src/index.ts', 'packages/substance/custom-elements.json', 'packages/substance/THIRD_PARTY_NOTICES.md',
    'packages/docs/public/THIRD_PARTY_NOTICES.md']) {
    assert.ok(ignored(p), `${p} is derived at build time and should be ignored`);
  }
  for (const p of [
    'AGENTS.md', 'package.json', 'pnpm-lock.yaml', '.npmrc', '.nvmrc', '.gitignore', '.changeset/config.json',
    'security/policy.json', 'security/gitleaks-checksums.json', 'scripts/security/privacy.mjs', '.githooks/pre-commit',
    '.github/workflows/ci.yml', 'tests/security/privacy.test.mjs', 'docs/contributing.md', 'packages/substance/package.json',
    'packages/substance/CHANGELOG.md', 'THIRD_PARTY_NOTICES.md', '.gitattributes',
    'packages/substance/src/components/button/button.ts',
  ]) {
    assert.ok(!ignored(p), `${p} must not be ignored`);
  }
});

const SHA = /^sha512-[A-Za-z0-9+/]{86}==$/;
export function lockProblems(text) {
  const problems = [];
  if (/tarball:/.test(text)) problems.push('tarball endpoint');
  if (/https?:\/\//.test(text.replace(/https:\/\/registry\.npmjs\.org\//g, ''))) problems.push('non-public url');
  const res = text.split('\n').filter(l => /^\s+resolution:/.test(l));
  if (res.length === 0) problems.push('no resolutions');
  for (const l of res) {
    const m = /integrity: ([^,}\s]+)/.exec(l);
    if (!m || !SHA.test(m[1])) problems.push('weak or missing integrity');
  }
  return problems;
}

test('lockfile has no custom endpoints and only sha512 integrity', () => {
  assert.deepEqual(lockProblems(read('pnpm-lock.yaml')), []);
});

test('lockfile validator rejects bad inputs (negative controls)', () => {
  const host = ['feed', 'example', 'test'].join('.');
  const good = 'x@1:\n    resolution: {integrity: sha512-' + 'A'.repeat(86) + '==}\n';
  assert.deepEqual(lockProblems(good), []);
  assert.ok(lockProblems(good.replace('}', `, tarball: https://${host}/x.tgz}`)).includes('tarball endpoint'));
  assert.ok(lockProblems(good + `  # https://${host}/\n`).includes('non-public url'));
  assert.ok(lockProblems(good.replace(/sha512-A+==/, 'md5-' + 'A'.repeat(22) + '==')).includes('weak or missing integrity'));
  assert.ok(lockProblems(good.replace(/sha512-A+==/, 'sha1-' + 'A'.repeat(27) + '=')).includes('weak or missing integrity'));
  assert.ok(lockProblems('x@1:\n    resolution: {}\n').includes('weak or missing integrity'));
  assert.ok(lockProblems('').includes('no resolutions'));
});

test('.npmrc pins the public registry and carries no auth or other registries', () => {
  const lines = read('.npmrc').split('\n').map(l => l.trim()).filter(l => l && !l.startsWith('#'));
  assert.deepEqual(lines, ['registry=https://registry.npmjs.org/']);
});

test('AGENTS.md documents the contributor policy', () => {
  const text = read('AGENTS.md');
  for (const re of [
    /worktree/i,
    /relative path/i,
    /\.airig/,
    /noreply/,
    /no bypass|never bypass|do not bypass/i,
    /--no-verify/,
    /human review/i,
    /privacy\.mjs/,
    /gitleaks\.mjs/,
    /git-privacy\.mjs/,
    /stop/i,
  ]) {
    assert.match(text, re);
  }
});

test('committed scaffold files contain no machine paths', () => {
  const home = ['/Us', 'ers/'].join('');
  const linux = ['/ho', 'me/'].join('');
  for (const f of ['AGENTS.md', '.gitignore', 'package.json', 'pnpm-workspace.yaml', '.changeset/config.json', '.changeset/README.md',
    'packages/substance/package.json', 'packages/docs/package.json']) {
    const t = read(f);
    assert.ok(!t.includes(home) && !t.includes(linux), f);
  }
});
