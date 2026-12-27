/**
 * Fails if jQuery is used where it should not be: calls of $() and of the methods
 * of jQuery objects, which ESLint can not tell from others. Passing the objects on
 * and reading their elements is fine, as sites get and give them.
 */
import path from 'node:path';
import ts from 'typescript';

// what connects the editor with jQuery, the entry files, and Bootstrap's plugins
const allowed = [
  /^src\/js\/jquery\//,
  /^src\/js\/(?:settings|summernote|summernote-en-US)\.ts$/,
  /^src\/styles\/[^/]+\/summernote-[^/]+\.ts$/,
  /^src\/styles\/shared\/bootstrap\.ts$/,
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
const isOfJQuery = (node) => (checker.getSymbolAtLocation(node)?.declarations || []).some((declaration) => (
  ts.isInterfaceDeclaration(declaration.parent) && /^JQuery(Static)?$/.test(declaration.parent.name.text)
));

const found = [];
for (const file of program.getSourceFiles()) {
  const name = path.relative(root, file.fileName).split(path.sep).join('/');
  if (!name.startsWith('src/') || file.isDeclarationFile || allowed.some((pattern) => pattern.test(name))) {
    continue;
  }
  const add = (node, text) => {
    const { line } = file.getLineAndCharacterOfPosition(node.getStart());
    found.push(`${name}:${line + 1} ${text}`);
  };
  const visit = (node) => {
    if (ts.isPropertyAccessExpression(node) && node.name.text !== 'length' && isOfJQuery(node.name)) {
      add(node.name, `.${node.name.text}`);
    } else if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && /^(\$|jQuery)$/.test(node.expression.text)) {
      add(node, '$()');
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
}

if (found.length) {
  console.error(`jQuery is used outside of src/js/jquery. Work on the elements, or use src/js/host.ts:\n${found.join('\n')}`);
  process.exitCode = 1;
}
