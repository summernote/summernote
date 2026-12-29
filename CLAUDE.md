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

`pnpm test:e2e` tests `packages/summernote/build/dist`, not the sources, so run
`pnpm build` first.

## Architecture

A pnpm workspace. npm gets one package, `summernote`, and the others are private
parts of it. They import the TypeScript source of each other, so nothing has to
be built before the tests, the type check or the dev server.

| Package | What is in `src` | Imports |
| --- | --- | --- |
| `packages/core` (`@summernote/core`) | `core`: DOM, range, key and env helpers. `editing`: history, styles, lists, tables, typing | nothing |
| `packages/editor` (`@summernote/editor`) | `Context`, `module` (editor, toolbar, dialogs, popovers), `renderer.ts`, `host.ts`, `types.ts`, `jquery` | `core` |
| `packages/summernote` (`summernote`) | `js`: the entry files and `settings.ts`. `styles`: the four styles. `font`: icons | `core`, `editor` |
| `packages/lang`, `packages/plugin-*` | languages and plugins, plain scripts that use the global `jQuery` | nothing |
| `packages/collab` (`@summernote/collab`) | an experiment that is not published: a collaborative editor with a fixed document model on Yorkie, see [the design](docs/design/collaborative-editor.md) | nothing |

- Imports go one way: `core` <- `editing` <- `packages/editor` <-
  `packages/summernote`, whose `src/js` never imports `src/styles`. Import another
  package by its name, as in `@summernote/core/dom`,
  `@summernote/core/editing/Style` or `@summernote/editor/host`, and use relative
  paths inside a package. ESLint enforces the direction for static imports.
- `packages/core` works without jQuery, which ESLint enforces as well.
  `packages/editor/src/jquery` holds what the public API needs jQuery for. It
  imports only `@summernote/core`, `host.ts` and `types.ts`.
- `Context`, the modules, `renderer.ts` and the shared UI work on elements. What
  sites can notice, such as jQuery objects, listeners that hear `.trigger()` and
  `.data()`, they get from `getHost()` in `packages/editor/src/host.ts`. Do not
  call methods of jQuery objects there: `pnpm lint` fails. The entry files of the
  styles and `styles/shared/bootstrap.ts` may.
- `Context` is one editor instance. It holds the `modules`, `memos` (lazy
  buttons and help text) and `layoutInfo` (the DOM parts).
  `context.invoke('module.method', ...)` calls a module; a name without a dot
  means a `Context` method, else an `editor` method. An unknown name returns
  `undefined` silently.
- `renderer.ts` turns markup into UI components. Each of the four styles
  (`packages/summernote/src/styles/{bs3,bs4,bs5,lite}`) is a build entry that sets
  `$.summernote.ui_template`. They share the components in
  `styles/shared/createUI.ts`, and each has a small adapter for its class
  names, markup and widgets. Make a UI change there, and check it in all four.
- Import order matters: `summernote-en-US.ts` creates `$.summernote`,
  `summernote.ts` adds `$.fn.summernote`, then `settings.ts` fills in options
  and modules. A style imports `settings` before it extends `$.summernote`.
- `packages/editor/src/types.ts` holds the public types and is published in
  `dist/types`, so changing it can break the builds of users. Tests, languages and
  plugins are JavaScript.
- `pnpm build` assembles the published package in `packages/summernote/build`. It
  copies the sources to `build/src`, replaces the names of the packages with
  relative paths, and builds `build/dist` from that copy. See
  [Monorepo](docs/design/monorepo.md).

## Do Not Break

- `$(el).summernote(options)` and `$(el).summernote('module.method', ...)`.
  The string form reaches every method of every module, so renaming or removing
  a module method is a breaking change even if nothing in `packages` calls it.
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
  `packages/plugin-hello`.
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

- `packages/summernote/src/styles/summernote/font.scss` and
  `packages/summernote/font/*`: from `template.scss` and `icons/*.svg` in
  `packages/summernote/src/font`
- `packages/summernote/build`: the assembled package, not committed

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
