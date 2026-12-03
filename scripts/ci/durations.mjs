// Writes tests/product/durations.json, the measured duration of each product test per engine, from reports:
//
//   node scripts/ci/durations.mjs [--fresh] [--list <list.json>] <report.json>...
//
// A report is Playwright's JSON report of a run, or a sanitized failure report (scripts/ci/failure-report.mjs, format
// with `tests`), of any engines and shards. A test's duration is the median over the reports of its passing results;
// a failed or skipped result says nothing about how long the test takes. Tests the reports do not measure keep their
// durations from the current file (none with --fresh). Only tests in Playwright's list of every product test (`--list`,
// a saved `playwright test --list --reporter=json`, or the live one) are kept, so a removed or renamed test drops out.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { ENGINES } from '../verify-product.mjs';
import { DURATIONS, formatDurations, idOf, idsOf, keyOf, listTests, median, parseDurations } from './shard-plan.mjs';

// Each engine's passing durations by test id, from one report of either kind.
export function measured(report) {
  const out = Object.fromEntries(ENGINES.map(e => [e, new Map()]));
  const add = (engine, id, results) => {
    if (!Object.hasOwn(out, engine) || !Array.isArray(results)) throw new Error('malformed report');
    for (const r of results) {
      if (r?.status !== 'passed') continue;
      if (!Number.isInteger(r.duration) || r.duration < 0) throw new Error('malformed report');
      if (!out[engine].has(id)) out[engine].set(id, []);
      out[engine].get(id).push(r.duration);
    }
  };
  if (report && Array.isArray(report.tests) && report.kind === 'product') {
    for (const t of report.tests) add(t.engine, idOf(t.file, t.title), t.results);
  } else if (report && Array.isArray(report.suites)) {
    const walk = (suite, titles) => {
      for (const spec of suite.specs ?? []) for (const t of spec.tests ?? []) add(t.projectName, idOf(spec.file, [...titles, spec.title]), t.results);
      for (const child of suite.suites ?? []) walk(child, [...titles, child.title]);
    };
    for (const s of report.suites) walk(s, []);
  } else throw new Error('not a product report');
  return out;
}

// The new table: for each listed test, per engine, the median of the reports' measurements, else the current value.
export function merge(current, reports, list) {
  const all = Object.fromEntries(ENGINES.map(e => [e, new Map()]));
  for (const r of reports) {
    for (const e of ENGINES) for (const [id, ds] of measured(r)[e]) all[e].set(id, [...(all[e].get(id) ?? []), ...ds]);
  }
  const ms = {};
  const listed = new Set(ENGINES.flatMap(e => idsOf(list, e)));
  for (const id of [...listed].sort()) {
    const k = keyOf(id);
    const row = ENGINES.map((e, i) => (all[e].has(id) ? median(all[e].get(id)) : current[k]?.[i] ?? null));
    if (row.some(x => x !== null)) {
      if (Object.hasOwn(ms, k)) throw new Error('two tests share a key');
      ms[k] = row;
    }
  }
  return ms;
}

function main(argv) {
  const fresh = argv.includes('--fresh');
  const rest = argv.filter(a => a !== '--fresh');
  const li = rest.indexOf('--list');
  const listFile = li >= 0 ? rest[li + 1] : null;
  const files = li >= 0 ? rest.filter((_, i) => i !== li && i !== li + 1) : rest;
  if ((li >= 0 && !listFile) || files.length === 0 || files.some(f => f.startsWith('--'))) {
    process.stderr.write('usage: durations.mjs [--fresh] [--list <list.json>] <report.json>...\n');
    process.exitCode = 1;
    return;
  }
  const current = !fresh && existsSync(DURATIONS) ? parseDurations(readFileSync(DURATIONS, 'utf8')) : {};
  const list = listFile ? JSON.parse(readFileSync(listFile, 'utf8')) : listTests(ENGINES, null);
  const ms = merge(current, files.map(f => JSON.parse(readFileSync(f, 'utf8'))), list);
  writeFileSync(DURATIONS, formatDurations(ms));
  const per = ENGINES.map((e, i) => `${e} ${Object.values(ms).filter(v => v[i] !== null).length}`).join(', ');
  process.stdout.write(`durations: ${Object.keys(ms).length} tests with a duration (${per}) of ${new Set(ENGINES.flatMap(e => idsOf(list, e))).size} listed\n`);
}

if (import.meta.main) main(process.argv.slice(2));
