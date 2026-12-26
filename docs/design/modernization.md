# Modernization

Status: Proposed. Nothing here is agreed yet; comments are welcome.

## Problem

Summernote is built on two things that are going away.

- **jQuery.** Every layer uses it, including `src/js/core`, so the editor cannot
  be used without it. Some calls no longer exist in jQuery 4.
- **`document.execCommand`.** It is deprecated and its output differs between
  browsers. Bold, italic, alignment, colors, block format and unlink use it.

At the same time, many sites depend on the current API and on their HTML coming
back unchanged. A new major version they cannot move to would not help them.

### Goals

- A core that works without jQuery.
- `$(el).summernote(...)`, callbacks, events and plugins keep working.
- Editing results that do not depend on the browser's `execCommand`.
- Every step can be released on its own.

### Non-Goals

- A rewrite on ProseMirror, Lexical or another schema-based editor.
- A new document model, or collaborative editing.
- Dropping a style build or changing file names in `dist/`.

## Design

Replace the parts in place, behind the current API, and release as we go.

1. **jQuery-free core.** Move `src/js/core`, then `src/js/editing`, then the
   modules to plain DOM APIs. Imports only go one way (core, editing, module),
   so each layer can be finished before the next.
2. **jQuery adapter.** `$().summernote()` stays as a thin layer over the core. It
   keeps passing jQuery objects where callbacks, events and plugins get them
   today.
3. **TypeScript.** Done for all of `src` at once, as types only: without them,
   every file has the same code as before. Tests, languages and plugins stay
   JavaScript, and the published bundles do not change.
4. **`execCommand` replaced one command at a time.** First put all calls behind
   one internal function, then replace them one by one. Each replacement gets
   browser tests that record the old result first.

Step 4 goes slowly because commands carry more than markup:

- Undo is a stack of HTML snapshots taken after each command. A replacement
  must still record one step and leave a selection that can be restored.
- The browser fires `input` after `execCommand`. For bold, italic and the other
  commands generated in `Editor.ts`, only that event leads to
  `summernote.change`, so a replacement has to trigger it itself.
- With a collapsed selection, `bold` applies to the text typed next. The
  replacement has to keep that state.

### Order

1. Fix the packaging (file names and module format) and support jQuery 4 next
   to jQuery 3. This helps existing users now.
2. Keep untrusted HTML from running scripts. Done: dropped HTML keeps only what
   `core/sanitize.ts` allows, and `core/disarm.ts` removes what runs scripts from
   the source in the code view.
3. Start the replacement above, with browser tests for real typing, paste and
   shortcuts in place first.

### Risks

| Risk | Mitigation |
| --- | --- |
| Sites and plugins use internals through `'module.method'` calls | Keep module method names; deprecate before removing |
| Markup changes when a command is replaced | Compare old and new output in browser tests; list differences in the release notes |
| The work stops halfway | Each step is useful alone and leaves one working code path |
| Plugins expect jQuery objects | The adapter keeps passing them |

## Alternatives Considered

| Alternative | Why not |
| --- | --- |
| Rewrite on ProseMirror or Lexical | They parse HTML into a schema and write it back normalized, so users' arbitrary HTML would change or be lost. API and plugins would break too |
| New package written from scratch | Two code bases to maintain, and current users get nothing until it is complete |
| Convert to TypeScript file by file | Types are only reliable once the files below them have some, and two languages side by side need rules for both. Few pull requests were open when everything was converted |
| Remove jQuery in one major release | Breaks every plugin and integration at once |
| Keep `execCommand` | It works today, but browser differences stay and no fix will come from the browsers |
