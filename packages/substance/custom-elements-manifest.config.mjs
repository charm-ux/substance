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

export default {
  // Material's module layout (src/<component>/<module>.ts); the package root barrel only re-exports all.ts.
  globs: ['src/**/*.ts'],
  exclude: ['src/index.ts', 'src/**/*.styles.ts'],
  litelement: true,
  // The analyzer would otherwise rewrite package.json's customElements field to the output directory.
  packagejson: false,
  plugins: [
    statusTags(),
    typeParserPlugin({ parseObjectTypes: 'partial', parseParameters: true, hideLogs: true }),
    cemInheritancePlugin({ externalManifests: [coreCEM], hideLogs: true }),
    coreInheritance(),
    cemSorterPlugin({ hideLogs: true }),
  ],
};
