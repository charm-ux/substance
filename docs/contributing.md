# Contributing locally

Use the pinned Node version in `.nvmrc` and pnpm version in `package.json`.
Work only in a repository-local `.worktrees/` checkout; dependencies and scanner
installation are per-worktree. `.npmrc` and the lockfile use only public npm.
Run `pnpm install --frozen-lockfile` and acquire the pinned scanner with
`node scripts/security/gitleaks.mjs install` when network acquisition is authorized.
The installer verifies archive and executable checksums; never fabricate integrity
values or weaken gates to accommodate a registry problem. It keeps the verified
archive in ignored `.airig/tools/gitleaks/<version>/archives/` and on a later install
re-verifies that archive against the pinned SHA-256 instead of downloading again.
A kept archive with wrong bytes, a symlink, a directory or an oversized file fails
closed with nothing extracted and is never silently replaced; delete it to download again.

## Adding a dependency

A new runtime dependency needs the owner's approval first. Pin it to an exact version (no `^` or `~`) in the one
package's `package.json`, and add it with the package manager against public npm, for example
`pnpm add --save-exact --filter <package> <name>@<version>`. The lockfile diff must be limited to that package (list any
transitive dependencies in the pull request). Add the package's license notice to `THIRD_PARTY_NOTICES.md`, and when it is
bundled into the documentation site, check that `scripts/site/notices.mjs` accepts it (a license text that contains an
e-mail address needs a curated copy under `scripts/site/curated/`, verbatim apart from that address, because published
text may not contain one).

**Documented exception: a hand-added lockfile entry.** On a workstation whose npm registry is a mirror rather than public
npm, `pnpm add` re-resolves the whole lockfile: it rewrites every entry with the mirror's tarball URLs and, where the mirror
gives none, a weaker integrity value. That lockfile must never be committed. When that is the situation, the dependency is
locked by hand instead, and only then:

- the entry is the only lockfile change: the importer's dependency line, the package's `packages:` entry and its
  `snapshots:` entry (plus its own dependencies' entries, if it has any), written in the lockfile's usual form with no
  `tarball:` field and no URL;
- its `integrity` is a sha512 value taken from a public source that does not go through the mirror, and the pull request
  names that source: `npm view <name>@<version> dist.integrity --registry https://registry.npmjs.org` when that registry is
  reachable, or the lockfile of a project that resolves the exact version from public npm. The tarball is also fetched
  and its sha512 computed locally (`npm pack <name>@<version> --json` prints it), and the two values must be equal. An
  integrity value is never made up or copied from the mirror's metadata;
- CI's public frozen install (`pnpm install --frozen-lockfile --registry=https://registry.npmjs.org/`) is the final check,
  and the pull request says how the CI log shows that the package was fetched rather than restored from a cache.

Every other dependency change is made with the package manager (or a wrapper around it), never by editing the lockfile.

### Dependency note: inflation override

The test runner's dev server pulls in `inflation` through `co-body` (range `^2.0.0`). The root `package.json`
pins it to 2.0.0 with a pnpm override because the published integrity hash of 2.1.0 is falsely reported by
the repository privacy scanner (an opaque base64 hash, not workstation data). This is an interim workaround: it
affects development and test tooling only, not Substance's package dependencies, but it holds back normal updates
of that package. The intended fix is a narrow scanner change that recognizes validated lockfile integrity fields,
which needs separate human review as a protected change; remove the override once that lands.

## Adding a component

The packages are `packages/substance` (the library, `@charm-ux/substance`) and `packages/docs` (the Litro documentation
site, `@substance/docs`). `md-divider` is the first component and the pilot of the workflow below; the full component
workflow and its coverage gate are documented here as the remaining gates land.

- Modules follow `@material/web` 2.5.0's layout: `src/<path>.ts` builds to `dist/<path>.js`, importable as
  `@charm-ux/substance/<path>.js` (the package's `./*.js` export, because `@material/web` publishes every module by path).
  `src/all.ts` and `src/common.ts` are the counterparts of `@material/web/all.js` and `common.js`; each component adds
  its modules there when it lands.
- Derived at build time and ignored by git, so parallel branches never edit them:
  `packages/substance/src/index.ts` (written by `scripts/sync.mjs barrel`), the package root, which only re-exports
  `all.js`; it is a Substance extension (`@material/web` has no root entry), so it is never listed as a Material import
  path. Also the custom elements manifest (`packages/substance/custom-elements.json`, written by `cem analyze`) and the
  two shipped copies of `THIRD_PARTY_NOTICES.md` (written by `scripts/sync.mjs notices`).
- Elements extend `SubstanceElement` (`src/internal/substance-element.ts`: core's `CharmElement` with the platform `dir`
  property and without core's `ready` event, as on `@material/web`'s elements, and typed as they are: `styles`, `dir`
  and `firstUpdated` as `LitElement` declares them, with the members kept from core) and register through
  `defineElement` (`src/internal/registration.ts`: native and idempotent; an existing definition of the tag wins and
  nothing throws).
  Each component has a class-only entry, `src/<component>/class.ts` (a Substance extension), which the registering
  module re-exports. Adapted files carry the licence header and a `provenance.json` entry (see "Licence and provenance").
- When a component's vendored upstream tests pass against Substance in every engine where the baseline passes, remove
  them from `tests/upstream/pending.json` (the upstream gate requires it).
- Product specs (`tests/product/`, Playwright, Chromium, Firefox and WebKit) are differential: each renders the same
  markup with `@material/web` 2.5.0 and with Substance's built output in two pages of the same browser context. The
  helpers serve both libraries unbundled: Playwright routes a reserved `.test` origin to the request handler in
  `support/serve.mjs` (set up by the fixtures in `support/fixtures.mjs`), so no server listens and no port is used.
  Build the library before running them:
  - `<component>.diff.mjs` describes the component: entries, the parts whose computed styles are compared, the states
    its styles distinguish (including RTL where the inline direction matters), its tokens from
    `inventory/tokens.json`, tokens with no visible effect in a state (each with the state that shows it), and the
    examples of its docs page. A part may sit in a nested shadow root (`shadow: ['md-ripple', '.surface']`) or in the
    light DOM (`light: '[slot=icon]'`); a state may add an interaction (`interact: 'hover' | 'focus' | 'press'`), done
    with real input. Styles are read once every animation and transition in the component has been finished. The
    examples live in the docs package (`packages/docs/src/examples/<page>.ts`), so the page and the visual diff render
    the same markup.
  - `<component>.tokens.spec.mjs` runs the token differential (`support/token-diff.mjs`, spec 6.2): for every token in
    every state, the computed styles equal `@material/web`'s with the token unset and set, and the token changes the
    rendering. Each test covers one token in one chunk of states from `stateChunks(component)`, at most
    `PART_READS_PER_TEST` (120) / the component's part count states, so no single test is long next to a CI shard,
    which is balanced test by test (see "Shards balanced by measured duration"). `tokenDiff` charges every diff's part count to the
    running test, whatever pair or component it uses, and fails the test past 120 (`tests/product/token-budget.spec.mjs`).
    `<component>.visual.spec.mjs` runs the visual differential (`support/visual-diff.mjs`, spec 6.5): a
    pixel diff of every docs example, within the page's tolerance in `tests/product/visual-diff.config.json` (0 unless
    the page has an entry; a non-zero tolerance needs a reason). `<component>.api.spec.mjs` checks the public API and
    every matched quirk against both libraries.
  - Negative controls are permanent tests on fixtures (`tests/product/fixtures/`, plain browser modules that register a
    deliberately wrong subclass of the class-only entry), never edits to the component.
  - Add the component to `tests/product/components.json`: its name (the spec files' prefix and the docs page's name)
    and the Substance sources its specs load in the page (from its spec and diff files, the product modules they import,
    also another component's, and the fixtures they name), each a source directory or one module path without `.js`
    (for example `"list": ["list", "divider/divider", "icon/icon", "labs/item"]`). A pull request's CI run uses it to
    run only the affected specs (see "Affected-only product runs"), and `tests/ci/select-specs.test.mjs` requires the
    entries to be exactly what the specs load. A spec or diff module names a Substance module only through
    `substanceUrl` from `support/fixtures.mjs`, imported by that name and called with a string literal or a literal
    array of them written in the call (`substanceUrl('divider/divider')`, `substanceUrl(['list/list', 'list/list-item'])`,
    module paths without `.js`); a fixture only by a literal import (`import '/lib/substance/radio/class.js'`). Name
    each fixture by a string literal (its file name). Any other mention of the library path in `tests/product` (a
    literal URL, a concatenation, the base as a value, a template, a comment), a renamed or namespace import of the
    helper, a call with any other argument, or a fixture no spec names makes every pull request run every spec.
- Document what the component's Material docs page documents (`inventory/docs-contract.json`, see "Docs contract"):
  in the class JSDoc, `@fires {<type>} <name> - <description>` for every event with the page's type text exactly,
  `@slot - <description>` for the default slot and `@slot <name> - ...` for each named slot, `@csspart <name> - ...`
  and `@cssprop <name> - ...` for each listed CSS property (Material's own `@fires <name> {<type>}` form records no type,
  so do not copy it). Back every event the manifest lists with a product test that proves the element dispatches it:
  an entry `"<tag>": { "<event>": { "spec": "tests/product/<file>.spec.mjs", "test": "<literal test title>" } }` in
  `tests/product/events.json`. Then remove the tag from `docs` in `tests/api/pending.json`.
- While no component is registered by `src/all.ts` and `tests/product/` does not exist, the browser stages of
  `verify:product` check the built output and report "no product specs yet: 0 specs, 0 failures". Once a component
  exists, a missing `tests/product/` blocks; when `tests/product/` exists, Playwright runs it and the minimum test count
  applies to every CI shard.

Set `SUBSTANCE_PRODUCT_PORT` (integer, 1024-65535, default 4321) to run the product tests on another port, so worktrees can
verify in parallel.

## Material Web inventories

`inventory/` holds the contract of `@material/web` 2.5.0, derived from the installed package (the published tarball's
contents, never the upstream repository) by `scripts/inventory/material-web.mjs`:

- `tags.json`: the 43 custom elements the non-labs modules define, each with its `Md*` class, defining module and
  Material docs page (`null` for the two field tags, which have no page).
- `import-surface.json`: the 65 importable modules of spec section 3.1 (63 public modules plus `testing/harness.js` and
  `testing/transform-pseudo-classes.js`), each with its runtime export names. Where the `.d.ts` exports more (types),
  the entry also lists `declarationExports` and sets `declarationsDiffer`.
- `tokens.json`: every public `var(--md-*, <fallback>)` the compiled non-labs styles read (1,658 distinct names), per
  component, keyed by the tag without its `md-` prefix (`divider`, `filled-button`), with the stylesheets in the
  element's cascade order; the typography styles are under `styleModules`. Private `--_*` properties are not tokens.
  Fallbacks are normalised only by whitespace (the rule is the file's `fallbackRule` field). A name a component reads
  with more than one fallback (a few per-corner shape tokens upstream) records the sorted array of them.

`node scripts/inventory/material-web.mjs check` compares the committed files with a fresh generation; `write`
regenerates them. `tests/inventory/inventory.test.mjs` requires them to match byte for byte, to hold exactly those
counts, and to agree with independent sources (the manifest, the modules' namespaces, the TypeScript checker, a plain
scan of the styles). The files are derived Apache-2.0 data; their notice is in `THIRD_PARTY_NOTICES.md`.

## Docs contract (D7)

Substance's custom elements manifest documents what Material's docs pages document, so a wrapper generator can rely on
it (spec D7; Material's own manifest records the events, which the manifest gate compares, but no slots, parts or CSS
properties for the 43 tags).
`inventory/docs-contract.json` is what Material's 20 docs pages (`docs/components/<page>.md` at the v2.5.0 commit, the
`page` of `tags.json`) document for their 41 tags (the two field tags have no page): the Properties, Methods and Events
tables of each page's generated API section (names, attributes, types, defaults, parameters, return types, bubbles and
composed; never descriptions), the slots, the CSS parts, and the CSS properties of its Theming section.
`scripts/inventory/material-web-docs.mjs` derives it. The pages are not vendored: the script reads them from the
upstream source archive of the pinned commit (the archive the vendored tests come from, `scripts/vendor/material-web.mjs`),
caches them in ignored `.airig/docs/<commit>/`, and checks every read against the SHA-256 of each page it pins, so a
changed page fails closed. The committed file records the commit and, per page, its path, commit and SHA-256.

No test touches the network. `node scripts/inventory/material-web-docs.mjs --check` compares the committed file with a
fresh generation from the pinned pages (it downloads the archive on a cold cache); `--write` regenerates it. It is not
part of `pnpm test` or verify: run `--check` by hand whenever the script, the pins or the inventories change, quote its
output in the pull request, and reviewers run it too. `tests/inventory/docs-contract.test.mjs` checks the committed file
offline: its canonical form, the pinned commit and page hashes, the 41 tags with their inventory class and page, every
CSS property against `inventory/tokens.json`, and every event against `@material/web`'s own manifest. It tests each
extraction rule, with negative controls, on small synthetic fixture pages, not on Material's text.

Extraction is by rule, and any page a rule cannot read unambiguously fails generation (the script states each rule):

- Slots: in the pages' `html` code examples, each direct child of one of the page's own elements fills a slot (its
  `slot` attribute, or the default slot for an unnamed element or text). Prose such as `` `slot="icon"` `` or "the
  `start` slot" must name a slot the examples document, except in a tag's API table, which documents it for that tag
  (the filter chip's `selected-icon`). A slotted element nested below an element that is not its own fails.
  Tags of one page whose Properties tables list the same, non-empty set of names are variants of one component (the
  five buttons, the two text fields, ...): a slot the examples show on one variant is documented for all of them, so
  `md-filled-button` has the `icon` slot the examples show on `md-text-button`. Slots named only in a tag's own API
  table are not shared, and tags that are not variants (`md-chip-set` and its chips) share nothing.
- CSS parts: `md-<tag>::part(<name>)`; a bare `::part(<name>)` must name a part the page attributes that way.
- CSS properties: the `--md-*` rows of the page's `## Theming` tables, each recorded for the page's tags whose styles
  read it (`inventory/tokens.json`). A listed name no tag of the page reads fails, with one exact exception: the list
  page lists 11 `--md-list-item-*` tokens (avatar, image, icon size, container shape) that no 2.5.0 stylesheet reads;
  they are only in the package's SCSS token files. They are kept as `documentedUnread` data on `md-list-item`, not as
  CSS properties: Material's page documents them, but they do nothing in 2.5.0, and Substance does not document
  properties that do nothing.

The tables reproduce Material's quirks as written (the switch's events say they neither bubble nor compose; the radio's
`input` does not compose). Events are the same in the docs tables and in Material's manifest for every tag; the docs
gate below lists, as data, where the Properties and Methods tables disagree with the manifest (form API members the
manifest does not record, defaults the generator writes as `undefined`).

What is checked against it is the docs gate (`tests/api/docs-contract.test.mjs`, under "API gates"): per tag, every
event with its type text, every slot, CSS part and CSS property, in Substance's manifest; and, in the manifest gate,
that every event the manifest lists is backed by a product test (`tests/product/events.json`).

## API gates

Four Node test files compare the built Substance package with the inventories and with `@material/web` 2.5.0's own
`custom-elements.json` (spec sections 3.1, 6.2 static and 6.3):

- `tests/api/import-surface.test.mjs`: each of the 65 inventory modules exists as `dist/<same path>` with the same runtime
  export names and, where the inventory records them, the same `.d.ts` names. The root barrel and `<path>/class.js`
  class-only entries are Substance extensions (listed, never required); any other public module Material does not
  publish fails (put helpers under an `internal/` directory). The form mixins live at Material's path,
  `labs/behaviors/`, so that Material's `.d.ts` imports resolve alike; the gate lists them as support modules at
  Material's path (no labs tags; not a documented API).
- `tests/api/manifest-diff.test.mjs`, per tag:
  - Manifest: Substance's manifest declares the same class with the public and protected members (kind, type text,
    default, static, privacy, attribute, reflection, parameters, return type), attributes and events that Material's
    manifest records, flattened along its superclasses. Private members are not compared (the count is printed).
  - `.d.ts`: TypeScript consumers compile against the `.d.ts`, so Substance's built `.d.ts` is compared with Material's
    by TypeScript's checker (strict, strictNullChecks, strictFunctionTypes). The comparison covers every member the
    tag class has with a type (an annotation, or a literal initializer such as `readonly isTab = true`): its own and
    inherited ones, mixin members, the custom element and Lit callbacks that the analyzer's deny-lists drop from the
    manifests, and the members it inherits from outside Material's package (lit's `LitElement`'s and `HTMLElement`'s,
    such as `firstUpdated` and `dir`). A member missing from Substance's `.d.ts` is a difference. The declaration properties compared:
    - Key: the same member name on the same side (instance or static), with the key resolved. A unique symbol key is
      that symbol: each package's own at the same module path, or the same lib symbol, such as `Symbol.iterator`. A
      string key is not a symbol key with the same text (`"[MARK]"` is not `[MARK]`), and a constant of a literal
      type is its value. Two members with one key are a difference.
    - Kind: method or property, and for a property, a field or an accessor (getter, setter, or both).
    - Modifiers: optional, readonly (a getter without a setter is readonly), public, protected or private (for an
      accessor, the getter's and the setter's each), and abstract.
    - Types: a property's type, and a setter's type. A method's overloads, in order, each with abstract, its type
      parameters, its this parameter, each parameter (type, optional, rest), its type predicate (kind, parameter,
      type) and its return type, compared separately because method parameters are bivariant. A signature's type
      parameters pair by position, with modifiers (`const`, `in`, `out`), constraint and default compared.
    - Polymorphic `this`: TypeScript reads `this` in a member as the class, so a member declared with `this` is
      compared a second time as declared. There `this` matches only `this`.
    - The class itself (key `new`): abstract, and its constructors, each with its accessibility (an implicit
      constructor has its base class's) and the signature parts above. Call signatures merged into the class, and the
      index signatures of its instances and of its static side.
    - The tag map (key `tag map`): the package's `.d.ts` files hold exactly one `HTMLElementTagNameMap` entry for the
      tag, in the tag module's `declare global`, as Material's do. It is not optional and not readonly, and its type
      is the class's instance type (not `typeof` the class, nor another type).
  - Types are compared form by form from an explicit list, walking every position of both types. `any`, `unknown` and
    `never` must occur alike at every occurrence (no escape), mutual assignability is used only between primitives
    and literals, and a form not on the list is a difference that names it (fail closed). The forms handled:
    - `any`, `unknown`, `never`: only themselves.
    - Primitives and literals (string, number, bigint, boolean and enum).
    - Unique symbols: each package's own at the same module path.
    - Unions and intersections: matched member by member.
    - Polymorphic `this`: only `this`.
    - Type parameters: the same one, or the other signature's at the same position. Indexed access and template
      literal types: only the same type.
    - Alias instantiations: the same alias with equivalent arguments, or else what the alias stands for.
    - Generic references (`Array`, `Promise`, lit's `PropertyValueMap`) and tuples: the same declaration with each
      argument or element equivalent.
    - Classes: the class of a tag not pending in this gate is taken as itself, because it is gated in its own right.
      Any other class matches on every member Material's has with a type, by the member rule: a controller, an
      internal base such as `FocusRing` in `PropertyValues<FocusRing>`, or a pending tag's class.
    - Interfaces from outside both packages, such as `HTMLElement`: only themselves.
    - Interfaces each package declares at the same module path, and object types (type literals, function types,
      object literals, and mapped types such as `Record` and `Partial`): compared by structure. That means the same
      properties (by key and by the member rule), the same call and construct signatures (as above, abstract
      included), and the same index signatures (key type, readonly, type).

    For these members the manifest's type, parameter and return text is not compared. Members Material's `.d.ts` does
    not declare keep that comparison. Not compared:
    - parameter and type parameter names, and documentation;
    - global augmentations other than the tag map (Material's menu adds popover members to `HTMLElement`);
    - the types of exports reached through no tag class member (the import surface gate compares their names);
    - the variance annotations of a generic interface's own type parameters.

    These fail: a generic tag class, a member inherited through a generic base and declared with `this`, and a class
    or a unique symbol declared at another module path than Material's.

    The other direction: every public or protected member of Substance's tag class in its built `.d.ts` (its own and
    inherited ones, statics included) must be one Material's class has with a type, compared as above. Any other is a
    difference ("not a public or protected member of Material's class"), including a type-only optional method and a
    member Material has only as private. The exceptions are an explicit list, `DTS_EXTENSIONS` in `tests/api/gates.mjs`:
    the members `SubstanceElement` keeps from core (`scope`, `customTag`, `emit`, `findRootNode`, `static baseName`,
    `static dependencies`), which the gate prints as Substance extensions. Adding to the list needs the owner's
    approval. Private members, ES private names and a class's static `prototype` are not compared.
  - Material's manifest records no members of mixins (the form API from `labs/behaviors`: `disabled`, `form`, `labels`,
    `checkValidity`, `static formAssociated`, ...). For those, presence only is checked at run time: every name on
    Material's class (prototype chain and statics below LitElement) must be on Substance's class or in its manifest,
    except Lit's own names and names Material's manifest records as private. Their types and signatures are compared
    on the `.d.ts` (above); their manifest kind and default are not, and a class field that is not on the prototype is
    not required.
  - Run time: importing the tag's module defines it as the exported class; it observes the same attributes, and its Lit
    reactive properties (not `@state()`) have the same attribute, reflection, declared type and use of `converter`,
    `hasChanged` and `noAccessor` (whether set, not what they do). These checks fail closed: a Material class that
    cannot be loaded or read stops the gate, and a Substance one is a difference.
  - Listed, not failed: items inherited from `@charm-ux/core`; members and attributes Material's manifest lacks but its
    class has at run time; events, slots, parts and CSS properties Material's manifest does not record. Every
    normalisation rule is documented in `tests/api/gates.mjs` and has a test.
  - Every event Substance's manifest lists, whether Material records it or not, on any declaration of the tag, needs a
    product test that proves the element dispatches it: an entry in `tests/product/events.json` naming a spec under
    `tests/product/` and the literal title of a test the spec registers. The rule is deliberately narrow and read from
    the spec's syntax (TypeScript's parser), never its text:
    - the spec imports `test` under that name, once, from `./support/fixtures.mjs` or `@playwright/test`, binds nothing
      else named `test` (no local function, variable, parameter or other import) and uses `test` only as `test(...)` or
      `test.<member>`, never as a value (`const t = test`);
    - it names no `skip`, `fixme`, `fail` or `only` member of any expression, anywhere (conditional, in a hook or
      aliased);
    - its titles are the literal first arguments of `test('<title>', fn)` statements at the top level or directly in
      `test.describe('<title>', fn)` bodies, never ones in comments, strings, conditionals, loops, hooks or other
      functions.

    A missing entry, a spec that breaks this rule, a spec or title that does not exist, and an entry for an event the
    manifest does not list fail, whether or not the tag is pending.
- `tests/api/tokens-static.test.mjs`: each element's finalized styles read the same `--md-*` tokens with the same
  fallbacks as `inventory/tokens.json`, by the inventory's own rule.
- `tests/api/docs-contract.test.mjs` (spec D7): for each of the 41 tags of `inventory/docs-contract.json`, Substance's
  manifest documents every event its page documents (name and type text), every slot (`""` is the default slot),
  CSS part and CSS property. More is allowed; `documentedUnread` names are not required. Properties and methods are the
  manifest gate's, compared with Material's manifest.

Each gate also runs on `@material/web` itself (the docs gate on Material's declarations plus what the contract records,
since Material's manifest records no slots, parts or CSS properties), which must pass with nothing pending.
`tests/api/pending.json` lists what is not built yet: modules with their export names, tags for the manifest, tags and
style modules for tokens, tags for docs. It only
shrinks: a gate fails when a pending entry already matches, when anything not pending differs, and when an entry names
something outside the inventory. A component lane removes exactly its own entries (including its names under `all.js`
and `common.js`) in the same change as the component. Removing any one pending entry must fail its gate (a permanent
test over whatever is pending; a fixed fixture keeps that check real once the list is empty). An empty list, with
every gate passing, is the finished state. A difference that genuinely cannot match goes in
`tests/api/ledger.json` (gate, key, the difference as the gate reports it, reason) only with the owner's approval; an
entry that no longer matches a difference fails.

The gates build the library themselves, with the package's TypeScript and analyzer configs, into ignored scratch
(`.airig/api/<hash of the build inputs>/`), so they never touch `packages/substance/dist`; the gate files share one build
per source state. They run in `pnpm test` and therefore in `verify:source` (CI's verify job).

## Licence and provenance

Material Web 2.5.0 is Apache-2.0, so material taken from it follows spec section 5, checked by
`tests/license/headers.test.mjs` (run it alone with `node --test "tests/license/*.test.mjs"`; Node 24 does not accept a
directory argument) as part of `verify:source`:

- `LICENSES/Apache-2.0.txt` is the Apache License 2.0 exactly as `@material/web` 2.5.0 ships it (SHA-256 pinned).
- `provenance.json` gives every file under `packages/substance/src` that Git does not ignore an entry, with keys sorted
  (JavaScript's default string sort, which is code-point order for ASCII paths):

  ```json
  {
    "packages/substance/src/components/button/button.ts": { "kind": "adapted", "upstream": "button/internal/button.js" },
    "packages/substance/src/utilities/own.ts": "own",
    "tests/upstream/material-web-2.5.0/button/button_test.ts": "vendored"
  }
  ```

  `own` and `vendored` are plain strings. An adapted entry is an object with exactly `kind` and `upstream`, where `upstream`
  is the file's path inside the published `@material/web` 2.5.0 package. An entry must name an existing, non-ignored
  regular file. A missing file is a stale entry and fails, so delete or rename the entry together with the file.
  Generated, ignored files (`src/index.ts`) need no entry.
- An `adapted` file carries, in any comment style and within its first 12 lines, exactly
  `Adapted from @material/web 2.5.0 (Apache-2.0, Copyright Google LLC); modified for Substance.`
  It also carries, verbatim, every `Copyright` and `SPDX-License-Identifier` line from the first 12 lines of
  `node_modules/@material/web/<upstream>`. That comparison needs the package: once the root `package.json` lists
  `@material/web` in `devDependencies`, it must be installed at exactly 2.5.0, otherwise the gate fails
  (`upstream-package-missing`, `upstream-package-version`). Until then every adapted entry fails `upstream-unverifiable`.
  An `own` file must not carry the modification notice.
- The documentation site adapts the material-web repository's catalog (the material-web.dev site), which the published
  package does not contain. Such a file, and only a file under `packages/docs/`, has an `adapted-catalog` entry:

  ```json
  "packages/docs/src/shell.ts": { "kind": "adapted-catalog", "upstream": "catalog/src/components/nav-drawer.ts",
    "commit": "b4de401eb665ec63474f39319a4ba8f2145974cc", "copyright": "Copyright 2023 Google LLC", "sha256": "<hex>" }
  ```

  with exactly these members: the upstream path (under `catalog/`) at the pinned v2.5.0 commit, the upstream file's
  exact copyright line and its SHA-256. The gate requires, within the first 12 lines, the modification notice, that
  copyright line and `SPDX-License-Identifier: Apache-2.0` (`missing-header`, `upstream-copyright-missing`,
  `upstream-spdx-missing`; a malformed entry fails `entry-bad-catalog`, the kind outside `packages/docs/` fails
  `catalog-outside-docs`). The upstream file is not available offline, so
  `node scripts/inventory/material-web-catalog.mjs --check` verifies what the entries claim against the commit's source
  archive: the path exists there, its SHA-256 is the recorded one and the copyright line is the file's own. It needs the
  network on a cold cache (the files it reads are kept in ignored `.airig/catalog/`), so it is not part of `pnpm test`;
  run it whenever an entry changes and quote its output in the pull request. Files under `packages/docs/` need no entry
  otherwise.
- A `vendored` file must match its SHA-256 in a `tests/upstream/*.lock.json`. A lock is a path-to-sha256 map: either the
  whole object, or its `files` member when it has one, in which case other members are metadata. Each value is a string
  of 64 lowercase hex characters, optionally prefixed with `sha256:` or `sha256-`. A key starting with `tests/upstream/`
  is repo-relative; any other key is relative to `tests/upstream/<lock name>/`. A malformed lock fails closed.
- The gate lists files through Git and fails closed if Git cannot list them completely, for example an unreadable
  directory.

Failures are reason codes with the path (`missing-entry`, `stale-entry`, `missing-header`, `upstream-copyright-missing`,
`upstream-spdx-missing`, `upstream-missing`, `vendored-hash-mismatch`, `vendored-unlocked`, ...). The committed fixtures
under `tests/license/fixtures/` are small repository roots for the gate's own tests, not product files. The tests run
them in scratch copies with a synthetic `@material/web` stand-in.

## Explicit checks

- `pnpm verify` runs `verify:source` then `verify:product`. `verify:product`
  builds the library, statically builds the docs (which generates the type inputs),
  type-checks the docs, then runs the
  Playwright suite in Chromium, Firefox and WebKit (at least eight tests in each
  engine, the same number per engine, no failures, flakes or skips, fresh report
  required). Raw output stays in ignored `.airig/product/`; on a browser failure only
  engine counts and, per failing test, the engine, spec file and line, title and
  failure category (matcher name or error class) are printed, never messages,
  values or page content.
  Install the browsers once with `pnpm exec playwright install chromium firefox
  webkit` (add `--with-deps` on Linux); they are never installed automatically.
  Tests must not rely on Chromium-only behavior (computed-style serialization,
  clipboard permissions, link Tab stops on macOS WebKit); where an engine
  genuinely differs, branch on `browserName` in the test and say why.
  Tests run fully parallel, so none may depend on another test's order or state.
  CI builds once and runs each engine in shards (thirteen jobs for a pull request
  or the merge queue, which hold the token tests in full in Chromium only, and
  twenty-four for the manual full run, see "Engine scope"; balanced by measured test
  duration, see "Shards balanced by measured duration"; a pull request runs
  only its affected specs, in fewer shards, see "Affected-only product runs")
  plus the
  upstream gate as separate jobs (`.github/workflows/product.yml`), through
  `verify:product --stage build|browser|upstream|evidence`; locally, run
  `verify:product` without arguments. The browser and upstream jobs run in the
  official Playwright container image (see "Playwright container image" below),
  so CI installs no system packages and downloads no engine at run time.
- Upstream conformance (`scripts/upstream-conformance.mjs`). `@material/web` 2.5.0's own
  test files are vendored unmodified under `tests/upstream/material-web-2.5.0/`.
  `node scripts/vendor/material-web.mjs verify` checks them offline against their lock;
  `fetch --check` re-downloads the pinned commit by its SHA and compares. Upstream's Jasmine runs them
  through `tests/upstream/web-test-runner.config.mjs`, with `UPSTREAM_TARGET=material|substance`.
  The runner first verifies the lock and refuses anything unexpected under `tests/upstream/`. It
  never edits, skips, retries or engine-conditions a test.
  - `node scripts/upstream-conformance.mjs --target material` runs them against
    `@material/web` itself in all three engines. The outcomes must equal
    `tests/upstream/baseline-material-web.json` byte for byte, and Chromium must pass every spec.
    The CI job `upstream (material baseline)` runs this check. `--write-baseline` rewrites the file.
    Firefox and WebKit failures in it are upstream environment limits, each recorded with its failure line.
  - `pnpm test:upstream`, the product `upstream` stage, is the Substance gate. Every file not
    listed in `tests/upstream/pending.json` runs against Substance's built output in Chromium,
    Firefox and WebKit (`--engines` narrows a local run). Each must hold
    exactly the baseline's specs, and each spec that passes or is skipped in the baseline must do
    the same. A spec that fails in the baseline may fail or pass, but it must still run: it may not
    vanish or become skipped. The pending list only shrinks: a pending file that now
    passes in full, or a listed file that is not vendored, blocks the gate. While every file is
    pending, nothing runs.
  - The one disclosed harness normalisation: upstream ran Jasmine 4, but the plugin bundles
    Jasmine 6, so `forbidDuplicateNames` is turned off to restore Jasmine 4's acceptance of
    repeated spec names. Two vendored files repeat a spec name.
- `pnpm verify:source`: pinned tools, complete executable hook files, real scanner,
  meaningful tests with zero skips, and the actual proposed index. Raw test output
  stays under ignored `.airig/verify/`; summaries contain no raw tool errors.
- `node scripts/security/privacy.mjs files <path...>`: working-copy content.
- `node scripts/security/artifacts.mjs <path...>`: explicit outbound **plain text**,
  such as a PR title/body or release notes saved as `.txt` or `.md` files. It runs
  the trusted privacy rules and the pinned Gitleaks scan over private in-memory
  snapshots of the exact bytes (numbered `.txt` copies, so stock path exclusions
  cannot apply; any exclusion or incomplete scan fails) and, when clean, prints
  each input's byte/line counts and SHA-256 plus an ordered-set hash. A clean
  result applies only to those exact bytes: send the same bytes you scanned, and
  rescan after any edit or tool-side reformatting. At most 16 inputs, 1 MiB each,
  4 MiB total. Directories, symlinks, special files, archives, images, binaries,
  other file types, empty, oversized, non-UTF-8 and unreadable inputs fail closed,
  and there are no options or skip flags. Output is fixed text (logical labels such
  as `outbound/text-1.txt`, rule names, line numbers, counts); matched text, input
  paths and raw errors are never printed. Exit 0 clean, 1 findings, 2 failure. This
  is **not** artifact, bundle, package or site certification, it never sends or
  uploads anything, and pattern scanning does not detect all credentials or personal
  data. Archives, screenshots and package/site artifacts remain gated.
- `node scripts/security/git-privacy.mjs staged`: all exact staged blobs/paths,
  including an alternate `GIT_INDEX_FILE`, never substituted working-copy files.
- `node scripts/security/git-privacy.mjs identity`: repository-local explicit
  approved identity and effective author/committer, including environment overrides.
- `node scripts/security/git-privacy.mjs message <file>`: exact message/footer text.
- `node scripts/security/git-privacy.mjs history [revision-or-range]`: raw commit
  metadata/messages (author, committer, other headers, message) for every commit in
  the selected tip's full ancestry, plus the content and path of every file a
  commit changed. Unchanged files are not rescanned: each commit contributes only
  the files it adds or modifies relative to its parents (a root commit: all files;
  a merge: every path whose result differs from every parent, so an evil merge's
  new content is scanned). In a range, a parent outside the range is replaced by
  the range base for this comparison, so content inherited from an older,
  unscanned ancestor is scanned unless the base tip has the same file. Deleted
  files need no content scan. Identical path/blob pairs are scanned once. With a
  single tip (full-history mode) content is checked across the whole ancestry
  under the hard caps only. With a range `<base>..<tip>`, content is checked for
  commits not reachable from `<base>`, which must be the fetched
  `refs/remotes/origin/main` or one of its ancestors (anything else fails with
  exit 2); metadata is still checked for the full ancestry. A range of more
  than 1,000 changed-file entries fails with exit 3 and `history scan exceeds
  1,000 changed files; owner approval required` (see "History scan approval").
  Success prints only counts. Replace refs, presentation settings and mailmaps
  cannot change inspected objects; shallow repositories and legacy grafts are
  refused.
- `node scripts/security/git-privacy.mjs pre-push [origin]`: consume Git's proposed
  updates on stdin; accept one feature-branch creation or fast-forward update to
  the same branch name on `origin`, never an ordinary direct push to `main`.
  Inspect the supplied full OID, not the current named local branch, and scan its
  full-ancestry metadata, ref name, and the changed files of every commit not
  reachable from the fetched `origin/main` (the range being published, under the
  1,000-entry approval cap). Require a direct, already fetched
  `refs/remotes/origin/main` commit included in that ancestry. For an update,
  require the exact fetched `refs/remotes/origin/<feature>` OID to match Git's
  proposed old OID; for creation, no existing fetched feature ref may conflict.
  Missing, stale, symbolic or non-commit baselines fail. Deletion, bulk/mirror,
  non-fast-forward, tag and other-remote updates are refused. This command never
  fetches: refresh trusted refs separately when authorized, then check again.
  The coordinator must use an explicit single feature refspec, never `--mirror`.
  Git's hook protocol exposes ref updates, not the original command flags:
  configured mirror mode and mirror/bulk ref sets are rejected, but an explicit
  mirror invocation that happens to propose only the same allowed update cannot
  be distinguished locally. Checking the authorized outbound command is still
  required; the hook is not a generic command-authorization system.
- `node scripts/security/git-privacy.mjs policy <base-oid> <head-oid>`: **report**
  protected scanner, policy, workflow, hook, test and identity/tooling changes,
  including edits later reverted. Exit 0 means the comparison completed, not
  content clearance or human approval. A protected-change notice does not block
  creating a privacy-clean PR branch; it requires separate human merge/publication
  review. The pre-push command emits the same notice after mandatory data checks.

### History scan approval

A published range (pre-push: commits not reachable from the fetched `origin/main`;
CI on a PR: the PR's commits against the fetched `origin/main`, whatever the PR's
base; CI on a merge group: the squashed commit against the fetched `origin/main`;
CI on `main`: the commits since the previous `main` tip) may contain at most
1,000 changed-file entries. Above that the
scan stops with exit 3 before inspecting content. Only the owner approves a larger
range, and only for one exact head:

- Locally: `SUBSTANCE_HISTORY_APPROVED=<full head OID>` for that one command. Any other
  value, an abbreviated OID or a different head stays blocked. **Agents must never
  set this variable**, suggest a value for it, or retry a blocked push with it; stop
  and report the exit instead.
- In CI: the approver applies the `history-scan-approved` label to the PR. The
  approver is the GitHub login in the `SUBSTANCE_HISTORY_APPROVER` repository variable
  (Settings → Secrets and variables → Actions → Variables), which the owner must
  set; the login is never committed. While it is unset or empty nobody can approve.
  The labeled run approves only the head it ran for; a later push runs blocked
  again until the label is removed and re-applied. A label applied by anyone else
  approves nothing. Applying any other label, or changing the PR's base, also re-runs
  CI (including the product job) without approval, and that run becomes the head's
  latest result, so re-apply the approval label afterwards. A title or body edit runs
  no checks: `required` repeats the result of the newest full run for the same PR,
  base branch and head (next sections), so it neither clears a blocked head nor
  approves one, and a newer unapproved run is never overtaken by an older approved one.
- A merge group has no approval channel. GitHub builds the group's commit itself, so
  it is a new head that no label can name, and its scan of `main..group` has its own
  1,000-entry cap. No approval carries over to it. The queued commit is one squashed
  commit, whose changed files are at most those of the PR's range (often fewer, since
  repeated edits to a file count once), so a PR within the budget always fits. A PR
  whose squashed commit itself exceeds 1,000 entries cannot pass the merge queue,
  even when its PR range was approved. The owner decides how to land it (for example
  by splitting it); agents stop and report.
- A post-merge run on `main` has no approval channel, so an approved range over
  1,000 entries fails there too. Pages deploys only after a successful CI run of
  the push to `main`, so that commit is not deployed; the failure clears on the
  next push to `main` (a small range again), whose successful run deploys.
- The pre-push hook reports every failure as `hook: required check failed`. To see
  whether it was exit 3, run `node scripts/security/git-privacy.mjs pre-push origin`
  (or `history origin/main..HEAD`) explicitly.
- A PR into a branch other than `main`, a force push, or a first push has no base
  that is the fetched `main` or its ancestor, so CI scans the full history under the
  hard caps instead of a range. A PR still meets the 1,000-entry budget against the
  fetched `main` first, so targeting another branch and later retargeting to `main`
  cannot skip approval; a base change is an `edited` event and re-runs CI.

Approval lifts only the 1,000-entry cap. Every finding, identity, protected-path,
archive and scanner check still applies, as do the scanner's hard size and 10,000-entry caps.
Full-history mode (`history <tip>`, used by the Pages deployment) does not use the
1,000-entry cap: its count grows with the whole project and it is not a newly
published range.

Source publication supports UTF-8 regular text files only. Archives, binaries,
symlinks, submodules, runtime material, tags and broad ref pushes are not certified.
Content is bounded and secret-scanned with numbered text names so stock path
exclusions cannot hide lockfiles or other source files. This is not a general
release-archive processor. Build/pack output is local-only, not publication-approved.
No package output is uploaded. A failed CI browser or upstream job uploads its test
report, for one day, as `product-report-<engine>-<shard>-attempt-<n>` or
`upstream-report-attempt-<n>`; a passing job uploads nothing. It is not the raw
report: `scripts/ci/failure-report.mjs` keeps an allowlist of fields (per test its
file, line, title, engine, statuses, timings and error messages; never Playwright's
config, captured output, attachments or separate stack and snippet fields, so no
trace, video, screenshot or environment), replaces the checkout root with `<repo>`,
any other filesystem path with `<path>` and the job's own test server origin with
`<local-server>`, and stages it only if no runner directory, no value of a
credential-named environment variable and no common credential prefix is left in the
bytes, in any string or joined title path, or in their decoded forms (JSON, `\u`,
`%` and entity escapes, Unicode compatibility forms, invisible characters removed;
encoding nested too deep or bytes that do not decode withhold it), no privacy
finding is left, and the pinned Gitleaks (installed by the failed job) completes
over the exact bytes with no finding; otherwise nothing is uploaded and that step
fails. A credential value is also looked for under each single accidental layer,
applied to the value alone and matched against every string, the bytes and their
normalized forms: as it is, its JSON string escape, Playwright's string escape, HTML
entities (also as the HTML serializer writes text and attribute values, a no-break
space as `&nbsp;`), percent-encoding (also form encoding, a space as `+`) and NFKC. The job holds no secret, so the checks guard
against accidental leakage only: two or more stacked layers, base64 or any other
deliberate encoding, and a value split across fields are out of scope. Error messages, including Playwright's formatted stack frames and source
lines (paths replaced), token names and received values, are kept, unlike the public summary
(`scripts/product-summary.mjs`), which prints none and shortens long names to
`<token>`. CI also uploads the workflow artifact `product-build`:
the library and docs build output that the later CI jobs test, kept for one day (seven
in a merge group, whose output Pages deploys). It is
scanned with the privacy rules and the pinned Gitleaks engine first, and only the
scanned bytes are uploaded (`scripts/ci/scan-build-output.mjs`). In a merge group
only, CI also uploads `pages-build-digest`, the build digest of that output, after the
tested-bytes evidence and the site preparation passed, also kept for seven days. Once
that commit is on `main`, the Pages workflow deploys that merge group run's
`product-build` output, checked against that digest, and uploads the prepared site
(`docs/deployment.md`).

## Hooks are explicit and shared

Hook files are checked even when not installed; absence is never a successful
check. Do **not** install while parallel worktrees lack the same engines and
pinned scanner. After the manual initial trust anchor exists, coordinating all
lanes and obtaining independent human review, use
`pnpm hooks:install` to opt in with repository-local `core.hooksPath=.githooks`.
The installer refuses a missing or symbolic fetched main baseline. That setting
is shared across worktrees. It never changes global configuration.
The three executable shell hooks omit interpreter paths and use Git's shell
fallback; they run identity/staged, message, and proposed-OID guards respectively.
Hooks are bypassable and never replace explicit checks before outbound operations.

## Local development history versus publication

Clean local commits require current-file privacy/secret checks, exact staged-object
and effective-identity checks, message checks, and tests. They do not certify every
ancestor of a private development branch. Pre-commit checks staged source;
pre-push checks the proposed tip's ancestry metadata and the files its new commits change. Never substitute one result for the
other or add a skip-history switch.

Keep private development history intact. Obsolete detector/test snapshots may
continue to trigger privacy rules even after current source is corrected. Before
first publication, the coordinator must construct a separately reviewed clean
publication branch from the sanitized initial root and reviewed current tree.
Scan that exact proposed public ancestry explicitly with `history <tip-oid>` before
any outbound operation. A clean working tree, clean staged result, or local
development commit is not publication approval. Classify findings privately as
real sensitive values versus detector/test literals; do not broaden exceptions or
rewrite every active branch merely to silence history checks.

## Manual first-publication trust anchor

The first public main cannot depend on a fetched baseline that does not yet exist.
There is deliberately no bootstrap-approval flag or alternate unscanned push path.
Before the repository exists, the owner/coordinator must independently review the
clean export, select the single allowed initial `refs/heads/main` and its full OID,
and explicitly authorize
that exact initial publication. Freeze those refs and run trusted `history <oid>`
for every proposed public tip, with the same source, secret, author/committer,
message and complete ancestry checks used for routine publication. Verify the
frozen ref-to-OID mapping again immediately before the authorized operation; any
change invalidates the evidence and approval. Scan outbound text separately too,
with `artifacts.mjs` on the exact final bytes (plain text only).
Nothing in this document authorizes an outbound command or claims GitHub controls
already exist.

Required hooks are installed only after the clean main exists and its separately
authorized fetch establishes the trusted `origin/main` ref. A local ref's existence
does not prove its origin or human approval; that initial trust is the owner's
explicit external responsibility. Future authorized fetches update the anchor;
routine feature pushes must include that known main. The routine pre-push guard
still rejects direct main updates. Bootstrap publication and later GitHub web
merges are distinct operations, not disabled privacy checks.

## Historical platform metadata

Local effective author and committer must always equal the owner identity in the
trusted policy. Raw historical commits additionally permit only the canonical
GitHub web-merge **committer** pair encoded in the guard: name `GitHub`, email
assembled as `['noreply', 'github.com'].join('@')`. This is a narrow public-platform
metadata exception, not an email-domain allowance. GitHub is not an allowed author;
mismatched names, emails and roles fail. Messages, footers, source and filenames
receive no platform-email exception. Metadata alone does not authenticate that
GitHub created a commit.

A merge-queue squash cannot set its author email: GitHub uses the PR author's
commit email setting. Before the queue is relied on, the owner confirms that the
account's commit email is the approved noreply address ("Keep my email addresses
private"). The merge tooling checks the queued commit with the history guard
before marking it (below), so a wrong author or message stops the merge rather
than landing on `main`. An unexpected author/footer or platform pair is a blocker;
do not broaden the exception to make a generated commit pass.

## Merge queue and agent approvals

`main` lands only through GitHub's merge queue. A pull request needs two checks,
on its head and again on the commit the queue builds:

- `required`, from GitHub Actions: the CI aggregate (next section). The queue runs
  CI on a `merge_group` event for its commit, which is `main` plus the squashed PR,
  so what is tested is exactly what lands.
- `agent-approvals`: a commit status the coordinator sets with
  `scripts/merge/agent-approvals.mjs` after two agent reviews approved that exact
  head.

What `agent-approvals` proves is limited. The ruleset accepts it from any source,
because a user token's status has no app to pin. So any account with write access
can set it, and so can a workflow that requests `statuses: write`. That includes a
workflow that a same-repository PR adds or edits: its `pull_request` run, and its
`merge_group` run, use the PR's workflow files. Fork PRs are capped to read-only
tokens. The committed workflows request no such permission (a test checks the
current files), but that cannot bind a future PR. Two things stand behind the
status:

- The coordinator is the only one who enqueues. Before marking a commit, the script
  refuses if that commit already carries an `agent-approvals` status from any other
  account (a `github-actions[bot]` token, for example). Afterwards it confirms that
  the newest status for that context is its own success.
- Every change under `.github/workflows` is a protected change. It needs the
  independent human review (above) before it is merged. The CI policy step only
  reports such changes; detection is not approval.

The coordinator keeps a binding for each PR outside the repository:
`{ "head": "<full OID>", "approvals": 2, "reviews": ["<report>", ...] }`, with
report paths relative to a root it names. The script refuses unless the head is
the exact full OID it was asked to mark, there are at least two reports and exactly
`approvals` of them, and each report is a distinct regular file inside the root
whose first line is `APPROVED` and which names the approved head's full OID, so a
report from an earlier round is never reused for a new head. Reviewers therefore
state the full head OID they reviewed. The binding itself is the coordinator's
attestation: the script cannot prove who wrote a report. It prints fixed lines with
OIDs only.

```sh
node scripts/merge/agent-approvals.mjs check <binding> --head <oid> --root <dir>
node scripts/merge/agent-approvals.mjs set <binding> --head <oid> --root <dir> --repo <owner/name> --pr <n>
node scripts/merge/agent-approvals.mjs set-group <binding> --head <oid> --root <dir> --repo <owner/name> --pr <n> --group <oid>
```

`set` marks the PR head, after confirming the PR is open, not a draft, targets
`main` from the same repository and still has that head. It also lets the PR join
the queue. `set-group` marks the queue's commit for that PR as GitHub reports it:
the PR's `mergeQueueEntry` (GraphQL), never a branch name derived from the head.
GitHub names the queue branch after the base it was built on
(`gh-readonly-queue/main/pr-<n>-<base oid>`). The entry must be awaiting checks for
the approved head and built on the current `main` tip. Its commit must be the
`--group` commit the caller scanned and have that tip as its single parent. Its tree
must then be one of two things:

- exactly the approved head's tree, when the head already contains that tip; or
- exactly the tree of `git merge-tree --write-tree <tip> <approved head>`, when
  `main` moved after the approval, and only if that merge has no conflicts.

The second case is what the queue's squash builds, so an approved PR does not need
a `main` update, another review and another CI run each time something else lands.
The script computes that merge with Git in its working directory, so run it from a
clone that holds both commits (fetch `main` first). A missing commit, a conflict or
any other tree refuses, as do extra parents, another base and an approval for an
earlier head. The queued commit therefore lands nothing but the approved changes on
`main`. A push to the PR removes it from the queue and needs a new binding. A queue
rebuild has a new commit, which `set-group` must check again.

The merge sequence is: confirm `required` is green on the PR head (the head may
be behind `main`; the queue builds and tests it on the current tip), run `check`,
run the privacy checks on the head and the merge title, `set`, then enqueue it
bound to the head (GraphQL `enqueuePullRequest` with `expectedHeadOid`). When the
PR's `mergeQueueEntry` reports its `headCommit` (the group commit), fetch `main`
and the PR's queue branches (`gh-readonly-queue/main/pr-<n>-*`) and run
`node scripts/security/git-privacy.mjs history <main>..<group>` on that exact
commit, which checks its author, committer and message as well as its content. Then
run `set-group --group <group>`, which refuses if the queue has since rebuilt the
entry. If the guard fails, dequeue instead (`dequeuePullRequest`). After
GitHub reports `MERGED`, confirm the merge commit is the group commit that was
marked. Never use an admin merge or a ruleset bypass to skip the queue.

### Branch rules on `main`

The owner applies these settings. The workflow cannot enforce them. Use one
repository ruleset (`POST /repos/{owner}/{repo}/rulesets`) with these fields:

| Field | Value |
| --- | --- |
| `target`, `enforcement` | `branch`, `active` |
| `conditions.ref_name` | `include: ["~DEFAULT_BRANCH"]`, `exclude: []` |
| `bypass_actors` | `[]`: no routine bypass, so no admin or owner merge around the queue |
| rule `deletion` | present |
| rule `non_fast_forward` | present |
| rule `pull_request` | `required_approving_review_count: 0` (the owner is the only author and cannot approve their own PR; `agent-approvals` replaces the review), `dismiss_stale_reviews_on_push: false`, `require_code_owner_review: false`, `require_last_push_approval: false`, `required_review_thread_resolution: true`, `allowed_merge_methods: ["squash"]` |
| rule `required_status_checks` | `required_status_checks: [{ "context": "required", "integration_id": 15368 }, { "context": "agent-approvals" }]`. 15368 is GitHub Actions. `agent-approvals` has no `integration_id` ("any source"), because it is a commit status from the owner's token, not an app. Also `strict_required_status_checks_policy: false`, because the queue tests on the latest `main`, and `do_not_enforce_on_create: false` |
| rule `merge_queue` | `merge_method: "SQUASH"`, `grouping_strategy: "ALLGREEN"`, `max_entries_to_build: 1`, `min_entries_to_merge: 1`, `max_entries_to_merge: 1`, `min_entries_to_merge_wait_minutes: 0`, `check_response_timeout_minutes: 60` |

Set the Actions workflow permissions
(`PUT /repos/{owner}/{repo}/actions/permissions/workflow`) to
`default_workflow_permissions: "read"` and `can_approve_pull_request_reviews: false`.
This narrows the default token. A workflow can still request `statuses: write`
explicitly, which is why workflow changes need human review (above).

Then delete the classic branch protection on `main`
(`DELETE /repos/{owner}/{repo}/branches/main/protection`). Its review requirement
and strict up-to-date check would conflict, and the owner's review bypass would
remain a routine bypass. In the repository settings, set
`squash_merge_commit_title: "PR_TITLE"` and `squash_merge_commit_message: "BLANK"`,
so a queued commit's message is only `<title> (#<n>)`. Keep `allow_squash_merge: true`.
`set-group` requires a single entry per group, built directly on `main`. A larger
group fails closed: it gets no `agent-approvals` status and times out of the queue.
The coordinator's merge tooling checks these rules before it enqueues anything.

## CI and trust limitations

CI pins actions, Node and pnpm; public-npm frozen install remains required. The
`required` aggregate runs with `always()` and accepts exactly `verify`, `product`,
`site` and `security` with successful results. Missing, skipped, failed or cancelled jobs
block. CI runs on pushes to `main`, on PRs and on merge-queue `merge_group` events.
A push to `main` runs the source checks only (`verify` and `security`): the queue's
`merge_group` run already tested exactly that commit (its head is the commit that lands),
and Pages deploys that run's output. There `product` and `site` are skipped, and
`required` passes only if `verify` and `security` succeeded, `product` and `site`
were skipped, and this repository's merge queue into `main` has a successful CI run
for that exact commit (`required` lists this workflow's `merge_group` runs for the
commit and prints the one it found; none, or an unreadable listing, blocks). A commit
that reached `main` without the queue was never product-tested, so its push run fails.
A merge group always runs every job, and every product spec.
The other exception is a PR title or body edit, which changes neither head nor base.
There every analysis job is skipped and `required` repeats the result of an earlier
run. A PR run's name records its PR number, base branch and mode:
`CI pr <n> into <base> (full)`, or `(repeat)` for an edit. `required` lists this
workflow's `pull_request` runs for the head, keeps only full runs for this PR and
base branch, and takes the newest by run number, which is creation order, never
completion time. It passes only if that run completed successfully, and it prints
the run it repeats. A newer full run that is pending or failed therefore blocks.
That includes a retarget or label run, or a re-run in progress, even when an older
run succeeded later. A run for another base, another PR or a repeat run is never
evidence. Listing runs needs `actions: read`, the only permission beyond read-only
contents. It also blocks if no such run exists, the listing is unreadable, or any
job was not skipped. GitHub counts a skipped required check as passing, so
`required` itself is never skipped. When the base branch's tip moves, CI does not
re-run, with or without edits; the merge queue re-tests on the current `main`. Security scans PR objects with engines from the base checkout, not
candidate-modified engines; a base lacking the guard fails closed.

A newer full run for a PR (a push, a retarget or a label) cancels the one still
running for the same PR, whose result it supersedes; the cancelled run's `required`
does not pass, and the newer run's decides. A title or body edit (a repeat run) never
cancels and is never cancelled, and pushes to `main` and merge-group runs are each in
a concurrency group of their own, so they are never cancelled.

The pinned Gitleaks archive is cached with `actions/cache` so a GitHub release-CDN
outage does not fail every job. The cache key is the pinned version, the runners'
target (`linux-x64`) and that target's pinned archive SHA-256, with no fallback keys,
and the cached path is only the installer's `archives/` directory. A hit is untrusted
bytes: the installer re-verifies it against the pinned SHA-256 before extracting
anything, then the executable against its own pinned SHA-256 and version; wrong bytes
fail the job and are never replaced by a download. A miss falls back to the pinned
download, unchanged, and keeps the archive only after it verified. GitHub scopes caches
to the ref that wrote them, so a PR or merge-group run can read entries written by
any earlier run on the same ref as well as `main`'s, but runs on `main` (pushes and
Pages) read only `main`'s. A candidate can poison only its own ref's cache, and the
checksum then fails the runs that restore it. The `security`
job restores no cache at all: a restore unpacks an archive that candidate code can
write, which could overwrite the base-owned engines that job certifies with. It
therefore always downloads, and it alone opts in (`SUBSTANCE_GITLEAKS_DOWNLOAD_RETRY=1`)
to a bounded retry of transport failures only: network errors, timeouts and HTTP
5xx. It makes at most 4 attempts, waits 5, 10 and 20 seconds between them, and caps
each attempt at 30 seconds and all attempts and waits together at 2 minutes. Each
attempt downloads into a fresh temporary file that is removed afterwards and checked
against the pinned SHA-256 before use. A checksum mismatch, any other HTTP status or
an oversized download fails at once and is never retried. A longer outage can
still fail the job. Because the job runs the base's installer, the retry applies
only once the base has it; an older base ignores the variable and downloads once.
The other downloads in CI are pinned by version but not by our own checksum: Node
(`setup-node`), pnpm (`pnpm/action-setup`) and npm packages (lockfile integrity).
The browser jobs' container image is pinned by digest (next section).

### Affected-only product runs

A pull request's full CI run passes its base to the product workflow, which runs only the product specs its change can
affect. The selection decides only how many browser shards run and which specs they run: the build, both upstream jobs,
`verify`, `security` and `site` always run in full, and the merge queue, which tests exactly the commit that lands on
`main`, always runs every spec in every shard. So a selection that misses something can let a pull request look green,
but never lets it land.

- `scripts/ci/select-specs.mjs` lists the paths changed between the head and its merge base with the pull request's base
  and maps each one. It runs from the base commit's copy (the build job checks the base out separately), so a pull request
  cannot change the rules that select its own specs; a base without the script runs every spec.
- The component map, `tests/product/components.json`, is data in the head (a new component adds its entry). It must be
  closed and exact: every product spec belongs to one component or to the always-run set, each component's entries cover
  exactly the Substance modules its specs load (from its spec and diff files, the product modules they import and the
  fixtures they name), each of those loads resolves to a module, and every fixture is named by a spec
  (`tests/ci/select-specs.test.mjs`; the selector checks it again and runs every spec when it fails).
- Because a pull request edits the map it is selected by, the head's map may only add entries to the merge base's. Every
  spec runs if an entry the base has is changed, reordered or removed, if the base's keys change order, or if the base has
  no readable map. A component new to the map may claim only what the change adds: added files (its specs, its docs page,
  added sources its specs reach) and its own new map and tolerance entries. It may also load sources the base has while
  the change leaves them alone: if the change modifies any source its specs reach (a loaded module or one of its imports)
  or any file under one of its directory entries, every spec runs. A file or entry the base already has, claimed by a
  new component, runs every spec. So a pull request that changes what an existing component loads (and so its
  entry) runs every spec.
- Ownership follows what a component's specs actually load, never directory membership. A component claims its spec and
  diff files, every product module its specs import (another component's too), the fixtures they name, its docs page
  and the examples they import, its tolerance entry in `tests/product/visual-diff.config.json`, its map entry, and every
  Substance module those load by URL together with everything that module imports. A path claimed by exactly one
  component selects that component's specs, so a product module or fixture that two components' specs load, and a
  source both reach, runs every spec.
- Every spec runs for a path claimed by no component or by more than one (for example `field/`, which the field, text
  field, select and chip specs all reach), for a deleted file, for `internal/`, `labs/` and `testing/` sources, `inventory/`,
  `tests/product/support/`, the Playwright config, the shard plan (`tests/product/durations.json` and
  `scripts/ci/shard-plan.mjs`, which decide every shard's tests), and for any path the selector does not know (package manifests, the
  lockfile, configs, `.github/`, `scripts/`, the docs shell). An added source file is the exception, also under a shared
  directory: a new file can change only the modules that import it, so it is claimed through the import graph like any
  source file, and one reached by no component (an orphan, also inside a component's directory) or by more than one still
  runs every spec.
- The one orphan that does not: an added `harness.ts`, the upstream tests' helper, which no product spec loads. It is
  claimed by its component only if it is outside the shared roots (`internal/`, `labs/`, `testing/`, whatever the map
  says), inside the component's own directory (a top-level directory entry of exactly
  one component), that component is claimed by another path of the change or is new to the map, no source module
  imports it other than another harness (also through harnesses), and no docs or product file names it; its only
  consumers are then the upstream tests, which always run in full. A harness anywhere else, a modified or deleted
  harness, and a new module only a harness imports run every spec.
- Selected by nothing (the always-run specs still run): `.changeset/*.md` (not `config.json`), `tests/api/`,
  `tests/upstream/`, `tests/product/events.json` and `provenance.json`, which no product spec reads; the registration files
  `src/all.ts`, `src/common.ts` and the docs navigation (`packages/docs/pages/index.ts`), because product pages load each
  component module by its own path, unbundled (`/lib/substance/<dir>/<module>.js`, `support/serve.mjs`), never through
  these; and the custom elements manifest configuration, only while it writes nothing but `custom-elements.json`, which
  no product spec reads. A test proves that no product spec, source or docs module names any of these files in an import
  or string literal, and runs the analyzer to prove the configuration's only output. The configuration counts as
  registration only while its imports are exactly today's, its default export is an object literal of today's options,
  no key in it is computed or spread, no name or string in it is an output option, and it calls no file, process or
  reflection API; anything else (a React-wrapper plugin writing `dist/react`, an output directory, also as a computed
  key, a file write) runs every spec. The docs site reads
  neither the manifest nor these files; whatever it renders is checked by `docs-site.spec.mjs`.
- `docs-shell.spec.mjs`, `docs-site.spec.mjs`, `icon-font.spec.mjs` and `token-budget.spec.mjs` run in every selection.
- A runtime backstop checks the map in every browser run, so in every run that tests every spec (every merge queue run):
  `tests/product/support/fixtures.mjs` records the Substance modules each test requests from the harness origin, and
  `verify:product` then runs `scripts/ci/runtime-loads.mjs`, which fails the run (it is not a fallback to every spec)
  when a spec requested a module its `components.json` entry does not reach, naming the spec, the module and the entry.
  The always-run specs are exempt. Each test runs in a fresh browser context (no shared page, context, hook or storage
  state; the handler answers `no-store`), so no cached module hides a request. Its canary, `tests/product/support/switch.canary.mjs` (run alone, once per engine,
  in the first shard of a CI run and in a local run), loads switch and then `radio/radio.js` by a URL the page builds;
  the check must name that request, or the run fails. `tests/ci/runtime-loads.test.mjs` tests the checker and the fresh contexts.
- `scripts/ci/product-matrix.mjs` sizes the matrix from Playwright's test list and the measured durations: per engine,
  no shard is longer than the full run's average for the engine, at most the full run's count run, none has fewer tests
  than `verify:product`'s minimum (the count is lowered until every shard of the assignment has it, and a plan with an
  empty shard or one below the minimum fails the step), and at least one runs, so the matrix is never empty. The job names keep their form (`browser (<engine>, shard <i> of <n>)`), and `required` checks the `product` job
  as before. `verify:product --specs` passes the list to Playwright and fails a shard whose report holds a test from
  any other file. The build job's log prints each changed path's effect and the selection.

### Engine scope

Owner decision (option D): the token tests run in full in Chromium only on pull requests and in the merge queue, and in
Firefox and WebKit as a fixed sample; a manual run covers every engine in full.

- A pull request or merge queue run holds every product test in Chromium. In Firefox and WebKit it holds every test of
  every spec except the per-token tests of the tokens specs (`tests/product/*.tokens.spec.mjs`): the tests whose title
  states one token's effect (`<component>: <token> has the same effect as in @material/web …` or `… <token> changes
  nothing …`), except those of one token per spec, so the token path (set the property, settle, compare the effect)
  runs in every engine on every run: of the tokens the spec has a `… has the same effect …` test for, the first in
  code-unit order, with all of its tests (every chunk of states it is tested in). The rest of each tokens spec stays in
  the sample: its default comparisons (`… with no token set`, in every chunk of states), its inventory checks and its
  negative controls. The rule is by title only, so the sample is the same in every run (`sampleOf` in
  `scripts/ci/shard-plan.mjs`); a renamed or added token can change which token a spec's sample holds. Every other spec (API, visual, events, docs
  site, icon font, token budget) and the upstream gate run in all three engines as before.
- The manual full run, `.github/workflows/product-full.yml` ("Product (all engines)", Actions → Run workflow, on any
  branch), holds every test in every engine, as automated runs did before this decision. It calls `product.yml` with
  `full-engines: true` (no copy of its jobs) in twenty-four browser jobs, more than the organisation's limit of about
  twenty concurrent jobs, so it runs in waves. It runs only when dispatched, never on a pull request or in the merge
  queue, and is never a required check. One runs at a time: a later dispatch waits for the running one, and a newer
  dispatch replaces one still waiting. It takes all of the organisation's concurrent jobs, so start it only when no
  other full run is queued or running.
- A token failure found only by the manual run is a real finding: fix it, and add the case to the sample if it is
  engine-specific (a test in the tokens spec whose title states no single token's effect, such as a negative control
  or a named regression test, runs in every engine on every pull request).

`tests/ci/shard-plan.test.mjs` tests the sample on the real list: Chromium's set is every test, every tokens spec
contributes Firefox and WebKit tests but not all of them, every default comparison is kept and so is one for every chunk
of states (with its subject and moment) that an effect test names, read by the specs' title grammar (a per-token or
default title outside it fails the test), each tokens spec keeps every per-token test of exactly one token (at least one
of them an effect test), and every other spec is complete. `tests/bootstrap/ci.test.mjs` tests the manual workflow's
trigger, concurrency and call.

### Shards balanced by measured duration

An automated run has thirteen browser jobs, one wave under the organisation's limit of about twenty concurrent jobs, and
the manual full run twenty-four, in waves. Each is the fewest for which every engine's slowest shard, at the observed
runner spread, is expected within the run's limit on the committed durations: twelve minutes for an automated run,
eighteen for the manual run (see the annotations below). The unit of a shard is a single test, named in a Playwright
`--test-list` file by its spec file and title path (`<file> › <describe> › <title>`), so every test must be nameable
that way: no title holds `›` or leading or trailing spaces, and no title path is a prefix of another
(`scripts/ci/shard-plan.mjs` fails otherwise).

- `tests/product/durations.json` holds each test's measured duration per engine, keyed by the first 16 hex digits of the
  SHA-256 of its id. A test it does not hold, such as a new one, counts as its engine's median.
- `scripts/ci/product-matrix.mjs` (the build job) splits the run's jobs between the engines: one each, then each next
  one to the engine whose shards are longest, which makes the longest shard as short as that many jobs allow. It assigns
  each engine's tests of the run's scope longest first, each to the shard with the least time so far (of equals, the
  one with fewer tests, then the lowest-numbered, so no shard is empty), and prints each engine's projected slowest
  shard (its summed durations over the three workers). It judges the slowest job to expect: the projection times 1.38,
  the largest ratio of a shard's time to its projection observed across merge queue runs, where the slowest shards
  differed from run to run (runner spread, not a wrong duration). In an automated run, above twelve expected minutes it
  prints a notice annotation (regenerate the durations or add a job, `JOBS`); above twenty, a warning annotation instead
  (resize now: add jobs or cut test time), before Playwright's 28-minute global timeout. In the manual full run, above
  eighteen it prints a warning annotation (add a job, `FULL_JOBS`, or cut test time). It never changes the job count by
  itself.
- It also prints, per engine, the share of the run's tests the file has no duration for (each counted as the median),
  and a warning annotation above 15% (regenerate the durations).
- Each matrix leg carries the digest of its engine's whole assignment. The browser job recomputes the assignment
  (`scripts/ci/shard-plan.mjs`, from its own Playwright list and the same durations), fails unless the digest matches,
  and runs its shard's list through `verify:product --test-list`, which fails a shard whose report holds any other set
  of tests.
- Write the durations file only with `node scripts/ci/durations.mjs <report.json>...`, never by hand, from the
  reports of named CI runs (Playwright JSON reports or sanitized failure reports), and name those run ids in the commit
  message. The script takes each test's median passing duration over the reports, keeps the current value for
  tests they do not measure (none with `--fresh`), and drops tests no longer in Playwright's list. Only the manual full
  run measures the per-token tests in Firefox and WebKit.
- A change to the durations file or to `scripts/ci/shard-plan.mjs` runs every spec (see "Affected-only product runs").

`tests/ci/shard-plan.test.mjs` tests the assignment (deterministic for any input order, every test in exactly one shard,
the median for a missing test), the split, the durations file (the checked-in one round-trips byte for byte through the
script's writer), the unmeasured-share warning, the slowest-shard notice and warnings at the runner spread, the test
list names, and that `JOBS` and `FULL_JOBS` are the fewest that keep the real runs' expected slowest shards within
twelve and eighteen minutes.

### Playwright container image

The product `browser` (every engine and shard) and `upstream` jobs run in the
official Playwright image, `mcr.microsoft.com/playwright:v<version>-noble`, for the
lockfile's `@playwright/test` version, pinned by the digest of its multi-platform
index: `image: mcr.microsoft.com/playwright:v<version>-noble@sha256:<digest>`. The
image already holds the engine builds and the system libraries they need, so these
jobs run no `apt` and no `playwright install`, and keep no engine cache; the build
job, the build-output scan and every security, scanner and privacy step run on the
runner as before. Docker verifies the pulled bytes against the digest, so the tag is
only a label; the image is trusted the way the engines were before (Microsoft's
Playwright builds), now pinned to exact bytes. The container runs as the runner's
non-root uid (1001, which owns the mounted workspace; Firefox refuses to run as root
there) with `--init` and 2 GB of shared memory (`--shm-size`), and no host namespace,
device or extra capability.

Two checks keep the image and the lockfile together, and both fail closed:

- `tests/bootstrap/ci.test.mjs` (in `verify:source`) requires both jobs to use one
  image whose tag is exactly the lockfile's `@playwright/test` version (which must be
  the root `package.json` pin) with a 64-hex digest, and no install step or engine cache.
- In each job, after the dependency install,
  `node scripts/ci/playwright-image.mjs <engine>` requires the installed
  `@playwright/test`, `playwright` and `playwright-core` to be exactly the lockfile's
  version, and the image's own version record to name that same version. The image
  build marks the image with Playwright's `mark-docker-image`, which writes
  `.docker-info` (`driverVersion` and `dockerImageName`) into `/ms-playwright`; the
  record must be a small regular JSON file with `driverVersion` equal to the lockfile's
  version and `dockerImageName` equal to `mcr.microsoft.com/playwright:v<version>-noble`.
  A missing, malformed or different record stops the job
  (`playwright image: blocked (image-version-missing|image-version-malformed|image-version-mismatch)`),
  even when every browser build is present (a patch release can keep the browser
  revisions). As further evidence, every build that version's own installer would place
  for the engine (`playwright install --dry-run`, which downloads nothing) must be
  complete in `/ms-playwright` (`engine-missing` otherwise). Nothing is downloaded on a
  mismatch.

Updating Playwright means updating the tag and the digest together with the
lockfile. Read the digest of the new tag's index from the registry, without
credentials:

```sh
curl -sI -H 'Accept: application/vnd.oci.image.index.v1+json' \
  https://mcr.microsoft.com/v2/playwright/manifests/v<version>-noble | grep -i docker-content-digest
```

then download that manifest and check its SHA-256 equals the digest before pinning it.

Protected changes are reported for a separate, mandatory human merge/publication
gate; green data checks do not satisfy that gate. Candidate policy files are
scanned as data with base-owned rules, never adopted as active policy. Exact owner
identity and standard interpreter metadata in the supported policy schema are
recognized without exempting arbitrary field values or new exception targets.
Malformed/unsupported policies fail conservatively. There is no self-approval
environment flag. Independent human review and a separately approved trusted-base
transition remain necessary for bootstrap and future protected updates. A base
without the scanner is an explicit manual initial CI-trust transition, not an
always-green substitute job. The current public commit identity does not provide a
separate PR author; native GitHub self-approval is not possible. Workflow changes
can also change the workflow gate itself, so external rules/review controls must
be installed and proven on GitHub before claiming enforcement. Local tests do not
prove remote CI, rulesets or approval behavior. First push and all publication
remain blocked pending full source/history checks, independent review and explicit
authorization. Never bypass a failed scanner or missing approval.
