// Custom Elements Manifest for Substance. Members inherited from @charm-ux/core are resolved from core's shipped manifest
// and keep an `inheritedFrom` that names the core class and package, so the docs show the full API.
// The manifest is build output shipped at the package root (ignored, never committed).
import { createRequire } from 'node:module';
import { cemSorterPlugin } from '@wc-toolkit/cem-sorter';
import { typeParserPlugin } from '@wc-toolkit/type-parser';
import { cemInheritancePlugin } from 'custom-elements-manifest-inheritance';

const require = createRequire(import.meta.url);
const corePackage = '@charm-ux/core';
const coreCEM = require(`${corePackage}/custom-elements.json`);
const coreClasses = new Set(coreCEM.modules.flatMap(m => (m.declarations ?? []).map(d => d.name)));

/** Names @charm-ux/core as the package of every superclass and inherited member that comes from one of its classes. */
export function coreInheritance() {
  return {
    name: 'substance-core-inheritance',
    packageLinkPhase({ customElementsManifest }) {
      for (const mod of customElementsManifest.modules) {
        for (const decl of mod.declarations ?? []) {
          if (!decl.customElement) continue;
          for (const key of ['members', 'attributes', 'events', 'slots', 'cssParts', 'cssProperties']) {
            for (const item of decl[key] ?? []) {
              if (item.inheritedFrom && coreClasses.has(item.inheritedFrom.name) && !item.inheritedFrom.package) {
                item.inheritedFrom.package = corePackage;
              }
            }
          }
          if (decl.superclass && coreClasses.has(decl.superclass.name)) {
            decl.superclass = { name: decl.superclass.name, package: corePackage };
          }
        }
      }
    },
  };
}

/** The analyzer does not read `@status` and `@since`; copy them from the class JSDoc onto the declaration. */
function statusTags() {
  return {
    name: 'substance-status-tags',
    analyzePhase({ ts, node, moduleDoc }) {
      if (node.kind !== ts.SyntaxKind.ClassDeclaration || !node.name) return;
      const decl = moduleDoc.declarations?.find(d => d.name === node.name.getText());
      if (!decl) return;
      for (const doc of node.jsDoc ?? []) {
        for (const tag of doc.tags ?? []) {
          const name = tag.tagName.getText();
          const value = typeof tag.comment === 'string' ? tag.comment.trim() : '';
          if ((name === 'status' || name === 'since') && value) decl[name] = value;
        }
      }
    },
  };
}

/**
 * Three places where the analyzer records a class differently from @lit-labs/gen-manifest, which wrote @material/web's
 * manifest, though the source says the same thing. Each is aligned to gen-manifest at the class that declares it (the
 * inheritance plugin then copies the result to subclasses):
 *
 * - A field default is the initializer as written. The analyzer collapses its whitespace (`{ mode: 'open', ... }`);
 *   gen-manifest keeps the line breaks. Only whitespace is restored: the analyzer still decides which text is a default.
 * - The attribute of a Lit `@property` has the type of its converter: `boolean` or `number` for `type: Boolean` or
 *   `type: Number`, otherwise `string`, as the attribute holds a string. The analyzer copies the field's type instead
 *   (`'_blank' | '_parent' | ...` for an attribute whose field has a union type).
 * - An optional method declared without a body (`protected renderElevationOrOutline?(): unknown;`) exists only in the
 *   types, not at run time. gen-manifest records no member for it; the analyzer records one. A name that also has an
 *   implementation in the class (an optional method with overloads) is a real member and is kept.
 */
function genManifestAlignment() {
  const decoratorsOf = (ts, member) => (ts.canHaveDecorators?.(member) ? ts.getDecorators(member) ?? [] : member.decorators ?? []);
  const propertyOptions = (ts, member) => {
    for (const d of decoratorsOf(ts, member)) {
      const call = d.expression;
      if (!ts.isCallExpression(call) || call.expression.getText() !== 'property') continue;
      const options = call.arguments[0];
      return options && ts.isObjectLiteralExpression(options) ? options : null;
    }
    return undefined;
  };
  const converterType = (ts, options) => {
    const type = options?.properties.find(p => ts.isPropertyAssignment(p) && p.name.getText() === 'type');
    const name = type?.initializer.getText();
    return name === 'Boolean' ? 'boolean' : name === 'Number' ? 'number' : 'string';
  };
  const memberName = (ts, member) => member.name && (ts.isIdentifier(member.name) || ts.isPrivateIdentifier(member.name)) ? member.name.getText() : null;
  const isStatic = (ts, member) => (member.modifiers ?? []).some(m => m.kind === ts.SyntaxKind.StaticKeyword);
  const key = (ts, member) => `${isStatic(ts, member) ? 'static ' : ''}${memberName(ts, member)}`;
  return {
    name: 'substance-gen-manifest-alignment',
    analyzePhase({ ts, node, moduleDoc }) {
      if (node.kind !== ts.SyntaxKind.ClassDeclaration || !node.name) return;
      const decl = moduleDoc.declarations?.find(d => d.name === node.name.getText());
      if (!decl) return;
      // Names with an implementation in this class: an optional method with overloads has body-less signatures and an
      // implementation, and is a real member (gen-manifest records it), so only a name with no body at all is dropped.
      const implemented = new Set(node.members.filter(m => memberName(ts, m) && !(ts.isMethodDeclaration(m) && !m.body))
        .map(m => key(ts, m)));
      for (const member of node.members) {
        const name = memberName(ts, member);
        if (!name) continue;
        const statik = isStatic(ts, member);
        const own = (decl.members ?? []).filter(m => m.name === name && Boolean(m.static) === statik);
        if (ts.isMethodDeclaration(member) && member.questionToken && !member.body) {
          if (!implemented.has(key(ts, member))) decl.members = decl.members.filter(m => !own.includes(m));
          continue;
        }
        const options = propertyOptions(ts, member);
        if (options !== undefined && !statik) {
          for (const a of decl.attributes ?? []) if (a.fieldName === name) a.type = { text: converterType(ts, options) };
        }
        if (!ts.isPropertyDeclaration(member)) continue;
        const init = member.initializer;
        const raw = init && (init.kind === ts.SyntaxKind.AsExpression ? init.expression : init).getText().trim();
        for (const m of own) {
          if (raw && typeof m.default === 'string' && m.default !== raw && raw.replace(/\s+/g, ' ') === m.default) {
            for (const a of decl.attributes ?? []) if (a.fieldName === name && a.default === m.default) a.default = raw;
            m.default = raw;
          }
        }
      }
    },
  };
}

export default {
  // Material's module layout (src/<component>/<module>.ts); the package root barrel only re-exports all.ts.
  globs: ['src/**/*.ts'],
  exclude: ['src/index.ts', 'src/**/*.styles.ts'],
  litelement: true,
  // The analyzer would otherwise rewrite package.json's customElements field to the output directory.
  packagejson: false,
  plugins: [
    statusTags(),
    genManifestAlignment(),
    typeParserPlugin({ parseObjectTypes: 'partial', parseParameters: true, hideLogs: true }),
    cemInheritancePlugin({ externalManifests: [coreCEM], hideLogs: true }),
    coreInheritance(),
    cemSorterPlugin({ hideLogs: true }),
  ],
};
