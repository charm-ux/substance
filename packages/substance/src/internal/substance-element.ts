import { CharmElement } from '@charm-ux/core/dist/base/charm-element/charm-element.js';
import type { CSSResultGroup } from 'lit';

// Core types its base styles as `CSSResult[]`, narrower than LitElement's `CSSResultGroup`, which would stop a subclass
// from declaring `styles` with @material/web's types (`CSSResultOrNative[]`). The base is the same class, typed with
// LitElement's `styles`.
const Base = CharmElement as unknown as Omit<typeof CharmElement, 'styles'> & {
  new (): CharmElement;
  styles?: CSSResultGroup;
};

const nativeDir = globalThis.HTMLElement ? Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'dir') : undefined;

/**
 * The base of every Substance element: core's `CharmElement`, minus the two things it adds that `@material/web`
 * elements, plain `LitElement`s, show differently.
 *
 * - `dir`: core redeclares it as a reactive property whose getter returns the computed direction and whose setter
 *   does not write the attribute. Here it is the platform's `HTMLElement` accessor again, as on `@material/web`'s
 *   elements: it reflects the `dir` attribute (`''` when there is none) and setting it writes the attribute.
 * - The `ready` event core emits after the first update: `@material/web` emits none.
 *
 * Kept from core (Substance extensions, invisible to `@material/web` code): the `scope` instance property (undefined,
 * as Substance registers through the native registry, so core's scoping marker attribute is never written), `emit`,
 * `findRootNode`, `customTag` and the static `dependencies`. Subclasses replace core's base styles with their own, as
 * `@material/web` elements set `styles` outright.
 */
export class SubstanceElement extends Base {
  protected override firstUpdated(): void {}
}

// createProperty gives the class its own copy of the inherited property map, from which `dir` is then removed, so the
// `dir` attribute is not observed and no accessor of core's wraps the native one restored here. (Plain statements, not a
// static block: the output stays within @material/web's ES2021 syntax.)
SubstanceElement.createProperty('dir', { attribute: false, noAccessor: true });
SubstanceElement.elementProperties.delete('dir');
if (nativeDir) Object.defineProperty(SubstanceElement.prototype, 'dir', nativeDir);
