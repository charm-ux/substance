# Substance docs (private)

A Litro static site for Substance. For now it has one page, the home page (`pages/index.ts`); the component pages
arrive with the components.

- Substance in the pages: the pages prerender Substance elements as plain markup; `app-main.ts` loads the browser-only
  `substance-entry.ts` (which also emits the site stylesheet, `src/substance.css`) after Lit's hydration hook, which
  upgrades them. Pages never import Substance on the server.

```sh
pnpm install
pnpm --filter @substance/docs run build      # builds packages/substance, then `litro generate` -> packages/docs/dist/static
pnpm --filter @substance/docs run preview    # serves dist/static on port 4321 (set PORT to change)
```

`pnpm verify:product` from the repository root builds both outputs in this order (the prefixed helper consumes
`dist/static`, see below) with the base path pinned:

```sh
pnpm --filter @substance/docs run build:prefixed   # first: leaves dist/static-prefixed (and no dist/static)
pnpm --filter @substance/docs run build            # then: the root site in dist/static
```

## Base path (project-site hosting)

By default the site is built for the host root. To build for a project URL such as `https://<owner>.github.io/<repo>/`,
set one input, `LITRO_BASE_PATH`, to the path prefix: empty (root) or a value like `/substance` (leading slash, no
trailing slash, plain segments). It is Litro's own variable (the framework already uses it for the app script URL) and
is validated by `site-base.ts` before the build; anything else fails the build.

```sh
pnpm --filter @substance/docs run build:prefixed                          # LITRO_BASE_PATH defaults to /substance; output: dist/static-prefixed
LITRO_BASE_PATH=/substance pnpm --filter @substance/docs run preview      # serves dist/static-prefixed under /substance/ only
```

`build:prefixed` is a thin helper, not a separate output pipeline: it runs the normal build, which writes `dist/static`,
then moves that directory to `dist/static-prefixed`. Consequently it **replaces any root build** already in
`dist/static` (rebuild the root site afterwards), and if the build fails part-way it leaves partial output in
`dist/static` and does not touch an existing `dist/static-prefixed`; a root `preview` would then serve that partial
prefixed output, so rebuild before previewing.

The output layout never changes: files sit at the root of `dist/static*` and the host supplies the prefix. What the
input changes:

- `vite.config.ts`: `base` becomes `<prefix>/_litro/` and `__SITE_BASE__` is defined for the browser bundle.
- `nitro.config.ts`: Nitro's `baseURL` and a `replace` of `__SITE_BASE__` for the server render, so the prerenderer
  requests and crawls the prefixed URLs and writes the files without the prefix. `server/handlers/pages.ts` strips the
  prefix from the request path before matching routes.
- `src/base.ts` (`withBase`, `routePath`): for links the pages emit.
- `app-main.ts`: Litro's client router (`@beatzball/litro-router` 0.3.1) has no base-path option and matches
  `location.pathname` literally, so the generated route paths are prefixed before they are handed to `<litro-outlet>`;
  the home route becomes the bare prefix because the router strips trailing slashes. This is the one local adaptation
  of framework behavior; no dependency is patched.

- Pages and layouts never import Substance; they must stay safe to evaluate on the server.
