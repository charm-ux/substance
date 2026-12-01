// Loads built modules in Node for the API gates (tests/api/support.mjs `probe`). Reads one JSON request on stdin and writes
// one JSON result on stdout; a module that fails to load is reported with its error, never skipped.
//
// The DOM stand-in. Lit's Node build supplies `customElements` and an `HTMLElement` of its own, so @material/web's modules
// load as they are. @charm-ux/core reads two browser globals when its modules are evaluated: `window` (its registry of
// scopes) and `document.documentElement` (the default scope root). The stand-in supplies exactly those two, plus the one
// `document` method Lit's Node build calls when `document` exists (`createTreeWalker`, which it otherwise stubs the same
// way). Nothing renders here: the probe only reads export names, the registry, and each element's finalized styles,
// observed attributes, reactive properties and prototype chain.
import path from 'node:path';
import { pathToFileURL } from 'node:url';

globalThis.window ??= globalThis;
globalThis.document ??= { createTreeWalker: () => ({}), documentElement: {} };

const chunks = [];
for await (const chunk of process.stdin) chunks.push(chunk);
const { base, modules, tags, styleModules } = JSON.parse(Buffer.concat(chunks).toString('utf8'));

const load = rel => import(pathToFileURL(path.join(base, rel)).href);
const describe = error => `${error?.name ?? 'Error'}: ${String(error?.message ?? error).split('\n')[0].slice(0, 300)}`;
const isCssResult = v => v !== null && typeof v === 'object' && typeof v.cssText === 'string' && v._$cssResult$ === true;
const texts = styles => styles.map(s => {
  if (!isCssResult(s)) throw new Error('a style that is not a CSSResult');
  return s.cssText;
});

// The reactive properties Lit manages for an element, without internal state (`@state()`): name -> the attribute Lit
// observes for it (null for none), whether it reflects, and its declared type's name. Null (unreadable, which the gate
// fails) when the class has no Lit property map.
function reactiveProperties(element) {
  if (!(element.elementProperties instanceof Map)) return null;
  const out = {};
  for (const [name, options] of element.elementProperties) {
    if (typeof name !== 'string' || options.state) continue;
    const attribute = options.attribute === false ? null : typeof options.attribute === 'string' ? options.attribute : name.toLowerCase();
    out[name] = {
      attribute, reflect: options.reflect === true, type: options.type?.name ?? null,
      // Custom options, by whether they are set: a converter changes how the value maps to and from the attribute.
      converter: options.converter !== undefined, hasChanged: options.hasChanged !== undefined, noAccessor: options.noAccessor === true,
    };
  }
  return Object.fromEntries(Object.entries(out).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
}

// The names an element's own classes define on its prototype chain and as statics, down to (not including) Lit's
// LitElement (which marks itself with a static `_$litElement$`). Null (unreadable, which the gate fails) when the chain
// never reaches LitElement.
function chainNames(element) {
  const names = new Set();
  let c = element;
  for (; c && !Object.hasOwn(c, '_$litElement$') && c !== Function.prototype; c = Object.getPrototypeOf(c)) {
    for (const n of Object.getOwnPropertyNames(c.prototype ?? {})) if (n !== 'constructor') names.add(n);
    for (const n of Object.getOwnPropertyNames(c)) if (!['length', 'name', 'prototype'].includes(n)) names.add(`static ${n}`);
  }
  return c && Object.hasOwn(c, '_$litElement$') ? [...names].sort() : null;
}

const out = { modules: {}, tags: {}, styleModules: {} };
for (const rel of modules) {
  try {
    out.modules[rel] = { exports: Object.keys(await load(rel)).sort() };
  } catch (error) {
    out.modules[rel] = { error: describe(error) };
  }
}
for (const { tag, module, class: className } of tags) {
  try {
    const ns = await load(module);
    const exported = ns[className];
    const defined = customElements.get(tag);
    const entry = { exported: typeof exported === 'function', defined: typeof defined === 'function', same: defined === exported };
    const element = typeof exported === 'function' ? exported : defined;
    if (typeof element === 'function') {
      element.finalize?.();
      entry.styles = Array.isArray(element.elementStyles) ? texts(element.elementStyles) : null;
      const observed = element.observedAttributes;
      entry.observed = Array.isArray(observed) ? [...observed].sort() : null;
      entry.properties = reactiveProperties(element);
      entry.chain = chainNames(element);
    }
    out.tags[tag] = entry;
  } catch (error) {
    out.tags[tag] = { error: describe(error) };
  }
}
for (const rel of styleModules) {
  try {
    const ns = await load(rel);
    out.styleModules[rel] = { styles: Object.keys(ns).sort().filter(k => isCssResult(ns[k])).map(k => ns[k].cssText) };
  } catch (error) {
    out.styleModules[rel] = { error: describe(error) };
  }
}
process.stdout.write(JSON.stringify(out));
