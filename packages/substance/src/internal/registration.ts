/**
 * Defines `component` as `tag` through the native custom element registry and returns the tag. Idempotent: when the
 * tag is already defined, by this constructor or any other one, the registry is left alone and nothing is thrown (a
 * Substance rule; `@material/web`'s `@customElement` throws). When the platform refuses the constructor itself (it is
 * already registered under another tag), an anonymous subclass of it is defined under the tag instead.
 */
export function defineElement(tag: string, component: CustomElementConstructor): string {
  if (customElements.get(tag)) return tag;
  try {
    customElements.define(tag, component);
  } catch {
    customElements.define(tag, class extends component {});
  }
  return tag;
}
