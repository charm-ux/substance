// Verifies the documentation site's adapted-catalog provenance entries (provenance.json, kind "adapted-catalog") against
// the material-web repository at the pinned commit: for each entry, the upstream path exists in that commit's source
// archive as a regular file, the file's SHA-256 is the recorded one, and the recorded copyright line is the upstream
// file's own (one of its first lines, compared as the licence gate compares them). The offline licence gate
// (tests/license/gate.mjs) checks the adapted files themselves; this checks what their entries claim about upstream.
//
//   node scripts/inventory/material-web-catalog.mjs --check   (the only mode)
//
// It needs the network on a cold cache, so it is not part of `pnpm test` or verify. Run it whenever an adapted-catalog
// entry changes; reviewers run it too and quote its output.
//
// Source. The upstream files are read from the repository's source archive at the pinned commit, addressed by its full
// SHA (scripts/vendor/material-web.mjs's archive URL and tar reader; the archive must name that commit in its pax global
// header), as scripts/inventory/material-web-docs.mjs reads the docs pages. The files the entries name are kept in
// ignored scratch (.airig/catalog/<commit>/) and a cached file is used only when its SHA-256 is the recorded one;
// anything else is read again from a fresh archive. Nothing upstream is committed.
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { CATALOG_COMMIT, LEDGER, parseEntry, topLines } from '../../tests/license/gate.mjs';
import { COMMIT, REPOSITORY, archiveUrl, readTar } from '../vendor/material-web.mjs';

export const SCRATCH = '.airig/catalog';
const MAX_ARCHIVE = 64 * 1024 * 1024;
const MAX_TAR = 256 * 1024 * 1024;

const root = fileURLToPath(new URL('../../', import.meta.url));
const fail = message => { throw new Error(`catalog: ${message}`); };
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');

/** The adapted-catalog entries of a ledger, in ledger order: [{ path, upstream, copyright, sha256 }]. */
export function catalogEntries(ledger) {
  const out = [];
  for (const [rel, value] of Object.entries(ledger)) {
    if (value?.kind !== 'adapted-catalog') continue;
    const entry = parseEntry(value);
    if (entry.reason) fail(`${rel}: ${entry.reason}`);
    out.push({ path: rel, upstream: value.upstream, copyright: value.copyright, sha256: value.sha256 });
  }
  return out;
}

/** The named upstream files from a gzipped commit archive: Map(upstream path -> bytes); absent or non-regular: missing. */
export function filesFromArchive(gz, wanted, commit = COMMIT) {
  const { global, entries } = readTar(gunzipSync(gz, { maxOutputLength: MAX_TAR }));
  if (global.comment !== commit) fail('the archive does not name the pinned commit');
  const top = `${REPOSITORY.split('/')[1]}-${commit}/`;
  const files = new Map();
  for (const name of wanted) {
    const entry = entries.get(top + name);
    if (entry && entry.type === '0') files.set(name, Buffer.from(entry.data));
  }
  return files;
}

/** Checks each entry against its upstream bytes (or their absence): [{ path, upstream, problem? }]. */
export function checkEntries(entries, files) {
  return entries.map(entry => {
    const bytes = files.get(entry.upstream);
    if (!bytes) return { ...entry, problem: 'upstream-missing-at-commit' };
    if (sha256(bytes) !== entry.sha256) return { ...entry, problem: 'upstream-hash-mismatch' };
    if (!topLines(bytes).includes(entry.copyright)) return { ...entry, problem: 'upstream-copyright-not-upstream' };
    return { ...entry };
  });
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
      if (error.message.startsWith('catalog:')) throw error;
      lastError = error;
    }
  }
  fail(`could not download the pinned archive (${lastError?.message ?? 'unknown error'})`);
}

const cachePath = (repoRoot, upstream) => path.join(repoRoot, SCRATCH, COMMIT, ...upstream.split('/'));

/** The upstream files the entries name: from scratch when every cached file has its recorded hash, else the archive. */
export async function loadFiles(entries, repoRoot = root) {
  const cached = new Map();
  for (const { upstream, sha256: want } of entries) {
    const file = cachePath(repoRoot, upstream);
    if (existsSync(file) && lstatSync(file).isFile()) {
      const bytes = readFileSync(file);
      if (sha256(bytes) === want) cached.set(upstream, bytes);
    }
  }
  if (cached.size === new Set(entries.map(e => e.upstream)).size) return { files: cached, source: 'cached files, hashes verified' };
  const files = filesFromArchive(await download(archiveUrl(COMMIT)), entries.map(e => e.upstream));
  for (const [upstream, bytes] of files) {
    mkdirSync(path.dirname(cachePath(repoRoot, upstream)), { recursive: true, mode: 0o700 });
    writeFileSync(cachePath(repoRoot, upstream), bytes);
  }
  return { files, source: 'fresh archive, pax commit verified' };
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    if (process.argv.length > 3 || (process.argv[2] ?? '--check') !== '--check') fail('usage: material-web-catalog.mjs [--check]');
    if (COMMIT !== CATALOG_COMMIT) fail('the licence gate and the vendor script name different commits');
    const entries = catalogEntries(JSON.parse(readFileSync(path.join(root, LEDGER), 'utf8')));
    const { files, source } = await loadFiles(entries);
    const results = checkEntries(entries, files);
    for (const r of results) {
      process.stdout.write(`catalog: ${r.problem ? 'FAIL' : 'ok  '} ${r.path} <- ${REPOSITORY}@${COMMIT.slice(0, 7)}:${r.upstream} `
        + `sha256 ${r.sha256.slice(0, 12)}… "${r.copyright}"${r.problem ? ` (${r.problem})` : ''}\n`);
    }
    const failed = results.filter(r => r.problem).length;
    process.stdout.write(`catalog: ${results.length} adapted-catalog entr${results.length === 1 ? 'y' : 'ies'} checked against `
      + `${REPOSITORY} at ${COMMIT} (${source}); ${failed ? `${failed} failed` : 'all match'}\n`);
    process.exitCode = failed ? 1 : 0;
  } catch (error) {
    process.stderr.write(`${error.message.startsWith('catalog:') ? error.message : 'catalog: failure'}\n`);
    process.exitCode = 2;
  }
}
