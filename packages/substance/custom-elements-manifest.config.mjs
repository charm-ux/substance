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
 * Places where the analyzer records a class differently from @lit-labs/gen-manifest, which wrote @material/web's
 * manifest, though the source says the same thing. Each is aligned to gen-manifest at the class that declares it (the
 * inheritance plugin then copies the result to subclasses):
 *
 * - A field default is the initializer as written. The analyzer collapses its whitespace (`{ mode: 'open', ... }`);
 *   gen-manifest keeps the line breaks. Only whitespace is restored: the analyzer still decides which text is a default,
 *   apart from the next two cases and the last.
 * - A field initialized with a property access (`Corner.END_START`) or an arrow function: the analyzer records no
 *   default; gen-manifest records the initializer as written, which is restored (on the field and on its attribute, as
 *   the analyzer copies a field's default to its attribute).
 * - A field initialized with a module constant (`DEFAULT_TYPEAHEAD_BUFFER_TIME`): the analyzer records the constant's
 *   name, then replaces it with the constant's value (`200`) when it links the package; gen-manifest records the name.
 *   The name is restored after that replacement, on the field (its attribute already holds the name).
 * - A Lit `@property` on a setter (`@property() set typeaheadText(...)`): gen-manifest records neither an attribute
 *   for it nor the member's `attribute`; the analyzer records both, and they are removed. (The element still observes
 *   the attribute, which the manifest gate compares at run time.) On a getter (`@property() get checked()`) both
 *   record the attribute, and it is kept.
 * - The attribute of a Lit `@property` has the type of its converter: `boolean` or `number` for `type: Boolean` or
 *   `type: Number`, otherwise `string`, as the attribute holds a string. The analyzer copies the field's type instead
 *   (`'_blank' | '_parent' | ...` for an attribute whose field has a union type).
 * - An optional method declared without a body (`protected renderElevationOrOutline?(): unknown;`) exists only in the
 *   types, not at run time. gen-manifest records no member for it; the analyzer records one. A name that also has an
 *   implementation in the class (an optional method with overloads) is a real member and is kept.
 * - A field initialized with a const assertion (`type = 'option' as const`): the analyzer records the asserted
 *   expression (`'option'`); gen-manifest records the initializer as written (`'option' as const`), which is restored.
 * - A method rebound in the constructor (`this.handle = this.handle.bind(this);`): gen-manifest records the assignment
 *   as a public field typed with the method's function type (`() => void`), ahead of the method itself, so the field
 *   is the member it lists first under that name; the analyzer records the method only. The method's record is replaced
 *   by that field. The type is `(<parameters as written>) => <return type>`, the return type being the method's
 *   annotation, or `void` when it has none and no `return` with a value. Only a plain synchronous method is rewritten:
 *   one that is not async and not a generator, has no overload signatures and no type parameters, and whose every
 *   parameter has a type and no default. Any other method (an unannotated one returning a value, an async method or
 *   generator, whose real return type is a Promise or an iterator, an overloaded one, whose callable signatures are its
 *   overloads, one with an untyped or defaulted parameter) is left as the analyzer records it, and the gate then
 *   reports it.
 * - A member a class declares again (an override, `override getRenderClasses()`, or a `declare` field,
 *   `declare variant: FabVariant;`): gen-manifest records the class's own declaration, and its subclasses list it as
 *   theirs; the analyzer's inheritance merges the base's record into it, so the base's privacy replaces the one the
 *   class states, and a `declare` field takes the base's default and attribute. On every class, a member whose nearest
 *   declaration in its superclass chain (the class itself first) is one of these gets that declaration's privacy back
 *   (public when it states none), and, for a `declare` field, loses the default and attribute (and its attribute the
 *   default copied from the field). A chain that passes through a mixin declaring the name, or leaves the package, is
 *   left as the analyzer records it, as is a method rebound in the constructor (the rule above), and the gate reports
 *   any difference that remains.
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
  // `this.<name> = this.<name>.bind(this);`: the name, else null.
  const reboundName = (ts, statement) => {
    const e = ts.isExpressionStatement(statement) ? statement.expression : null;
    if (!e || !ts.isBinaryExpression(e) || e.operatorToken.kind !== ts.SyntaxKind.EqualsToken) return null;
    const thisMember = x => x && ts.isPropertyAccessExpression(x) && x.expression.kind === ts.SyntaxKind.ThisKeyword
      && ts.isIdentifier(x.name) ? x.name.text : null;
    const name = thisMember(e.left);
    const call = e.right;
    if (!name || !ts.isCallExpression(call) || call.arguments.length !== 1) return null;
    if (call.arguments[0].kind !== ts.SyntaxKind.ThisKeyword || !ts.isPropertyAccessExpression(call.expression)) return null;
    if (call.expression.name.text !== 'bind' || thisMember(call.expression.expression) !== name) return null;
    return name;
  };
  // A method's function type as gen-manifest writes it, or null when it is not a plain synchronous method (see the rule)
  // or its return type is not declared and not void.
  const functionType = (ts, method) => {
    if ((method.modifiers ?? []).some(m => m.kind === ts.SyntaxKind.AsyncKeyword) || method.asteriskToken) return null;
    if (method.typeParameters?.length || method.parameters.some(p => !p.type || p.initializer)) return null;
    const returnsValue = node => (ts.isReturnStatement(node) && node.expression !== undefined)
      || (!ts.isFunctionLike(node) && ts.forEachChild(node, returnsValue) === true);
    if (!method.type && ts.forEachChild(method.body, returnsValue) === true) return null;
    const params = method.parameters.map(p => p.getText().replace(/\s+/g, ' ')).join(', ');
    return `(${params}) => ${method.type ? method.type.getText() : 'void'}`;
  };
  // The initializer text of each field initialized with a module constant, by module path, class and field name, until
  // the package link phase restores it on that field and on the copies the analyzer's inheritance made of it.
  const constantNames = new Map();
  const fieldKey = (module, className, name) => `${module}#${className}.${name}`;
  // The members each class declares again, as written, by module path and class name: member key -> { privacy,
  // declared } (a `declare` field), for the package link phase to restore after the analyzer's inheritance.
  const ownDeclarations = new Map();
  const classKey = (module, className) => `${module}#${className}`;
  // Restores, on every class, the redeclared members' privacy and `declare` fields (see the rule).
  const restoreRedeclarations = customElementsManifest => {
    const classes = new Map();
    for (const mod of customElementsManifest.modules) {
      for (const decl of mod.declarations ?? []) if (decl.kind === 'class' || decl.kind === 'mixin') classes.set(classKey(mod.path, decl.name), decl);
    }
    // A reference's module path as the manifest's modules name it: `/src/a/b.js` is `src/a/b.ts`.
    const pathOf = (ref, module) => (ref.module ? ref.module.replace(/^\//, '').replace(/\.js$/, '.ts') : module);
    const superOf = (decl, module) => {
      const s = decl.superclass;
      if (!s || s.package) return null;
      const path = pathOf(s, module);
      const found = classes.get(classKey(path, s.name));
      return found && found.kind === 'class' ? { decl: found, module: path } : null;
    };
    const mixinDeclares = (decl, module, key) => (decl.mixins ?? []).some(m => {
      const found = classes.get(classKey(pathOf(m, module), m.name));
      return !found || (found.members ?? []).some(x => `${x.static ? 'static ' : ''}${x.name}` === key);
    });
    for (const mod of customElementsManifest.modules) {
      for (const decl of mod.declarations ?? []) {
        if (decl.kind !== 'class') continue;
        const declaredFields = new Set();
        for (const m of decl.members ?? []) {
          const key = `${m.static ? 'static ' : ''}${m.name}`;
          let at = { decl, module: mod.path };
          let own;
          while (at) {
            own = ownDeclarations.get(classKey(at.module, at.decl.name))?.get(key);
            if (own || mixinDeclares(at.decl, at.module, key)) break;
            at = superOf(at.decl, at.module);
          }
          if (!own) continue;
          if (own.skip) continue;
          if ((m.privacy ?? 'public') !== own.privacy) {
            if (own.privacy === 'public') delete m.privacy;
            else m.privacy = own.privacy;
          }
          if (own.declared) {
            delete m.default;
            delete m.attribute;
            if (!m.static) declaredFields.add(m.name);
          }
        }
        // The analyzer copies a field's default to its attribute; a `declare` field has none to copy.
        for (const a of decl.attributes ?? []) if (declaredFields.has(a.fieldName)) delete a.default;
      }
    }
  };
  return {
    name: 'substance-gen-manifest-alignment',
    packageLinkPhase({ customElementsManifest }) {
      restoreRedeclarations(customElementsManifest);
      for (const mod of customElementsManifest.modules) {
        for (const decl of mod.declarations ?? []) {
          for (const m of decl.members ?? []) {
            const from = m.inheritedFrom ?? { module: mod.path, name: decl.name };
            const raw = m.static ? undefined : constantNames.get(fieldKey(from.module, from.name, m.name));
            if (raw !== undefined) m.default = raw;
          }
        }
      }
    },
    analyzePhase({ ts, node, moduleDoc }) {
      if (node.kind !== ts.SyntaxKind.ClassDeclaration || !node.name) return;
      const decl = moduleDoc.declarations?.find(d => d.name === node.name.getText());
      if (!decl) return;
      // Names with an implementation in this class: an optional method with overloads has body-less signatures and an
      // implementation, and is a real member (gen-manifest records it), so only a name with no body at all is dropped.
      const ctor = node.members.find(m => ts.isConstructorDeclaration(m) && m.body);
      const rebound = new Set();
      for (const statement of ctor?.body.statements ?? []) {
        const name = reboundName(ts, statement);
        if (name) rebound.add(name);
        // The only instance member of that name must be the method's implementation: an overloaded method's callable
        // signatures are its overloads, not the implementation's, so it is left to the gate.
        const named = name ? node.members.filter(m => !isStatic(ts, m) && memberName(ts, m) === name) : [];
        const method = named.length === 1 && ts.isMethodDeclaration(named[0]) && named[0].body ? named[0] : null;
        const type = method && functionType(ts, method);
        if (!type) continue;
        decl.members = (decl.members ?? []).map(m => m.name === name && !m.static && m.kind === 'method'
          ? { kind: 'field', name, privacy: 'public', type: { text: type } } : m);
      }
      // What the class declares, as written, for the package link phase (restoreRedeclarations). A rebound method is
      // left as the rule above records it; a body-less optional method is not a member at run time.
      const declared = new Map();
      for (const member of node.members) {
        const name = memberName(ts, member);
        if (!name || (ts.isMethodDeclaration(member) && !member.body) || declared.has(key(ts, member))) continue;
        if (!isStatic(ts, member) && rebound.has(name)) {
          declared.set(key(ts, member), { skip: true });
          continue;
        }
        // The privacy the analyzer recorded for the class's own declaration (its modifier or JSDoc tag), before the
        // package link phase merges the base's into it.
        const record = (decl.members ?? []).find(m => m.name === name && Boolean(m.static) === isStatic(ts, member));
        if (!record) continue;
        const isDeclare = ts.isPropertyDeclaration(member) && (member.modifiers ?? []).some(m => m.kind === ts.SyntaxKind.DeclareKeyword);
        declared.set(key(ts, member), { privacy: record.privacy ?? 'public', declared: isDeclare });
      }
      ownDeclarations.set(classKey(moduleDoc.path, decl.name), declared);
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
          if (ts.isSetAccessorDeclaration(member)) {
            decl.attributes = (decl.attributes ?? []).filter(a => a.fieldName !== name);
            for (const m of own) delete m.attribute;
            continue;
          }
          for (const a of decl.attributes ?? []) if (a.fieldName === name) a.type = { text: converterType(ts, options) };
        }
        if (!ts.isPropertyDeclaration(member)) continue;
        const init = member.initializer;
        const raw = init && (init.kind === ts.SyntaxKind.AsExpression ? init.expression : init).getText().trim();
        const dropped = init && (ts.isPropertyAccessExpression(init) || ts.isArrowFunction(init));
        const asConst = init && ts.isAsExpression(init) && init.type.getText() === 'const';
        for (const m of own) {
          if (asConst && m.default === raw) {
            m.default = init.getText().trim();
            for (const a of decl.attributes ?? []) if (a.fieldName === name && a.default === raw) a.default = m.default;
            continue;
          }
          if (dropped && m.default === undefined) {
            m.default = raw;
            for (const a of decl.attributes ?? []) if (a.fieldName === name && a.default === undefined) a.default = raw;
            continue;
          }
          if (init && ts.isIdentifier(init) && m.default === raw && m.resolveInitializer) {
            if (!statik) constantNames.set(fieldKey(moduleDoc.path, decl.name, name), raw);
          }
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
