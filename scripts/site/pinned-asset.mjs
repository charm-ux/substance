// The binary files the documentation site ships: a frozen, closed list of exactly two pinned fonts, each a devDependency
// of the docs workspace, never of @charm-ux/substance (see THIRD_PARTY_NOTICES.md):
//   - the Material Symbols Outlined icon font (the variable woff2 of material-symbols 0.49.0, marella's npm repackaging of
//     Google's Material Symbols, Apache-2.0). md-icon defaults to this family; the docs serve it so their icon examples
//     render glyphs without a third-party request.
//   - Roboto, Latin subset, variable weight (the wght-axis woff2 of @fontsource-variable/roboto 5.3.0, Fontsource's npm
//     repackaging of Google Fonts' Roboto, OFL-1.1). The docs and their examples set text in it, as Material's type scale
//     names Roboto.
// Everything else the site ships is text that the privacy and secret scans read.
//
// The exception is defined here once and imported by every check that walks the site or the build output
// (scripts/site/prepare.mjs, scripts/site/tested.mjs, scripts/ci/scan-build-output.mjs). Each entry applies at exactly its
// own listed paths, and there its pinned exact byte length and SHA-256 replace the per-file size cap; every other limit is
// unchanged. The privacy text scan and the secret scan cannot read a binary file, so for these files the pinned hash stands
// in for both: only these exact, reviewed bytes can pass. Any other bytes at a pinned path (the other entry's bytes
// included), these bytes at any other path, or any other binary file anywhere fails closed.
import { createHash } from 'node:crypto';

const pin = spec => Object.freeze(spec);

export const PINNED_ASSETS = Object.freeze([
  pin({
    // Site-relative path (served under the site base, /substance/ when published).
    rel: 'fonts/material-symbols-outlined.woff2',
    // The installed source file the docs build copies.
    source: 'material-symbols/material-symbols-outlined.woff2',
    size: 4025760,
    sha256: '35a85f8178042c67bed7c25b254a889ff77aa534462b92eb9e9d038fdd654dfc',
    // WOFF2 signature (the first four bytes).
    magic: 'wOF2',
  }),
  pin({
    rel: 'fonts/roboto-latin-wght-normal.woff2',
    source: '@fontsource-variable/roboto/files/roboto-latin-wght-normal.woff2',
    size: 43136,
    sha256: '1404ca348bd75ef836f4dd8b6f2cc719458642d1237c368296b2fc652dca47dc',
    magic: 'wOF2',
  }),
]);

/** The icon font. */
export const PINNED_FONT = PINNED_ASSETS[0];
/** The Roboto text font. */
export const PINNED_ROBOTO = PINNED_ASSETS[1];

export class PinnedAssetError extends Error {
  constructor(code) {
    super(code);
    this.code = code;
  }
}

// Where each asset sits in the CI build output (scripts/ci/build-output.mjs labels packages/docs/dist as `docs`): the
// root build's static site and the prefixed one. Nowhere else.
const SITES = Object.freeze(['static', 'static-prefixed']);
export const BUILD_OUTPUT_LOCATIONS = Object.freeze(PINNED_ASSETS.flatMap(spec => SITES.map(site => `docs/${site}/${spec.rel}`)));

/** The pinned asset at `rel` (a site-relative path), or null. */
export function pinnedAt(rel) {
  return PINNED_ASSETS.find(spec => spec.rel === rel) ?? null;
}

/** The pinned asset at `rel` (a build output label), or null. */
export function pinnedAtBuild(rel) {
  return PINNED_ASSETS.find(spec => SITES.some(site => rel === `docs/${site}/${spec.rel}`)) ?? null;
}

/** Whether `rel` (a site-relative path) is a pinned asset's location in a site. */
export function isPinnedPath(rel) {
  return pinnedAt(rel) !== null;
}

/** Whether `rel` (a build output label) is one of a pinned asset's locations in the CI build output. */
export function isPinnedBuildPath(rel) {
  return pinnedAtBuild(rel) !== null;
}

/** Throws unless `bytes` are exactly the pinned asset `spec`: its exact length, its WOFF2 signature and its SHA-256. */
export function assertPinnedBytes(bytes, spec) {
  if (!spec || typeof spec.size !== 'number' || typeof spec.sha256 !== 'string') throw new PinnedAssetError('pinned-asset-spec');
  if (!Buffer.isBuffer(bytes) || bytes.length !== spec.size) throw new PinnedAssetError('pinned-asset-size');
  if (bytes.subarray(0, 4).toString('latin1') !== spec.magic) throw new PinnedAssetError('pinned-asset-signature');
  if (createHash('sha256').update(bytes).digest('hex') !== spec.sha256) throw new PinnedAssetError('pinned-asset-hash');
  return true;
}
