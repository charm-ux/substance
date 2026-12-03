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

Each entry names the upstream source, version and license, the files in this repository that copy or adapt it, and
the license text it requires.

## GitHub mark (GitHub's logo, used per GitHub's logo guidelines)

- Source: `SVG/GitHub_Invertocat_Black.svg` in GitHub's logo package, https://brand.github.com/GitHub_Logos.zip, linked
  from https://github.com/logos (1,559 bytes, SHA-256 `693d7abe6f899646cc2e96856723b45e95f71885a54910b2749f6decdf7e1ee1`).
- Terms: GitHub's logo guidelines (https://github.com/logos). The mark is GitHub's trademark and artwork. It is not
  licensed under Apache-2.0, it is not adapted from material-web, and nothing in this repository grants any right in it.
- File: `packages/docs/src/github-mark.ts` holds the file byte for byte (`tests/site/github-mark.test.mjs` checks the
  hash). It has no entry in `provenance.json`, whose kinds record Substance's own and Apache-licensed code.
- Where it is used: the documentation site's app bar shows it, unmodified, only as the icon of a link to Substance's
  repository (accessible name "GitHub repository"): black on a light scheme and white on a dark one. That white rendering
  is the package's `GitHub_Invertocat_White.svg`, which differs only in the fill.

## Litro scaffold, @beatzball/create-litro 0.15.3 (Apache-2.0)

- Source: the published `@beatzball/create-litro` 0.15.3 package (https://github.com/beatzball/litro,
  `packages/create-litro`), fullstack recipe template under `dist/recipes/fullstack/template/`.
- The published package declares `Apache-2.0`, ships a LICENSE file ("Copyright 2026 beatzball", reproduced below)
  and no NOTICE file, so there is no NOTICE text to carry. The documentation site also depends on
  `@beatzball/litro` 0.17.4 (Apache-2.0, no NOTICE file); it is installed, not copied. Its runtime code is
  bundled into the built site, which falls under the release gate above (this file alone does not satisfy it).
- Copied, each .ts file then given a change-notice header comment (`tsconfig.json` is JSON and carries no header;
  it is unmodified):
  - `app.ts` -> `packages/docs/app.ts` (a comment that referred to the scaffold's verification script, which does
    not exist here, was corrected)
  - `app-main.ts` -> `packages/docs/app-main.ts` (form-actions enhancement removed, route paths prefixed with the
    build-time base path, the browser-only Substance runtime loaded)
  - `server/middleware/vite-dev.ts` -> `packages/docs/server/middleware/vite-dev.ts` (header only)
  - `server/routes/[...].ts` -> relocated to `packages/docs/server/handlers/pages.ts` (the build-time base path is
    stripped from the request path before route matching)
  - `tsconfig.json` -> `packages/docs/tsconfig.json`
- Adapted derivatives: `packages/docs/nitro.config.ts` and `packages/docs/vite.config.ts` (server actions removed,
  build-time base path, explicit catch-all handler registration, closure-capture plugin, second Vite entry and CSS
  asset naming added). The page files are original.
- License text, verbatim from that package's LICENSE:

```text
                                 Apache License
                           Version 2.0, January 2004
                        http://www.apache.org/licenses/

   TERMS AND CONDITIONS FOR USE, REPRODUCTION, AND DISTRIBUTION

   1. Definitions.

      "License" shall mean the terms and conditions for use, reproduction,
      and distribution as defined by Sections 1 through 9 of this document.

      "Licensor" shall mean the copyright owner or entity authorized by
      the copyright owner that is granting the License.

      "Legal Entity" shall mean the union of the acting entity and all
      other entities that control, are controlled by, or are under common
      control with that entity. For the purposes of this definition,
      "control" means (i) the power, direct or indirect, to cause the
      direction or management of such entity, whether by contract or
      otherwise, or (ii) ownership of fifty percent (50%) or more of the
      outstanding shares, or (iii) beneficial ownership of such entity.

      "You" (or "Your") shall mean an individual or Legal Entity
      exercising permissions granted by this License.

      "Source" form shall mean the preferred form for making modifications,
      including but not limited to software source code, documentation
      source, and configuration files.

      "Object" form shall mean any form resulting from mechanical
      transformation or translation of a Source form, including but
      not limited to compiled object code, generated documentation,
      and conversions to other media types.

      "Work" shall mean the work of authorship, whether in Source or
      Object form, made available under the License, as indicated by a
      copyright notice that is included in or attached to the work
      (an example is provided in the Appendix below).

      "Derivative Works" shall mean any work, whether in Source or Object
      form, that is based on (or derived from) the Work and for which the
      editorial revisions, annotations, elaborations, or other modifications
      represent, as a whole, an original work of authorship. For the purposes
      of this License, Derivative Works shall not include works that remain
      separable from, or merely link (or bind by name) to the interfaces of,
      the Work and Derivative Works thereof.

      "Contribution" shall mean any work of authorship, including
      the original version of the Work and any modifications or additions
      to that Work or Derivative Works thereof, that is intentionally
      submitted to Licensor for inclusion in the Work by the copyright owner
      or by an individual or Legal Entity authorized to submit on behalf of
      the copyright owner. For the purposes of this definition, "submitted"
      means any form of electronic, verbal, or written communication sent
      to the Licensor or its representatives, including but not limited to
      communication on electronic mailing lists, source code control systems,
      and issue tracking systems that are managed by, or on behalf of, the
      Licensor for the purpose of discussing and improving the Work, but
      excluding communication that is conspicuously marked or otherwise
      designated in writing by the copyright owner as "Not a Contribution."

      "Contributor" shall mean Licensor and any individual or Legal Entity
      on behalf of whom a Contribution has been received by Licensor and
      subsequently incorporated within the Work.

   2. Grant of Copyright License. Subject to the terms and conditions of
      this License, each Contributor hereby grants to You a perpetual,
      worldwide, non-exclusive, no-charge, royalty-free, irrevocable
      copyright license to reproduce, prepare Derivative Works of,
      publicly display, publicly perform, sublicense, and distribute the
      Work and such Derivative Works in Source or Object form.

   3. Grant of Patent License. Subject to the terms and conditions of
      this License, each Contributor hereby grants to You a perpetual,
      worldwide, non-exclusive, no-charge, royalty-free, irrevocable
      (except as stated in this section) patent license to make, have made,
      use, offer to sell, sell, import, and otherwise transfer the Work,
      where such license applies only to those patent claims licensable
      by such Contributor that are necessarily infringed by their
      Contribution(s) alone or by combination of their Contribution(s)
      with the Work to which such Contribution(s) was submitted. If You
      institute patent litigation against any entity (including a
      cross-claim or counterclaim in a lawsuit) alleging that the Work
      or a Contribution incorporated within the Work constitutes direct
      or contributory patent infringement, then any patent licenses
      granted to You under this License for that Work shall terminate
      as of the date such litigation is filed.

   4. Redistribution. You may reproduce and distribute copies of the
      Work or Derivative Works thereof in any medium, with or without
      modifications, and in Source or Object form, provided that You
      meet the following conditions:

      (a) You must give any other recipients of the Work or
          Derivative Works a copy of this License; and

      (b) You must cause any modified files to carry prominent notices
          stating that You changed the files; and

      (c) You must retain, in the Source form of any Derivative Works
          that You distribute, all copyright, patent, trademark, and
          attribution notices from the Source form of the Work,
          excluding those notices that do not pertain to any part of
          the Derivative Works; and

      (d) If the Work includes a "NOTICE" text file as part of its
          distribution, then any Derivative Works that You distribute must
          include a readable copy of the attribution notices contained
          within such NOTICE file, excluding those notices that do not
          pertain to any part of the Derivative Works, in at least one
          of the following places: within a NOTICE text file distributed
          as part of the Derivative Works; within the Source form or
          documentation, if provided along with the Derivative Works; or,
          within a display generated by the Derivative Works, if and
          wherever such third-party notices normally appear. The contents
          of the NOTICE file are for informational purposes only and
          do not modify the License. You may add Your own attribution
          notices within Derivative Works that You distribute, alongside
          or as an addendum to the NOTICE text from the Work, provided
          that such additional attribution notices cannot be construed
          as modifying the License.

      You may add Your own copyright statement to Your modifications and
      may provide additional or different license terms and conditions
      for use, reproduction, or distribution of Your modifications, or
      for any such Derivative Works as a whole, provided Your use,
      reproduction, and distribution of the Work otherwise complies with
      the conditions stated in this License.

   5. Submission of Contributions. Unless You explicitly state otherwise,
      any Contribution intentionally submitted for inclusion in the Work
      by You to the Licensor shall be under the terms and conditions of
      this License, without any additional terms or conditions.
      Notwithstanding the above, nothing herein shall supersede or modify
      the terms of any separate license agreement you may have executed
      with Licensor regarding such Contributions.

   6. Trademarks. This License does not grant permission to use the trade
      names, trademarks, service marks, or product names of the Licensor,
      except as required for reasonable and customary use in describing the
      origin of the Work and reproducing the content of the NOTICE file.

   7. Disclaimer of Warranty. Unless required by applicable law or
      agreed to in writing, Licensor provides the Work (and each
      Contributor provides its Contributions) on an "AS IS" BASIS,
      WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or
      implied, including, without limitation, any warranties or conditions
      of TITLE, NON-INFRINGEMENT, MERCHANTABILITY, or FITNESS FOR A
      PARTICULAR PURPOSE. You are solely responsible for determining the
      appropriateness of using or redistributing the Work and assume any
      risks associated with Your exercise of permissions under this License.

   8. Limitation of Liability. In no event and under no legal theory,
      whether in tort (including negligence), contract, or otherwise,
      unless required by applicable law (such as deliberate and grossly
      negligent acts) or agreed to in writing, shall any Contributor be
      liable to You for damages, including any direct, indirect, special,
      incidental, or consequential damages of any character arising as a
      result of this License or out of the use or inability to use the
      Work (including but not limited to damages for loss of goodwill,
      work stoppage, computer failure or malfunction, or any and all
      other commercial damages or losses), even if such Contributor
      has been advised of the possibility of such damages.

   9. Accepting Warranty or Additional Liability. While redistributing
      the Work or Derivative Works thereof, You may choose to offer,
      and charge a fee for, acceptance of support, warranty, indemnity,
      or other liability obligations and/or rights consistent with this
      License. However, in accepting such obligations, You may act only
      on Your own behalf and on Your sole responsibility, not on behalf
      of any other Contributor, and only if You agree to indemnify,
      defend, and hold each Contributor harmless for any liability
      incurred by, or claims asserted against, such Contributor by reason
      of your accepting any such warranty or additional liability.

   END OF TERMS AND CONDITIONS

   APPENDIX: How to apply the Apache License to your work.

      To apply the Apache License to your work, attach the following
      boilerplate notice, with the fields enclosed by brackets "[]"
      replaced with your own identifying information. (Don't include
      the brackets!)  The text should be enclosed in the appropriate
      comment syntax for the file format. We also recommend that a
      file or class name and description of purpose be included on the
      same "printed page" as the copyright notice for easier
      identification within third-party archives.

   Copyright 2026 beatzball

   Licensed under the Apache License, Version 2.0 (the "License");
   you may not use this file except in compliance with the License.
   You may obtain a copy of the License at

       http://www.apache.org/licenses/LICENSE-2.0

   Unless required by applicable law or agreed to in writing, software
   distributed under the License is distributed on an "AS IS" BASIS,
   WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
   See the License for the specific language governing permissions and
   limitations under the License.
```

## @lit/context 1.1.6 (BSD-3-Clause)

- Source: the published `@lit/context` 1.1.6 package (https://github.com/lit/lit, `packages/context`), a runtime
  dependency of `@charm-ux/substance` (exact pin in `packages/substance/package.json`).
- Installed, not copied: no file in this repository copies or adapts it. The package build (`tsc`) leaves it an external
  import, so the npm package's `dist` does not contain its code. When the documentation site bundles it, it falls under
  the release gate above, and the site's generated runtime notices are the inventory for that artifact.
- The published package declares `BSD-3-Clause` and ships a LICENSE file ("Copyright (c) 2021 Google LLC. All rights
  reserved.", reproduced below) and no NOTICE file.
- License text, verbatim from that package's LICENSE:

```text
BSD 3-Clause License

Copyright (c) 2021 Google LLC. All rights reserved.

Redistribution and use in source and binary forms, with or without
modification, are permitted provided that the following conditions are met:

1. Redistributions of source code must retain the above copyright notice, this
   list of conditions and the following disclaimer.

2. Redistributions in binary form must reproduce the above copyright notice,
   this list of conditions and the following disclaimer in the documentation
   and/or other materials provided with the distribution.

3. Neither the name of the copyright holder nor the names of its
   contributors may be used to endorse or promote products derived from
   this software without specific prior written permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS"
AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE
IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE
DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE
FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL
DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR
SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER
CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY,
OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE
OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
```

## Lit 3.3.3 (`lit` 3.3.3, BSD-3-Clause)

- Source: the published `lit` 3.3.3 package (https://github.com/lit/lit, `packages/lit`), a runtime dependency of
  `@charm-ux/substance` (exact pin in `packages/substance/package.json`; the version `@charm-ux/core` 0.5.2 resolves, so
  one copy is installed).
- Installed, not copied: no file in this repository copies or adapts it. The package build (`tsc`) leaves it an external
  import, so the npm package's `dist` does not contain its code. When the documentation site bundles it, it falls under
  the release gate above, and the site's generated runtime notices are the inventory for that artifact.
- The published package declares `BSD-3-Clause` and ships a LICENSE file ("Copyright (c) 2017 Google LLC. All rights
  reserved.", reproduced below) and no NOTICE file.
- License text, verbatim from that package's LICENSE:

```text
BSD 3-Clause License

Copyright (c) 2017 Google LLC. All rights reserved.

Redistribution and use in source and binary forms, with or without
modification, are permitted provided that the following conditions are met:

1. Redistributions of source code must retain the above copyright notice, this
   list of conditions and the following disclaimer.

2. Redistributions in binary form must reproduce the above copyright notice,
   this list of conditions and the following disclaimer in the documentation
   and/or other materials provided with the distribution.

3. Neither the name of the copyright holder nor the names of its
   contributors may be used to endorse or promote products derived from
   this software without specific prior written permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS"
AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE
IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE
DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE
FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL
DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR
SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER
CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY,
OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE
OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
```

## Material Web 2.5.0 tests (`@material/web` 2.5.0)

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

## Material Web 2.5.0 inventories (`@material/web` 2.5.0)

- Source: the published `@material/web` 2.5.0 npm package (its `.js`, `.d.ts`, compiled stylesheets and
  `custom-elements.json`).
- License: Apache License 2.0. The license text is the same as this repository's `LICENSE`. The package has no
  `NOTICE` file.
- Files: `inventory/tags.json`, `inventory/import-surface.json` and `inventory/tokens.json`. These are data derived
  from the package by `scripts/inventory/material-web.mjs`: tag, class and module names, export names, and CSS custom
  property names with their fallback values (Copyright Google LLC, Apache-2.0). Each file records its source and
  license in its `source` and `license` fields.
- These files are test inputs only. They are not part of any package or site artifact.

## Material Web 2.5.0 docs contract (`material-components/material-web` v2.5.0)

- Source: the 20 component documentation pages, `docs/components/<page>.md`, of the `material-components/material-web`
  repository at tag `v2.5.0` (commit `b4de401eb665ec63474f39319a4ba8f2145974cc`), read from that commit's source
  archive and checked against the SHA-256 of each page. The pages themselves are not committed.
- License: Apache License 2.0 (the repository's `LICENSE` at that commit, the same text as this repository's
  `LICENSE`). The repository has no `NOTICE` file.
- File: `inventory/docs-contract.json`. This is data derived from the pages by `scripts/inventory/material-web-docs.mjs`:
  per element, the names, attributes, types and defaults of the documented properties, methods and events, and the
  names of the documented slots, CSS parts and CSS custom properties (Copyright Google LLC, Apache-2.0). No
  documentation prose is copied. The file records its source and license in its `source` and `license` fields.
- This file is a test input only. It is not part of any package or site artifact.

## Material Symbols Outlined icon font (`material-symbols` 0.49.0, Apache-2.0)

- Source: the published `material-symbols` 0.49.0 npm package, a repackaging of Google's Material Symbols fonts by
  marella (https://github.com/marella/material-symbols, tag `v0.49.0`, commit
  `05ffcb60aba8e4415f06c01ed9ccb531f7483b69`); it is not published by Google. Its update workflow downloads Google's
  current Material Symbols variable fonts unmodified. The file used is the font's own: family name
  `Material Symbols Outlined`, `Version 2.983`, unique ID `2.983;GOOG;MaterialSymbolsOutlined-Regular`.
- License: Apache License 2.0. The package declares `Apache-2.0` and ships the Apache License 2.0 text (the standard
  text, with the appendix template unfilled; its terms are the same as this repository's `LICENSE`). The package has no
  `NOTICE` file.
- File: `material-symbols-outlined.woff2` only (the variable font with the FILL, GRAD, opsz and wght axes; 4,025,760
  bytes, SHA-256 `35a85f8178042c67bed7c25b254a889ff77aa534462b92eb9e9d038fdd654dfc`, pinned in
  `scripts/site/pinned-asset.mjs`). It is not copied into this repository: it is a devDependency of the root and the docs
  workspace, never of `@charm-ux/substance`, and Substance does not ship or load it (as with `@material/web`, apps load
  the icon font themselves).
- Where it is used: the docs build copies it, unmodified, to `fonts/material-symbols-outlined.woff2` in the documentation
  site, so the site serves its own copy; the product tests serve the same bytes to both libraries' pages. No other file
  of the package is served.

## Roboto font (`@fontsource-variable/roboto` 5.3.0, OFL-1.1)

- Source: the published `@fontsource-variable/roboto` 5.3.0 npm package, Fontsource's repackaging of Google Fonts' Roboto
  (https://github.com/fontsource/font-files, directory `fonts/variable/roboto`; the package's metadata names its source as
  https://github.com/google/fonts, Google Fonts revision `v51`); it is not published by Google. The file used is a Latin
  subset that Fontsource cut from Google Fonts' variable Roboto; its own name table reads family `Roboto`,
  `Version 3.015; 2026`, unique ID `3.015;GOOG;Roboto-Regular`, copyright "Copyright 2011 The Roboto Project Authors
  (https://github.com/googlefonts/roboto-classic)". The font declares no Reserved Font Name.
- License: SIL Open Font License 1.1. The package declares `OFL-1.1` and ships the license text reproduced below,
  verbatim, with the font's copyright notice.
- File: `files/roboto-latin-wght-normal.woff2` only (upright, variable in weight from 100 to 900, the Latin character
  range; 43,136 bytes, SHA-256 `1404ca348bd75ef836f4dd8b6f2cc719458642d1237c368296b2fc652dca47dc`, pinned in
  `scripts/site/pinned-asset.mjs`). It is not copied into this repository: it is a devDependency of the root and the docs
  workspace, never of `@charm-ux/substance`, and Substance does not ship or load it (as with `@material/web`, whose type
  tokens name Roboto and leave loading it to the app).
- Where it is used: the docs build copies it, unmodified, to `fonts/roboto-latin-wght-normal.woff2` in the documentation
  site, which sets its text and its examples in it. The root declaration lets the repository's tests check the installed
  file against its pin. No other file of the package is served. This file, with the license text below, is published
  with the site.

```text
Copyright 2011 The Roboto Project Authors (https://github.com/googlefonts/roboto-classic) Roboto-Italic[wdth,wght].ttf: Copyright 2011 The Roboto Project Authors (https://github.com/googlefonts/roboto-classic)

This Font Software is licensed under the SIL Open Font License, Version 1.1.
This license is copied below, and is also available with a FAQ at:
http://scripts.sil.org/OFL


-----------------------------------------------------------
SIL OPEN FONT LICENSE Version 1.1 - 26 February 2007
-----------------------------------------------------------

PREAMBLE
The goals of the Open Font License (OFL) are to stimulate worldwide
development of collaborative font projects, to support the font creation
efforts of academic and linguistic communities, and to provide a free and
open framework in which fonts may be shared and improved in partnership
with others.

The OFL allows the licensed fonts to be used, studied, modified and
redistributed freely as long as they are not sold by themselves. The
fonts, including any derivative works, can be bundled, embedded,
redistributed and/or sold with any software provided that any reserved
names are not used by derivative works. The fonts and derivatives,
however, cannot be released under any other type of license. The
requirement for fonts to remain under this license does not apply
to any document created using the fonts or their derivatives.

DEFINITIONS
"Font Software" refers to the set of files released by the Copyright
Holder(s) under this license and clearly marked as such. This may
include source files, build scripts and documentation.

"Reserved Font Name" refers to any names specified as such after the
copyright statement(s).

"Original Version" refers to the collection of Font Software components as
distributed by the Copyright Holder(s).

"Modified Version" refers to any derivative made by adding to, deleting,
or substituting -- in part or in whole -- any of the components of the
Original Version, by changing formats or by porting the Font Software to a
new environment.

"Author" refers to any designer, engineer, programmer, technical
writer or other person who contributed to the Font Software.

PERMISSION & CONDITIONS
Permission is hereby granted, free of charge, to any person obtaining
a copy of the Font Software, to use, study, copy, merge, embed, modify,
redistribute, and sell modified and unmodified copies of the Font
Software, subject to the following conditions:

1) Neither the Font Software nor any of its individual components,
in Original or Modified Versions, may be sold by itself.

2) Original or Modified Versions of the Font Software may be bundled,
redistributed and/or sold with any software, provided that each copy
contains the above copyright notice and this license. These can be
included either as stand-alone text files, human-readable headers or
in the appropriate machine-readable metadata fields within text or
binary files as long as those fields can be easily viewed by the user.

3) No Modified Version of the Font Software may use the Reserved Font
Name(s) unless explicit written permission is granted by the corresponding
Copyright Holder. This restriction only applies to the primary font name as
presented to the users.

4) The name(s) of the Copyright Holder(s) or the Author(s) of the Font
Software shall not be used to promote, endorse or advertise any
Modified Version, except to acknowledge the contribution(s) of the
Copyright Holder(s) and the Author(s) or with their explicit written
permission.

5) The Font Software, modified or unmodified, in part or in whole,
must be distributed entirely under this license, and must not be
distributed under any other license. The requirement for fonts to
remain under this license does not apply to any document created
using the Font Software.

TERMINATION
This license becomes null and void if any of the above conditions are
not met.

DISCLAIMER
THE FONT SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO ANY WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT
OF COPYRIGHT, PATENT, TRADEMARK, OR OTHER RIGHT. IN NO EVENT SHALL THE
COPYRIGHT HOLDER BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY,
INCLUDING ANY GENERAL, SPECIAL, INDIRECT, INCIDENTAL, OR CONSEQUENTIAL
DAMAGES, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING
FROM, OUT OF THE USE OR INABILITY TO USE THE FONT SOFTWARE OR FROM
OTHER DEALINGS IN THE FONT SOFTWARE.
```
