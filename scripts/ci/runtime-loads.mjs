// The runtime backstop for the component map: what each product spec actually requested from the harness origin, checked
// against tests/product/components.json. tests/product/support/fixtures.mjs records, per test, the Substance modules its
// pages requested (SUBSTANCE_PRODUCT_LOADS); verify:product runs this after every browser run, and a module the spec's
// component does not reach through the map (closureOf in select-specs.mjs, which the selection uses) fails the run. The
// always-run specs are exempt; they run in every selection.
//
//   node scripts/ci/runtime-loads.mjs check <dir> <count>   the run's records: exactly <count>, every request reached
//   node scripts/ci/runtime-loads.mjs canary <dir> <count>  the canary's records (support/switch.canary.mjs): each must
//                                                           be caught requesting radio/radio.js, outside switch's entry
//
// Output lines start with `runtime-loads: ` and name only spec files, module paths and map entries. Exit 0 when the check
// holds, 1 when it does not, 2 when the records cannot be read.
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ALWAYS, closureOf, componentOf, MAP_FILE, parseMap } from './select-specs.mjs';

const SRC = 'packages/substance/src/';
const BASE = '/lib/substance/';
export const CANARY = { spec: 'switch.canary.mjs', component: 'switch', module: 'radio/radio.js' };

// The records in `dir`: one JSON file per test, { spec: <file name>, modules: [<path under /lib/substance/>] }.
export function readRecords(dir) {
  return readdirSync(dir).filter(f => f.endsWith('.json')).sort().map(f => {
    const r = JSON.parse(readFileSync(path.join(dir, f), 'utf8'));
    if (!r || typeof r.spec !== 'string' || !Array.isArray(r.modules) || !r.modules.every(m => typeof m === 'string')) throw new Error('malformed record');
    return r;
  });
}

// One line per requested module the spec's component does not reach through the map. `componentFor` names the component
// of a spec file (the map's, by its name, unless given).
export function checkLoads(root, records, { componentFor } = {}) {
  const map = parseMap(readFileSync(path.join(root, MAP_FILE), 'utf8'));
  const problems = new Set();
  for (const { spec, modules } of records) {
    if (ALWAYS.includes(spec)) continue;
    const c = componentFor ? componentFor(spec) : componentOf(spec, map);
    if (!c || !Object.hasOwn(map, c)) {
      for (const m of modules) problems.add(`${spec} requested ${BASE}${m}, and the spec has no components.json entry`);
      continue;
    }
    const closure = closureOf(root, map, c);
    for (const m of modules) {
      if (!m.endsWith('.js') || !closure.has(`${SRC}${m.slice(0, -'.js'.length)}.ts`)) {
        problems.add(`${spec} requested ${BASE}${m}, which the components.json entry "${c}" does not reach`);
      }
    }
  }
  return [...problems];
}

// Whether the canary's records show the check working: each is the canary's and requested both switch/switch.js and
// radio/radio.js, no module of switch's own directory is flagged, and radio/radio.js (outside switch's entry) is. Radio's
// imports that switch does not reach are flagged too; that is the check working.
export function canaryCaught(root, records, count) {
  if (records.length !== count || !records.every(r => r.spec === CANARY.spec)) return false;
  const problems = checkLoads(root, records, { componentFor: () => CANARY.component });
  const expected = `${CANARY.spec} requested ${BASE}${CANARY.module}, which the components.json entry "${CANARY.component}" does not reach`;
  return records.every(r => r.modules.includes(`${CANARY.component}/${CANARY.component}.js`) && r.modules.includes(CANARY.module))
    && problems.includes(expected) && !problems.some(p => p.startsWith(`${CANARY.spec} requested ${BASE}${CANARY.component}/`));
}

function main() {
  const root = fileURLToPath(new URL('../../', import.meta.url));
  const [mode, dir, count] = process.argv.slice(2);
  const out = line => process.stdout.write(`runtime-loads: ${line}\n`);
  if (!['check', 'canary'].includes(mode) || !dir || !/^\d+$/.test(count ?? '')) { out('usage: check|canary <dir> <count>'); process.exitCode = 2; return; }
  let records;
  try { records = readRecords(dir); } catch { out('the recorded loads could not be read'); process.exitCode = 2; return; }
  if (mode === 'canary') {
    const caught = canaryCaught(root, records, Number(count));
    out(caught ? `the canary's request outside its entry was caught (${records.length} run)` : 'the canary was not caught');
    process.exitCode = caught ? 0 : 1;
    return;
  }
  if (records.length !== Number(count)) { out(`${records.length} recorded tests for ${count} run`); process.exitCode = 1; return; }
  const problems = checkLoads(root, records);
  for (const p of problems.slice(0, 40)) out(p);
  if (problems.length > 40) out(`and ${problems.length - 40} more`);
  if (!problems.length) out(`every request of ${records.length} tests is reached by its spec's entry`);
  process.exitCode = problems.length ? 1 : 0;
}

if (import.meta.main) {
  try { main(); } catch { process.stdout.write('runtime-loads: unexpected internal failure (details withheld)\n'); process.exitCode = 2; }
}
