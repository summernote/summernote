Common styles
=============

This directory contains files commonly used in multiple styles.

 - `common.scss`: basic scss for Summernote 
 - `elements.scss`: toolkit for styling
 - `font.scss`: Summernote font which contains svg icons
   - Automatically built from `pnpm prebuild` command.

Colors
------

The colors of the editor are custom properties, which a page can set on any
element around the editor. Without them the colors of each style apply. In the
styles for Bootstrap, buttons, menus and dialogs have the colors of Bootstrap.
The toolbar of Bootstrap 3 has those of its panel, unless it is outside of the
editor (`toolbarContainer`).

| Property | Used for |
| --- | --- |
| `--note-color`, `--note-muted-color` | texts |
| `--note-bg` | buttons, menus, dialogs, popovers |
| `--note-bar-bg` | the toolbar and the status bar |
| `--note-border-color` | all borders |
| `--note-hover-bg` | what the mouse is over |
| `--note-active-color`, `--note-active-bg` | the current hint |
| `--note-focus-color` | the focus, and the selected cells of a table |
| `--note-check-color` | the mark of the current item of a menu |
| `--note-primary-bg` | the main button of a dialog (lite) |
| `--note-primary-color`, `--note-success-color`, `--note-info-color`, `--note-warning-color`, `--note-danger-color` | links and messages |
| `--note-code-color`, `--note-code-bg` | the code view |
| `--note-dropzone-color`, `--note-dropzone-active-color` | where files are dropped |
| `--note-handle-color` | the frame of a selected image |
| `--note-tooltip-color`, `--note-tooltip-bg` | tooltips (lite) |

`dark.scss` sets them where `data-bs-theme="dark"` is, for Bootstrap 5 and lite.
Your own properties on the same element or inside it win. The setting of the
system is not followed, as the page may be light.
