# Summernote

A jQuery WYSIWYG editor published to npm and CDNs. Many sites load it by file
name and call it by string, so compatibility matters more than tidiness.

## Verify

Run `pnpm install` and `npx playwright install`, which downloads the browsers for the unit and e2e tests, then `./scripts/setup.sh` once for the git hooks. They run code of the checked-out branch, so turn them off with `git config --unset core.hooksPath` before you check out a branch you do not trust.

| Command | When |
| --- | --- |
| `pnpm test test/base/core/dom.spec.js` | while editing: one spec, in headless Chromium |
| `pnpm verify` | before every push: lint, type check and all unit tests, about 25s |
| `pnpm verify:full` | after touching typing, paste, shortcuts, toolbar, dialogs, styles, or the build: adds build, package check and e2e |
| `pnpm test:jquery4`, `pnpm test:e2e:jquery4` | after changing how jQuery is used: the same tests with jQuery 4, without Bootstrap 3 and 4, which refuse it |
| `pnpm dev` | to look at it: open `/examples/summernote-bs5.html` on the printed port |

`pnpm test:e2e` tests `dist/`, not `src/`, so run `pnpm build` first.

## Architecture

- `src/js/core` (DOM, range, key and env helpers) <- `src/js/editing` (history,
  styles, lists, tables, typing) <- `src/js/module` (editor, toolbar, dialogs,
  popovers). Imports only go to the left, and `src/js` never imports
  `src/styles`. ESLint enforces both for static imports.
- `core` and `editing` work without jQuery, which ESLint enforces as well.
  `src/js/jquery` holds what the public API needs jQuery for. It imports only
  `core` and `host.ts`.
- `Context`, the modules, `renderer.ts` and the shared UI work on elements. What
  sites can notice, such as jQuery objects, listeners that hear `.trigger()` and
  `.data()`, they get from `getHost()` in `src/js/host.ts`. Do not call methods of
  jQuery objects there: `pnpm lint` fails. The entry files of the
  styles and `src/styles/shared/bootstrap.ts` may.
- `Context` is one editor instance. It holds the `modules`, `memos` (lazy
  buttons and help text) and `layoutInfo` (the DOM parts).
  `context.invoke('module.method', ...)` calls a module; a name without a dot
  means a `Context` method, else an `editor` method. An unknown name returns
  `undefined` silently.
- `src/js/renderer.ts` turns markup into UI components. Each of the four styles
  (`src/styles/{bs3,bs4,bs5,lite}`) is a build entry that sets
  `$.summernote.ui_template`. They share the components in
  `src/styles/shared/createUI.ts`, and each has a small adapter for its class
  names, markup and widgets. Make a UI change there, and check it in all four.
- Import order matters: `summernote-en-US.ts` creates `$.summernote`,
  `summernote.ts` adds `$.fn.summernote`, then `settings.ts` fills in options
  and modules. A style imports `settings` before it extends `$.summernote`.

- `src` is TypeScript. `src/js/types.ts` holds the public types and is published
  as `dist/types`, so changing it can break the builds of users. Tests,
  languages and plugins are JavaScript.

## Do Not Break

- `$(el).summernote(options)` and `$(el).summernote('module.method', ...)`.
  The string form reaches every method of every module, so renaming or removing
  a module method is a breaking change even if nothing in `src` calls it.
- `$.summernote.*`: `options`, `lang`, `plugins`, `ui`, `dom`, `range`, `lists`,
  `version`, `interface`. `test/contract/surface` lists every name that a site
  can reach, and the tests fail when one is gone or new. To accept a change, run
  `pnpm test test/contract -u` and commit the lists.
- Callbacks and events. `triggerEvent('image.upload')` calls
  `callbacks.onImageUpload` and triggers `summernote.image.upload` with jQuery,
  then as a native `CustomEvent` with the arguments in `detail`.
- Plugins: `$.summernote.plugins[name]` is a constructor taking `context`, with
  optional `events`, `shouldInitialize`, `initialize` and `destroy`. Buttons are
  registered with `context.memo('button.name', fn)`. Example:
  `public/plugin/hello`.
- Files in `dist/`: `summernote.js` (Bootstrap 3), `summernote-bs4.js`,
  `summernote-bs5.js`, `summernote-lite.js`, each with `.min.js` and `.css`, in
  UMD format.
- jQuery 3 support, and jQuery 4 with the Bootstrap 5 and Lite styles. New code
  also avoids what jQuery 4 removed: `$.now`, `$.trim`, `$.isFunction` and
  similar.

The HTML structure the editing code assumes is described in
[Document Structure](.github/CONTRIBUTING.md#document-structure).

## Generated Files

`pnpm build` rewrites these. Edit the source instead.

- `src/styles/summernote/font.scss` and `public/font/*`: from
  `src/font/template.scss` and `src/font/icons/*.svg`
- `dist/`: not committed

## Traps

- Unit tests call methods and dispatch synthetic events. They do not prove that
  real typing, paste or shortcuts work; `test/e2e` does.
- There is no IME handling: nothing listens to composition events. `test/e2e`
  simulates Hangul composition in Chromium only, so also try a real Korean or
  Japanese IME by hand when you change key or input handling.
- Undo is our own stack of differences between HTML snapshots, not the
  browser's. A command that changes the document goes through `wrapCommand`, or
  calls `beforeCommand` and `afterCommand`, or it gets no undo step of its own.
- `$.summernote.ui` is global and replaced each time an editor is created.
- Reproduce a bug with a failing test before fixing it.

## Commits

Subject of 70 characters or less saying what changed, a blank line, then a body
wrapped at 80 saying why. No type prefix. One intention per commit.

Larger changes start with a design document: [docs/design](docs/design/README.md).
Review your branch with `/self-review` before opening a PR.
