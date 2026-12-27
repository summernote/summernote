/**
 * Lists where jQuery is used outside of src/js/jquery: calls of $() and of the
 * methods of jQuery objects, which ESLint can not tell from others.
 */
import path from 'node:path';
import ts from 'typescript';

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
  if (!name.startsWith('src/') || file.isDeclarationFile || process.argv.slice(2).some((skipped) => name.startsWith(skipped))) {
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

console.log(found.join('\n') || 'No jQuery outside of src/js/jquery.');
process.exitCode = found.length ? 1 : 0;
