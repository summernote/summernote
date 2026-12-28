/**
 * Fails if jQuery is used where it should not be: calls of $() and of the methods
 * of jQuery objects, which ESLint can not tell from others. Passing the objects on
 * and reading their elements is fine, as sites get and give them.
 */
import path from 'node:path';
import ts from 'typescript';

// what connects the editor with jQuery, the entry files, and Bootstrap's plugins
const allowed = [
  /^packages\/editor\/src\/jquery\//,
  /^packages\/summernote\/src\/js\/(?:settings|summernote|summernote-en-US)\.ts$/,
  /^packages\/summernote\/src\/styles\/(bs3|bs4|bs5|lite)\/summernote-\1\.ts$/,
  /^packages\/summernote\/src\/styles\/shared\/bootstrap\.ts$/,
];

const root = path.resolve(import.meta.dirname, '..');
const config = ts.getParsedCommandLineOfConfigFile(path.join(root, 'tsconfig.json'), {}, {
  ...ts.sys,
  onUnRecoverableConfigFileDiagnostic: (diagnostic) => {
    throw new Error(ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n'));
  },
});
const program = ts.createProgram(config.fileNames, config.options);
const checker = program.getTypeChecker();

/** Whether a member is declared by the types of jQuery, or of a plugin of it. */
const isJQueryMember = (symbol) => symbol?.name !== 'length' && (symbol?.declarations || []).some((declaration) => (
  ts.isInterfaceDeclaration(declaration.parent) && /^JQuery(Static)?$/.test(declaration.parent.name.text)
));

// Names that only jQuery has, for objects without a type such as `event.target`.
const jqueryNames = new Set(['addClass', 'removeClass', 'toggleClass', 'hasClass', 'attr', 'removeAttr', 'css', 'html',
  'appendTo', 'prependTo', 'insertAfter', 'outerHeight', 'outerWidth', 'trigger', 'fadeIn', 'fadeOut', 'on', 'off', 'one', 'data']);
const isUntyped = (node) => !!(checker.getTypeAtLocation(node).flags & ts.TypeFlags.Any);
const memberOf = (node) => checker.getPropertyOfType(checker.getTypeAtLocation(node.expression), node.argumentExpression.text);

const found = [];
let checked = 0;
for (const file of program.getSourceFiles()) {
  const name = path.relative(root, file.fileName).split(path.sep).join('/');
  if (!/^packages\/[^/]+\/src\//.test(name) || file.isDeclarationFile || allowed.some((pattern) => pattern.test(name))) {
    continue;
  }
  checked += 1;
  const add = (node, text) => {
    const { line } = file.getLineAndCharacterOfPosition(node.getStart());
    found.push(`${name}:${line + 1} ${text}`);
  };
  const visit = (node) => {
    if (ts.isPropertyAccessExpression(node) && isJQueryMember(checker.getSymbolAtLocation(node.name))) {
      add(node.name, `.${node.name.text}`);
    } else if (ts.isPropertyAccessExpression(node) && jqueryNames.has(node.name.text) && isUntyped(node.expression)) {
      add(node.name, `.${node.name.text}`);
    } else if (ts.isElementAccessExpression(node) && ts.isStringLiteral(node.argumentExpression) &&
      isJQueryMember(memberOf(node))) {
      add(node, `['${node.argumentExpression.text}']`);
    } else if (ts.isBindingElement(node) && ts.isObjectBindingPattern(node.parent) &&
      isJQueryMember(checker.getPropertyOfType(checker.getTypeAtLocation(node.parent), (node.propertyName || node.name).getText()))) {
      add(node, `{ ${(node.propertyName || node.name).getText()} }`);
    } else if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
      add(node, 'import()');
    } else if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && /^(\$|jQuery)$/.test(node.expression.text)) {
      add(node, '$()');
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
}

if (!checked) {
  console.error('check-jquery found no sources in packages/*/src.');
  process.exitCode = 1;
}
if (found.length) {
  console.error(`jQuery is used outside of packages/editor/src/jquery. Work on the elements, or use packages/editor/src/host.ts:\n${found.join('\n')}`);
  process.exitCode = 1;
}
