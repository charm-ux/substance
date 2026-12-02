// The binary files the docs site ships, the closed list of two pinned fonts (scripts/site/pinned-asset.mjs): the Material
// Symbols Outlined icon font and Roboto. Each installed file is the pinned, reviewed font (its hash, length, name and
// variable axes), and the exception for each in the site and build-output checks applies to exactly its bytes at exactly
// its own paths. Every negative fails closed, including each font at the other's path.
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
import {
  BUILD_OUTPUT_LOCATIONS, PINNED_ASSETS, PINNED_FONT, PINNED_ROBOTO, assertPinnedBytes, isPinnedBuildPath, isPinnedPath, pinnedAt, pinnedAtBuild,
} from '../../scripts/site/pinned-asset.mjs';
import { collectSource, prepareSite, privacyScan, requiredFiles } from '../../scripts/site/prepare.mjs';
import { snapshotTree } from '../../scripts/site/tested.mjs';
import { readPinnedAsset, readPinnedFont } from '../../scripts/sync.mjs';

const realRoot = fileURLToPath(new URL('../..', import.meta.url));
const docsRequire = createRequire(path.join(realRoot, 'packages/docs/package.json'));
const FONT = readFileSync(docsRequire.resolve(PINNED_FONT.source));
const ROBOTO = readFileSync(docsRequire.resolve(PINNED_ROBOTO.source));
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const SHA = 'a'.repeat(40);

// Bytes with a font's length and signature but other content (the icon font's by default).
function lookalike(font = FONT) {
  const bytes = Buffer.from(font);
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
  assert.equal(assertPinnedBytes(FONT, PINNED_FONT), true);
  assert.ok(readPinnedFont().equals(FONT), 'the docs build copies exactly these bytes');
  assert.ok(readPinnedFont(realRoot, 'root').equals(FONT), 'the harness serves exactly these bytes, from the root devDependency');
  assert.throws(() => readPinnedFont(realRoot, 'substance'), /unknown importer/);
});

test('the list of pinned assets is closed and frozen: exactly the icon font and Roboto', () => {
  assert.ok(Object.isFrozen(PINNED_ASSETS));
  assert.deepEqual(PINNED_ASSETS.map(a => a.rel), ['fonts/material-symbols-outlined.woff2', 'fonts/roboto-latin-wght-normal.woff2']);
  assert.deepEqual(PINNED_ASSETS, [PINNED_FONT, PINNED_ROBOTO]);
  for (const spec of PINNED_ASSETS) {
    assert.ok(Object.isFrozen(spec), spec.rel);
    assert.deepEqual(Object.keys(spec).sort(), ['magic', 'rel', 'sha256', 'size', 'source'], spec.rel);
    assert.equal(spec.magic, 'wOF2', spec.rel);
  }
  assert.throws(() => { PINNED_ASSETS.push(PINNED_FONT); }, TypeError);
});

test('the installed Roboto is the pinned one: its length, signature and SHA-256, from both importers', () => {
  assert.equal(PINNED_ROBOTO.rel, 'fonts/roboto-latin-wght-normal.woff2');
  assert.equal(PINNED_ROBOTO.source, '@fontsource-variable/roboto/files/roboto-latin-wght-normal.woff2');
  assert.equal(ROBOTO.length, 43136);
  assert.equal(sha256(ROBOTO), '1404ca348bd75ef836f4dd8b6f2cc719458642d1237c368296b2fc652dca47dc');
  assert.equal(PINNED_ROBOTO.size, ROBOTO.length);
  assert.equal(PINNED_ROBOTO.sha256, sha256(ROBOTO));
  assert.equal(assertPinnedBytes(ROBOTO, PINNED_ROBOTO), true);
  assert.ok(readPinnedAsset(PINNED_ROBOTO).equals(ROBOTO), 'the docs build copies exactly these bytes');
  assert.ok(readPinnedAsset(PINNED_ROBOTO, realRoot, 'root').equals(ROBOTO), 'the harness serves exactly these bytes, from the root devDependency');
  assert.ok(readPinnedAsset(PINNED_FONT).equals(FONT));
  assert.throws(() => readPinnedAsset({ ...PINNED_ROBOTO }), /not a pinned asset/);
  assert.throws(() => readPinnedAsset(PINNED_ROBOTO, realRoot, 'substance'), /unknown importer/);
});

test('the pinned Roboto is Roboto 3.015, variable in weight from 100 to 900', () => {
  const tables = woff2Tables(ROBOTO);
  assert.deepEqual(axes(tables.fvar), [['wght', 100, 400, 900]]);
  const n = names(tables.name);
  assert.equal(n[1], 'Roboto');
  assert.equal(n[5], 'Version 3.015; 2026');
  assert.ok(tables.cmap && tables.GSUB && tables.glyf, 'an outline font with its character map');
});

test('the notices carry Roboto\'s copyright notice and its SIL Open Font License text, verbatim from the package', () => {
  const license = readFileSync(docsRequire.resolve('@fontsource-variable/roboto/LICENSE'), 'utf8');
  assert.match(license, /SIL OPEN FONT LICENSE Version 1\.1 - 26 February 2007/);
  // The copyright notice the font itself carries (name ID 0) is the one the license text opens with.
  const copyright = names(woff2Tables(ROBOTO).name)[0];
  assert.equal(copyright, 'Copyright 2011 The Roboto Project Authors (https://github.com/googlefonts/roboto-classic)');
  assert.ok(license.startsWith(copyright));
  // The notices file (published with the site and the package, scripts/sync.mjs) reproduces the text, byte for byte.
  const notices = readFileSync(path.join(realRoot, 'THIRD_PARTY_NOTICES.md'), 'utf8');
  assert.ok(notices.includes(`\n\`\`\`text\n${license}\`\`\`\n`), 'the OFL text, verbatim, in a fenced block');
  assert.match(notices, /^## Roboto font \(`@fontsource-variable\/roboto` 5\.3\.0, OFL-1\.1\)$/m);
});

test('the pinned font is the variable Material Symbols Outlined, version 2.983, with its four axes', () => {
  const tables = woff2Tables(FONT);
  assert.deepEqual(axes(tables.fvar), [['FILL', 0, 0, 1], ['GRAD', -50, 0, 200], ['opsz', 20, 24, 48], ['wght', 100, 400, 700]]);
  const n = names(tables.name);
  assert.equal(n[1], 'Material Symbols Outlined');
  assert.equal(n[5], 'Version 2.983');
});

test('assertPinnedBytes fails closed on a wrong length, signature or hash, or without a pin', () => {
  assert.throws(() => assertPinnedBytes(FONT.subarray(0, FONT.length - 1), PINNED_FONT), /pinned-asset-size/);
  assert.throws(() => assertPinnedBytes(Buffer.concat([FONT, Buffer.from([0])]), PINNED_FONT), /pinned-asset-size/);
  assert.throws(() => assertPinnedBytes(SMALL_BINARY, PINNED_FONT), /pinned-asset-size/);
  const unsigned = Buffer.from(FONT);
  unsigned.write('wOFF', 0, 'latin1');
  assert.throws(() => assertPinnedBytes(unsigned, PINNED_FONT), /pinned-asset-signature/);
  assert.throws(() => assertPinnedBytes(lookalike(), PINNED_FONT), /pinned-asset-hash/);
  assert.throws(() => assertPinnedBytes('wOF2', PINNED_FONT), /pinned-asset-size/);
  // Roboto: its own pin only. The other font's bytes do not pass either pin.
  assert.throws(() => assertPinnedBytes(lookalike(ROBOTO), PINNED_ROBOTO), /pinned-asset-hash/);
  assert.throws(() => assertPinnedBytes(ROBOTO, PINNED_FONT), /pinned-asset-size/);
  assert.throws(() => assertPinnedBytes(FONT, PINNED_ROBOTO), /pinned-asset-size/);
  // No pin, no pass: there is no default asset.
  assert.throws(() => assertPinnedBytes(FONT), /pinned-asset-spec/);
  assert.throws(() => assertPinnedBytes(ROBOTO, {}), /pinned-asset-spec/);
  // Right hash, wrong length: not constructible for the real font, so with a pin of the small file's hash and another length.
  assert.throws(() => assertPinnedBytes(SMALL_BINARY, { ...PINNED_FONT, sha256: sha256(SMALL_BINARY), size: SMALL_BINARY.length + 1 }),
    /pinned-asset-size/);
  assert.equal(assertPinnedBytes(SMALL_BINARY, { ...PINNED_FONT, sha256: sha256(SMALL_BINARY), size: SMALL_BINARY.length }), true);
});

test('the exception names each asset\'s one site path and the two static sites of the build output, nothing else', () => {
  assert.equal(isPinnedPath(PINNED_FONT.rel), true);
  assert.equal(isPinnedPath(PINNED_ROBOTO.rel), true);
  assert.equal(pinnedAt(PINNED_FONT.rel), PINNED_FONT);
  assert.equal(pinnedAt(PINNED_ROBOTO.rel), PINNED_ROBOTO);
  for (const rel of ['fonts/other.woff2', `x/${PINNED_FONT.rel}`, `${PINNED_FONT.rel}.txt`, '/fonts/material-symbols-outlined.woff2',
    'fonts/Material-Symbols-Outlined.woff2', `x/${PINNED_ROBOTO.rel}`, 'fonts/roboto-latin-wght-italic.woff2', 'roboto-latin-wght-normal.woff2',
    'fonts/Roboto-latin-wght-normal.woff2']) {
    assert.equal(isPinnedPath(rel), false, rel);
    assert.equal(pinnedAt(rel), null, rel);
  }
  assert.deepEqual(BUILD_OUTPUT_LOCATIONS, ['docs/static/fonts/material-symbols-outlined.woff2', 'docs/static-prefixed/fonts/material-symbols-outlined.woff2',
    'docs/static/fonts/roboto-latin-wght-normal.woff2', 'docs/static-prefixed/fonts/roboto-latin-wght-normal.woff2']);
  for (const rel of BUILD_OUTPUT_LOCATIONS) assert.equal(isPinnedBuildPath(rel), true, rel);
  assert.equal(pinnedAtBuild(BUILD_OUTPUT_LOCATIONS[1]), PINNED_FONT);
  assert.equal(pinnedAtBuild(BUILD_OUTPUT_LOCATIONS[3]), PINNED_ROBOTO);
  for (const rel of ['docs/client/fonts/material-symbols-outlined.woff2', PINNED_FONT.rel, 'substance/fonts/material-symbols-outlined.woff2',
    'docs/client/fonts/roboto-latin-wght-normal.woff2', PINNED_ROBOTO.rel]) {
    assert.equal(isPinnedBuildPath(rel), false, rel);
    assert.equal(pinnedAtBuild(rel), null, rel);
  }
});

// A minimal built site with the fixed required files, the closure that records its bundle, and the two fonts.
function site({ font = FONT, roboto = ROBOTO } = {}) {
  const dir = mkdtempSync(path.join(tmpdir(), 'substance-site-'));
  const write = (rel, bytes) => {
    mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    writeFileSync(path.join(dir, rel), bytes);
  };
  for (const rel of requiredFiles()) write(rel, rel.endsWith('.html') ? '<!doctype html>\n' : rel.endsWith('.md') ? '# notices\n' : '/* x */\n');
  if (font) write(PINNED_FONT.rel, font);
  if (roboto) write(PINNED_ROBOTO.rel, roboto);
  const closure = { files: requiredFiles().filter(r => r.startsWith('_litro/')).map(r => ({ file: r.slice('_litro/'.length), sha256: sha256(readFileSync(path.join(dir, r))) })) };
  return { dir, write, closure };
}

test('site collection stages the two pinned fonts as its only binary files', () => {
  const s = site();
  try {
    const { staged } = collectSource(s.dir, s.closure, requiredFiles());
    const font = staged.filter(f => f.kind === 'pinned');
    assert.deepEqual(font.map(f => f.rel), [PINNED_FONT.rel, PINNED_ROBOTO.rel]);
    assert.ok(font[0].bytes.equals(FONT));
    assert.ok(font[1].bytes.equals(ROBOTO));
    // The site without the fonts still collects (they are not required), and the text files are unchanged by them.
    const bare = site({ font: null, roboto: null });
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
    ['Roboto path, wrong hash', s => s.write(PINNED_ROBOTO.rel, lookalike(ROBOTO)), /pinned-asset-hash/],
    ['Roboto path, the icon font', s => s.write(PINNED_ROBOTO.rel, FONT), /file-too-large/],
    ['icon font path, Roboto', s => s.write(PINNED_FONT.rel, ROBOTO), /pinned-asset-size/],
    ['Roboto at another path', s => s.write('fonts/roboto.woff2', ROBOTO), /unexpected-file/],
    ['Roboto renamed as a page', s => s.write('about/index.html', ROBOTO), /not-utf8|control-characters/],
    ['a third binary next to the fonts', s => s.write('fonts/roboto-latin-wght-italic.woff2', ROBOTO), /unexpected-file/],
  ];
  for (const [name, change, error] of cases) {
    const s = site();
    try {
      change(s);
      assert.throws(() => collectSource(s.dir, s.closure, requiredFiles()), error, name);
    } finally { rmSync(s.dir, { recursive: true, force: true }); }
  }
});

test('the tested-site snapshot reads each pinned font at its path and fails closed on anything else there', () => {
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
    assert.deepEqual(snapshotTree(s.dir).find(f => f.rel === PINNED_ROBOTO.rel),
      { rel: PINNED_ROBOTO.rel, sha256: PINNED_ROBOTO.sha256, size: PINNED_ROBOTO.size });
    s.write(PINNED_ROBOTO.rel, lookalike(ROBOTO));
    assert.throws(() => snapshotTree(s.dir), /pinned-asset-hash/);
    s.write(PINNED_ROBOTO.rel, FONT);
    assert.throws(() => snapshotTree(s.dir), /file-too-large/, 'the icon font at the Roboto path');
    s.write(PINNED_ROBOTO.rel, ROBOTO);
    s.write(PINNED_FONT.rel, ROBOTO);
    assert.throws(() => snapshotTree(s.dir), /pinned-asset-size/, 'Roboto at the icon font path');
    s.write(PINNED_FONT.rel, FONT);
    s.write('fonts/other.woff2', FONT);
    assert.throws(() => snapshotTree(s.dir), /file-too-large/, 'the exception does not follow the bytes to another path');
  } finally { rmSync(s.dir, { recursive: true, force: true }); }
});

test('the privacy scan takes the pinned hash for each font at its locations, and reads everything else as text', async () => {
  const build = { pinnedAt: pinnedAtBuild };
  const bytesFor = rel => ((pinnedAtBuild(rel) ?? pinnedAt(rel)) === PINNED_ROBOTO ? ROBOTO : FONT);
  await privacyScan([{ rel: PINNED_FONT.rel, bytes: FONT }, { rel: PINNED_ROBOTO.rel, bytes: ROBOTO }], realRoot);
  await privacyScan(BUILD_OUTPUT_LOCATIONS.map(rel => ({ rel, bytes: bytesFor(rel) })), realRoot, undefined, build);
  // Each font only at its own locations.
  await assert.rejects(privacyScan([{ rel: PINNED_ROBOTO.rel, bytes: FONT }], realRoot), /pinned-asset-size/);
  await assert.rejects(privacyScan([{ rel: PINNED_FONT.rel, bytes: ROBOTO }], realRoot), /pinned-asset-size/);
  await assert.rejects(privacyScan([{ rel: BUILD_OUTPUT_LOCATIONS[2], bytes: FONT }], realRoot, undefined, build), /pinned-asset-size/);
  await assert.rejects(privacyScan([{ rel: PINNED_ROBOTO.rel, bytes: lookalike(ROBOTO) }], realRoot), /pinned-asset-hash/);
  await assert.rejects(privacyScan([{ rel: 'fonts/roboto.woff2', bytes: ROBOTO }], realRoot), /privacy-scan-incomplete/);
  // Each context accepts only its own locations: a site does not take the build labels, the build output not the site path.
  for (const rel of BUILD_OUTPUT_LOCATIONS) {
    await assert.rejects(privacyScan([{ rel, bytes: bytesFor(rel) }], realRoot), /privacy-scan-incomplete/, rel);
  }
  await assert.rejects(privacyScan([{ rel: PINNED_ROBOTO.rel, bytes: ROBOTO }], realRoot, undefined, build), /privacy-scan-incomplete/);
  await assert.rejects(privacyScan([{ rel: PINNED_FONT.rel, bytes: FONT }], realRoot, undefined, build), /privacy-scan-incomplete/);
  await assert.rejects(privacyScan([{ rel: PINNED_FONT.rel, bytes: lookalike() }], realRoot), /pinned-asset-hash/);
  await assert.rejects(privacyScan([{ rel: BUILD_OUTPUT_LOCATIONS[1], bytes: SMALL_BINARY }], realRoot, undefined, build), /pinned-asset-size/);
  await assert.rejects(privacyScan([{ rel: 'fonts/other.woff2', bytes: FONT }], realRoot), /privacy-scan-incomplete/);
  await assert.rejects(privacyScan([{ rel: 'docs/client/fonts/material-symbols-outlined.woff2', bytes: FONT }], realRoot), /privacy-scan-incomplete/);
  await assert.rejects(privacyScan([{ rel: 'index.html', bytes: SMALL_BINARY }], realRoot), /privacy-scan-incomplete/);
  // A text file at the pinned path is not the font.
  await assert.rejects(privacyScan([{ rel: PINNED_FONT.rel, bytes: Buffer.from('text\n') }], realRoot), /pinned-asset-size/);
});

// Every shared tree and file of the build output, each with one small text file, plus the two fonts in both static sites.
function buildOutput(font = FONT, roboto = ROBOTO) {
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
    writeFileSync(path.join(root, 'packages/docs/dist', site, PINNED_ROBOTO.rel), roboto);
  }
  return root;
}
const listTree = dir => readdirSync(dir, { recursive: true, withFileTypes: true }).filter(e => e.isFile())
  .map(e => path.relative(dir, path.join(e.parentPath, e.name)).split(path.sep).join('/')).sort();

test('the build-output scan checks each font against its pin and leaves them out of the secret-scan mirror only', async () => {
  const root = buildOutput();
  try {
    const digest = buildDigest(collect(root), SHA);
    let mirrored;
    await scanBuildOutput(root, { expectDigest: digest, sourceSha: SHA, secrets: async mirror => { mirrored = listTree(mirror); } });
    assert.ok(mirrored.includes('docs/index.js') && mirrored.includes('substance/index.js'));
    assert.equal(mirrored.some(rel => rel.endsWith('.woff2')), false);
    // The upload still carries the font in both static sites.
    const staged = listTree(path.join(root, '.airig/ci/product-build'));
    for (const site of ['static', 'static-prefixed']) {
      assert.ok(staged.includes(`docs/dist/${site}/${PINNED_FONT.rel}`), site);
      assert.ok(staged.includes(`docs/dist/${site}/${PINNED_ROBOTO.rel}`), site);
    }
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('the build-output scan fails closed on other bytes at a font path, even when the privacy check is stubbed', async () => {
  for (const [font, roboto, error] of [[lookalike(), ROBOTO, /pinned-asset-hash/], [SMALL_BINARY, ROBOTO, /pinned-asset-size/],
    [FONT, lookalike(ROBOTO), /pinned-asset-hash/], [FONT, FONT, /pinned-asset-size/], [ROBOTO, ROBOTO, /pinned-asset-size/]]) {
    const root = buildOutput(font, roboto);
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

test('site preparation ships the pinned fonts, scans every text file, and keeps the fonts out of the secret-scan mirror', async () => {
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
    const prepare = async ({ font, roboto = ROBOTO, runName }) => {
      const s = site({ font, roboto });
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
    for (const [spec, bytes] of [[PINNED_FONT, FONT], [PINNED_ROBOTO, ROBOTO]]) {
      assert.deepEqual(manifest.files.find(f => f.rel === spec.rel), { rel: spec.rel, sha256: spec.sha256, size: spec.size });
      assert.ok(readFileSync(path.join(root, '.airig/site/ok/site', spec.rel)).equals(bytes));
      assert.equal(scanned.includes(`site/${spec.rel}`), false, 'a font is not read as text');
    }
    assert.equal(mirrored.some(rel => rel.endsWith('.woff2')), false, 'the font is not in the secret-scan mirror');
    assert.ok(mirrored.includes('index.html') && mirrored.includes('THIRD_PARTY_RUNTIME_NOTICES.md'));
    assert.equal(scanned.includes(`site/${PINNED_FONT.rel}`), false, 'the font is not read as text');
    assert.ok(scanned.includes('site/index.html'));
    // The checks are the same without the font.
    assert.equal((await prepare({ font: null, roboto: null, runName: 'bare' })).manifest.files.some(f => f.rel.endsWith('.woff2')), false);
  } finally { rmSync(root, { recursive: true, force: true }); }
});
