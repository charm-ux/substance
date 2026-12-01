// The one binary file the documentation site ships: the Material Symbols Outlined icon font (the variable woff2 of
// material-symbols 0.49.0, marella's npm repackaging of Google's Material Symbols, Apache-2.0; see
// THIRD_PARTY_NOTICES.md). md-icon defaults to this family; the docs serve it so their icon examples render glyphs
// without a third-party request. Everything else the site ships is text that the privacy and secret scans read.
//
// The exception is defined here once and imported by every check that walks the site or the build output
// (scripts/site/prepare.mjs, scripts/site/tested.mjs, scripts/ci/scan-build-output.mjs). It applies at exactly the
// listed paths, and there the pinned exact byte length and SHA-256 replace the per-file size cap; every other limit is
// unchanged. The privacy text scan and the secret scan cannot read a binary file, so for this file the pinned hash stands
// in for both: only these exact, reviewed bytes can pass. Any other bytes at the path, these bytes at any other path, or
// any other binary file anywhere fails closed.
import { createHash } from 'node:crypto';

export const PINNED_FONT = Object.freeze({
  // Site-relative path (served under the site base, /substance/ when published).
  rel: 'fonts/material-symbols-outlined.woff2',
  // The installed source file the docs build copies.
  source: 'material-symbols/material-symbols-outlined.woff2',
  size: 4025760,
  sha256: '35a85f8178042c67bed7c25b254a889ff77aa534462b92eb9e9d038fdd654dfc',
  // WOFF2 signature (the first four bytes).
  magic: 'wOF2',
});

export class PinnedAssetError extends Error {
  constructor(code) {
    super(code);
    this.code = code;
  }
}

// Where the asset sits in the CI build output (scripts/ci/build-output.mjs labels packages/docs/dist as `docs`): the root
// build's static site and the prefixed one. Nowhere else.
export const BUILD_OUTPUT_LOCATIONS = Object.freeze(['static', 'static-prefixed'].map(site => `docs/${site}/${PINNED_FONT.rel}`));

/** Whether `rel` (a site-relative path) is the pinned asset's location in a site. */
export function isPinnedPath(rel, spec = PINNED_FONT) {
  return rel === spec.rel;
}

/** Whether `rel` (a build output label) is one of the pinned asset's locations in the CI build output. */
export function isPinnedBuildPath(rel) {
  return BUILD_OUTPUT_LOCATIONS.includes(rel);
}

/** Throws unless `bytes` are exactly the pinned asset: its exact length, its WOFF2 signature and its SHA-256. */
export function assertPinnedBytes(bytes, spec = PINNED_FONT) {
  if (!Buffer.isBuffer(bytes) || bytes.length !== spec.size) throw new PinnedAssetError('pinned-asset-size');
  if (bytes.subarray(0, 4).toString('latin1') !== spec.magic) throw new PinnedAssetError('pinned-asset-signature');
  if (createHash('sha256').update(bytes).digest('hex') !== spec.sha256) throw new PinnedAssetError('pinned-asset-hash');
  return true;
}
