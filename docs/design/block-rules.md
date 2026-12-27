# Block Rules

Status: Done

## Problem

The editor has to know what an element is before it can split, wrap or join
anything. It had four answers to that, and the oldest one was wrong for most of
HTML:

- `dom.isPara` looked at the first letters of the name. `<picture>` and
  `<progress>` start with a "p", so they were paragraphs, and so were `<link>`,
  `<param>` and the `<path>` of an `<svg>`.
- `dom.isInline` was everything it did not know. That was true for `<section>`,
  `<figure>`, `<form>`, `<details>`, `<dl>` and the parts of a table.
- `editing/Format.ts`, `editing/Bullet.ts` and `core/cleanPaste.ts` had lists of
  their own, each a bit different, and `core/range.ts` worked around the first
  two.

Pages with these elements were damaged by ordinary editing. Enter in
`<section>one two</section>` gave two sections in paragraphs, and a paragraph
cannot hold a section: the next parser takes them apart and leaves empty
paragraphs. A list turned the `<picture>` next to the caret into an item. In a
trial with 1332 commands on such contents, 189 gave markup that changed when it
was parsed again. Now 12 do, none of them because of these rules.

### Goals

- One definition for the whole editor.
- Commands keep the elements of a page and put paragraphs into them.
- Contents without these elements are edited as before.

### Non-Goals

- A schema. Nothing is removed or moved because it is in the wrong place.
- Knowing custom elements.

## Design

`core/blocks.ts` lists what is not inline:

| Kind | Elements | What happens there |
| --- | --- | --- |
| Paragraph | `div` `p` `pre` `h1`-`h6` `li` `listing` `plaintext` | Holds a line of text. Enter splits it |
| Section | `section` `article` `aside` `header` `footer` `main` `nav` `search` `address` `center` `dialog` `hgroup` | Holds paragraphs. Text in it gets a `<p>` when it is split. `formatBlock` replaces it if it holds only that text, as browsers did |
| Part | `figure` `figcaption` `form` `fieldset` `legend` `details` `summary` `dt` `dd` `caption` | Like a section, but it has a role that would be lost, so `formatBlock` puts the block into it |
| Structure | `table` `tbody` `thead` `tfoot` `tr` `colgroup` `ul` `ol` `dl` `menu` `dir` | Holds only certain elements, so no text and no paragraph is put there |
| Others | `td` `th` `blockquote`, `hr` `col` | The first three hold paragraphs too. Typing handles quotes on its own |

`dom.isBodyContainer` is true for what holds paragraphs: sections, parts, cells,
quotes and the editable. A block that is inserted or pasted splits the paragraph
up to there, not further.

Details:

- A `<div>` stays a paragraph, although it is often used like a section. The
  editor and many sites use it for lines of text. A section in a `<div>` is
  handled as a section.
- `<picture>` and `<progress>` are inline and `dom.isVoid`, like an image, so no
  caret goes into them.
- `<link>` and `<param>` are inline, like `<meta>` and `<style>` were before.
- Elements of SVG and MathML are never blocks.

### What stays as it is

- **Custom and unknown elements.** `<product-card>` is a paragraph as it starts
  with a "p", `<ul-tree>` is a list, `<video-box>` is void, and `<x-card>` is
  inline. That makes no sense, but the contents of sites were made with it, and
  the editor cannot know better. So `isPara`, `isList`, `isHeading` and `isVoid`
  still go by prefixes. These prefixes match no other element of HTML than the
  four above.
- **Other elements without text**, such as `<meter>`, `<canvas>`, `<object>` or
  `<select>`. They are not void to `dom.isVoid`, and a caret can get into them.
- **`div`, `section` and others in `formatBlock`**, which come from Chromium.

### Existing users

Only contents with the elements above change, and only where a command changes
them anyway. Tables and lists are one of them when the caret is not in a cell or
an item, but between two:

- Browsers can put it before a `<tr>` or `<td>`, or into the blanks of an indented
  source. Commands that need a paragraph, such as Enter, go to the next cell of
  the same row or to the next item, or to the last one if none follows. Up to
  v0.10.1, Enter before the second row went to the last cell of the first one,
  and in the blanks it split the table and put the halves into paragraphs.
- In `<div><table>`, a caret in the blanks no longer splits the table with the
  `<div>`.

`test/support/block-cases.js` has the results with the ones of
v0.10.1. Plugins that ask `$.summernote.dom.isInline()` or `isPara()` about these
elements get the new answer.

### Risks

| Risk | Mitigation |
| --- | --- |
| A site relies on the old result | The old results are recorded, and most of them did not survive being loaded again |
| A paragraph in a `<summary>`, `<legend>` or `<dt>` is not valid HTML everywhere | Every parser keeps it. Splitting the element would leave two captions or a `<details>` without its summary |
| Paragraphs bring margins into a header or a caption | Only once a line in it is split or something is inserted, as in a table cell |
| The lists drift apart again | A command that needs less than all blocks names them by kind |

## Alternatives Considered

| Alternative | Why not |
| --- | --- |
| Ask the browser with `getComputedStyle().display` | Depends on the style sheets of the page, does not work on detached nodes, and is slow in a long document |
| Make sections paragraphs, like `<div>` | Enter would duplicate them with their classes and ids. A second `<main>` or `<figcaption>` is wrong |
| Treat custom elements with blocks in them as sections | It would be right for most, but it changes contents that nobody can check here |
| Let Enter leave a `<summary>` or `<figcaption>` | Better for typing, but a new behaviour. It can be added on top of these rules |
