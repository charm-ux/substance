// Local oracle for the CI `required` aggregate (the workflow carries its own inline copy; tests keep them equal).
import { readFileSync } from 'node:fs';

const JOBS = ['verify', 'product', 'site', 'security'];

// This list is fixed rather than inferred from the jobs that happened to run.
const named = needs => needs !== null && typeof needs === 'object' && !Array.isArray(needs)
  && Object.keys(needs).sort().join(',') === 'product,security,site,verify';

export function accepted(needs) {
  return named(needs) && JOBS.every(job => needs[job]?.result === 'success');
}

// The successful merge queue run of ci.yml for `sha` in `listing` (this workflow's merge_group runs for that commit), or
// undefined: this repository's queue into main, completed with success.
export function queueRun(listing, { sha, repo }) {
  return listing.workflow_runs.find(r => Number.isSafeInteger(r.id) && r.path === '.github/workflows/ci.yml' && r.event === 'merge_group'
    && r.head_sha === sha && typeof r.head_branch === 'string' && r.head_branch.startsWith('gh-readonly-queue/main/')
    && r.repository?.full_name === repo && r.head_repository?.full_name === repo
    && r.status === 'completed' && r.conclusion === 'success');
}

// A push to main runs the source checks only (the merge queue tested that exact commit): verify and security must have
// succeeded, product and site must have been skipped, and the merge queue must have a successful run for the commit.
export function sourceOnly(needs, listing, context) {
  const { sha, repo } = context;
  const valid = /^[0-9a-f]{40}$/.test(sha ?? '') && /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo ?? '');
  return valid && Boolean(queueRun(listing, context)) && named(needs) && ['security', 'verify'].every(job => needs[job]?.result === 'success')
    && ['product', 'site'].every(job => needs[job]?.result === 'skipped');
}

// The run name ci.yml gives a full (analysis) pull request run; a title/body edit's run ends in `(repeat)` instead.
export const fullRunTitle = (pr, base) => `CI pr ${pr} into ${base} (full)`;

// A title or body edit skips the analysis jobs; the aggregate then repeats the newest full run of ci.yml for the same
// head, PR and base branch. `listing` is that workflow's runs for the head. Newest means the highest run number
// (creation order), never the latest completion, so a newer pending or failed run is never overtaken by an older one.
export function latestFullRun(listing, { head, pr, base, run }) {
  return listing.workflow_runs
    .filter(r => Number.isSafeInteger(r.id) && String(r.id) !== run && r.path === '.github/workflows/ci.yml'
      && r.event === 'pull_request' && r.head_sha === head && r.display_title === fullRunTitle(pr, base)
      && Number.isSafeInteger(r.run_number))
    .sort((a, b) => b.run_number - a.run_number)[0];
}

export function carried(needs, listing, context) {
  const { head, pr, base, run } = context;
  const valid = /^[0-9a-f]{40}$/.test(head ?? '') && /^[1-9][0-9]*$/.test(pr ?? '') && /^[0-9]+$/.test(run ?? '')
    && typeof base === 'string' && base !== '';
  const latest = latestFullRun(listing, context);
  return valid && named(needs) && JOBS.every(job => needs[job]?.result === 'skipped')
    && latest?.status === 'completed' && latest.conclusion === 'success';
}

if (import.meta.main) {
  let green = false;
  try {
    const needs = JSON.parse(process.env.SUBSTANCE_CI_NEEDS);
    const { SUBSTANCE_CI_HEAD: head, SUBSTANCE_CI_PR: pr, SUBSTANCE_CI_BASE: base, SUBSTANCE_CI_RUN: run } = process.env;
    green = process.env.SUBSTANCE_CI_CARRY === 'true'
      ? carried(needs, JSON.parse(readFileSync(process.env.SUBSTANCE_CI_PRIOR, 'utf8')), { head, pr, base, run })
      : process.env.SUBSTANCE_CI_SOURCE_ONLY === 'true'
        ? sourceOnly(needs, JSON.parse(readFileSync(process.env.SUBSTANCE_CI_QUEUE, 'utf8')), { sha: process.env.SUBSTANCE_CI_SHA, repo: process.env.SUBSTANCE_CI_REPO })
        : accepted(needs);
  } catch { /* fail closed */ }
  process.stdout.write(green ? 'ci-gate: all required jobs succeeded\n' : 'ci-gate: required evidence missing or unsuccessful\n');
  process.exitCode = green ? 0 : 1;
}
