# Modernization

Status: In progress. The editing part of the design is done, the jQuery part is
not started.

## Problem

Summernote is built on two things that are going away.

- **jQuery.** Every layer uses it, including `src/js/core`, so the editor cannot
  be used without it. Some calls no longer exist in jQuery 4.
- **`document.execCommand`.** It is deprecated and its output differs between
  browsers. Bold, italic, alignment, colors, block format and unlink used it.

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
4. **Editing without `execCommand`.** Done for everything that works on a
   selection, in `editing/Format.ts`. What Chromium wrote is the reference, and
   `test/support/format-cases.js` lists every case where the result differs.

### Editing in place

The document stays the DOM. These parts replace what the browser did, each
behind the methods that were there before:

| Part | What it does |
| --- | --- |
| `editing/Format.ts` | Inline formats, colors, alignment, blocks and links on a selection |
| `editing/Bullet.ts` | Lists by item, with nested ones |
| `editing/History.ts` | Undo steps as differences to one copy of the contents. Undo replaces only the nodes that changed |
| `core/cleanPaste.ts` | Writes the HTML of Word, Excel and Google Docs anew |
| `module/CellSelection.ts` | Selects a rectangle of cells. It is drawn over the editable, so that nothing of it gets into the contents |

Every change goes between `beforeCommand()` and `afterCommand()`, which make one
undo step and one `change` event of it. What changes the contents before the
browser does, such as emptying cells for the text typed next, starts the step
with `history.openStep()`.

These still use `execCommand`, each for a reason:

- Inline commands at a caret. The browser holds the format for the text typed
  next, also while an input method composes. Doing it ourselves means changing
  the DOM under the composition.
- `insertText`, which types like the user does.

### Order

1. Fix the packaging (file names and module format) and support jQuery 4 next
   to jQuery 3. This helps existing users now.
2. Keep untrusted HTML from running scripts. Done: dropped HTML keeps only what
   `core/sanitize.ts` allows, and `core/disarm.ts` removes what runs scripts from
   the source in the code view.
3. Edit without the help of the browser, with browser tests for real typing,
   paste and shortcuts in place first. Done, see "Editing in place".
4. Take jQuery out of the core.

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
| Rewrite on ProseMirror or Lexical | They parse HTML into a schema and write it back normalized. In a trial, a stock ProseMirror schema changed or lost 74 of 81 fragments of HTML; one that tolerates unknown HTML lost 2. Plugins that change the DOM would break, and a build has 117 KB instead of 44 KB (gzip). Most of the open editing issues could be fixed in place |
| ProseMirror as a separate build | Two engines to maintain. Worth another look if collaborative editing becomes a goal |
| New package written from scratch | Two code bases to maintain, and current users get nothing until it is complete |
| Convert to TypeScript file by file | Types are only reliable once the files below them have some, and two languages side by side need rules for both. Few pull requests were open when everything was converted |
| Remove jQuery in one major release | Breaks every plugin and integration at once |
| Keep `execCommand` | It works today, but browser differences stay and no fix will come from the browsers |
