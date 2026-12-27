# CHANGELOG

# v0.10.2
---------

Editors clean up after themselves, the toolbar works with the keyboard, and Bootstrap 5 and Lite have a dark mode. `disableDragAndDrop` now does what it says. Some behavior changes: please read the notes before you update.

## Please note
- `preventDefault()` in `onPaste` also stops an image file, and `onImageUpload` is not called. If you call it for every paste, for example to paste plain text, images can no longer be pasted. To keep images that are copied on their own, call it only if there is text: `if (e.originalEvent.clipboardData.getData('Text')) e.preventDefault();`. Cells of Excel come with text and a picture, and give the text.
- `disableDragAndDrop: true` refuses files, text and HTML from outside of the editor. It used to turn off only the drop area, and the browser inserted what was dropped without the filter for dropped HTML. A selection can still be moved inside of the editor, and the open code view still accepts drops.
- `onCodeviewToggled` is also called when Esc closes the code view.
- With `prettifyHtml`, leaving the code view removes only the line breaks around blocks. Those in a `<pre>`, in comments and attributes, and between words stay.
- Links made by AutoLink follow `linkAddNoReferrer` and `linkAddNoOpener`.
- `summernote('editor.destroy')` does the same as `summernote('destroy')`. It used to leave an editor on the page that no longer saved its contents.
- `reset()` leaves fullscreen. A change that is still pending fires `onChange` before `onDestroy`.
- `onChangeCodeview` and `onBlurCodeview` fire once. They fired once more for each time the code view was opened.
- The `summernote.*` events also reach listeners added with `addEventListener()`. A page that passes them on as native events itself now gets them twice.
- Enter, paste and line commands keep `<section>`, `<figure>`, `<form>`, `<details>` and similar elements whole, and put paragraphs into them. They used to be split, or nested in a `<p>`. `<picture>` and `<progress>` are treated like an image. `$.summernote.dom.isPara()`, `isInline()` and `isVoid()` answer accordingly.
- Tab stops at the toolbar once. The arrow keys, Home and End move inside of it.
- Dropdowns have the role `menu` or `group` instead of `list`. In Bootstrap 3, `aria-label` is on the `<a>` instead of the `<li>`.
- A toolbar in `toolbarContainer` gets the styles that it was missing. They win over a plain `.note-toolbar` rule of a page.
- Plugins: `context.triggerEvent()` returns `false` if a listener prevented the event. `cellSelection.$box` is now `box`, `editor.style.fromNode()` takes an element, and `style.jQueryCSS` and `history.$editable` are gone.

## New feature
- Dark mode for the Bootstrap 5 and Lite styles, where `data-bs-theme="dark"` is set. It never turns on by itself (@hackerwins)
- Set the colors of the editor with `--note-*` custom properties (@hackerwins)

## Improvement
- #4650: Use the toolbar and its dropdowns with the keyboard (@hackerwins)
- #4704: Use the Bootstrap 5 style without the jQuery plugins of Bootstrap (@hackerwins)
- Open the dropdowns of the Lite style upward if there is no room below (@hackerwins)
- Release all listeners, nodes and classes with `destroy()` and `reset()` (@hackerwins)

## Bug Fix
- #4658: Fix the callbacks of the code view being called several times (@hackerwins)
- #4735: Apply commands where the caret is, also if it moved without a key or the mouse (@hackerwins)
- #4727: Fix the styles of a toolbar in `toolbarContainer` (@hackerwins)
- Do not run scripts in the contents when undoing (@hackerwins)
- With the caret between the cells of a table, go to the closest cell with Enter (@hackerwins)
- Show the recent color on an SVG as the `font` icon (@hackerwins)

# v0.10.1
---------

Lists, formats, undo, pasting and tables work the same in every browser. Some defaults and markup change: please read the notes before you update.

## Please note
- `tabDisable` does what its name says. It worked the other way round: with `true`, Tab ran the key map, and with `false` it left the editor. The default changes from `false` to `true`, so nothing changes if you do not set it. If you set it, use the opposite value to keep what you have: `false` inserts spaces, and moves between the cells of a table.
- Links to `javascript:` and `vbscript:` URLs are no longer created by the link dialog, `createLink()` and AutoLink. `codeviewFilter: false` allows them, as it does in the code view.
- `reset()` clears an editor made from a `<div>`, as it did for a `<textarea>`. It used to bring the original contents back.
- Formatting no longer depends on the browser, so the markup is the same in all of them. It follows what Chromium wrote, except:
  - Bold and the other toggles turn off only if all of the selection has them. The toolbar follows the same rule.
  - A heading or paragraph format gives one block for each paragraph, instead of one with `<br>`. In list items and table cells, the block goes inside.
  - Alignment is a `text-align` on the block itself, without a `<div>` or an `align` attribute.
  - Underline and strikethrough go inside of elements with a font size of their own.
  - A color with transparency is a style instead of an invalid `<font color>`. Unlinking a styled link leaves a `<span>` instead of a `<font>`.
- `change` fires once for a color, a block format and unlink. It fired twice.
- HTML from Word, Excel, Outlook, Google Docs and Google Sheets is cleaned when it is pasted: structure, links, colors and alignment stay, fonts, sizes and cell widths go. If the application offers a picture as well, the HTML is used. `cleanPaste: false` leaves pasting to the browser, as before.
- A copy that ends at the start of an empty line, such as a triple click on the line before it, is pasted without that empty line. This includes all of a document that ends with an empty line.
- Undo has a separate step for `code(html)`, the code view, AutoLink, AutoReplace, a hint and resizing an image. AutoReplace now fires `change`, and all of these fire `before.command`.
- Undo replaces only the nodes that changed, instead of all of them.
- Turning off a list affects only the selected items. A new list next to one of the other kind no longer joins it. With `tabDisable: false`, Tab and Shift+Tab at the start of a list item change its level instead of inserting spaces.
- Indenting the first item of a list does nothing, as there is no item to nest it into. It used to add an empty item around it. Items selected together with it in the same list stay as well, and `change` does not fire if nothing moved.
- `font-size` in `currentStyle()` can be a fraction, with up to three decimals. The line height in the toolbar is computed with the real font size, so it can differ by 0.1, and by more for sizes in pt, rem, em or %.
- Dragging over cells of a table selects the cells instead of their text. The popover of a table has two more buttons: if you set `popover.table`, add `['merge', ['mergeCells', 'splitCell']]` to get them.
- The lite build grows from 44 KB to 65 KB (gzip).
- The code points of some icons in the font changed. Use the `note-icon-*` classes instead of the code points.
- The editing area is named for screen readers after the label of its `<textarea>`, or "Rich Text Editor". Set `aria-label` on the source element to choose a name. In tests, a search by label can now find the editor as well as the `<textarea>`.

## New feature
- #4759: Select cells of a table with the mouse, merge and split them (@hackerwins)
- Clean what is pasted from Word, Excel and Google Docs with the option `cleanPaste` (@hackerwins)

## Improvement
- Store undo steps as differences, which takes far less memory in long documents (@hackerwins)
- Let the caret leave a table at the start or end of the document (@hackerwins)

## Bug Fix
- #4766: Paste the bullets of Word as a list (@hackerwins)
- #4640, #4668, #4784: Fix errors, invalid HTML and lost carets when editing nested lists (@hackerwins)
- #4761: Nest list items with Tab, if `tabDisable` is `false` (@hackerwins)
- #4713, #4733, #4790, #4807: Fix lost formats, split links and leftover styles when formatting and joining text (@hackerwins)
- #4786: Paste a line that was copied with a triple click without an empty line behind it (@hackerwins)
- #4749, #4782: Keep the fraction of font sizes such as 10.5pt and 1.25vw (@joelamos)
- #4791: Fix the empty item when indenting the first item of a list (@mondjunge)
- #1759: Fix an error of AutoLink when the text changed since the key was pressed (@hackerwins)
- Name the code view, the color pickers, and the toolbar buttons without tooltips for screen readers (@hackerwins)
- Let Tab leave the editor when `maxTextLength` is reached (@hackerwins)

# v0.10.0
---------

Fixes several ways in which dropped, pasted or code view content could run scripts in the editor. Please update, and keep sanitizing on the server.

## Please note
- Leaving the code view and `pasteHTML()` remove event handlers, `javascript:` URLs, `srcdoc` and iframes that are not in the whitelist. `codeviewFilter: false` turns this off. So does a `codeviewFilterRegex` of your own that lets `<script>` through, except for the iframes. `codeviewIframeFilter: false` allows all iframes, whose pages can run scripts of their own; `srcdoc` and event handlers are still removed.
- Dropped HTML is reduced to an allowlist: no iframes, audio, video, SVG, form controls, `id` or `data-*`. A disabled editor no longer accepts drops.
- Undo has a separate step for the text typed before a command, Enter or a paste.
- In Bootstrap 5, popovers float over the content instead of adding height below the editor.
- `onApplyCustomStyle` gets the tag name as an additional last argument.
- `onCreateLink` gets the URL as it was entered. It has to add `http://` or `mailto:` on its own if it needs them.
- Links to emails and phone numbers are `mailto:a@b.c` and `tel:123`, without `//`.
- The submit buttons of the dialogs are `<button>` instead of `<input type="button">`.
- The npm package contains `dist` and `src` only. Use `dist/plugin` and `dist/lang` instead of `plugin` and `src/lang`. The files in `src/js` are now TypeScript, and the fonts next to the sources of the styles are gone: set `$sni-font-path` when you compile these.
- TypeScript projects need `@types/jquery`, and no longer `@types/summernote`. Remove your own declaration of `summernote()`.

## New feature
- #4822: Support jQuery 4 with the Bootstrap 5 and Lite styles (@lbesecker195)
- #4836: Convert the sources to TypeScript and publish type declarations (@hackerwins)
- #4708: Add configurable font path for better asset pipeline integration (@rafaeldev)
- #4721: Allow LinkDialog.checkLinkUrl override (@jmleroux)

## Improvement
- #4656: Replace Webpack with Vite (@lqez)
- #4702: Enhance lite button to default if specified container not provided (@easylogic)
- #4706: Optimize tooltip initialization for improved performance (@sanasol)
- #4789: Label the close button of dialogs in the chosen language (@mondjunge)
- #4831: Keep the color palette visible in high contrast mode (@KhadeerBasha1232)

## Bug Fix
- #4720: Fix failed to execute 'setEnd' on 'Range' (@youen-dev)
- #4742: Replace deprecated $.nodeName with element.nodeName (@pandamouse)
- #4750: Fix insert table toolbar interaction (@TH-coder)
- #4751: Fix mailto and tel link formats in LinkDialog (@SvenBrunk)
- #4753: Add missing class .note-popover-content (@juniwalk)
- #4764: Remove redundant parameter from string trim call (@djhayman)
- #4769: Prevent crash when tooltip container is missing (@AndreyBespamyatnov)
- #4780: Guard rect2bnd against missing rect to stop AirMode error (@nickap)
- #4809: Let right clicks through the placeholder (@Seb33300)
- #4810: Clamp the offset when splitting a text node (@Elompenta)
- #4818: Show the table controls for nested content of a cell (@sridharkalaibala)
- #4819: Close Lite dropdowns on clicks on other toolbar buttons (@sridharkalaibala)
- #4823: Fix errors when splitting before an element without children (@lbesecker195)
- #4826: Fix paragraph buttons at the top level of the toolbar (@kevinbruce)
- #4827: Read the version from package.json instead of a placeholder (@kevinbruce)
- #4828: Keep $sni-font-path when the font stylesheet is regenerated (@kevinbruce)
- #4833: Fix undo steps, duplicated drops, AutoLink and AutoReplace (@hackerwins)
- #4835: Stop dropped content, table attributes and databasic from running scripts (@hackerwins)
- #4837: Fix lost content, code view scripts and other editor bugs (@hackerwins)
- #4838: Keep the caret and the selection when the font changes (@hackerwins)
- #4841: Fix regressions since v0.9.1 (@hackerwins)

## Translation
- #4747: Translate use protocol ru-RU (@mspirkov)
- #4777: Fix typo in Polish translation (@indeo76)
- #4820: Fix a typo in the Russian label for removing styles (@sridharkalaibala)
- #4821: Use the correct language code for Basque (@sridharkalaibala)
- #4832: Fix swapped indent/outdent labels in tr-TR and az-AZ (@orxanmammadov)

## Misc
- #4703: Correct the URL for including Bootstrap's JavaScript bundle (@oleteacher)
- #4768: Editorial changes to README.md (@RenateS)

# v0.9.1
---------

## Bug Fix
- #4699: Remove Husky from dependencies (@hackerwins)

# v0.9.0
---------

## New feature
- #4281: Add noreferrer and noopener link options (@simialbi)
- #4510: Add paste clipboard image behind the config flag (@yadue)
- #4587: Add supports for YouTube shorts and live (@alvinmatias69)

## Improvement
- #4276: Optimize isfontinstalled function (@sjw-pc)
- #4373: Allow resize the statusbar on touch devices (@lestcape)
- #4405: Improve images pasting from clipboard (@gl-pv)
- #4491: Add variable to font path (@rafaeldev)
- #4509: Trigger change when AutoLink replaces link (@yadue)
- #4566: Add protocol automatically (@daiki0381)
- #4580: Adapt YouTube regex + restore YouTube regex for start (hour min sec) (@gerardmorte)

## Bug Fix
- #4182: Remove optional chaining (@ljhyeok)
- #4190: Fix typo in settings (@ddazal)
- #4224: Fixed classname of popover content area in bs5 (@kyungjaepark)
- #4236: Fix newline problem with style (@sjw-pc)
- #4240: Change mouseup to mousedown in Button (@Djunnni)
- #4257: First matched item not active when using delayed ajax call (@pandamouse)
- #4278: Fixed bs5 issues (@dmx-patrick)
- #4279: Fixed click removing active state in lite style (@dmx-patrick)
- #4283: Fix image handle (@dmx-patrick)
- #4292: Apply suggested bug fix and add two extra tests (@ritwik1233)
- #4294: Fix additional blank lines added when Enter key is pressed (@sjw-pc)
- #4311: Fix alignment not working with or without sequences (@gzchun)
- #4312: Prohibit paste content when disabled (@sjw-pc)
- #4318: Fix pasteHTML auto adding unused `<p><br></p>` (@pandamouse)
- #4340: Fix AirPopover Position to cursor on key events (@sebsoftware)
- #4411: Escape text link content to prevent HTML injection (@yadue)
- #4450: Fix removeMedia-setLangRange after remove image (@quoctienkt)
- #4472: Bug fix traversing using walkPoint() and nextPointWithEmptyNode() (@DuncanHouston)
- #4506: Correctly close tags in summernote-bs5.js (@mikewest)
- #4516: Fix intentation of bullet point list error when `<ul>` and `<li>` are separated by line breaks (@HoffmannTom)
- #4528: Update Bullet.js (@HoffmannTom)
- #4532: Fix further problems with indentation and pretty printed HTML code (@HoffmannTom)
- #4540: Fix insert YouTube links with video dialog (@gerardmorte)
- #4560: Fix outdent issue with whitespaces (@HoffmannTom)
- #4571: Fix escaping inserted link text (@Quess)
- #4584: Fix pressing enter on last LI element to create a new line (@HoffmannTom)
- #4585: Fix error Thrown from compiled function (@DennisSuitters)
- #4592: Fix custom keyMap containing 'TAB':'indent' creating two lines on indentation (@HoffmannTom)
- #4596: Fix jQuery lower/uppercase issue (@HoffmannTom)
- #4597: Fix Instagram video insertion regex (@DennisSuitters)
- #4606: Fix problem when pressing return two times on the last li element (@HoffmannTom)
- #4667: Fix null error when styling all text selected with ctrl+a (@youen-dev)
- #4684: Fix unintended `<br>` insertion during bullet indentation (@hackerwins)

## Translation
- #4175: Add missing translations for Latvian language (@bokspro)
- #4192: Update summernote-zh-TW.js (@whlshy)
- #4264: Update summernote-sv-SE.js (@Regnander)
- #4277: Update Italian language file (@salc)
- #4422: Update summernote-fa-IR.js (@alizamani1616)
- #4410: Update summernote-pl-PL.js (@web4proPL)
- #4470: Update summernote-cs-CZ.js (@czkanec)
- #4497: Update summernote-fa-IR.js (@alizamani1616)
- #4665: Translate use protocol pt-BR (@luizinlara)
- #4678: Update summernote-uk-UA.js (@uaoleg)

## Misc
- #4233: Replace deprecated jQuery $.type() (@Tecnezio)
- #4234: Replace deprecated jQuery .change() (@Tecnezio)
- #4263: Replace deprecated String.prototype.substr() (@CommanderRoot)
- #4299: Fix build script for node latest (@easylogic)
- #4308: Limit node version >= 17.0.0 (@sjw-pc)
- #4348: Update functions from (e) to (event) (@DennisSuitters)
- #4365: Delete husky install command (@indianazhao)
- #4481: Update issue template (@DennisSuitters)
- #4482: Update ISSUE_TEMPLATE.md (@DennisSuitters)
- #4484: Update issue template to reflect time period of open issues (@DennisSuitters)
- #4504: Update changes, such as Enter check to stop double paragraphs (@DennisSuitters)
- #4537: Update Editor.js - add copy handler (@HoffmannTom)
- #4578: Replace deprecated jQuery.fn.mouseup() event shorthand (@pandamouse)
- #4586: Fix NODE_OPTIONS not working on Windows systems (@HoffmannTom)
- #4594: Remove "unmet peer dependency" warning when running "yarn install" (@HoffmannTom)
- #4601: Replace deprecated jQuery.trim with String.prototype.trim (@pandamouse)
- #4602: Add feature to get link info focus (@yadue)
- #4613: Update Issues Templates (@DennisSuitters)
- #4614: Update bug report to better suit Summernote (@DennisSuitters)
- #4651: Update packages and fix minor issues (@lqez)
- #4653: Replace karma with vitest (@hackerwins)
- #4686: Update CONTRIBUTING.md (@hackerwins)
- #4687: Update copyright information and fix lint warnings (@hackerwins)
- #4688: Use only the main branch (@hackerwins)


# v0.8.20
---------

This is a hotfix for fixing path problem on css files.


# v0.8.19
---------

## New feature
- #4091: Add Bootstrap 5 style (@simialbi)

## Improvement
- #4008: Add support for Peertube hosted video (@mxc)
- #4034: Support jQuery 3.5+ (@nbolender)

## Bug Fix
- #4041: Fix nextSibling and update all content (@faithgvn)
- #4090: Show table popover with multiline content in cell (@Dheerajkawatra)

## Translation
- #4082: Fixe the language key in summernote-de-CH.js (@adil-jaafar)

## Misc
- #4048: Insert a table on mouseup (@kylepwarren)
- #4155: Clean up files and update directory layout (@lqez)
- 57e16a8: Remove unused env variables (@lqez)
- 578f353: Bump jQuery to 3.6.0
- 9f78a30: Fix Webpack configuration for newer version
- c063870: Add a short delay before running the first test to prevent irrelevant errors (@lqez)


# v0.8.18
---------

- Update dist files for v0.8.17


# v0.8.17
---------

## New feature
- #3664: Allow CodeMirror to accept programmatic changes (@pryanlo)

## Improvement
- #3615: Support to use mobile youtube link (@matsu4ki)
- #3625: Support external CodeMirror constructor (@easylogic)
- #3629: Add Lite Styling for Tabbed Panes for Modal Content (@DiemenDesign)
- #3632: Replace 'inherit' value with 'transparent' (@DiemenDesign)
- #3653: Add an option for enabling autolink behavior shows only domain names  (@lqez)
- #3677: Use scss for summernote icons (@NicolasRoehm)
- #3694: Fix styles for (dark) themes (@lqez)
- #3698: Add ability to allow plugins to not have buttons disable when in codeview (@DiemenDesign)
- #3708: Update qq video url pattern (@lostship)

## Bug Fix
- #3609: Hide air popover in code view (@roseline124)
- #3614: Remove Duplicate \<output\> in BS4 ui.js (@DiemenDesign)
- #3649: Fix bs4 note-btn on popover (@SebouChu)
- #3661: Adding control to identify text blocks inside block and apply style (@reinaldocoelho)
- #3681: Fix broken layout while testing color buttons (@lqez)
- #3706: Fix pasteHTML issue (@lqez)
- #3709, #3720, #3725: Fix for jQuery 3.5 (@easylogic, @JyoshnaKothapally, @lqez)
- #3635: Update to font selection error (@reinaldocoelho)
- #3726: Fix font styling by creating a new range with given spans (@lqez)
- c11943634fb7f0e8647b4853222f9b86426c40f2:  Fix fontsize range (@easylogic)

## Translation
- #3655: Add missing translations and correct one for Norwegian Bokmål (@hareland)
- #3723: Updates to Greek language (@JoshBour)

## Misc
- #3636: Include steps to run debug with VSCode (@reinaldocoelho)
- #3670: Fix simple typo, toogle -> toggle (@timgates42)
- #3679: Use same pipeline while debugging with test:debug script (@lqez)
- #3680: Update packages (@lqez)
- #3703: Migrate to yarn (@lqez)
- f5113a5b9e7f8fe11032e460a3c352525720f3fb: Remove npm-check-updates which was added by mistake (@lqez)


# v0.8.16
---------

## New feature
- #3552: Allow airpopover on contextmenu (@lqez)

## Improvement
- #3546: Support keydown event to record undo history (@easylogic)
- #3556: Add babel preset for ecma2015+ (@easylogic)
- #3562: Remove TypeScript plugins and add Babel settings (@lqez)
- #3563: Add an option for limiting history stack (@lqez)
- #3602: Replace deprecated styleWithSpan with styleWithCSS (@lqez)
- 3e417eebbd3ab744a1258a069e7ce13658d934e1: Remove XSS vulnerability of LinkPopover (@lqez)
  - Reported with a solution by Antoine Prieëls(@aprieels), much appreciated.

## Bug Fix
- #3583: Correct following/fixed toolbar height (@ikeblaster)
- #3597: Fixed air popover position when it is scrolling (@easylogic)
- 1f0f2622b528cc69fab42c6f9ce7820af1de9bf3: Fix paste event for IE (@lqez)
- d6fb8552edc1cc39d82a814b375a303df94fcbed: Fix color picker issue on Bootstrap3 and Lite (@lqez)
- e4f2c89c89b430005393143a8abb3091a11d396e: Fix button handling in color palette (@lqez)

## Translation
- #3587: Update Spanish translation (@quique)
- #3596: add summernote-az-AZ.js (@ramilaliyev007)

## Misc
- #3564: Apply recommended rule of ESLint (@lqez)
- #3567: Add mode-switcher example (@easylogic)
- #3568: Remove load-grunt-tasks in package.json (@easylogic)
- 7767a2bc5e6e9c423b2020bc2ab56d3764b24ac9: Fix palette button styles (@lqez)


# v0.8.15
---------

This is a hotfix release.

## Bug fix
- #3542: Fix ui container (@lqez)
- #3543: Fix container and popover position issues  (@lqez)
- #3545: Fix production version of webpack.externals issue (@lqez)


# v0.8.14
---------

## New feature
- #2070: Allow hint multiple words (@JoniJnm)
- #3310: Add `addDefaultFonts` to add default fonts (@michael-volynets)
- #3319: Add `inheritPlaceholder` option (@lqez)
- #3361: Add checkbox to use protocol (@roseline124)
- #3426: Add disable TAB/Shift+TAB option (@DiemenDesign)
- #3426: Add disableGrammar option (@DiemenDesign)
- #3436: Add option to change toolbar position (@DiemenDesign)
- #3510: Add setting to change font size unit (@jadomag)

## Improvement
- #2708: Calculate image selection to cover other layouts and content formats (@nmandrescu)
- #3255: Fix omitted styles and match lines between less and scss (@lqez)
- #3265: Remove fixed z-index of Toolbar from styles (@lqez)
- #3322: Remove duplicated codes and fix lite styles (@lqez)
- #3353: Rename foreground to text (@roseline124)
- #3356: Add karma-detect-browsers (@lqez)
- #3377: Apply composition-text canceling on maxTextLength option (@anpaul0615)
- #3380: Improve behaviours with maxTextLength option (@anpaul0615)
- #3433: Adjust removeMedia to remove wrapping Figure and FigCaption elements (@DiemenDesign)
- #3439: Add ability to use Codeview in airMode (@DiemenDesign)
- #3530: Improve airmode focusout (@andrews05)
- #3531: Fix tooltips, popovers and dialogs of lite theme and others (@lqez)

## Bug Fix
- #3119:  Item selected overwrite the node beginning text (@jokamax)
- #3177: Do not add quotes to the generic font families (@tenbits)
- #3251: Fix missing required parameter "event" (@daumling)
- #3256: Remove the asterisk selector from Lite U (@lqez)
- #3269: Generic fonts were not rendered correctly in fontname dropdown (@lqez)
- #3284: Modified custom button to work (@jangjichang)
- #3285: Add `lists` in settings.js (@amorfati0310)
- #3299: Fix contains method to use .contains for DOMTokenList (@Dakkers)
- #3316: Add Safari to airmode focusout workaround (@andrews05)
- #3324: Fix dropzone issues (@lqez)
- #3327: Fix drop-Event in Firefox contains two moz-specific Datatransfer-Type issue (@stefl0n)
- #3354: Change inequality when maxTextLenth is compared (@roseline124)
- #3357: Resolve issue which maxTextLenght not working on paste (@PyBack)
- #3363: Resolve omitted missing jquery import (@anpaul0615)
- #3386: Remove duplicate tooltip on color palette for lite theme (@anotherlizwong)
- #3416: Bug fix for custom color issue and add image exception issue. (@reysu47)
- #3425: Don't disable Full Screen toggle when activating Code View (@kamikkels)
- #3428: Fix AutoLink to resolve tel: protocol and remove protocol for text (@DiemenDesign)
- #3457: Fix Toolbar Problems after reload (@constmoon)
- #3459: Fix cliboard paste image two times bug (@roseline124)
- #3490: Fix wrong last range (@easylogic)
- #3492: Dropzone should be target for pointer events (@jboysen)
- #3498: Fix not to use p-br tag (@easylogic)
- #3503: Fix popover behavior when summernote has focus (@jadomag)
- #3522: Fix wrong focus in .node-editable (@easylogic)
- #3523: Fix key binding for shortcut (@easylogic)

## Translation
- #3402: Update summernote-fa-IR.js (@alizamani1616)
- #3497: Update arabic translation (@lion4h)

## Misc
- #3264: Rename and fix wrong attributes (@lqez)
- #3266: Match styles (@lqez)
- #3279: Remove less and extract creating font as separated command (@lqez)
- #3455: Update font size test (@FKgk)
- #3471: Fixed documentation typos (@hastadhana)
- 8ad17636df160392d95df3bee565196c7ea9655c: Simplify deepestChildIsEmpty function (@lqez)
- be4b28e2a07c02a68c06950988fd644b0f19c059: Enhance testing with mocha's done feature (@lqz)


# v0.8.12
---------

## New feature
- #3048, #3171: Add `CodeView` filtering and whitelist for embedding (@blood72, @lqez)
- #3042: Add default color options for color buttons (@lqez)
- #3083: Add new callback for capturing changes on `CodeView` (@lqez)

## Improvement
- #3045: Show valid link URLs only in `LinkDialog` (@adeelhussain)
- #3065: Hide tooltips when buttons are clicked (@lqez)
- #3076: Update image popover with new icons (@lqez)
- #3087: Allow Facebook video URLs (@lqez)
- #3215: Less jQuery dependencies (@benjamingraf)
- 6c65ade1351e421b24c86e6197e50033e7cb9fdd: Do not add default protocol to relative links (@lqez)
- e8e4212c6ec106fa59025cd8ead100bce298dc6c: Enhance check method for font existence by using canvas (@lqez)

## Bug Fix
- #3054: Update last focus manager (@easylogic)
- #3063: Fix multiple issues on Lite UI (@lqez)
- #3068: Fix `insertImagesOrCallback` for drag-and-drop images (@lqez)
- #3078: Fix multiple toolbar issues (jross-tm, @lqez)
- #3082: Fix callbacks to use proper arguments (@lqez)
- #3096: Incorrect usage of event global variable in Handle and ImagePopover on FireFox (Rudy Zeinoun)
- #3113: Fix `setEnd` on `Range` (@gioboa)
- #3168: Fix disabled image button while pasting an image URL (@lqez)
- #3217: Removed automatic requirement of CodeMirror (@benjamingraf)
- 10bb48dc24a12724421dcb343ed8b26fb4b94cc4: Fix duplicated image bug on Internet Explorer (@hackerwins)
- 7b2a514f5d53edeffcb8c67cde30eb59381d7f75: Fix indent/outdent crashing (@lqez)
- 5785431b46d661e0eb2f65a87215b3148504bda3: Fix undo error from malformed range (@lqez)


## Translation
- #2959: Update for fr-FR (@jokamax)
- #3148: Update for ja-JP (@rw-nue)
- #3167: Update for ko-KR (@neatnet)
- #3208: Update for de-DE (@frobinsonj)
- #3210: Update for cs-CZ (@frobinsonj)


## Misc
- #3055: Allow trailing commas for multiline (@lqez)
- #3060: Add `<audio>` to void elements (@hendrismit)
- #3064: Merge into single settings for multiple UIs (@lqez)
- #3074: Add option for toggling browser default spellchecker (@lqez)
- #3143, #3193: Fix Travis CI build (@hackerwins)
- 5f674eb19c108f5afd656c899cf7eec83fb21fab: Turn off `--fix` for eslint (@lqez)
- 6f7593b9b2572719e371e4a485798c6c94feab59: Add empty `fontNameIgnoreCheck` in settings (@lqez)
- ff516c9beac5909cf8df6aa924a153c6a605c40d: Update ImageDIalog for Bootstrap4 (@lqez)
- ad0d7e07213aafa80c3925451ededb9c6509ccca: Remove default focusing style effect of browsers (@lqez)
- 789dfdaa49b2eda9bfcd6c0dbd6241d0fc078d23: Set `followingToolbar` as false by default (@lqez)
- 8b9180ae74d31d5673f71eb79a77b11a84a7ebd5: Find the exact element has given tagName before applying custom class (@lqez)
- 6e18c0ebbfdb939e92115d8091ec8119ba8a065c: Extract saucelabs from Gruntfile (@hackerwins)


# v0.8.11
---------

## Improvement and bug fix
 - Implemented commit command (resets history but keeps editor content).
 - Add color picker support
 - Add start parameter for YouTube embedding
 - Add OnImageLinkInsert callback for handling inserted urls
 - Make the "range" object available for external modules.
 - When creating a link Summernote now checks maxTextLength
 - Add uglify for summernote-lite
 - Do not add default scheme for relative URLs
 - Update custom color selection logic
 - Move test file into the right location
 - Clean up test codes
 - Add styles for custom color selection
 - Add forecolor and backcolor buttons
 - Apply latest style changes into another
 - Do not wrap bs4 toolbar to prevent text flooding over toolbar UI
 - Do not wrap bs3 toolbar to prevent loosing the background shading
 - Add an example for placeholder text
 - Add an example for custom styletags
 - Drop debounce rate from 100ms to 10ms
 - Remove wrong executable attributes
 - Use default Bootstrap 4 checkbox style, not custom-control
 - Make AutoLink module follows linkTargetBlank option
 - Use class instead of id for "open in new window" checkbox to avoid du… …
 - Add randomized id to link dialog checkbox
 - Move random id generation to Context
 - Revert the randomization changes
 - Prevent error by settings the default container
 - Less clutter by moving templates into .github
 - Allow html tags on placeholder
 - Allow protocol-less URL for YouTube video insertion
 - Make full screen mode properly even with maxHeight option
 - Add an example for Lite + Legacy Bootstrap
 - Add video and embed tag into the void element list
 - Fixed #1410 using a configurable blockquote breaking level.
 - FIX click on HintPopover suggestions doesnt insert
 - Fix issue #1964 with copy paste content in reverse order
 - Fix wrong argument result due to the use of incorrect function type
 - Fix link autodetection  …
 - Fix dropdown toggle issue on lite while using with Bootstrap
 - Fix wrong lite style
 - Fix wrong bs4 checkbox
 - Fix expectContents to work with given context
 - Fix tests - to expect valid markup.
 - Fixed indentation of list items  …
 - Fixed outdent of nested list items.  …
 - Fix conflict by merging #1574
 - Fix indentation on checkbox creations
 - Fix Bootstrap4 background transparency issue #3024
 - Fix blocking form submitting issue #530
 - Fix minor things
 - Fix order of Airmode elements
 - Fix broken examples and update to use latest libraries
 - Fix class name for AirMode in lite.js

## Translation
 - Improved translation in pt-PT for image, table, style and help sections
 - Improved translation in pt-BR for image section
 - Added missing new line at the end of file lang/summernote-pt-PT.js
 - pl-PL i18n update
 - Update summernote-nl-NL.js
 - Update summernote-pt-BR.js
 - Add missing translations in zh-CN for table, etc
 - Update summernote-de-DE.js  …
 - Fix pt-BR and gl-ES lang keys for style.p translations
 - Update summernote-th-TH.js
 - Missing translations with tabel (#3031)  …
 - Update Finnish translation


# v0.8.10
---------

## Compatibility
 - Update Bootstrap version to 4.0.0

## Improvement
 - Hide icon bar when resize is disabled

## Translation
 - Create summernote-uz-UZ.js
 - More german translations
 - Use localized tooltip on buttons like style.h1
 - Update polish (pl-PL) translation for subscript and superscript


# v0.8.9
--------

## Enhancement
 - Support standalone ui with summernote-lite. summernote-lite is beta. #2434
 - Following toolbar #2459
 - Add custom style for style dropdown #2474
 - Make the toolbar simpler again #2578

## Bugfix
 - Fix issue when drag-and-drop disabled #2468
 - Fix margin and padding of paragraph styles in the dropdown menu #2473
 - Fix warnings and errors from Bootlint checks #2472
 - Rollback default behavior of tab/untab by condition #2466
 - Wrong usage of self #2475
 - Allow user set the container of tooltip and container instead of default 'body' #2476
 - Multiple Hint - second hint has no default selected element #2564
 - Fix change event on input not firing in EDGE #2583
 - Add default fonts and a fix for styling #2584
 - Do not trigger focus events on mobile #2585
 - Changes to removeMedia in module/Editor.js to remove Figure Elements... #2588
 - Do not remove statusbar by reset #2592
 - Some Japanese labels improved. #2607


# v0.8.8
--------

## enhancement
 - support bootstrap 4 beta with `dist/summernote-bs4.js`, `dist/summernote-bs4.css`
 - you can use summernote on bootstrap 3 with `dist/summernote.js`, `dist/summernote.css`

supporting bootstrap 4 is beta.

## bugfix
 - fixed toolbar position in fullscreen mode #1762
 - add font `*.less` file #1763
 - Corrects the foreground color font tag behavior to compatible HTML5 (inline styling) #1715
 - Fix issue #2428
 - Fix issue #2443
 - Fix issue #2439

## translation
 - Better translation for p tag in german #2421
 - Change some french traductions for headers and hr #2423


# v0.8.7
--------

## translation
 - Fix missing french traduction on table #2404

## bug fix
 - Add image margin when floats #1827
 - fixed a bug that delete key cannot trigger recordUndo action #2380
 - Deselect image when scrolling on the handle overlay #2386
 - Image popover is not displayed properly issue still exists #2381
 - Fixed tooltip shown at color picking dialog even when tooltip:false option set #2408
 - Image resize handle still show after changing to code mode. #2407

## misc
 - bump up jquery version 2.1.4 to 3.2.1


# v0.8.6
--------
## enhancement
 - table editing popover #2366, #1948
 - videoDialog support v.qq.com #2048

## bug fix
 - fixed a bug that image editing with handle is still working after disabling editor. #2075
 - add to void element. #2373


# v0.8.5
--------

## bug fix
 - Better regex to match legit shorter vimeo video ids (ex.: https://vimeo.com/2) #2281
 - fix InvalidCharacterError when pasting an image in Firefox #2284
 - LinkDialog and some checkbox library mixed, checkbox state is not visible #2323
 - fix for https://github.com/summernote/angular-summernote/issues/162 #2160

## enhancement
 - Add support to custom styletags right into the style toolbar menu #1919
 - Math Functions And Science Characters hint avaiable.(=) #2178
 - Feature | Added target blank option #2195
 - Tooltip can be shown/hidden by settings #1917

## translation
 - (locale fr-FR) Add specialChar #2324


# v0.8.3
--------

## maintenance
 - update dependency libraries and recover CI
 - #2248, #2216, #2249

## bug fix
 - onCreateLink #2180

## enhancement
 - onDestory handler #2185

## translation
 - #2173, #2197 #2217, #2218, #2228


# v0.8.2
--------

## Bug fix
 - Fixed several bugs.
 - For more details... v0.8.2 issues: https://github.com/summernote/summernote/pull/1976


# v0.8.1
--------

## Bug fix
 - Added fonts on meteor package.


# v0.8.0
--------

## Task
 - Replace fontawesome with summernote icon

## Bug fix
 - Fixed several bugs

UPDATE: 2016-02-10
 - Added font in a compressed file.


# v0.7.3
--------

## Enhancement
 - empty API for cleaning contents: #1605
 - Allow dialog fade via dialogsFade option: #1597

## Bug fix
 - Fixed several bugs.


# v0.7.2
--------

## Enhancement
 - toolbar container option: #1543
 - use the `<kbd>` for keyboard shortcut in help dialog.
 - support toolbar container #1543
 - create individual buttons for justify, indent, outdent. #1578

Bug fix
 - Fixed several bugs.


# v0.7.1
--------

## Main task
 - Use karma for tests instead qunit: #1289

## Enhancement
 - Reset API: #1493
 - insertImage API: #1494
 - disable or enable editor API: #1470

## Bug fix
 - Fixed several bugs.


# v0.7.0
--------

## Main task
 - Reassemble with module system.

## Enhancement
 - Placeholder
 - Autolink
 - Hint(autocomplete)

## Bug fix
 - Fixed several bugs. 


# v0.6.16
---------

## hotfix
 - Fixed #1265, script error on airMode. regression with #1256.


# v0.6.15
---------

Missing dist files at v0.6.14.


# v0.6.14
---------

## Bug fix
 - #331, #928, #933, #963, #1185, #1248, #1257.

## Features
 - disableResizeImage option
 - textarea auto sync on change


# v0.6.13
---------

## Hotfix
 - fix a bug that fullscreen not working.


# v0.6.12
---------

## Hotfix
 - fix a bug that codeview not working without codemirror.


# v0.6.11
---------

## Task and enhancement.
 - Use bootstrap panel as editor body for bootstrap theme style and remove bootstrap 2 styles.
 - Test full features on IE11.

## Bug fix
 - #45, #1107, #1205 and clipboard bugs fixed.


# v0.6.10
---------

## Plugin
 - #1195 refactoring hint plugin

## Enhancement
 - #1169 Renderer.js add tplDropdown() helper
 - #1179 apply modal dialogs into document.body

## Bug fix
 - #1192 fixed createLink api , set default options and range value
 - #1197 fixed paste bug in IE and FF
 - #1172 fixed Changing font-size using the font style plugin does not update selected option in menu
 - #1196 fixed script error on creating bullet with multiple lines on firefox.


# v0.6.9
--------

 - Missing dist files at previous version.


# v0.6.8
--------

 - Update external library on development
 - Merged: #1090, #1097, #1106, #1121, #1091, #1137, #1143, #1152, #1132, #1154, #1128, #1160
 - Fixed: #1111, #1140, #1175


# v0.6.7
--------

 - Add summernote-ext-hint.js plugin.
 - Add Portuguese(Portugal) Translation by @pHAlkaline
 - Fix bugs : #1021, #1050, #1051, #1052, #1053, #1056, #1057, #1058, #1067.



# v0.6.6
--------

Hotfix for v0.6.5's critical bugs.
 - Fixed custom event bugs. #1041, #1021, #977, #758, #1045
 - Fixed enter bugs with rollback #1038(related with #1045).



# v0.6.5
--------

 - Support more range API: `range.pasteHTML`, `range.getWordRange`
 - Merge `summernote-ext-fontstyle.js` plugin with base code
 - Bugfix : #1003, #1026, #1038, some of #1012


# v0.6.4
--------

 - Fixed option bug(about #1009 and #1008).

# v0.6.3
--------

 - Support External API access
 - Support callbacks with jquery custom event.


# v0.6.2
--------

 - Fixed drag and drop text bugs.


# v0.6.1
--------

 - Fixed bugs about links, bullets and ranges.


# v0.6.0
--------

 - Simple plugin system.
 - Extract fontstyle and video plugins from base code.


# v0.5.10
---------

 - Image editing
  - Image shape: rounded, circle, thumbnail, none
  - resize images to %, #99, #262
 - IE8 patch
  - same visible point case: range was collapsed
  - array.indexOf to $.inArray


# v0.5.9
--------

 - Dom Editing: insert(Un)OrderedList, indent/outdent
 - History in a line


# v0.5.8
--------

 - remove autoFormatRange option, use dom.html instead, #561, #280
 - update arguments order on onChange, #577
 - trigger onChange after dom editing, #515
 - comment on range.createFromBookmark(textnode normalize issue, miss match offset)


# v0.5.7
--------

`insertParagraph`
 - Remove empty anchors on enter key press.
 - range.deleteContents: remove empty parents.
 - Fix bug: new line does not have previous line formatting on firefox, range.normalize
 - blockquote is also bodycontainer.

`codeview`
 - codeview: add newline on block element.


# v0.5.6
--------

 - Fix enter key bug. #569


# v0.5.5
--------

 - Dom Editing(hotfix).
 - Implement `range.nodes`


# v0.5.4
--------
 
 - Implement insertParagraph, insertNode


# v0.5.3
--------

 - Extract codemirror.autoFormatOnStart option.
 - Fixed Insert Link Bug: #449.


# v0.5.2
--------

 - Air Mode
 - And bug patch (scroll, createLink, ...)


# v0.5.1
--------

 - Support 15 Languages(https://github.com/HackerWins/summernote/tree/master/lang)
 - Add local-server for develop summernote.
 - Font style: Font-Family
 - And Bug patch.


# v0.5.0
--------

 - Support both Font-Awesome 3.x and 4.x
 - CodeMirror as Codeview
 - Insert Video (by cdownie)
 - Support 5 languages(by hendrismit, tschiela, inomies, cverond)
 - Restructuring: jQuery build pattern


# v0.4.0
--------

 - Support both Bootstrap 3.0 and 2.x
 - Fullscreen
 - Code view
 - Image upload callback


# v0.3.0
--------

Init options and resizebar.
 - Init options(event callbacks, custom toolbar)
 - Resize bar and help dialog
 - Supporting IE8(Beta)
 - Bug patch


# v0.2.0
--------

Implemented undo/redo and image sizing.

 - Undo/Redo
 - Sizing handle and Popover for images
 - Supporting multiple editors
 - jQuery.curstyles dependency removed


# v0.1.0
--------

Initial version: Implement basic features.

 - Font style: size, color, bold, italic, underline, remove font style
 - Paragraph style: bullet, align, outdent, indent, line height
 - Image: drag & drop, dialog
 - Link: popover and dialog
 - Table: create table with dimension picker

