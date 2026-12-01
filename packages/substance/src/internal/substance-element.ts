import { CharmElement } from '@charm-ux/core/dist/base/charm-element/charm-element.js';
import type { LitElement, PropertyValues } from 'lit';

/**
 * The type of the base: `LitElement`'s, as `@material/web`'s elements inherit it, plus the members kept from core,
 * each declared exactly as core's `.d.ts` declares it (a test compares them). Core's own typing cannot serve, as
 * TypeScript would not let a subclass widen what core narrows:
 *
 * - `styles`: core types its base styles as `CSSResult[]`, narrower than LitElement's `CSSResultGroup`, which would
 *   stop a subclass from declaring `styles` with `@material/web`'s types (`CSSResultOrNative[]`).
 * - `dir`: core types it as a `'ltr' | 'rtl' | 'auto'` accessor; Substance's is the platform's (below), so its type is
 *   `HTMLElement`'s, a `string` property.
 * - `firstUpdated`: core declares it without lit's `changedProperties` parameter, so a subclass could not override it
 *   with lit's signature, as subclasses of `@material/web`'s elements can.
 *
 * Only the type changes: the class is core's `CharmElement`.
 */
declare class SubstanceBase extends LitElement {
  static baseName: string;
  /** @internal An array of components used within this component that will need to match the host scoping */
  static get dependencies(): (typeof CharmElement)[];
  protected scope: any;
  /** @internal Gets scoped tag name */
  get customTag(): string;
  /** @internal Emits a custom event with more convenient defaults. */
  protected emit(name: string, options?: CustomEventInit): CustomEvent<any>;
  /** @internal Used to identify the root node of an element (either the parent `ShadowRoot` or the `document`). */
  protected findRootNode(element: HTMLElement): Document | ShadowRoot;
}
const Base = CharmElement as unknown as typeof SubstanceBase;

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
  // Lit's no-op, in place of core's, which emits `ready`; with lit's signature, as `@material/web`'s elements inherit it.
  protected override firstUpdated(_changedProperties: PropertyValues): void {}
}

// createProperty gives the class its own copy of the inherited property map, from which `dir` is then removed, so the
// `dir` attribute is not observed and no accessor of core's wraps the native one restored here. (Plain statements, not a
// static block: the output stays within @material/web's ES2021 syntax.)
SubstanceElement.createProperty('dir', { attribute: false, noAccessor: true });
SubstanceElement.elementProperties.delete('dir');
if (nativeDir) Object.defineProperty(SubstanceElement.prototype, 'dir', nativeDir);
