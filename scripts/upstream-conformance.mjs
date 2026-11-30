// Upstream conformance: runs the upstream library's own test files, vendored unmodified under tests/upstream/, against the
// built Substance library and gates the result against the pinned records. The vendored tests and their runner are not in
// the repository yet, so there is nothing to run: the gate reports 0 specs and 0 failures. As soon as a vendored test
// directory exists the gate fails closed until a runner that executes it replaces this script, so vendored tests can never
// pass unchecked. Arguments are the ones scripts/verify-product.mjs passes (--no-build); anything else is a usage error.
import { existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const UPSTREAM = 'tests/upstream';
export const FLAGS = Object.freeze(['--no-build']);

/** The vendored test directories under tests/upstream/ (none yet). */
export function vendoredSuites(root) {
  const dir = path.join(root, UPSTREAM);
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).filter(e => e.isDirectory()).map(e => e.name).sort();
}

/** { ok, lines }: passes only when there is nothing vendored to run. */
export function conformance(root, argv = []) {
  if (argv.some(a => !FLAGS.includes(a))) return { ok: false, lines: ['usage: [--no-build]'] };
  const suites = vendoredSuites(root);
  if (suites.length) return { ok: false, lines: [`blocked (${suites.length} vendored upstream test suite(s) and no runner for them)`] };
  return { ok: true, lines: ['0 specs, 0 failures (no vendored upstream tests yet)'] };
}

if (import.meta.main) {
  try {
    const { ok, lines } = conformance(fileURLToPath(new URL('../', import.meta.url)), process.argv.slice(2));
    for (const line of lines) (ok ? process.stdout : process.stderr).write(`test:upstream: ${line}\n`);
    process.exitCode = ok ? 0 : 1;
  } catch {
    process.stderr.write('test:upstream: blocked; unexpected internal failure (details withheld)\n');
    process.exitCode = 1;
  }
}
