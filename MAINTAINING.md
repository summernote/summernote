# Maintaining Summernote

## Releasing a New Version

### 1. Update the version

Update the version in [packages/summernote/package.json](./packages/summernote/package.json). The other packages are not published and stay at `0.0.0`.

### 2. Update the changelog

Update the [CHANGES.md](./CHANGES.md) with the new version and the changes.

### 3. Create a PR for version and changelog and get it merged to main

### 4. Create a new release

Push the tag first, so that the release and the attached archive come from the same commit: `git tag v0.9.0 <commit> && git push origin v0.9.0`.

Create a new release in [GitHub](https://github.com/summernote/summernote/releases/new) with the new version.

1. Click on the `Releases` button in GitHub.
2. Click on the `Draft a new release` button.
3. Choose the tag (e.g. `v0.9.0`).
4. Click on the `Generate release notes` button to get the changelog.
5. Run `pnpm install --frozen-lockfile && pnpm build` on a checkout of the tag, and attach the `packages/summernote/build/dist/summernote-<version>-dist.zip` file to the release.
6. Click on the `Publish release` button.

After publishing the release, summernote will be published to [npm](https://www.npmjs.com/package/summernote) by the [npm-publish](./.github/workflows/npm-publish.yml) GitHub action. It runs the lint, the type check, the unit tests, the build and `pnpm check:package` first, and publishes nothing if one of them fails. The workflow has no npm token. npm accepts it as the [trusted publisher](https://docs.npmjs.com/trusted-publishers) of the package, which is set on npmjs.com for the repository `summernote/summernote` and the file name `npm-publish.yml`. A release that is marked as a pre-release is not published to npm. If the workflow does not start for another one, run it by hand on the tag: `gh workflow run npm-publish.yml --ref v<version>`. npm may take several minutes to show the new version. Also, the release will be published to [cdnjs](https://cdnjs.com/libraries/summernote).

### 5. Update summernote.github.io

Update summernote [version](https://github.com/summernote/summernote.github.io/blob/main/_config.yml#L13), [summernote_css](https://github.com/summernote/summernote.github.io/blob/main/_config.yml#L18) and [summernote_js](https://github.com/summernote/summernote.github.io/blob/main/_config.yml#L19) in `_config.yml`.

## The Published Package

The names and the format of the files in `dist` are public API: they are used in CDN URLs, script tags and imports. `pnpm build` assembles the package in `packages/summernote/build` and creates all of them there. Only that directory can be published: every `package.json` in the repository is private.

| Source | Published in `dist` as |
| --- | --- |
| `packages/summernote/src/styles/bs3` | `summernote.{js,css}`, also `main` in package.json |
| `packages/summernote/src/styles/bs4` | `summernote-bs4.{js,css}` |
| `packages/summernote/src/styles/bs5` | `summernote-bs5.{js,css}` |
| `packages/summernote/src/styles/lite` | `summernote-lite.{js,css}` |
| `packages/lang/src` | `lang/*.js` |
| `packages/summernote/src/js/summernote-en-US.ts` | `lang/summernote-en-US.js` |
| `packages/plugin-<name>/src` | `plugin/<name>/` |
| `packages/summernote/font` | `font/` |
| `packages/editor/src/types.ts` | `types/`, and `summernote*.d.ts`, also `types` in package.json |

The package also has the sources in `src`, in one tree: `packages/summernote/src`, with `packages/core/src` and `packages/editor/src` in `src/js`. The build replaces names such as `@summernote/core/dom` with relative paths there.

- Every script and style sheet, except for the plugins, also has a `.min` version. Both come with a source map.
- The four bundles and `lang/summernote-en-US.js` are UMD. They take jQuery from `require('jquery')`, from AMD, or from the global `jQuery`, but never from `$`, which may belong to another library. The other languages need the global `jQuery`.
- `dist/package.json` marks the files as CommonJS, because the package itself is `"type": "module"`.
- The type declarations are made from the source. They need `@types/jquery`, which is an optional peer dependency because only TypeScript users need it.
- [.npmignore](./packages/summernote/.npmignore) lists what is published. Anything new at the root of the package stays out unless it is added there.

`pnpm check:package` packs the built package and verifies all of the above. It also accepts the path of a tarball.

## Continuous Integration

The [build](./.github/workflows/build.yml) workflow runs the lint, the type check, the unit tests, the build and `pnpm check:package` on each supported version of Node.js, and the Playwright tests against `packages/summernote/build/dist` in Chromium, Firefox and WebKit. All of them use jQuery 3. The `jquery4` job runs the unit tests and the Playwright tests in Chromium again with jQuery 4, for the Bootstrap 5 and Lite styles only: Bootstrap 3 and 4 refuse jQuery 4. The variable `JQUERY=4` does the same for any test command. In the branch protection of `main`, require only the `ci` check: it fails unless every other job succeeds, and its name does not depend on the Node.js versions.
