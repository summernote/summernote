# Monorepo

Status: Proposed

## Problem

The editor, its languages and its plugins live in one package with one source
tree. That has two costs, see
[#4695](https://github.com/summernote/summernote/issues/4695):

- There is no place for a plugin that is maintained together with the editor.
  Most plugins have their own repositories, so a change of an interface reaches
  them late or never. The three in `public/plugin` are static files next to
  fonts and languages.
- The layers in `src/js` (core, editing, modules, styles) are separate in design
  but not in structure. Only path patterns in `.eslintrc` keep them apart.

At the same time, the published package is public API. Sites load its files by
name from npm and CDNs, so nothing about it may change.

### Goals

- Several packages under `packages/`, managed as one pnpm workspace.
- A plugin can be added, changed and tested in the same pull request as the
  editor.
- npm gets one package, `summernote`, and its users notice nothing.
- Every step can be merged and released on its own.

### Non-Goals

- Publishing `@summernote/*` packages. The names of the internal packages are not
  a promise, and `private: true` keeps them off npm.
- Moving plugins from other repositories here. Each one needs a decision about
  its license and its maintainer.
- A build without jQuery, or any change of behavior.
- Another build tool, such as Turborepo or Nx, or a versioning tool such as
  Changesets. One package is released, and the build takes one command.

This has failed if a site has to change a URL, an import or an option to upgrade,
even if every test passes.

## Design

The code is split by package, and the build puts it back together in the layout
that has always been published. Everything that users get is made from that
assembled tree.

### Packages

```text
summernote/                    private root: tooling, tests, examples, docs
├─ packages/
│  ├─ core/                    @summernote/core
│  │  └─ src/{core,editing}/
│  ├─ editor/                  @summernote/editor
│  │  └─ src/                  Context, host, elements, renderer, types,
│  │                           module/, jquery/
│  ├─ lang/                    @summernote/lang
│  │  └─ src/*.js
│  ├─ plugin-databasic/        @summernote/plugin-databasic
│  ├─ plugin-hello/            @summernote/plugin-hello
│  ├─ plugin-specialchars/     @summernote/plugin-specialchars
│  │  └─ src/
│  └─ summernote/              summernote, the package that is published
│     ├─ src/js/               settings, summernote, summernote-en-US
│     ├─ src/styles/           bs3, bs4, bs5, lite, shared, summernote
│     ├─ src/font/             icons, the template, and old fonts
│     │                        that are published in src
│     ├─ font/                 the generated fonts
│     └─ build/                assembled, not committed
├─ scripts/  test/  examples/  docs/
└─ package.json  pnpm-workspace.yaml
```

| Package | Depends on | Notes |
| --- | --- | --- |
| `core` | nothing | No jQuery, as today |
| `editor` | `core` | Includes `src/js/jquery`, because the public types refer to it |
| `summernote` | `core`, `editor`, `lang`, the plugins | Puts the parts together: registers `$.fn.summernote`, the options and the styles |
| `lang`, `plugin-*` | nothing | Plain scripts that use the global `jQuery` |

- Directories below `src` keep their names, so relative imports inside a package
  stay as they are and Git sees renames.
- `src/styles/shared` stays with the styles. Only they use it.
- `settings.ts` belongs to `summernote`, not to `editor`. It reads the version from
  `package.json`, and the version is that of the published package.
- `summernote-en-US.ts` also stays in `summernote`, as it is part of every bundle.
- Every package except `summernote` has the version `0.0.0`. The version of a release
  is only in `packages/summernote/package.json`.
- Every `package.json` in the workspace is `private`, also the one of
  `packages/summernote`: only the assembled package can be published.

### Imports between packages

Packages point to their TypeScript source. Nothing has to be built before the
tests, the type check or the dev server.

```json
{
  "name": "@summernote/core",
  "private": true,
  "type": "module",
  "exports": {
    "./editing/*": "./src/editing/*.ts",
    "./*": "./src/core/*.ts"
  }
}
```

`@/js/core/dom` becomes `@summernote/core/dom`, `@/js/Context` becomes
`@summernote/editor/Context`, and the alias `@` goes away. Dependencies are
declared as `workspace:*`. Tools and test libraries stay in the root.

`core` and `editing` import `Context` and `Settings` today, in four files and only as
types. They get small interfaces of their own in `packages/core/src/core/types.ts`, with
just what they read: `layoutInfo.editable`, `historyLimit`, `blockquoteBreakingLevel`,
`tableClassName` and the options of the code view filter. `Context` and
`Settings` fit them by structure.

The ESLint rules about layers stay, with new paths. The package boundary does not
replace them: `core` and `editing` share a package, and a relative path can
still leave one.

### Assembling the package

`pnpm build` creates `packages/summernote/build`, which has the root of today's npm
package:

1. Copy the sources to where they have always been published:

   | From | To |
   | --- | --- |
   | `packages/summernote/src` | `src` |
   | `packages/core/src/{core,editing}` | `src/js/{core,editing}` |
   | `packages/editor/src` | `src/js` |

2. Replace each `@summernote/...` specifier in the copies with the relative path to
   the same file. The build fails if one is left, or if two packages write the
   same file.
3. Copy `README.md`, `CHANGES.md` and `LICENSE` from the root, and write
   `package.json` from the one of `packages/summernote`, without `private`, `scripts`
   and `devDependencies`.
4. Build the bundles and the types from `build/src` into `build/dist`, as
   `scripts/build-all.js` does today. Fonts, languages and plugins are copied to
   `dist/font`, `dist/lang` and `dist/plugin/<name>`.

Building from the assembled tree solves three problems at once:

- Source maps of the bundles name `../src/js/...`, which is in the package.
- The declarations in `dist/types` refer to each other with relative paths, and never
  to a package that is not on npm.
- The published `src` is what the bundles were made from.

The dev server and the unit tests use the packages directly.

### What stays the same

| Interface | How |
| --- | --- |
| File names in `dist/`, UMD, `main`, `types` | The same build, from the same layout |
| CDN URLs | cdnjs takes `dist` from the npm package. jsDelivr and unpkg serve the npm package |
| `src/` in the npm package | Assembled. Styles import relative paths there instead of `@/js/...`, which did not resolve for anyone |
| Releases on npm | `npm-publish.yml` keeps its name, which npm trusts. It packs `packages/summernote/build` |
| Archive on GitHub | The same name and contents, now in `packages/summernote/build/dist` |
| Commands | `pnpm dev`, `build`, `test`, `verify` and `verify:full` run in the root |

Two things do change, and neither is part of the package:

- Paths in the repository. `public/lang` and `public/plugin` move, so links to `main`
  break. summernote.github.io has at least one, to the list of languages. Links to
  tags keep working.
- `scripts` and `devDependencies` are no longer in the published `package.json`. npm does
  not use them when it installs a package.

### Tests

Tests stay in `test/` at the root. Of the unit specs of the core, editing and
modules, 26 load a style to get a working editor. In `packages/core` or
`packages/editor` they would depend on a package that depends on them. A new plugin
may have its specs in its own directory, and `vitest.config.js` collects both.

`check-package.js` gets one more rule: no file of the tarball contains
`@summernote/`.

### Steps

Each step is one pull request that leaves `main` ready for a release.

1. **Compare packages.** Add `scripts/compare-package.js`, which compares two tarballs:
   the list of files, then their contents without the date in the banners. Build
   `main` twice to see that the build gives the same result each time.
2. **Move everything.** The root becomes private, and all sources go to
   `packages/summernote`. Add the assembly, and adapt the scripts, hooks, ESLint, CI,
   examples and documents.
3. **Languages and plugins.** Move them out of `public`. The dev server and the unit
   tests serve plugins and fonts from the new places, at the same URLs.
4. **Core.** Add the interfaces that `core` needs, then move it.
5. **Editor.** Move the rest, and remove the alias `@`.

Steps 2 to 5 compare their package with the one of the commit before. The scripts and
styles in `dist` have to be identical. Only these may differ:

| Step | May differ |
| --- | --- |
| 2 | `package.json`, import paths in `src/styles`, and the source maps of the bundles, which contain these sources |
| 3 | The source maps of the languages, which name `public/lang` today and `packages/lang/src` then. Neither is in the package, but the maps contain the source |
| 4 | Types in `src/js/{core,editing}`, their source maps, and `dist/types` |

Open pull requests should be merged or closed before step 2. Git follows the
renames, but not for files that a pull request adds.

### Adding a plugin

Add `packages/plugin-<name>` with a `package.json` and `src/summernote-ext-<name>.js`, and
list it in the `devDependencies` of `packages/summernote`. The build publishes the plugins
in that list as `dist/plugin/<name>`. A new file there is public API from then on,
so it needs the same care as a new option.

### Risks

| Risk | Mitigation |
| --- | --- |
| The published package changes unnoticed | Compare the tarballs in every step. `check:package` and the e2e tests run on the assembled package |
| An internal name reaches users | The assembly fails on it, and `check:package` looks for it again |
| Someone publishes the wrong directory | All packages of the workspace are private |
| Tests use the packages, users get the assembled tree | Only import paths differ. The e2e tests load `build/dist` |
| The move makes `git blame` harder to read | Move files without editing them. List the commits in `.git-blame-ignore-revs` where imports change |
| The work stops halfway | Each step is useful alone. After step 3, the goal for plugins is reached |

## Alternatives Considered

| Alternative | Why not |
| --- | --- |
| Split off only the languages and plugins | The smallest change that solves #4695, and the same as stopping after step 3. The layers of the editor would stay in one package |
| Publish `@summernote/core` and others too | Every module path would become public API, with versions to keep in step. This can still be done later for one package, but not undone |
| One package per style | Four packages with a few files each, which are always released together |
| Bundle from the packages and repair the output | Source maps, declarations and the published `src` would each need their own fix |
| Build each package before the next | A build before every test, for output that nobody installs |
