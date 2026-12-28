/**
 * Checks the package that would be published, not the working directory.
 *
 *   node ./scripts/check-package.js            packs the built package with npm
 *   node ./scripts/check-package.js file.tgz   checks an existing tarball
 *
 * Users load summernote in ways that no other test covers: script tags on CDN
 * paths, CommonJS, AMD, and bundlers. The file names and the UMD wrapper are
 * therefore public API, and this script is what guards them.
 */
import { execFileSync, spawnSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import vm from 'vm';
import { fileURLToPath } from 'url';

const root = fileURLToPath(new URL('..', import.meta.url));
const packagesDir = path.join(root, 'packages');
const buildDir = path.join(packagesDir, 'summernote/build');

// Published basename => value of `$.summernote.interface`. These names are
// written out rather than taken from the build, so that a change in the build
// cannot silently change the expectation.
const bundles = {
  'summernote': 'bs3',
  'summernote-bs4': 'bs4',
  'summernote-bs5': 'bs5',
  'summernote-lite': 'lite',
};
const mainFile = 'dist/summernote.js';
const typesFile = 'dist/summernote.d.ts';
const fonts = ['eot', 'hash', 'ttf', 'woff', 'woff2'].map(ext => `dist/font/summernote.${ext}`);
const rootFiles = ['CHANGES.md', 'LICENSE', 'README.md', 'package.json'];

const problems = [];
const report = (message) => problems.push(message);

function listFiles(dir, base = dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(dir, entry.name);
    return entry.isDirectory() ? listFiles(file, base) : [path.relative(base, file).split(path.sep).join('/')];
  });
}

/**
 * The environment without what git hooks and `pnpm run` add to it. For example,
 * an inherited `npm_config_dry_run` would make `npm pack` write nothing.
 */
function cleanEnv() {
  return Object.fromEntries(
    Object.entries(process.env).filter(([name]) => !/^(git_|npm_|node_options$|node_path$)/i.test(name))
  );
}

function pack(destination) {
  // else the message would say that npm is not there
  if (!fs.existsSync(buildDir)) throw new Error('packages/summernote/build is missing');

  const windows = process.platform === 'win32';
  const output = execFileSync(
    'npm',
    ['pack', '--json', '--ignore-scripts', '--pack-destination', windows ? `"${destination}"` : destination],
    { cwd: buildDir, env: cleanEnv(), encoding: 'utf-8', shell: windows, stdio: ['ignore', 'pipe', 'inherit'] }
  );
  return path.join(destination, JSON.parse(output)[0].filename);
}

/**
 * A minimal jQuery. The bundles only extend it while they are loading, and the
 * real one cannot be created without a DOM.
 *
 * This function is also serialized into the CommonJS fixture, so it must not
 * refer to anything outside of it.
 */
function createJQuery() {
  const isObject = (value) => Object.prototype.toString.call(value) === '[object Object]';
  const extend = (target, ...sources) => {
    const deep = target === true;
    const result = deep ? sources.shift() : target;
    for (const source of sources) {
      for (const key of Object.keys(source || {})) {
        result[key] = deep && isObject(source[key])
          ? extend(true, isObject(result[key]) ? result[key] : {}, source[key])
          : source[key];
      }
    }
    return result;
  };
  const $ = () => $.fn;
  $.fn = { extend: (methods) => extend($.fn, methods), on: () => $.fn };
  $.extend = extend;
  $.inArray = (value, array) => array.indexOf(value);
  return $;
}

/**
 * The browser globals that the bundles read while they are loading.
 */
function createBrowserGlobals() {
  return {
    navigator: { userAgent: 'check-package', appVersion: '', platform: '', maxTouchPoints: 0 },
    document: {
      documentElement: {},
      createElement: () => ({
        style: {},
        // font detection draws text on a canvas
        getContext: () => ({
          clearRect() {},
          fillText() {},
          getImageData: () => ({ data: [0] }),
        }),
      }),
    },
  };
}

function createPage(globals) {
  const context = vm.createContext({ ...createBrowserGlobals(), console, ...globals });
  context.window = context.self = context;
  return context;
}

function describe($, version, style) {
  const summernote = $.summernote;
  if (!summernote || typeof $.fn.summernote !== 'function') {
    return 'did not register $.fn.summernote';
  }
  if (summernote.interface !== style) {
    return `is the "${summernote.interface}" build, expected "${style}"`;
  }
  if (summernote.version !== version) {
    return `reports version ${summernote.version}, expected ${version}`;
  }
  return null;
}

/**
 * Loads a bundle with a script tag: `jQuery` is the only global, as it is after
 * `jQuery.noConflict()`.
 */
function checkScriptTag(file, code, version, style) {
  const jQuery = createJQuery();
  const page = createPage({ jQuery });
  const before = Object.keys(page);
  try {
    vm.runInContext(code, page, { filename: file });
  } catch (error) {
    report(`${file}: failed to load with a script tag and only a global jQuery: ${error.message}`);
    return;
  }
  const problem = describe(jQuery, version, style);
  if (problem) report(`${file}: loaded with a script tag, it ${problem}`);

  const added = Object.keys(page).filter(name => !before.includes(name));
  if (added.length) report(`${file}: adds unexpected globals: ${added.join(', ')}`);
}

function checkAMD(file, code, findProblem) {
  const calls = [];
  const define = (...args) => calls.push(args);
  define.amd = {};
  const jQuery = createJQuery();
  try {
    vm.runInContext(code, createPage({ define }), { filename: file });
    const [dependencies, factory] = calls[0] || [];
    if (calls.length !== 1 || String(dependencies) !== 'jquery' || typeof factory !== 'function') {
      report(`${file}: does not call define(['jquery'], factory) for AMD loaders`);
      return;
    }
    factory(jQuery);
  } catch (error) {
    report(`${file}: failed to load as an AMD module: ${error.message}`);
    return;
  }
  const problem = findProblem(jQuery);
  if (problem) report(`${file}: loaded as an AMD module, it ${problem}`);
}

/**
 * Installs the extracted package next to a stub of jQuery, then requires it
 * with Node.js itself. Unlike a wrapper check, this covers `main` and how the
 * `type` field makes the files parsed.
 */
function createProject(dir, packageDir) {
  const modules = path.join(dir, 'node_modules');
  fs.mkdirSync(path.join(modules, 'jquery'), { recursive: true });
  fs.renameSync(packageDir, path.join(modules, 'summernote'));
  fs.writeFileSync(path.join(modules, 'jquery/index.js'), `module.exports = (${createJQuery})();\n`);
  fs.writeFileSync(path.join(dir, 'require.cjs'), `
    const globals = (${createBrowserGlobals})();
    globals.window = globals.self = globalThis;
    for (const name of Object.keys(globals)) {
      Object.defineProperty(globalThis, name, { value: globals[name], configurable: true });
    }
    const before = Object.getOwnPropertyNames(globalThis);
    const describe = ${describe};
    const [version, style, ...ids] = process.argv.slice(2);
    try {
      for (const id of ids) {
        require(id);
        // the bundles contain English, so look before one of them is loaded
        if (id.includes('/lang/') && !(require('jquery').summernote || { lang: {} }).lang['en-US']) {
          throw new Error('did not add en-US');
        }
      }
    } catch (error) {
      console.log(JSON.stringify({ problem: 'failed to load: ' + error.message.split('\\n')[0] }));
      process.exit();
    }
    const $ = require('jquery');
    const added = Object.getOwnPropertyNames(globalThis).filter(name => !before.includes(name));
    console.log(JSON.stringify({
      resolved: require.resolve(ids[0]),
      problem: describe($, version, style) || (added.length ? 'adds unexpected globals: ' + added.join(', ') : null),
      plugins: Object.keys($.summernote ? $.summernote.plugins : {}),
    }));
  `);

  return (version, style, ...ids) => {
    const result = spawnSync(process.execPath, ['require.cjs', version, style, ...ids], {
      cwd: dir,
      env: cleanEnv(),
      encoding: 'utf-8',
    });
    const label = ids.map(id => `require('${id}')`).join(', ');
    if (result.status !== 0) {
      report(`${label}: failed: ${result.error || result.stderr.slice(-500)}`);
      return null;
    }
    const output = JSON.parse(result.stdout.trim().split('\n').pop());
    if (output.problem) {
      report(`${label}: ${output.problem}`);
      return null;
    }
    return output;
  };
}

function checkFileList(files, packageDir, languages, plugins) {
  const expected = new Set([
    ...rootFiles,
    'dist/package.json',
    ...fonts,
    ...plugins,
    ...Object.keys(bundles).flatMap(name =>
      ['.js', '.min.js', '.css', '.min.css'].flatMap(ext => [`dist/${name}${ext}`, `dist/${name}${ext}.map`])
    ),
    ...Object.keys(bundles).flatMap(name => [`dist/${name}.d.ts`, `dist/${name}.min.d.ts`]),
    'dist/types/types.d.ts',
    ...languages.flatMap(name =>
      ['.js', '.min.js'].flatMap(ext => [`dist/lang/${name}${ext}`, `dist/lang/${name}${ext}.map`])
    ),
  ]);

  for (const file of expected) {
    if (!files.includes(file)) {
      report(`${file}: missing from the package`);
    } else if (fs.statSync(path.join(packageDir, file)).size === 0) {
      report(`${file}: is empty`);
    }
  }
  for (const file of files) {
    // sources are published for debugging, but nothing hidden or generated is
    const isSource = /^src\/(font|js|styles)\/[^.]/.test(file) && !/(^|\/)\.|\.(zip|tgz|log|spec\.js)$/.test(file);
    // what else is there depends on what the public types refer to
    const isType = /^dist\/types\/.+\.d\.ts$/.test(file);
    if (!expected.has(file) && !isSource && !isType) {
      report(`${file}: should not be published (see .npmignore)`);
    }
  }
}

function checkContents(files, read, version) {
  // the packages of the workspace are not on npm
  for (const file of files) {
    if (read(file).includes('@summernote/')) report(`${file}: refers to an internal package (@summernote/)`);
  }

  for (const file of files.filter(name => /^dist\/(lang\/)?[^/]+\.(js|css)$/.test(name))) {
    const code = read(file);

    // like in the previous releases, minified CSS has no banner
    if (!file.endsWith('.min.css')) {
      const banner = /^\/\*![^]*?\bv(\d\S*)[^]*?\*\//.exec(code);
      if (!banner) {
        report(`${file}: does not start with a banner`);
      } else if (banner[1] !== version) {
        report(`${file}: banner says v${banner[1]}, but the package version is ${version}`);
      }
    }

    const map = /\/[/*]# sourceMappingURL=(\S+)/.exec(code.slice(-200));
    if (!map) {
      report(`${file}: has no sourceMappingURL`);
    } else if (!files.includes(path.posix.join(path.posix.dirname(file), map[1]))) {
      report(`${file}: source map ${map[1]} is not in the package`);
    }

    const readable = file.replace('.min.', '.');
    if (readable !== file && files.includes(readable) && code.length >= read(readable).length) {
      report(`${file}: is not smaller than ${readable}`);
    }
  }

  // Pages in other encodings than UTF-8 load these files as well. The languages
  // have always been UTF-8.
  for (const file of files.filter(name => /^dist\/[^/]+\.(js|css)$/.test(name))) {
    const character = /[^\0-\x7f]/.exec(read(file)); // eslint-disable-line no-control-regex
    if (character) report(`${file}: contains the raw character ${JSON.stringify(character[0])}, which needs UTF-8`);
  }

  for (const file of files.filter(name => /^dist\/[^/]+\.css$/.test(name))) {
    const urls = [...read(file).matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/g)]
      .map(match => match[1])
      .filter(url => !url.startsWith('data:'));
    if (!urls.some(url => /\.woff2/.test(url))) {
      report(`${file}: does not refer to the icon font`);
    }
    for (const url of urls) {
      const target = path.posix.join(path.posix.dirname(file), url.replace(/[?#].*$/, ''));
      if (/^(\/|[a-z]+:)/i.test(url) || !files.includes(target)) {
        report(`${file}: url(${url}) does not resolve to a published file`);
      }
    }
  }
}

/**
 * Languages and plugins are loaded with script tags after summernote.
 */
function checkAddons(files, read, languages, plugins) {
  const jQuery = createJQuery();
  const page = createPage({ jQuery });
  vm.runInContext(read(mainFile), page);

  const check = (file, field) => {
    if (!files.includes(file)) return;
    const original = jQuery.summernote[field];
    jQuery.summernote[field] = {};
    try {
      vm.runInContext(read(file), page, { filename: file });
      if (!Object.keys(jQuery.summernote[field]).length) report(`${file}: did not add to $.summernote.${field}`);
    } catch (error) {
      report(`${file}: failed to load with a script tag: ${error.message}`);
    }
    jQuery.summernote[field] = original;
  };

  languages.forEach(name => ['.js', '.min.js'].forEach(ext => check(`dist/lang/${name}${ext}`, 'lang')));
  plugins.filter(name => name.endsWith('.js')).forEach(file => check(file, 'plugins'));
}

/**
 * Compiles a page that uses the installed package. It covers every bundle, as
 * the types are found next to the file that is imported.
 */
function checkTypes(dir) {
  const jqueryTypes = path.join(root, 'node_modules/@types/jquery');
  fs.writeFileSync(path.join(dir, 'page.ts'), `
    import $ from 'jquery';
    import type { Context, Options } from 'summernote';
    ${Object.keys(bundles).flatMap(name => [name, `${name}.min`]).map(name => `import 'summernote/dist/${name}';`).join('\n')}

    const options: Options = {
      height: 300,
      toolbar: [['font', ['bold', 'clear']]],
      popover: { plugin: [['group', ['button']]] },
      callbacks: {
        onChange(contents) { contents.trim(); },
        onApplyCustomStyle($target) { return $target && this.options.styleTags; },
      },
      optionOfPlugin: true,
    };
    $('#editor').summernote(options).addClass('ready');
    $('#editor').summernote('code').trim();
    $('#editor').summernote('editor.insertText', 'text');
    $.summernote.options.height = 300;
    $.summernote.plugins.plugin = function(context: Context) {
      this.initialize = () => context.invoke('editor.bold');
    };
    // @ts-expect-error: the types are in use, so this is wrong
    const wrong: Options = { height: true };
  `);
  fs.writeFileSync(path.join(dir, 'tsconfig.json'), JSON.stringify({
    compilerOptions: {
      strict: true,
      noEmit: true,
      target: 'ES2020',
      module: 'NodeNext',
      esModuleInterop: true,
      types: [],
      paths: { jquery: [jqueryTypes] },
    },
    files: ['page.ts'],
  }));
  const tsc = path.join(root, 'node_modules/typescript/bin/tsc');
  const result = spawnSync(process.execPath, [tsc, '--project', dir], { env: cleanEnv(), encoding: 'utf-8' });
  if (result.status !== 0) report(`${typesFile}: does not compile in a project:\n${result.stdout || result.stderr}`);
}

function checkPackage(tarball, tempDir) {
  execFileSync('tar', ['-xzf', path.basename(tarball), '-C', tempDir], { cwd: path.dirname(tarball) });

  const files = listFiles(path.join(tempDir, 'package'));
  const requireFrom = createProject(tempDir, path.join(tempDir, 'package'));
  const packageDir = path.join(tempDir, 'node_modules/summernote');
  const read = (file) => fs.readFileSync(path.join(packageDir, file), 'utf-8');

  const { main, types, version } = JSON.parse(read('package.json'));
  const languages = fs.readdirSync(path.join(packagesDir, 'lang/src'))
    .filter(name => name.endsWith('.js'))
    .map(name => name.replace(/\.js$/, ''))
    .concat('summernote-en-US'); // part of packages/summernote
  // From the directories, not from the list that the build uses, so that a plugin
  // that is missing there is noticed.
  const plugins = fs.readdirSync(packagesDir)
    .filter(name => name.startsWith('plugin-'))
    .flatMap(name => listFiles(path.join(packagesDir, name, 'src'))
      .map(file => `dist/plugin/${name.replace('plugin-', '')}/${file}`));

  checkFileList(files, packageDir, languages, plugins);
  checkContents(files, read, version);

  if (path.posix.normalize(main || '') !== mainFile) {
    report(`package.json: main is ${main}, expected ${mainFile}`);
  }
  if (path.posix.normalize(types || '') !== typesFile) {
    report(`package.json: types is ${types}, expected ${typesFile}`);
  }
  checkTypes(tempDir);

  const resolved = requireFrom(version, 'bs3', 'summernote');
  if (resolved && resolved.resolved !== fs.realpathSync(path.join(packageDir, mainFile))) {
    report(`require('summernote'): resolves to ${resolved.resolved}, expected ${mainFile}`);
  }

  for (const [name, style] of Object.entries(bundles)) {
    for (const file of [`dist/${name}.js`, `dist/${name}.min.js`]) {
      if (!files.includes(file)) continue; // already reported
      const code = read(file);
      checkScriptTag(file, code, version, style);
      checkAMD(file, code, ($) => describe($, version, style));
      requireFrom(version, style, `summernote/${file}`);
    }
  }

  // Unlike the other languages, English is UMD. It is loaded first, as the
  // bundles contain it as well.
  for (const file of ['dist/lang/summernote-en-US.js', 'dist/lang/summernote-en-US.min.js']) {
    if (!files.includes(file)) continue; // already reported
    checkAMD(file, read(file), ($) => ($.summernote && $.summernote.lang['en-US'] ? null : 'did not add en-US'));
    requireFrom(version, 'bs3', `summernote/${file}`, 'summernote');
  }

  // the rest needs a working summernote
  if (!resolved || problems.length) return files.length;

  checkAddons(files, read, languages, plugins);
  for (const file of plugins.filter(name => name.endsWith('.js'))) {
    const output = requireFrom(version, 'bs3', 'summernote', `summernote/${file}`);
    if (output && output.plugins.length <= resolved.plugins.length) {
      report(`require('summernote/${file}'): did not add to $.summernote.plugins`);
    }
  }
  return files.length;
}

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'summernote-package-'));
let count = 0;
try {
  const tarball = process.argv[2] ? path.resolve(process.argv[2]) : pack(tempDir);
  count = checkPackage(tarball, tempDir);
} catch (error) {
  report(`could not check the package: ${error.message}`);
} finally {
  fs.rmSync(tempDir, { recursive: true, force: true });
}

if (problems.length) {
  console.error(`The package is not ready to be published (problems: ${problems.length}):\n`);
  problems.forEach(problem => console.error(`  - ${problem}`));
  if (problems.some(problem => problem.includes('missing'))) {
    console.error('\nIf the package has not been built yet, run `pnpm build` first.');
  }
  process.exitCode = 1;
} else {
  console.log(`The package is fine: ${count} files, loaded with script tags, AMD, CommonJS and TypeScript.`);
}
