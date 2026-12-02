// A throwaway data probe, never merged: in CI every shard runs all of its tests, then fails here, so the failure-only
// report upload shares each test's duration.
export default async function probeTeardown() {
  if (process.env.CI) throw new Error('durations probe: this shard ran every test and fails on purpose');
}
