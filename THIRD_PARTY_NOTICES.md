# Third-party notices

Substance is licensed under the Apache License 2.0 (`LICENSE`). This file retains the notices that upstream licenses
require for material adapted or copied into this repository. Nothing here relicenses Substance code.

**Scope: this file covers only material copied or adapted into this repository's source.** It is NOT a complete
inventory of third-party code bundled into built artifacts (for example Lit and `@charm-ux/core`, which minified bundles
can contain without their license comments).

**Release gate (mandatory):** before any package or site artifact is published, uploaded or deployed, a complete
license inventory and the required notices for every dependency bundled into that artifact must be produced and
shipped with it. This file alone never certifies an artifact: where a built artifact carries generated runtime notices
(for example `THIRD_PARTY_RUNTIME_NOTICES.md` in the documentation site), those notices are the inventory for it.

## Entries

Each entry names the upstream source, version and license, the files in this repository that copy or adapt it, and the
license text it requires.

### Material Web 2.5.0 tests (`@material/web` 2.5.0)

- Source: https://github.com/material-components/material-web, tag `v2.5.0`, commit
  `b4de401eb665ec63474f39319a4ba8f2145974cc`.
- License: Apache License 2.0. The license text is the same as this repository's `LICENSE`. The upstream repository
  has no `NOTICE` file at that commit.
- Files: `tests/upstream/material-web-2.5.0/**`. These are copied unmodified, byte for byte. They are the commit's
  non-labs `*_test.ts` files and the `testing/` helpers those tests use, pinned by SHA-256 in
  `tests/upstream/material-web-2.5.0.lock.json`. Every file keeps its upstream copyright and license header
  (`Copyright <year> Google LLC`, `SPDX-License-Identifier: Apache-2.0`). The exception is
  `internal/controller/is-rtl_test.ts`, which has no header upstream and is vendored as is (Copyright Google LLC,
  Apache-2.0).
- These files are test inputs only. They are not part of any package or site artifact.
