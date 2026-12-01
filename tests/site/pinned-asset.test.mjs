// The one binary file the docs site ships, the pinned Material Symbols Outlined font (scripts/site/pinned-asset.mjs): the
// installed file is the pinned, reviewed font (its hash, length and the four variable axes md-icon's docs rely on), and the
// exception for it in the site and build-output checks applies to exactly those bytes at exactly its paths. Every
// negative fails closed.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { devNull, tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { brotliDecompressSync } from 'node:zlib';
import { SHARED, buildDigest, collect } from '../../scripts/ci/build-output.mjs';
import { scanBuildOutput } from '../../scripts/ci/scan-build-output.mjs';
import { BUILD_OUTPUT_LOCATIONS, PINNED_FONT, assertPinnedBytes, isPinnedBuildPath, isPinnedPath } from '../../scripts/site/pinned-asset.mjs';
import { collectSource, prepareSite, privacyScan, requiredFiles } from '../../scripts/site/prepare.mjs';
import { snapshotTree } from '../../scripts/site/tested.mjs';
import { readPinnedFont } from '../../scripts/sync.mjs';

const realRoot = fileURLToPath(new URL('../..', import.meta.url));
const FONT = readFileSync(createRequire(path.join(realRoot, 'packages/docs/package.json')).resolve(PINNED_FONT.source));
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const SHA = 'a'.repeat(40);

// Bytes with the font's length and signature but other content.
function lookalike() {
  const bytes = Buffer.from(FONT);
  bytes[bytes.length - 1] ^= 1;
  return bytes;
}
// A small binary file: the WOFF2 signature and control bytes.
const SMALL_BINARY = Buffer.concat([Buffer.from('wOF2'), Buffer.from([0, 1, 0, 0, 0, 0, 0, 0x7f, 0xff, 0xfe])]);

// The table directory and decompressed tables of a WOFF2 file, as stored (transformed tables are not reconstructed; only
// the untransformed fvar and name tables are read).
const TAGS = ['cmap', 'head', 'hhea', 'hmtx', 'maxp', 'name', 'OS/2', 'post', 'cvt ', 'fpgm', 'glyf', 'loca', 'prep', 'CFF ', 'VORG',
  'EBDT', 'EBLC', 'gasp', 'hdmx', 'kern', 'LTSH', 'PCLT', 'VDMX', 'vhea', 'vmtx', 'BASE', 'GDEF', 'GPOS', 'GSUB', 'EBSC', 'JSTF',
  'MATH', 'CBDT', 'CBLC', 'COLR', 'CPAL', 'SVG ', 'sbix', 'acnt', 'avar', 'bdat', 'bloc', 'bsln', 'cvar', 'fdsc', 'feat', 'fmtx',
  'fvar', 'gvar', 'hsty', 'just', 'lcar', 'mort', 'morx', 'opbd', 'prop', 'trak', 'Zapf', 'Silf', 'Glat', 'Gloc', 'Feat', 'Sill'];
function woff2Tables(b) {
  assert.equal(b.toString('latin1', 0, 4), 'wOF2');
  const numTables = b.readUInt16BE(12);
  const compressed = b.readUInt32BE(20);
  let p = 48;
  const base128 = () => {
    let v = 0;
    for (let i = 0; i < 5; i++) {
      const x = b[p++];
      v = v * 128 + (x & 0x7f);
      if (!(x & 0x80)) return v;
    }
    throw new Error('bad UIntBase128');
  };
  const dir = [];
  for (let i = 0; i < numTables; i++) {
    const flags = b[p++];
    let tag = TAGS[flags & 63];
    if ((flags & 63) === 63) { tag = b.toString('latin1', p, p + 4); p += 4; }
    const transform = flags >> 6;
    let length = base128();
    // A transformed table (glyf and loca with version 0, any other table with a non-zero one) is stored at its transformLength.
    const transformed = (tag === 'glyf' || tag === 'loca') ? transform === 0 : transform !== 0;
    if (transformed) length = base128();
    dir.push({ tag, length });
  }
  const data = brotliDecompressSync(b.subarray(p, p + compressed));
  const tables = {};
  let offset = 0;
  for (const { tag, length } of dir) { tables[tag] = data.subarray(offset, offset + length); offset += length; }
  return tables;
}
function axes(fvar) {
  const first = fvar.readUInt16BE(4);
  const count = fvar.readUInt16BE(8);
  const size = fvar.readUInt16BE(10);
  const fixed = o => fvar.readInt32BE(o) / 65536;
  return Array.from({ length: count }, (_, i) => {
    const o = first + i * size;
    return [fvar.toString('latin1', o, o + 4), fixed(o + 4), fixed(o + 8), fixed(o + 12)];
  });
}
function names(name) {
  const count = name.readUInt16BE(2);
  const strings = name.readUInt16BE(4);
  const out = {};
  for (let i = 0; i < count; i++) {
    const r = 6 + i * 12;
    if (name.readUInt16BE(r) !== 3) continue;
    const s = name.subarray(strings + name.readUInt16BE(r + 10), strings + name.readUInt16BE(r + 10) + name.readUInt16BE(r + 8));
    out[name.readUInt16BE(r + 6)] = String.fromCharCode(...Array.from({ length: s.length / 2 }, (_, k) => s.readUInt16BE(k * 2)));
  }
  return out;
}

test('the installed font is the pinned one: its length, signature and SHA-256', () => {
  assert.equal(PINNED_FONT.rel, 'fonts/material-symbols-outlined.woff2');
  assert.equal(FONT.length, 4025760);
  assert.equal(sha256(FONT), '35a85f8178042c67bed7c25b254a889ff77aa534462b92eb9e9d038fdd654dfc');
  assert.equal(PINNED_FONT.size, FONT.length);
  assert.equal(PINNED_FONT.sha256, sha256(FONT));
  assert.ok(Object.isFrozen(PINNED_FONT));
  assert.equal(assertPinnedBytes(FONT), true);
  assert.ok(readPinnedFont().equals(FONT), 'the docs build copies exactly these bytes');
  assert.ok(readPinnedFont(realRoot, 'root').equals(FONT), 'the harness serves exactly these bytes, from the root devDependency');
  assert.throws(() => readPinnedFont(realRoot, 'substance'), /unknown importer/);
});

test('the pinned font is the variable Material Symbols Outlined, version 2.983, with its four axes', () => {
  const tables = woff2Tables(FONT);
  assert.deepEqual(axes(tables.fvar), [['FILL', 0, 0, 1], ['GRAD', -50, 0, 200], ['opsz', 20, 24, 48], ['wght', 100, 400, 700]]);
  const n = names(tables.name);
  assert.equal(n[1], 'Material Symbols Outlined');
  assert.equal(n[5], 'Version 2.983');
});

test('assertPinnedBytes fails closed on a wrong length, signature or hash', () => {
  assert.throws(() => assertPinnedBytes(FONT.subarray(0, FONT.length - 1)), /pinned-asset-size/);
  assert.throws(() => assertPinnedBytes(Buffer.concat([FONT, Buffer.from([0])])), /pinned-asset-size/);
  assert.throws(() => assertPinnedBytes(SMALL_BINARY), /pinned-asset-size/);
  const unsigned = Buffer.from(FONT);
  unsigned.write('wOFF', 0, 'latin1');
  assert.throws(() => assertPinnedBytes(unsigned), /pinned-asset-signature/);
  assert.throws(() => assertPinnedBytes(lookalike()), /pinned-asset-hash/);
  assert.throws(() => assertPinnedBytes('wOF2'), /pinned-asset-size/);
  // Right hash, wrong length: not constructible for the real font, so with a pin of the small file's hash and another length.
  assert.throws(() => assertPinnedBytes(SMALL_BINARY, { ...PINNED_FONT, sha256: sha256(SMALL_BINARY), size: SMALL_BINARY.length + 1 }),
    /pinned-asset-size/);
  assert.equal(assertPinnedBytes(SMALL_BINARY, { ...PINNED_FONT, sha256: sha256(SMALL_BINARY), size: SMALL_BINARY.length }), true);
});

test('the exception names one site path and the two static sites of the build output, nothing else', () => {
  assert.equal(isPinnedPath(PINNED_FONT.rel), true);
  for (const rel of ['fonts/other.woff2', `x/${PINNED_FONT.rel}`, `${PINNED_FONT.rel}.txt`, '/fonts/material-symbols-outlined.woff2',
    'fonts/Material-Symbols-Outlined.woff2']) assert.equal(isPinnedPath(rel), false, rel);
  assert.deepEqual(BUILD_OUTPUT_LOCATIONS, ['docs/static/fonts/material-symbols-outlined.woff2', 'docs/static-prefixed/fonts/material-symbols-outlined.woff2']);
  for (const rel of ['docs/client/fonts/material-symbols-outlined.woff2', PINNED_FONT.rel, 'substance/fonts/material-symbols-outlined.woff2'])
    assert.equal(isPinnedBuildPath(rel), false, rel);
});

// A minimal built site with the fixed required files, the closure that records its bundle, and the font.
function site({ font = FONT } = {}) {
  const dir = mkdtempSync(path.join(tmpdir(), 'substance-site-'));
  const write = (rel, bytes) => {
    mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    writeFileSync(path.join(dir, rel), bytes);
  };
  for (const rel of requiredFiles()) write(rel, rel.endsWith('.html') ? '<!doctype html>\n' : rel.endsWith('.md') ? '# notices\n' : '/* x */\n');
  if (font) write(PINNED_FONT.rel, font);
  const closure = { files: requiredFiles().filter(r => r.startsWith('_litro/')).map(r => ({ file: r.slice('_litro/'.length), sha256: sha256(readFileSync(path.join(dir, r))) })) };
  return { dir, write, closure };
}

test('site collection stages the pinned font as its only binary file', () => {
  const s = site();
  try {
    const { staged } = collectSource(s.dir, s.closure, requiredFiles());
    const font = staged.filter(f => f.kind === 'pinned');
    assert.deepEqual(font.map(f => f.rel), [PINNED_FONT.rel]);
    assert.ok(font[0].bytes.equals(FONT));
    // The site without the font still collects (the font is not required), and the text files are unchanged by it.
    const bare = site({ font: null });
    try { assert.equal(collectSource(bare.dir, bare.closure, requiredFiles()).staged.some(f => f.kind === 'pinned'), false); }
    finally { rmSync(bare.dir, { recursive: true, force: true }); }
  } finally { rmSync(s.dir, { recursive: true, force: true }); }
});

test('site collection fails closed on every other binary or font', () => {
  const cases = [
    ['same path, wrong hash', s => s.write(PINNED_FONT.rel, lookalike()), /pinned-asset-hash/],
    ['same path, shorter', s => s.write(PINNED_FONT.rel, FONT.subarray(0, 1024)), /pinned-asset-size/],
    ['same path, longer', s => s.write(PINNED_FONT.rel, Buffer.concat([FONT, Buffer.from([0])])), /file-too-large/],
    ['same path, small binary', s => s.write(PINNED_FONT.rel, SMALL_BINARY), /pinned-asset-size/],
    ['right bytes at another path', s => s.write('fonts/other.woff2', FONT), /unexpected-file/],
    ['right bytes at the site root', s => s.write('material-symbols-outlined.woff2', FONT), /unexpected-file/],
    ['a second binary next to the font', s => s.write('fonts/second.woff2', SMALL_BINARY), /unexpected-file/],
    ['a renamed text file containing binary', s => s.write('about/index.html', SMALL_BINARY), /not-utf8|control-characters/],
    ['the font renamed as a page', s => s.write('about/index.html', FONT), /file-too-large/],
  ];
  for (const [name, change, error] of cases) {
    const s = site();
    try {
      change(s);
      assert.throws(() => collectSource(s.dir, s.closure, requiredFiles()), error, name);
    } finally { rmSync(s.dir, { recursive: true, force: true }); }
  }
});

test('the tested-site snapshot reads the pinned font at its path and fails closed on anything else there', () => {
  const s = site();
  try {
    const files = snapshotTree(s.dir);
    assert.deepEqual(files.find(f => f.rel === PINNED_FONT.rel), { rel: PINNED_FONT.rel, sha256: PINNED_FONT.sha256, size: PINNED_FONT.size });
    s.write(PINNED_FONT.rel, lookalike());
    assert.throws(() => snapshotTree(s.dir), /pinned-asset-hash/);
    s.write(PINNED_FONT.rel, SMALL_BINARY);
    assert.throws(() => snapshotTree(s.dir), /pinned-asset-size/);
    s.write(PINNED_FONT.rel, Buffer.concat([FONT, Buffer.from([0])]));
    assert.throws(() => snapshotTree(s.dir), /file-too-large/);
    s.write(PINNED_FONT.rel, FONT);
    s.write('fonts/other.woff2', FONT);
    assert.throws(() => snapshotTree(s.dir), /file-too-large/, 'the exception does not follow the bytes to another path');
  } finally { rmSync(s.dir, { recursive: true, force: true }); }
});

test('the privacy scan takes the pinned hash for the font at its locations, and reads everything else as text', async () => {
  const build = { pinnedAt: isPinnedBuildPath };
  await privacyScan([{ rel: PINNED_FONT.rel, bytes: FONT }], realRoot);
  for (const rel of BUILD_OUTPUT_LOCATIONS) await privacyScan([{ rel, bytes: FONT }], realRoot, undefined, build);
  // Each context accepts only its own locations: a site does not take the build labels, the build output not the site path.
  for (const rel of BUILD_OUTPUT_LOCATIONS) {
    await assert.rejects(privacyScan([{ rel, bytes: FONT }], realRoot), /privacy-scan-incomplete/, rel);
  }
  await assert.rejects(privacyScan([{ rel: PINNED_FONT.rel, bytes: FONT }], realRoot, undefined, build), /privacy-scan-incomplete/);
  await assert.rejects(privacyScan([{ rel: PINNED_FONT.rel, bytes: lookalike() }], realRoot), /pinned-asset-hash/);
  await assert.rejects(privacyScan([{ rel: BUILD_OUTPUT_LOCATIONS[1], bytes: SMALL_BINARY }], realRoot, undefined, build), /pinned-asset-size/);
  await assert.rejects(privacyScan([{ rel: 'fonts/other.woff2', bytes: FONT }], realRoot), /privacy-scan-incomplete/);
  await assert.rejects(privacyScan([{ rel: 'docs/client/fonts/material-symbols-outlined.woff2', bytes: FONT }], realRoot), /privacy-scan-incomplete/);
  await assert.rejects(privacyScan([{ rel: 'index.html', bytes: SMALL_BINARY }], realRoot), /privacy-scan-incomplete/);
  // A text file at the pinned path is not the font.
  await assert.rejects(privacyScan([{ rel: PINNED_FONT.rel, bytes: Buffer.from('text\n') }], realRoot), /pinned-asset-size/);
});

// Every shared tree and file of the build output, each with one small text file, plus the font in both static sites.
function buildOutput(font = FONT) {
  const root = mkdtempSync(path.join(tmpdir(), 'substance-output-'));
  mkdirSync(path.join(root, 'security'));
  copyFileSync(path.join(realRoot, 'security/policy.json'), path.join(root, 'security/policy.json'));
  mkdirSync(path.join(root, '.airig/ci'), { recursive: true });
  for (const [rel] of SHARED) {
    const full = path.join(root, rel);
    if (path.extname(rel)) {
      mkdirSync(path.dirname(full), { recursive: true });
      writeFileSync(full, 'x\n');
    } else {
      mkdirSync(full, { recursive: true });
      writeFileSync(path.join(full, 'index.js'), 'export {};\n');
    }
  }
  for (const site of ['static', 'static-prefixed']) {
    mkdirSync(path.join(root, 'packages/docs/dist', site, 'fonts'), { recursive: true });
    writeFileSync(path.join(root, 'packages/docs/dist', site, PINNED_FONT.rel), font);
  }
  return root;
}
const listTree = dir => readdirSync(dir, { recursive: true, withFileTypes: true }).filter(e => e.isFile())
  .map(e => path.relative(dir, path.join(e.parentPath, e.name)).split(path.sep).join('/')).sort();

test('the build-output scan checks the font against its pin and leaves it out of the secret-scan mirror only', async () => {
  const root = buildOutput();
  try {
    const digest = buildDigest(collect(root), SHA);
    let mirrored;
    await scanBuildOutput(root, { expectDigest: digest, sourceSha: SHA, secrets: async mirror => { mirrored = listTree(mirror); } });
    assert.ok(mirrored.includes('docs/index.js') && mirrored.includes('substance/index.js'));
    assert.equal(mirrored.some(rel => rel.endsWith('.woff2')), false);
    // The upload still carries the font in both static sites.
    const staged = listTree(path.join(root, '.airig/ci/product-build'));
    for (const site of ['static', 'static-prefixed']) assert.ok(staged.includes(`docs/dist/${site}/${PINNED_FONT.rel}`), site);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('the build-output scan fails closed on other bytes at the font path, even when the privacy check is stubbed', async () => {
  for (const [font, error] of [[lookalike(), /pinned-asset-hash/], [SMALL_BINARY, /pinned-asset-size/]]) {
    const root = buildOutput(font);
    try {
      const digest = buildDigest(collect(root), SHA);
      await assert.rejects(scanBuildOutput(root, { expectDigest: digest, sourceSha: SHA, secrets: async () => {} }), error);
      await assert.rejects(scanBuildOutput(root, { expectDigest: digest, sourceSha: SHA, privacy: async () => {}, secrets: async () => {} }), error);
    } finally { rmSync(root, { recursive: true, force: true }); }
  }
  // The font's bytes anywhere else in the build output are scanned as text, and fail.
  const root = buildOutput();
  try {
    mkdirSync(path.join(root, 'packages/docs/dist/client'), { recursive: true });
    writeFileSync(path.join(root, 'packages/docs/dist/client/material-symbols-outlined.woff2'), FONT);
    await assert.rejects(scanBuildOutput(root, { expectDigest: buildDigest(collect(root), SHA), sourceSha: SHA, secrets: async () => {} }),
      /privacy-scan-incomplete/);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('site preparation ships the pinned font, scans every text file, and keeps the font out of the secret-scan mirror', async () => {
  const root = mkdtempSync(path.join(tmpdir(), 'substance-prepare-'));
  // A synthetic identity, generated at runtime.
  const email = ['fixture', 'example.invalid'].join('@');
  const env = { ...process.env, GIT_CONFIG_GLOBAL: devNull, GIT_CONFIG_NOSYSTEM: '1', GIT_AUTHOR_NAME: 'fixture', GIT_AUTHOR_EMAIL: email,
    GIT_COMMITTER_NAME: 'fixture', GIT_COMMITTER_EMAIL: email };
  const git = (...args) => assert.equal(spawnSync('git', ['-C', root, ...args], { env }).status, 0, args.join(' '));
  try {
    mkdirSync(path.join(root, 'security'));
    copyFileSync(path.join(realRoot, 'security/policy.json'), path.join(root, 'security/policy.json'));
    git('init', '-q');
    git('add', 'security/policy.json');
    git('commit', '-q', '-m', 'x');
    const sha = spawnSync('git', ['-C', root, 'rev-parse', 'HEAD'], { encoding: 'utf8', env }).stdout.trim();
    const prepare = async ({ font, runName }) => {
      const s = site({ font });
      try {
        const closure = { schema: 1, ...s.closure, modules: [{ kind: 'first-party', id: 'repo:packages/docs/app.ts' }],
          packages: [{ name: 'fixture-package', version: '1.0.0', license: 'MIT' }] };
        const closurePath = path.join(root, `closure-${runName}.json`);
        writeFileSync(closurePath, JSON.stringify(closure));
        const evidencePath = path.join(root, `evidence-${runName}.json`);
        writeFileSync(evidencePath, JSON.stringify({ schema: 1, status: 'passed', sourceSha: sha, base: '/substance', cleanSource: true,
          files: snapshotTree(s.dir), closureSha256: sha256(readFileSync(closurePath)) }));
        let mirrored = null;
        const scanned = [];
        const mit = 'Permission is hereby granted, free of charge, to any person.\nTHE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY.\n';
        const manifest = await prepareSite({ repoRoot: root, sourceDir: s.dir, closurePath, runDir: path.join(root, '.airig/site', runName),
          base: '/substance', expectSha: sha, testedEvidencePath: evidencePath, requireClean: false, scanners: {
            readLicense: () => mit,
            privacy: (text, label) => { scanned.push(label); return []; },
            secrets: async ({ target }) => { mirrored = listTree(target); return { findings: [], version: 'fixture', excluded: 0 }; },
          } });
        return { manifest, mirrored, scanned };
      } finally { rmSync(s.dir, { recursive: true, force: true }); }
    };
    const { manifest, mirrored, scanned } = await prepare({ font: FONT, runName: 'ok' });
    assert.deepEqual(manifest.files.find(f => f.rel === PINNED_FONT.rel), { rel: PINNED_FONT.rel, sha256: PINNED_FONT.sha256, size: PINNED_FONT.size });
    assert.ok(readFileSync(path.join(root, '.airig/site/ok/site', PINNED_FONT.rel)).equals(FONT));
    assert.equal(mirrored.some(rel => rel.endsWith('.woff2')), false, 'the font is not in the secret-scan mirror');
    assert.ok(mirrored.includes('index.html') && mirrored.includes('THIRD_PARTY_RUNTIME_NOTICES.md'));
    assert.equal(scanned.includes(`site/${PINNED_FONT.rel}`), false, 'the font is not read as text');
    assert.ok(scanned.includes('site/index.html'));
    // The checks are the same without the font.
    assert.equal((await prepare({ font: null, runName: 'bare' })).manifest.files.some(f => f.rel === PINNED_FONT.rel), false);
  } finally { rmSync(root, { recursive: true, force: true }); }
});
