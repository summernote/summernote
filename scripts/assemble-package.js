/**
 * Puts the package that is published back together from the packages of the
 * workspace, see docs/design/monorepo.md. The bundles and the types are built from
 * the result, so nothing in it may refer to a package that is not on npm.
 */
import fs from 'fs';
import { createRequire } from 'module';
import path from 'path';
import { fileURLToPath } from 'url';
import ts from 'typescript';

// resolved, because the sources that the imports lead to are as well
const root = fs.realpathSync(fileURLToPath(new URL('..', import.meta.url)));
const packageDir = path.join(root, 'packages/summernote');
const buildDir = path.join(packageDir, 'build');

// where the sources have always been published
const sources = {
  'packages/summernote/src': 'src',
  'packages/core/src/core': 'src/js/core',
  'packages/core/src/editing': 'src/js/editing',
  'packages/editor/src': 'src/js',
};
const internal = '@summernote/';

function listFiles(dir) {
  return fs.readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter(entry => entry.isFile())
    .map(entry => path.join(entry.parentPath, entry.name));
}

/**
 * Finds the strings that name a module in imports and exports, also in
 * `import()` and in types. Text that only looks like one is left alone.
 */
function findSpecifiers(file, code) {
  const specifiers = [];
  const visit = (node) => {
    let specifier = null;
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
      specifier = node.moduleSpecifier;
    } else if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
      specifier = node.arguments[0];
    } else if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) {
      specifier = node.argument.literal;
    }
    if (specifier && ts.isStringLiteralLike(specifier)) specifiers.push(specifier);
    ts.forEachChild(node, visit);
  };
  visit(ts.createSourceFile(file, code, ts.ScriptTarget.Latest, true));
  return specifiers;
}

/**
 * Replaces the names of internal packages with the relative path to the same file.
 */
function rewriteImports(source, target, targets) {
  let code = fs.readFileSync(source, 'utf-8');
  // Node.js finds the file, so `exports` of the packages stays the only map
  const { resolve } = createRequire(source);

  // from the end, so that the positions of the others stay valid
  for (const specifier of findSpecifiers(source, code).reverse()) {
    if (!specifier.text.startsWith(internal)) continue;

    const name = path.relative(root, source);
    let resolved;
    try {
      resolved = resolve(specifier.text);
    } catch (error) {
      throw new Error(`${name}: cannot resolve ${specifier.text}: ${error.message}`);
    }
    if (!targets.has(resolved)) {
      throw new Error(`${name}: ${specifier.text} is not part of the published sources`);
    }

    const relative = path.relative(path.dirname(target), targets.get(resolved))
      .split(path.sep).join('/')
      .replace(/\.ts$/, '');
    // keep the quotes
    code = code.slice(0, specifier.getStart() + 1) +
      (relative.startsWith('.') ? relative : `./${relative}`) +
      code.slice(specifier.end - 1);
  }
  return code;
}

function copySources() {
  const targets = new Map();
  const origins = new Map();
  for (const [from, to] of Object.entries(sources)) {
    for (const source of listFiles(path.join(root, from))) {
      const target = path.join(buildDir, to, path.relative(path.join(root, from), source));
      if (origins.has(target)) {
        throw new Error(`${path.relative(root, source)} and ${path.relative(root, origins.get(target))} ` +
          `are both published as ${path.relative(buildDir, target)}`);
      }
      origins.set(target, source);
      targets.set(source, target);
    }
  }

  for (const [source, target] of targets) {
    fs.mkdirSync(path.dirname(target), { recursive: true });
    if (/\.[jt]s$/.test(source)) {
      fs.writeFileSync(target, rewriteImports(source, target, targets));
    } else {
      fs.copyFileSync(source, target);
    }
    // for example in a comment, in SCSS, or in a kind of import not known above
    if (fs.readFileSync(target).includes(internal)) {
      throw new Error(`${path.relative(root, source)}: still contains ${internal} in the published copy`);
    }
  }
}

/**
 * Creates `packages/summernote/build` with everything but `dist`.
 */
export function assemblePackage() {
  fs.rmSync(buildDir, { recursive: true, force: true });
  fs.mkdirSync(buildDir);

  copySources();
  for (const file of ['README.md', 'CHANGES.md', 'LICENSE']) {
    fs.copyFileSync(path.join(root, file), path.join(buildDir, file));
  }
  fs.copyFileSync(path.join(packageDir, '.npmignore'), path.join(buildDir, '.npmignore'));

  // what only the workspace needs, and `private` would prevent publishing
  const pkg = JSON.parse(fs.readFileSync(path.join(packageDir, 'package.json'), 'utf-8'));
  for (const field of ['private', 'scripts', 'devDependencies']) delete pkg[field];
  fs.writeFileSync(path.join(buildDir, 'package.json'), `${JSON.stringify(pkg, null, 2)}\n`);
}
