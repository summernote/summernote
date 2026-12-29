# Design Documents

Write one before starting a large feature or a change to the public API, so the
direction can be agreed on before the code is written. Small features and bug
fixes do not need one.

Copy [TEMPLATE.md](TEMPLATE.md), add the document to the list below, and send it
as a normal pull request.

## Contents

- [Modernization](modernization.md) (In progress): replace jQuery and `execCommand`
  step by step without breaking `$().summernote()`
- [Block rules](block-rules.md) (Done): which elements are paragraphs, which hold
  paragraphs, and which are inline
- [Collaborative editor](collaborative-editor.md) (Proposed): an editor with a
  document model that the service defines, for several people at once, on Yorkie
- [Monorepo](monorepo.md) (Done): split the source into packages and publish
  the same `summernote` package
