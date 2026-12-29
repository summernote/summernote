# Collaborative Editor

Status: Proposed. A first version is in `packages/collab`. It is private and not
part of the published package.

## Problem

Two things that services ask for do not fit the editor we have:

- **Editing together.** The document is the DOM, and undo is a stack of its HTML.
  Two people cannot change that at the same time without losing text.
- **A fixed document model.** A service wants to say "a document has paragraphs,
  two levels of headings and links, and nothing else", and rely on it when it
  stores, shows or converts documents. Today any HTML can get in.

[Modernization](modernization.md) keeps both out on purpose: many sites depend on
their HTML coming back unchanged. So this is an engine next to the current one, not
a change of it.

### Goals

- A service defines the blocks, marks and attributes. The editor shows and creates
  nothing else, also after changes of several people were merged.
- People edit one document at the same time, through [Yorkie](https://yorkie.dev).
- The browser keeps doing what it is good at: the caret and the selection, typing,
  input methods, spell checking and screen readers.
- `$(el).summernote()` does not change, and the published package does not grow.

### Non-Goals

- Keeping HTML that the schema does not know. It is converted when it comes in.
- Running the plugins of the current editor.
- Tables and images in the first version, and nested blocks.
- Another transport than Yorkie. The interface `Store` would allow one.

This has failed if two people can end up with different documents, or with one that
the schema forbids, even if every feature works for one person.

## Design

The structure of the view follows [ProseMirror](https://prosemirror.net): the model
is the truth, the DOM is drawn from it, and what the browser changes in the DOM is
read back as a change of the model. The model and the way changes travel do not:
they follow what Yorkie merges reliably.

```text
 keys, commands        typing, input methods
       |                        |
       v                        v
  Transaction <---------- view reads the DOM
       |
       v
    Editor ---- ops ----> Store ---- edits ----> Yorkie Text <---> others
       ^                    |
       |                    v
      view <---- Doc ---- repair
```

| Part | Files in `packages/collab/src` | Knows |
| --- | --- | --- |
| Model | `types.ts`, `schema.ts`, `doc.ts`, `repair.ts` | nothing else |
| Editor | `Editor.ts`, `commands.ts`, `keymap.ts` | the model |
| Stores | `MemoryStore.ts`, `yorkie/` | the model |
| View | `view/`, `html.ts` | the model, the editor and the DOM |

### The model

A document is a flat list of blocks. A block has a type, attributes and a line of
text. The text is a list of inlines, each with its marks.

```text
heading {level: 2}      "Title"
paragraph {}            "Some " + "bold" {bold} + " text"
listItem {kind: bullet, level: 1}   "An item"
```

It is flat for a reason. In a tree of lists and items, people can produce
structures together that none of them made, such as a list without items or an
item outside of a list. In a flat list almost no combination of valid changes is
invalid, so there is little to repair and nothing to guess. An item has its level as
an attribute, and `toHTML()` writes nested lists.

A `Point` is the index of a block and an offset in its text. `Op` in `types.ts` lists
everything that can happen to a document. There are eight operations, and each one
maps to edits of the shared text.

### The schema

```ts
new Schema({
  name: 'article',
  version: 1,
  firstBlock: 'title',
  defaultBlock: 'paragraph',
  blocks: {
    title: { tag: 'h1', marks: [], next: 'paragraph' },
    paragraph: { tag: 'p' },
  },
  marks: {
    bold: { tag: 'strong', match: 'b' },
    link: { tag: 'a', attr: 'href', validate: isLink },
  },
});
```

All ways into the document go through it: commands, pasted HTML, `fromHTML()` and
changes of others. Attributes have a default and can have a check. Values that come
from others are checked as well, so a link with `javascript:` is never drawn.

A document remembers the name and version of its schema. A client with another one
gets an error instead of the document. It would remove what it does not know, and
with that the work of the others. Moving documents to a new version is up to the
service for now.

### Repair

Yorkie merges changes without knowing the schema. Two valid changes can give an
invalid document:

| One | The other | Merged |
| --- | --- | --- |
| Deletes the first paragraph | Deletes the second one | No block |
| Makes text bold | Makes the block a heading, without bold | Bold in a heading |
| Makes a heading a list item | Changes the level of the heading | Attributes that do not fit the type |
| Splits the title | Splits the title | Two titles, or none |

`repairOps()` returns the operations that make a document valid. Two rules make this
safe:

1. **It depends on the document only.** Every client that has the same text shows the
   same document. Who changed what, and when, does not matter.
2. **Reading does not write.** The repaired document is what `getDoc()` returns, and
   the shared text stays as it is. If each client wrote its repair at once, five clients
   would add five paragraphs to an empty document. The repair is written with the
   next change that somebody makes, in the same update.

### The shared text

Yorkie has a type for trees, but the document is one Yorkie `Text`. Each block ends
with a line break, which carries the type and the attributes of the block:

```text
Title⏎            ⏎ {type: heading, level: 2}
Some bold text⏎   ⏎ {type: paragraph}, "bold" {mark:bold: true}
```

A line break inside of a block is stored as another character, U+000B.

| Operation | Edit |
| --- | --- |
| `insertText`, `deleteText` | inserts or deletes characters |
| `setMark` | sets an attribute of the characters |
| `splitBlock` | inserts a line break |
| `mergeBlock` | deletes the line break between the blocks |
| `setBlock` | sets attributes of the line break |
| `insertBlocks`, `deleteBlocks` | inserts or deletes whole lines |

No operation moves text or puts a copy of it elsewhere, so nothing that somebody
else types at that moment is lost.

We started with a `Tree`. With version 0.7.34 of the SDK, two clients could end up with
different documents after one change each, for example if one joins two blocks while
the other makes the second one bold. A flat document does not need a tree.

**Undo** is our own. The one of Yorkie can fail once it has cleaned up deleted text. The
store keeps the inverse of each change, moves it along with the changes of others, and
applies it as a normal edit. It takes back only one's own changes. Each `apply()` is one
step, so for now each typed character is.
Repairs that were written with a change stay when it is undone, as others may have typed
into what they added.

**Selections** are kept as positions of the shared text, which move with the
characters around them. The same positions go to the others as presence, who draw
them.

What people can still notice:

- If two people delete the same text and both undo that, it is there twice.
- Undo tells formats apart by their value only. If one made text bold and plain again,
  and another person makes it bold afterwards, the undo of the first one can take
  that away.
- If one joins two blocks while another deletes the second one, the text goes into the
  block behind them.
- If two people open a new document at the same moment, both create its content. One of
  the two wins, and what was typed into the other one before that is gone. A service
  avoids it by creating the content itself.
- Each change reads the whole text. In a document of 5,000 blocks that takes about
  14 ms for a typed character, and formatting all of them takes more than a second.

The store owns its content. Nothing else may write to it, not even the `undo` of the
Yorkie document.

### The view

Each block is one element, the child of the editable at the same index. The view
keeps the block that it has drawn, and since blocks are immutable, it draws only
those that are another object.

An item of a list is a `<div role="listitem">` with its marker from CSS. With real
`<ul>` elements, one changed attribute would move elements around, and the caret
with them.

The price is that screen readers hear an item and its level, but not where a list
begins and how long it is, since no element with the role `list` holds the items.
That has to be solved before a release.

**Input.** `beforeinput` tells what the browser is about to do.

- What changes the structure, such as Enter, deleting over blocks, formats, paste
  and undo, is prevented and runs a command.
- Typing is left to the browser. The view reads the block afterwards, compares its
  text with the model and dispatches the difference. Spell checking, autocorrection
  and input methods work because nobody interferes.
- Anything else that a browser or an extension does to the DOM is read as text, or
  drawn over.

**Input methods.** While one composes, the block it is in is not drawn, as that would
end the composition. The text goes to the document when the composition ends. Changes
of others arrive meanwhile and are drawn in the other blocks. If they change the same
block, the place of the composed text is moved along, and the block is drawn
afterwards.

**The selection** is the one of the browser. `selectionchange` updates the model, and
after drawing the view puts it back where the model says. It is not touched if it is
there already, since setting it ends a composition and moves the screen of a phone.

### Existing users

Nothing changes for them. The package is private, is not assembled into
`summernote`, and nothing there imports it. `@yorkie-js/sdk` becomes a dependency of
this package only.

Whether it becomes an option of `summernote`, a file of its own in `dist` or a package
on npm is open. That needs its own decision, after it has been used.

### Tests

- The model, commands and repair: unit tests, with random operations.
- Merging: two and three Yorkie documents that exchange their changes in the test,
  without a server. Random changes on all sides must give the same document, and one
  that the schema allows.
- The view: real typing, composition and selection in Chromium, Firefox and WebKit.
- The example works with a real server. CI has none, so that is tried by hand.

### Risks

| Risk | Mitigation |
| --- | --- |
| Clients end up with different documents | Only insert, delete and set attributes are used, and random tests with several clients compare the documents |
| Nested blocks need another encoding | Not in this version. A `Tree` is the natural one, once the cases above are fixed in Yorkie |
| Browsers differ in input, most of all on phones | Read the result instead of predicting it, as ProseMirror does. Phones have to be tried by hand before a release |
| A repair removes something that somebody wanted | Text is never removed, only types, attributes and marks |
| Two engines to maintain | This one has no features of its own yet, and shares none of the code that sites depend on |

## Alternatives Considered

| Alternative | Why not |
| --- | --- |
| ProseMirror with `@yorkie-js/prosemirror` | The quickest way to a working editor. Its binding has to guess the change from two versions of the document, and replaces a whole block when a format changes, which loses what others type there. Repair after merging would have to be written as well |
| Connect the DOM of the current editor to Yorkie | The DOM can hold anything, so no model can be promised |
| Draw text and caret ourselves, on a canvas or without `contenteditable` | Input methods, phones, spell checking and screen readers would all have to be rebuilt |
| A Yorkie `Tree` | See "The shared text". It also needs an element around each piece of text with other marks, and splitting those is what went wrong most often |
| Nested blocks | Needed for tables, and for quotes with several blocks. Every kind of nesting needs rules for what merging can do to it |
| Write repairs at once | Clients would repair the same thing at the same time, and then repair the repairs |
| Let the server refuse invalid changes | Yorkie checks a schema only on the client that makes the change, not when changes are merged |
