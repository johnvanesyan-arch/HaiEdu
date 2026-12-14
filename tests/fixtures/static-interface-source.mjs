import {readFileSync} from 'node:fs';
import ts from 'typescript';
import {uiText} from '../../web/interface-locale.mjs';
import {escapeHtml} from '../../web/text-safety.mjs';
import {scopedHyCatalogues} from '../../web/locale.hy.mjs';

// Resolve labels at their original call sites for control-flow and markup
// assertions. Leave dynamic calls for the VM and browser tests.
export function staticInterfaceSource(path) {
  const source = readFileSync(new URL('../../' + path, import.meta.url), 'utf8');
  const file = ts.createSourceFile(path, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  const tables = new Map();
  const escapers = new Set();
  let formatter;
  for (const statement of file.statements) {
    if (!ts.isImportDeclaration(statement)) continue;
    const module = statement.moduleSpecifier.text;
    const scope = scopedHyCatalogues[module.replace(/^\.\//, 'web/')];
    const named = statement.importClause?.namedBindings;
    if (!named || !ts.isNamedImports(named)) continue;
    for (const entry of named.elements) {
      const name = (entry.propertyName || entry.name).text;
      if (module === './interface-locale.mjs' && name === 'uiText') formatter = entry.name.text;
      if (['./text-safety.mjs', './learning-navigation.mjs'].includes(module) && name === 'escapeHtml') escapers.add(entry.name.text);
      if (name === scope?.exportName) tables.set(entry.name.text, scope.text);
    }
  }
  const parts = [];
  let cursor = 0;
  function replace(start, end, value) {
    parts.push(source.slice(cursor, start), value);
    cursor = end;
  }
  function visit(node) {
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === formatter) {
      const [key, params, binding] = node.arguments;
      if (ts.isStringLiteral(key) && params?.getText(file) === 'undefined' && tables.has(binding?.text)) {
        const label = uiText(key.text, undefined, tables.get(binding.text));
        const parent = node.parent;
        if (ts.isCallExpression(parent) && escapers.has(parent.expression.getText(file)) && ts.isTemplateSpan(parent.parent)) {
          replace(parent.getFullStart() - 2, parent.parent.literal.getStart(file) + 1, escapeHtml(label));
        } else {
          replace(node.getStart(file), node.end, JSON.stringify(label));
        }
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(file);
  return parts.join('') + source.slice(cursor);
}
