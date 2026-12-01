---
'@charm-ux/substance': patch
---

Type every element as `@material/web` 2.5.0 types its own: `firstUpdated` takes lit's `changedProperties` argument and `dir` is `HTMLElement`'s `string` property, so a subclass written for `@material/web` (for example one that overrides `firstUpdated(changedProperties)`) compiles against Substance too. The members inherited from `LitElement` and `HTMLElement`, statics included, are now declared as `LitElement` declares them. Runtime behaviour is unchanged.
