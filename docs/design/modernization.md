# Modernization

Status: Done, except for what stays on purpose. Editing works without
`execCommand`. The core, the modules, `Context` and the UI that the styles share
work without jQuery. The adapter gives sites what they get from jQuery today.

The sources have moved since: `src/js/core` and `src/js/editing` are in
`packages/core/src`, `src/styles` is in `packages/summernote/src`, and the other files of
`src/js` named here are in `packages/editor/src`, except for `settings.ts`. See
[Monorepo](monorepo.md).

## Problem

Summernote is built on two things that are going away.

- **jQuery.** Every layer used it, including `src/js/core`, so the editor cannot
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
   so each layer can be finished before the next. Done, and `pnpm lint` keeps it
   so. See "The host" for how the modules and the UI get jQuery objects.
2. **jQuery adapter.** `$().summernote()` stays as a thin layer over the core. It
   keeps passing jQuery objects where callbacks, events and plugins get them
   today. See "The adapter".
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

### The adapter

`src/js/jquery` holds what the public API needs jQuery for. It imports only the
core and `src/js/host.ts`. The core and `src/js/editing` never import it or name a type of jQuery, and
get what they need from outside.

| File | What it is for |
| --- | --- |
| `dom.ts` | `$.summernote.dom`: the core helpers, and `value`, `html`, `attachEvents`, `detachEvents` and `posFromPlaceholder`, which take jQuery objects |
| `async.ts` | `insertImage()` returns a promise of jQuery, with `.fail()` and `.done()` |
| `accessibleName.ts` | Names the editing area after `$note` |
| `disarm.ts` | Gives `core/disarm.ts` the parser of `.html()`. The check has to read markup like what renders it, so this stays while anything here or on a site uses `.html()` |
| `events.ts` | Triggers an event for listeners of jQuery and of the browser, see "Events" |
| `host.ts` | What `Context`, the modules and the UI get, see "The host" |
| `release.ts` | Drops handlers and data of nodes that are removed for good, as `.remove()` does and the browser does not |

What to know when more code moves:

- `$.summernote.dom` is the object of the core, not a copy. Sites change it, for
  example `$.summernote.dom.emptyPara = '<div><br></div>'`, and commands have to
  notice. The five functions that `dom.ts` adds are only for sites: the editor
  calls `core/serialize.ts` and `core/geometry.ts` itself.
- `dom.isEditable`, `dom.isControlSizing` and `range.scrollIntoView` take jQuery
  objects too. They unwrap them without needing jQuery.
- `.html('<tr>')` keeps the row, but `innerHTML` of a `<div>` drops it. Use
  `parseMarkup()`, which parses into a `<template>` that belongs to the page. In
  the document of a template or of `createHTMLDocument()` there are no scripts,
  so the text in a `<noscript>` becomes elements, and there is no quirks mode.
- `.html()` runs the scripts of an element that is in the page. `innerHTML` and
  `parseMarkup()` do not, which is safer. Undo did it in rare cases up to
  v0.10.1. The contents that
  sites give still go through `.html()`, see "The host".
- `.css()` adds `px` to numbers and works on detached nodes. `core/css.ts` does
  both.

The adapter stays as long as `$(el).summernote()` does: there is no plan to
remove either. A build without jQuery would be another entry next to it, and
only then can what is in the adapter be left out of a bundle.

### Events

`Context.triggerEvent('change')` calls `callbacks.onChange` and then
`$note.trigger('summernote.change')`. To jQuery that is the event `summernote`
with the namespace `change`, not an event with a dot in its name. So

- it never reaches `note.addEventListener('summernote.change', ...)`, and
- a native event named `summernote.change` never reaches
  `$note.on('summernote.change', ...)`, which listens to `summernote` and looks
  for a namespace that a native event does not have.

Code without jQuery could not listen. `src/js/jquery/events.ts` connects them now.
`triggerEvent()` calls the callback, then `$note.trigger()` as before, and then
dispatches a `CustomEvent` with the same name on the note. Neither kind of
listener hears the other event, for the reasons above, so there is nothing to
filter. The rules, which `test/contract/events.spec.js` checks:

- One `triggerEvent()` reaches the listeners of both kinds, each exactly once,
  also if the event bubbles, if two editors are on a page, or if one is destroyed
  and created again.
- Handlers of jQuery get what they got before: the event and then the arguments,
  in the same order, with jQuery objects where they were. Namespaces such as
  `.on('summernote.change.myplugin')` and `.off('.myplugin')` keep working, and
  so do `events` of modules and plugins.
- Native listeners get the arguments in `event.detail`, an array.
- The native event bubbles as the one of jQuery does, and can be cancelled.
  `triggerEvent()` returns `false` if a listener of either kind prevented the
  default, like `dispatchEvent()`. It returned nothing before. A native listener
  sees in `defaultPrevented` what jQuery did. The handlers of jQuery have run by
  then, so only an event that one kept shows what a native listener did.
- `stopPropagation()` stops only listeners of the same kind.
- The callback in `options.callbacks` is called once, before both, and without an
  event.
- An event that a site triggers itself is not carried over.
- `destroy()` leaves native listeners alone, as there is no way to list them. In
  the Lite style it removes all handlers of `summernote.*` that were bound to the
  note with jQuery, as before. The Bootstrap styles leave those as well.

The `events` of modules are still bound with jQuery, on purpose: sites call
`$note.trigger('summernote.change')`, and a textarea takes the contents then.

### The host

Sites see more of the modules than their methods. These have to stay as they are:

| What | Why |
| --- | --- |
| Listeners on the note, the editable, the code view, the window, buttons and dialogs | Sites call `.trigger('input')` on the editable or `$(window).trigger('resize')`. `addEventListener()` does not hear that |
| `.trigger('focus')` | It calls the handlers of jQuery even if the element has the focus already, so `summernote.focus` is triggered. `focus()` does nothing then |
| Fields such as `$popover`, `$dialog` and `$dropzone`, arguments of callbacks, and all of `$.summernote.ui` | They are jQuery objects, also empty ones |
| `.data()` | Sites read `$('.note-codable').data('cmEditor')`. `"5"` becomes `5` for a button |
| `.html()` and `.append()` of what a site gave | They take markup, nodes, arrays and jQuery objects, and run scripts |
| Promises of dialogs and `insertImage()` | `.fail()` and `.done()` |
| Selectors that sites give | They may have what only jQuery knows, such as `:visible` |
| `$.summernote` and copies of the options | Sites change the first, and `$.extend()` decides what a copy shares |
| Showing and hiding the note, the toolbar, an image and the dialogs of Lite | `.show()` brings back what `.hide()` of a site has saved |
| Checking the source in the code view | The check has to read markup like `.html()` |

`src/js/host.ts` names just that, and `src/js/jquery/host.ts` implements it with
jQuery. `settings.ts` connects the two. `Context`, the modules and the components
of the UI do not know the library: they wrap an element when a site gets it, and take
the elements out of what a site gives. Rules for code there:

- Work on elements. Use the host only for what is in the table.
- Do not call methods of jQuery objects. `pnpm lint` runs
  `scripts/check-jquery.js`, which finds the calls by their types, and in untyped objects only the
  usual names.
- A set can be empty or have several elements, for example if `container` matches
  several. `src/js/elements.ts` has what the popovers and dialogs need for that.
- `core/geometry.ts` and `core/css.ts` measure, resize, show and hide like jQuery.
  Their specs compare them with it.

The entry files of the styles and `src/styles/shared/bootstrap.ts` still use jQuery:
to register the style, and for the plugins of Bootstrap 3 and 4, which are plugins
of jQuery.

### Without jQuery

A build without jQuery is not planned. It would need a second host and an entry file
that does not add `$.fn.summernote`. The types would have to change as well, as they
say `JQuery` for what the host wraps.

### Order

1. Fix the packaging (file names and module format) and support jQuery 4 next
   to jQuery 3. This helps existing users now.
2. Keep untrusted HTML from running scripts. Done: dropped HTML keeps only what
   `core/sanitize.ts` allows, and `core/disarm.ts` removes what runs scripts from
   the source in the code view.
3. Edit without the help of the browser, with browser tests for real typing,
   paste and shortcuts in place first. Done, see "Editing in place".
4. Take jQuery out of the core and of `src/js/editing`. Done, together with
   [one definition of blocks](block-rules.md).
5. Bridge the events. Done.
6. Take jQuery out of the UI of the styles, the modules and `Context`. Done at
   once, as they pass jQuery objects to each other. See "The host".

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
| Rewrite on ProseMirror or Lexical | They parse HTML into a schema and write it back normalized. In a trial, a stock ProseMirror schema changed or lost 74 of 81 fragments of HTML; one that tolerates unknown HTML lost 2. Plugins that change the DOM would break, and a build had 117 KB instead of 44 KB (gzip). Editing in place has since brought ours to 62-65 KB. Most of the open editing issues could be fixed in place |
| ProseMirror as a separate build | Two engines to maintain. Worth another look if collaborative editing becomes a goal |
| New package written from scratch | Two code bases to maintain, and current users get nothing until it is complete |
| Convert to TypeScript file by file | Types are only reliable once the files below them have some, and two languages side by side need rules for both. Few pull requests were open when everything was converted |
| Remove jQuery in one major release | Breaks every plugin and integration at once |
| Keep `execCommand` | It works today, but browser differences stay and no fix will come from the browsers |
