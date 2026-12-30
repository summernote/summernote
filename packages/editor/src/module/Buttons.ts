import func from '@summernote/core/func';
import lists from '@summernote/core/lists';
import env from '@summernote/core/env';
import { addClass, setAttribute } from '@summernote/core/attributes';
import { setStyle, setStyles } from '@summernote/core/css';
import { offsetOf } from '@summernote/core/geometry';
import { find, findAll } from '../elements';
import { getHost } from '../host';
import type Context from '../Context';
import type { ButtonOptions, Component, LangInfo, Settings, StyleTag, ToolbarGroup, UI } from '../types';
import type { StyleInfo } from '@summernote/core/editing/Style';

/** Gives a custom color to a chip of the palette. */
const paintChip = (chip: HTMLElement, color: string): void => {
  setStyle(chip, 'background-color', color);
  chip.setAttribute('aria-label', color);
  chip.setAttribute('data-value', color);
  // Bootstrap 3 and 4, Bootstrap 5, and lite. Bootstrap moves the title of the
  // element to its own attribute when the tooltip is first shown.
  ['data-original-title', 'data-bs-original-title', 'data-title', 'title'].forEach((name) => {
    if (chip.getAttribute(name)) {
      chip.setAttribute(name, color);
    }
  });
};

/** Methods that sites can call or replace get `undefined`, not null, for what is missing. */
const attributeOf = (node: Element, name: string): string | undefined => node.getAttribute(name) ?? undefined;

/** Checks the item of a dropdown that has the current value. */
const checkItems = (items: Element[], isCurrent: (value: unknown) => boolean): void => {
  items.forEach((item) => {
    const isChecked = isCurrent(getHost().getData(item, 'value'));
    item.classList.toggle('checked', isChecked);
    item.setAttribute('aria-checked', String(isChecked));
  });
};

export default class Buttons {
  ui: UI;
  context: Context;
  $toolbar: JQuery;
  options: Settings;
  lang: LangInfo;
  /** The shortcut of each method. */
  invertedKeyMap: Partial<Record<string, string>>;
  fontInstalledMap?: Record<string, boolean>;

  constructor(context: Context) {
    this.ui = context.ui || getHost().statics.ui;
    this.context = context;
    this.$toolbar = context.layoutInfo.toolbar;
    this.options = context.options;
    this.lang = this.options.langInfo;
    this.invertedKeyMap = func.invertObject(
      this.options.keyMap[env.isMac ? 'mac' : 'pc']
    );
  }

  representShortcut(editorMethod: string): string {
    let shortcut = this.invertedKeyMap[editorMethod];
    if (!this.options.shortcuts || !shortcut) {
      return '';
    }

    if (env.isMac) {
      shortcut = shortcut.replace('CMD', '⌘').replace('SHIFT', '⇧');
    }

    shortcut = shortcut.replace('BACKSLASH', '\\')
      .replace('SLASH', '/')
      .replace('LEFTBRACKET', '[')
      .replace('RIGHTBRACKET', ']');

    return ' (' + shortcut + ')';
  }

  button(o: ButtonOptions): Component {
    if (!this.options.tooltip && o.tooltip) {
      // Without its tooltip an icon still needs a name. A text is one.
      const { tooltip, callback } = o;
      o.callback = ($button) => {
        if (!$button[0].textContent!.trim()) {
          $button[0].setAttribute('aria-label', tooltip);
        }
        callback?.($button);
      };
      delete o.tooltip;
    }
    o.container = this.options.container;
    return this.ui.button(o);
  }

  initialize(): void {
    this.addToolbarButtons();
    this.addImagePopoverButtons();
    this.addLinkPopoverButtons();
    this.addTablePopoverButtons();
    this.fontInstalledMap = {};
  }

  destroy(): void {
    delete this.fontInstalledMap;
  }

  isFontInstalled(name: string): boolean {
    if (!Object.prototype.hasOwnProperty.call(this.fontInstalledMap, name)) {
      this.fontInstalledMap![name] = env.isFontInstalled(name) ||
        lists.contains(this.options.fontNamesIgnoreCheck, name);
    }
    return this.fontInstalledMap![name];
  }

  isFontDeservedToAdd(name: string): boolean {
    name = name.toLowerCase();
    return (name !== '' && this.isFontInstalled(name) && env.genericFontFamilies.indexOf(name) === -1);
  }

  colorPalette(className: string, tooltip: string, backColor: boolean, foreColor: boolean): JQuery {
    return this.ui.buttonGroup({
      className: 'note-color ' + className,
      children: [
        this.button({
          className: 'note-current-color-button',
          contents: this.ui.icon(this.options.icons.font || ''),
          tooltip: tooltip,
          click: (event) => {
            const button = event.currentTarget;
            if (backColor && foreColor) {
              this.context.invoke('editor.color', {
                backColor: attributeOf(button, 'data-backColor'),
                foreColor: attributeOf(button, 'data-foreColor'),
              });
            } else if (backColor) {
              this.context.invoke('editor.color', {
                backColor: attributeOf(button, 'data-backColor'),
              });
            } else if (foreColor) {
              this.context.invoke('editor.color', {
                foreColor: attributeOf(button, 'data-foreColor'),
              });
            }
          },
          callback: ($button) => {
            // Not passed to `ui.icon`, which takes a class name or markup.
            const icons = Array.from($button[0].children) as HTMLElement[];
            icons.forEach((node) => node.classList.add('note-recent-color'));
            if (backColor) {
              icons.forEach((node) => setStyle(node, 'background-color', this.options.colorButton.backColor));
              setAttribute($button[0], 'data-backColor', this.options.colorButton.backColor);
            }
            if (foreColor) {
              icons.forEach((node) => setStyle(node, 'color', this.options.colorButton.foreColor));
              setAttribute($button[0], 'data-foreColor', this.options.colorButton.foreColor);
            } else {
              icons.forEach((node) => setStyle(node, 'color', 'transparent'));
            }
          },
        }),
        this.button({
          className: 'dropdown-toggle',
          contents: this.ui.dropdownButtonContents('', this.options),
          tooltip: this.lang.color.more,
          data: {
            toggle: 'dropdown',
          },
        }),
        this.ui.dropdown({
          items: (backColor ? [
            '<div class="note-palette">',
              '<div class="note-palette-title">' + this.lang.color.background + '</div>',
              '<div>',
                '<button type="button" class="note-color-reset btn btn-light btn-default" data-event="backColor" data-value="transparent">',
                  this.lang.color.transparent,
                '</button>',
              '</div>',
              '<div class="note-holder" data-event="backColor"><!-- back colors --></div>',
              '<div>',
                '<button type="button" class="note-color-select btn btn-light btn-default" data-event="openPalette" data-value="backColorPicker-'+this.options.id+'">',
                  this.lang.color.cpSelect,
                '</button>',
                '<input type="color" id="backColorPicker-'+this.options.id+'" class="note-btn note-color-select-btn" value="' + this.options.colorButton.backColor + '" data-event="backColorPalette-'+this.options.id+'">',
              '</div>',
              '<div class="note-holder-custom" id="backColorPalette-'+this.options.id+'" data-event="backColor"></div>',
            '</div>',
          ].join('') : '') +
          (foreColor ? [
            '<div class="note-palette">',
              '<div class="note-palette-title">' + this.lang.color.foreground + '</div>',
              '<div>',
                '<button type="button" class="note-color-reset btn btn-light btn-default" data-event="removeFormat" data-value="foreColor">',
                  this.lang.color.resetToDefault,
                '</button>',
              '</div>',
              '<div class="note-holder" data-event="foreColor"><!-- fore colors --></div>',
              '<div>',
                '<button type="button" class="note-color-select btn btn-light btn-default" data-event="openPalette" data-value="foreColorPicker-'+this.options.id+'">',
                  this.lang.color.cpSelect,
                '</button>',
                '<input type="color" id="foreColorPicker-'+this.options.id+'" class="note-btn note-color-select-btn" value="' + this.options.colorButton.foreColor + '" data-event="foreColorPalette-'+this.options.id+'">',
              '</div>', // Fix missing Div, Commented to find easily if it's wrong
              '<div class="note-holder-custom" id="foreColorPalette-'+this.options.id+'" data-event="foreColor"></div>',
            '</div>',
          ].join('') : ''),
          callback: ($dropdown) => {
            findAll($dropdown, '.note-holder').forEach((holder) => {
              getHost().append(holder, this.ui.palette({
                colors: this.options.colors,
                colorsName: this.options.colorsName,
                eventName: getHost().getData(holder, 'event'),
                container: this.options.container,
                tooltip: this.options.tooltip,
              }).render());
            });
            /* TODO: do we have to record recent custom colors within cookies? */
            var customColors = [
              ['#FFFFFF', '#FFFFFF', '#FFFFFF', '#FFFFFF', '#FFFFFF', '#FFFFFF', '#FFFFFF', '#FFFFFF'],
            ];
            findAll($dropdown, '.note-holder-custom').forEach((holder) => {
              getHost().append(holder, this.ui.palette({
                colors: customColors,
                colorsName: customColors,
                eventName: getHost().getData(holder, 'event'),
                container: this.options.container,
                tooltip: this.options.tooltip,
              }).render());
            });
            findAll($dropdown, 'input[type=color]').forEach((item) => {
              setAttribute(item, 'aria-label', this.lang.color[item.id.startsWith('backColor') ? 'background' : 'foreground']);
              getHost().on(item, 'change', function(this: HTMLInputElement) {
                const [chip] = findAll($dropdown, `#${getHost().getData(this, 'event')} .note-color-btn`);
                if (chip) {
                  paintChip(chip, this.value.toUpperCase());
                  getHost().trigger(chip, 'click');
                }
              });
            });
          },
          click: (event) => {
            event.stopPropagation();

            const button: Element = event.target;
            const eventName = getHost().getData(button, 'event');
            const value = attributeOf(button, 'data-value');

            if (eventName === 'openPalette') {
              // All editors of the page have the class, but the ids are of this one.
              const menu = `.${className} .note-dropdown-menu`;
              const pickers = document.querySelectorAll<HTMLInputElement>(`${menu} #${value}`);
              const palette = pickers.length
                ? document.querySelector(`${menu} #${getHost().getData(pickers[0], 'event')} .note-color-row`)
                : null;
              const chip = palette && lists.last(findAll([palette], '.note-color-btn'));

              // Shift palette chips
              if (chip) {
                paintChip(chip, pickers[0].value);
                palette.insertBefore(chip, palette.firstChild);
              }
              getHost().trigger(pickers, 'click');
            } else {
              if (lists.contains(['backColor', 'foreColor'], eventName)) {
                const key = eventName === 'backColor' ? 'background-color' : 'color';
                const group = button.closest('.note-color');

                if (group && value !== undefined) {
                  findAll([group], '.note-recent-color').forEach((node) => setStyle(node, key, value));
                  findAll([group], '.note-current-color-button').forEach((node) => node.setAttribute('data-' + eventName, value));
                }
              }
              this.context.invoke('editor.' + eventName, value);
            }
          },
        }),
      ],
    }).render();
  }

  addToolbarButtons(): void {
    this.context.memo('button.style', () => {
      return this.ui.buttonGroup([
        this.button({
          className: 'dropdown-toggle',
          contents: this.ui.dropdownButtonContents(
            this.ui.icon(this.options.icons.magic), this.options
          ),
          tooltip: this.lang.style.style,
          data: {
            toggle: 'dropdown',
          },
        }),
        this.ui.dropdown({
          className: 'dropdown-style',
          items: this.options.styleTags,
          title: this.lang.style.style,
          template: (item: string | StyleTag) => {
            // TBD: need to be simplified
            if (typeof item === 'string') {
              item = {
                tag: item,
                title: (Object.prototype.hasOwnProperty.call(this.lang.style, item) ? this.lang.style[item as keyof LangInfo['style']] : item),
              };
            }

            const tag = item.tag;
            const title = item.title;
            const style = item.style ? ' style="' + item.style + '" ' : '';
            const className = item.className ? ' class="' + item.className + '"' : '';

            return '<' + tag + style + className + '>' + title + '</' + tag + '>';
          },
          click: this.context.createInvokeHandler('editor.formatBlock'),
        }),
      ]).render();
    });

    for (let styleIdx = 0, styleLen = this.options.styleTags.length; styleIdx < styleLen; styleIdx++) {
      const item = this.options.styleTags[styleIdx];
      const isPlain = typeof item === 'string';
      const tag = isPlain ? item : item.tag;

      // Several objects may share a tag, so they do not replace a button.
      if (!isPlain && this.context.memo('button.style.' + tag)) {
        continue;
      }

      this.context.memo('button.style.' + tag, () => {
        return this.button({
          className: 'note-btn-style-' + tag,
          contents: '<div data-value="' + tag + '">' + tag.toUpperCase() + '</div>',
          tooltip: isPlain ? this.lang.style[item as keyof LangInfo['style']] : item.title,
          click: isPlain ? this.context.createInvokeHandler('editor.formatBlock') : (event) => {
            event.preventDefault();
            // formatBlock takes the class from the target
            const target = document.createElement(tag);
            addClass(target, item.className);
            this.context.invoke('editor.formatBlock', item.value || tag, getHost().wrap(target));
          },
        }).render();
      });
    }

    this.context.memo('button.bold', () => {
      return this.button({
        className: 'note-btn-bold',
        contents: this.ui.icon(this.options.icons.bold),
        tooltip: this.lang.font.bold + this.representShortcut('bold'),
        click: this.context.createInvokeHandlerAndUpdateState('editor.bold'),
      }).render();
    });

    this.context.memo('button.italic', () => {
      return this.button({
        className: 'note-btn-italic',
        contents: this.ui.icon(this.options.icons.italic),
        tooltip: this.lang.font.italic + this.representShortcut('italic'),
        click: this.context.createInvokeHandlerAndUpdateState('editor.italic'),
      }).render();
    });

    this.context.memo('button.underline', () => {
      return this.button({
        className: 'note-btn-underline',
        contents: this.ui.icon(this.options.icons.underline),
        tooltip: this.lang.font.underline + this.representShortcut('underline'),
        click: this.context.createInvokeHandlerAndUpdateState('editor.underline'),
      }).render();
    });

    this.context.memo('button.clear', () => {
      return this.button({
        contents: this.ui.icon(this.options.icons.eraser),
        tooltip: this.lang.font.clear + this.representShortcut('removeFormat'),
        click: this.context.createInvokeHandler('editor.removeFormat'),
      }).render();
    });

    this.context.memo('button.strikethrough', () => {
      return this.button({
        className: 'note-btn-strikethrough',
        contents: this.ui.icon(this.options.icons.strikethrough),
        tooltip: this.lang.font.strikethrough + this.representShortcut('strikethrough'),
        click: this.context.createInvokeHandlerAndUpdateState('editor.strikethrough'),
      }).render();
    });

    this.context.memo('button.superscript', () => {
      return this.button({
        className: 'note-btn-superscript',
        contents: this.ui.icon(this.options.icons.superscript),
        tooltip: this.lang.font.superscript,
        click: this.context.createInvokeHandlerAndUpdateState('editor.superscript'),
      }).render();
    });

    this.context.memo('button.subscript', () => {
      return this.button({
        className: 'note-btn-subscript',
        contents: this.ui.icon(this.options.icons.subscript),
        tooltip: this.lang.font.subscript,
        click: this.context.createInvokeHandlerAndUpdateState('editor.subscript'),
      }).render();
    });

    this.context.memo('button.fontname', () => {
      const styleInfo: StyleInfo = this.context.invoke('editor.currentStyle');

      if (this.options.addDefaultFonts) {
        // Add 'default' fonts into the fontnames array if not exist
        (styleInfo['font-family'].split(',') as string[]).forEach((fontname) => {
          fontname = fontname.trim().replace(/['"]+/g, '');
          if (this.isFontDeservedToAdd(fontname)) {
            if (this.options.fontNames.indexOf(fontname) === -1) {
              this.options.fontNames.push(fontname);
            }
          }
        });
      }

      return this.ui.buttonGroup([
        this.button({
          className: 'dropdown-toggle',
          contents: this.ui.dropdownButtonContents(
            '<span class="note-current-fontname"></span>', this.options
          ),
          tooltip: this.lang.font.name,
          data: {
            toggle: 'dropdown',
          },
        }),
        this.ui.dropdownCheck({
          className: 'dropdown-fontname',
          checkClassName: this.options.icons.menuCheck,
          items: this.options.fontNames.filter(this.isFontInstalled.bind(this)),
          title: this.lang.font.name,
          template: (item: string) => {
            return '<span style="font-family: ' + env.validFontName(item) + '">' + item + '</span>';
          },
          click: this.context.createInvokeHandlerAndUpdateState('editor.fontName'),
        }),
      ]).render();
    });

    this.context.memo('button.fontsize', () => {
      return this.ui.buttonGroup([
        this.button({
          className: 'dropdown-toggle',
          contents: this.ui.dropdownButtonContents('<span class="note-current-fontsize"></span>', this.options),
          tooltip: this.lang.font.size,
          data: {
            toggle: 'dropdown',
          },
        }),
        this.ui.dropdownCheck({
          className: 'dropdown-fontsize',
          checkClassName: this.options.icons.menuCheck,
          items: this.options.fontSizes,
          title: this.lang.font.size,
          click: this.context.createInvokeHandlerAndUpdateState('editor.fontSize'),
        }),
      ]).render();
    });

    this.context.memo('button.fontsizeunit', () => {
      return this.ui.buttonGroup([
        this.button({
          className: 'dropdown-toggle',
          contents: this.ui.dropdownButtonContents('<span class="note-current-fontsizeunit"></span>', this.options),
          tooltip: this.lang.font.sizeunit,
          data: {
            toggle: 'dropdown',
          },
        }),
        this.ui.dropdownCheck({
          className: 'dropdown-fontsizeunit',
          checkClassName: this.options.icons.menuCheck,
          items: this.options.fontSizeUnits,
          title: this.lang.font.sizeunit,
          click: this.context.createInvokeHandlerAndUpdateState('editor.fontSizeUnit'),
        }),
      ]).render();
    });

    this.context.memo('button.color', () => {
      return this.colorPalette('note-color-all', this.lang.color.recent, true, true);
    });

    this.context.memo('button.forecolor', () => {
      return this.colorPalette('note-color-fore', this.lang.color.foreground, false, true);
    });

    this.context.memo('button.backcolor', () => {
      return this.colorPalette('note-color-back', this.lang.color.background, true, false);
    });

    this.context.memo('button.ul', () => {
      return this.button({
        contents: this.ui.icon(this.options.icons.unorderedlist),
        tooltip: this.lang.lists.unordered + this.representShortcut('insertUnorderedList'),
        click: this.context.createInvokeHandler('editor.insertUnorderedList'),
      }).render();
    });

    this.context.memo('button.ol', () => {
      return this.button({
        contents: this.ui.icon(this.options.icons.orderedlist),
        tooltip: this.lang.lists.ordered + this.representShortcut('insertOrderedList'),
        click: this.context.createInvokeHandler('editor.insertOrderedList'),
      }).render();
    });

    const justifyLeft = this.button({
      contents: this.ui.icon(this.options.icons.alignLeft),
      tooltip: this.lang.paragraph.left + this.representShortcut('justifyLeft'),
      click: this.context.createInvokeHandler('editor.justifyLeft'),
    });

    const justifyCenter = this.button({
      contents: this.ui.icon(this.options.icons.alignCenter),
      tooltip: this.lang.paragraph.center + this.representShortcut('justifyCenter'),
      click: this.context.createInvokeHandler('editor.justifyCenter'),
    });

    const justifyRight = this.button({
      contents: this.ui.icon(this.options.icons.alignRight),
      tooltip: this.lang.paragraph.right + this.representShortcut('justifyRight'),
      click: this.context.createInvokeHandler('editor.justifyRight'),
    });

    const justifyFull = this.button({
      contents: this.ui.icon(this.options.icons.alignJustify),
      tooltip: this.lang.paragraph.justify + this.representShortcut('justifyFull'),
      click: this.context.createInvokeHandler('editor.justifyFull'),
    });

    const outdent = this.button({
      contents: this.ui.icon(this.options.icons.outdent),
      tooltip: this.lang.paragraph.outdent + this.representShortcut('outdent'),
      click: this.context.createInvokeHandler('editor.outdent'),
    });

    const indent = this.button({
      contents: this.ui.icon(this.options.icons.indent),
      tooltip: this.lang.paragraph.indent + this.representShortcut('indent'),
      click: this.context.createInvokeHandler('editor.indent'),
    });

    // The toolbar calls each button with the context, so these must not
    // forward their arguments to render(), which would take it as $parent.
    this.context.memo('button.justifyLeft', () => justifyLeft.render());
    this.context.memo('button.justifyCenter', () => justifyCenter.render());
    this.context.memo('button.justifyRight', () => justifyRight.render());
    this.context.memo('button.justifyFull', () => justifyFull.render());
    this.context.memo('button.outdent', () => outdent.render());
    this.context.memo('button.indent', () => indent.render());

    this.context.memo('button.paragraph', () => {
      return this.ui.buttonGroup([
        this.button({
          className: 'dropdown-toggle',
          contents: this.ui.dropdownButtonContents(this.ui.icon(this.options.icons.alignLeft), this.options),
          tooltip: this.lang.paragraph.paragraph,
          data: {
            toggle: 'dropdown',
          },
        }),
        this.ui.dropdown([
          this.ui.buttonGroup({
            className: 'note-align',
            children: [justifyLeft, justifyCenter, justifyRight, justifyFull],
          }),
          this.ui.buttonGroup({
            className: 'note-list',
            children: [outdent, indent],
          }),
        ]),
      ]).render();
    });

    this.context.memo('button.height', () => {
      return this.ui.buttonGroup([
        this.button({
          className: 'dropdown-toggle',
          contents: this.ui.dropdownButtonContents(this.ui.icon(this.options.icons.textHeight), this.options),
          tooltip: this.lang.font.height,
          data: {
            toggle: 'dropdown',
          },
        }),
        this.ui.dropdownCheck({
          items: this.options.lineHeights,
          checkClassName: this.options.icons.menuCheck,
          className: 'dropdown-line-height',
          title: this.lang.font.height,
          click: this.context.createInvokeHandler('editor.lineHeight'),
        }),
      ]).render();
    });

    this.context.memo('button.table', () => {
      return this.ui.buttonGroup([
        this.button({
          className: 'dropdown-toggle',
          contents: this.ui.dropdownButtonContents(this.ui.icon(this.options.icons.table), this.options),
          tooltip: this.lang.table.table,
          data: {
            toggle: 'dropdown',
          },
        }),
        this.ui.dropdown({
          title: this.lang.table.table,
          className: 'note-table',
          items: [
            '<div class="note-dimension-picker">',
              '<div class="note-dimension-picker-mousecatcher" data-event="insertTable" data-value="1x1"></div>',
              '<div class="note-dimension-picker-highlighted"></div>',
              '<div class="note-dimension-picker-unhighlighted"></div>',
            '</div>',
            '<div class="note-dimension-display">1 x 1</div>',
          ].join(''),
        }),
      ], {
        callback: ($node) => {
          const catchers = findAll($node, '.note-dimension-picker-mousecatcher');
          catchers.forEach((catcher) => setStyles(catcher, {
            width: this.options.insertTableMaxSize.col + 'em',
            height: this.options.insertTableMaxSize.row + 'em',
          }));
          getHost().on(catchers, 'mousedown', (event) => event.preventDefault()); // keep the caret in the editor
          getHost().on(catchers, 'mouseup', this.context.createInvokeHandler('editor.insertTable'));
          getHost().on(catchers, 'mousemove', this.tableMoveHandler.bind(this));
        },
      }).render();
    });

    this.context.memo('button.link', () => {
      return this.button({
        contents: this.ui.icon(this.options.icons.link),
        tooltip: this.lang.link.link + this.representShortcut('linkDialog.show'),
        click: this.context.createInvokeHandler('linkDialog.show'),
      }).render();
    });

    this.context.memo('button.picture', () => {
      return this.button({
        contents: this.ui.icon(this.options.icons.picture),
        tooltip: this.lang.image.image,
        click: this.context.createInvokeHandler('imageDialog.show'),
      }).render();
    });

    this.context.memo('button.video', () => {
      return this.button({
        contents: this.ui.icon(this.options.icons.video),
        tooltip: this.lang.video.video,
        click: this.context.createInvokeHandler('videoDialog.show'),
      }).render();
    });

    this.context.memo('button.hr', () => {
      return this.button({
        contents: this.ui.icon(this.options.icons.minus),
        tooltip: this.lang.hr.insert + this.representShortcut('insertHorizontalRule'),
        click: this.context.createInvokeHandler('editor.insertHorizontalRule'),
      }).render();
    });

    this.context.memo('button.fullscreen', () => {
      return this.button({
        className: 'btn-fullscreen note-codeview-keep',
        contents: this.ui.icon(this.options.icons.arrowsAlt),
        tooltip: this.lang.options.fullscreen,
        click: this.context.createInvokeHandler('fullscreen.toggle'),
      }).render();
    });

    this.context.memo('button.codeview', () => {
      return this.button({
        className: 'btn-codeview note-codeview-keep',
        contents: this.ui.icon(this.options.icons.code),
        tooltip: this.lang.options.codeview,
        click: this.context.createInvokeHandler('codeview.toggle'),
      }).render();
    });

    this.context.memo('button.redo', () => {
      return this.button({
        contents: this.ui.icon(this.options.icons.redo),
        tooltip: this.lang.history.redo + this.representShortcut('redo'),
        click: this.context.createInvokeHandler('editor.redo'),
      }).render();
    });

    this.context.memo('button.undo', () => {
      return this.button({
        contents: this.ui.icon(this.options.icons.undo),
        tooltip: this.lang.history.undo + this.representShortcut('undo'),
        click: this.context.createInvokeHandler('editor.undo'),
      }).render();
    });

    this.context.memo('button.help', () => {
      return this.button({
        contents: this.ui.icon(this.options.icons.question),
        tooltip: this.lang.options.help,
        click: this.context.createInvokeHandler('helpDialog.show'),
      }).render();
    });
  }

  /**
   * image: [
   *   ['imageResize', ['resizeFull', 'resizeHalf', 'resizeQuarter', 'resizeNone']],
   *   ['float', ['floatLeft', 'floatRight', 'floatNone']],
   *   ['remove', ['removeMedia']],
   * ],
   */
  addImagePopoverButtons(): void {
    // Image Size Buttons
    this.context.memo('button.resizeFull', () => {
      return this.button({
        contents: '<span class="note-fontsize-10">100%</span>',
        tooltip: this.lang.image.resizeFull,
        click: this.context.createInvokeHandler('editor.resize', '1'),
      }).render();
    });
    this.context.memo('button.resizeHalf', () => {
      return this.button({
        contents: '<span class="note-fontsize-10">50%</span>',
        tooltip: this.lang.image.resizeHalf,
        click: this.context.createInvokeHandler('editor.resize', '0.5'),
      }).render();
    });
    this.context.memo('button.resizeQuarter', () => {
      return this.button({
        contents: '<span class="note-fontsize-10">25%</span>',
        tooltip: this.lang.image.resizeQuarter,
        click: this.context.createInvokeHandler('editor.resize', '0.25'),
      }).render();
    });
    this.context.memo('button.resizeNone', () => {
      return this.button({
        contents: this.ui.icon(this.options.icons.rollback),
        tooltip: this.lang.image.resizeNone,
        click: this.context.createInvokeHandler('editor.resize', '0'),
      }).render();
    });

    // Float Buttons
    this.context.memo('button.floatLeft', () => {
      return this.button({
        contents: this.ui.icon(this.options.icons.floatLeft),
        tooltip: this.lang.image.floatLeft,
        click: this.context.createInvokeHandler('editor.floatMe', 'left'),
      }).render();
    });

    this.context.memo('button.floatRight', () => {
      return this.button({
        contents: this.ui.icon(this.options.icons.floatRight),
        tooltip: this.lang.image.floatRight,
        click: this.context.createInvokeHandler('editor.floatMe', 'right'),
      }).render();
    });

    this.context.memo('button.floatNone', () => {
      return this.button({
        contents: this.ui.icon(this.options.icons.rollback),
        tooltip: this.lang.image.floatNone,
        click: this.context.createInvokeHandler('editor.floatMe', 'none'),
      }).render();
    });

    // Remove Buttons
    this.context.memo('button.removeMedia', () => {
      return this.button({
        contents: this.ui.icon(this.options.icons.trash),
        tooltip: this.lang.image.remove,
        click: this.context.createInvokeHandler('editor.removeMedia'),
      }).render();
    });
  }

  addLinkPopoverButtons(): void {
    this.context.memo('button.linkDialogShow', () => {
      return this.button({
        contents: this.ui.icon(this.options.icons.link),
        tooltip: this.lang.link.edit,
        click: this.context.createInvokeHandler('linkDialog.show'),
      }).render();
    });

    this.context.memo('button.unlink', () => {
      return this.button({
        contents: this.ui.icon(this.options.icons.unlink),
        tooltip: this.lang.link.unlink,
        click: this.context.createInvokeHandler('editor.unlink'),
      }).render();
    });
  }

  /**
   * table : [
   *  ['add', ['addRowDown', 'addRowUp', 'addColLeft', 'addColRight']],
   *  ['merge', ['mergeCells', 'splitCell']],
   *  ['delete', ['deleteRow', 'deleteCol', 'deleteTable']]
   * ],
   */
  addTablePopoverButtons(): void {
    this.context.memo('button.addRowUp', () => {
      return this.button({
        className: 'btn-md',
        contents: this.ui.icon(this.options.icons.rowAbove),
        tooltip: this.lang.table.addRowAbove,
        click: this.context.createInvokeHandler('editor.addRow', 'top'),
      }).render();
    });
    this.context.memo('button.addRowDown', () => {
      return this.button({
        className: 'btn-md',
        contents: this.ui.icon(this.options.icons.rowBelow),
        tooltip: this.lang.table.addRowBelow,
        click: this.context.createInvokeHandler('editor.addRow', 'bottom'),
      }).render();
    });
    this.context.memo('button.addColLeft', () => {
      return this.button({
        className: 'btn-md',
        contents: this.ui.icon(this.options.icons.colBefore),
        tooltip: this.lang.table.addColLeft,
        click: this.context.createInvokeHandler('editor.addCol', 'left'),
      }).render();
    });
    this.context.memo('button.addColRight', () => {
      return this.button({
        className: 'btn-md',
        contents: this.ui.icon(this.options.icons.colAfter),
        tooltip: this.lang.table.addColRight,
        click: this.context.createInvokeHandler('editor.addCol', 'right'),
      }).render();
    });
    this.context.memo('button.mergeCells', () => {
      return this.button({
        className: 'btn-md note-btn-merge-cells',
        contents: this.ui.icon(this.options.icons.mergeCells!),
        tooltip: this.lang.table.mergeCells,
        click: this.context.createInvokeHandler('editor.mergeCells'),
      }).render();
    });
    this.context.memo('button.splitCell', () => {
      return this.button({
        className: 'btn-md note-btn-split-cell',
        contents: this.ui.icon(this.options.icons.splitCell!),
        tooltip: this.lang.table.splitCell,
        click: this.context.createInvokeHandler('editor.splitCell'),
      }).render();
    });
    this.context.memo('button.deleteRow', () => {
      return this.button({
        className: 'btn-md',
        contents: this.ui.icon(this.options.icons.rowRemove),
        tooltip: this.lang.table.delRow,
        click: this.context.createInvokeHandler('editor.deleteRow'),
      }).render();
    });
    this.context.memo('button.deleteCol', () => {
      return this.button({
        className: 'btn-md',
        contents: this.ui.icon(this.options.icons.colRemove),
        tooltip: this.lang.table.delCol,
        click: this.context.createInvokeHandler('editor.deleteCol'),
      }).render();
    });
    this.context.memo('button.deleteTable', () => {
      return this.button({
        className: 'btn-md',
        contents: this.ui.icon(this.options.icons.trash),
        tooltip: this.lang.table.delTable,
        click: this.context.createInvokeHandler('editor.deleteTable'),
      }).render();
    });
  }

  build($container: JQuery, groups: (ToolbarGroup | [button: string] | string)[]): void {
    for (let groupIdx = 0, groupLen = groups.length; groupIdx < groupLen; groupIdx++) {
      const group = groups[groupIdx];
      const groupName = Array.isArray(group) ? group[0] : group;
      const buttons = Array.isArray(group) ? ((group.length === 1) ? [group[0]] : group[1]) : [group];

      const $group = this.ui.buttonGroup({
        className: 'note-' + groupName,
      }).render();

      for (let idx = 0, len = buttons.length; idx < len; idx++) {
        const btn = this.context.memo('button.' + buttons[idx]);
        if (btn) {
          getHost().append($group[0], typeof btn === 'function' ? btn(this.context) : btn);
        }
      }
      getHost().appendTo($group, $container);
    }
  }

  /** Shows the current value on its button, and says it if no tooltip names the button. */
  showCurrent($value: JQuery, name: string, value: string | number = ''): void {
    Array.from($value).forEach((node) => {
      node.textContent = value as string; // null empties it
      if (!this.options.tooltip) {
        node.closest('button')?.setAttribute('aria-label', `${name} ${value}`.trim());
      }
    });
  }

  /**
   * @param {jQuery} [$container]
   */
  updateCurrentStyle($container?: JQuery): void {
    const $cont = $container || this.$toolbar;

    const styleInfo: StyleInfo = this.context.invoke('editor.currentStyle');
    this.updateBtnStates($cont, {
      '.note-btn-bold': () => {
        return styleInfo['font-bold'] === 'bold';
      },
      '.note-btn-italic': () => {
        return styleInfo['font-italic'] === 'italic';
      },
      '.note-btn-underline': () => {
        return styleInfo['font-underline'] === 'underline';
      },
      '.note-btn-subscript': () => {
        return styleInfo['font-subscript'] === 'subscript';
      },
      '.note-btn-superscript': () => {
        return styleInfo['font-superscript'] === 'superscript';
      },
      '.note-btn-strikethrough': () => {
        return styleInfo['font-strikethrough'] === 'strikethrough';
      },
    });

    if (styleInfo['font-family']) {
      const fontNames: string[] = styleInfo['font-family'].split(',').map((name: string) => {
        return name.replace(/[\'\"]/g, '')
          .replace(/\s+$/, '')
          .replace(/^\s+/, '');
      });
      // A later font in the stack isn't in use just because it's in the menu.
      let fontName = lists.find(fontNames, this.isFontInstalled.bind(this)) || '';
      if (fontName && !this.options.addDefaultFonts) {
        const family = fontName.toLowerCase();
        fontName = this.options.fontNames.find((name) => name.toLowerCase() === family) || '';
      }

      // always compare strings, as the data may be a number
      checkItems(findAll($cont, '.dropdown-fontname a'), (value) => String(value) === String(fontName));
      const currents = findAll($cont, '.note-current-fontname');
      currents.forEach((node) => setStyle(node, 'font-family', fontName));
      this.showCurrent(getHost().wrap(currents), this.lang.font.name, fontName);
    }

    if (styleInfo['font-size']) {
      const fontSize = styleInfo['font-size'];
      // compare numbers, as an entry may be written like 2.0
      checkItems(findAll($cont, '.dropdown-fontsize a'), (value) => Number(value) === fontSize);
      this.showCurrent(find($cont, '.note-current-fontsize'), this.lang.font.size, fontSize);

      const fontSizeUnit = styleInfo['font-size-unit'];
      checkItems(findAll($cont, '.dropdown-fontsizeunit a'), (value) => String(value) === String(fontSizeUnit));
      this.showCurrent(find($cont, '.note-current-fontsizeunit'), this.lang.font.sizeunit, fontSizeUnit?.[0]);
    }

    if (styleInfo['line-height']) {
      const lineHeight = styleInfo['line-height'];
      checkItems(findAll($cont, '.dropdown-line-height a'), (value) => (
        // the style may have 2 for the entry 2.0
        String(value) === String(lineHeight) || Number(String(value)) === Number(lineHeight)
      ));
      findAll($cont, '.note-current-line-height').forEach((node) => {
        node.textContent = lineHeight;
      });
    }
  }

  updateBtnStates($container: JQuery, infos: Record<string, () => boolean>): void {
    Object.keys(infos).forEach((selector) => {
      this.ui.toggleBtnActive(getHost().find($container, selector), infos[selector]());
    });
  }

  tableMoveHandler(event: JQuery.TriggeredEvent): void {
    const PX_PER_EM = 18;
    const picker = event.target.parentNode as HTMLElement; // target is mousecatcher
    const dimensionDisplay = picker.nextElementSibling;
    const catchers = findAll([picker], '.note-dimension-picker-mousecatcher');
    const highlighted = findAll([picker], '.note-dimension-picker-highlighted');
    const unhighlighted = findAll([picker], '.note-dimension-picker-unhighlighted');

    let posOffset;
    // HTML5 with jQuery - e.offsetX is undefined in Firefox
    if (event.offsetX === undefined) {
      const posCatcher = offsetOf(event.target);
      posOffset = {
        x: event.pageX! - posCatcher.left,
        y: event.pageY! - posCatcher.top,
      };
    } else {
      posOffset = {
        x: event.offsetX,
        y: event.offsetY!,
      };
    }

    const dim = {
      c: Math.ceil(posOffset.x / PX_PER_EM) || 1,
      r: Math.ceil(posOffset.y / PX_PER_EM) || 1,
    };

    highlighted.forEach((node) => setStyles(node, { width: dim.c + 'em', height: dim.r + 'em' }));
    catchers.forEach((node) => getHost().setData(node, 'value', dim.c + 'x' + dim.r));

    if (dim.c > 3 && dim.c < this.options.insertTableMaxSize.col) {
      unhighlighted.forEach((node) => setStyle(node, 'width', dim.c + 1 + 'em'));
    }

    if (dim.r > 3 && dim.r < this.options.insertTableMaxSize.row) {
      unhighlighted.forEach((node) => setStyle(node, 'height', dim.r + 1 + 'em'));
    }

    if (dimensionDisplay) {
      dimensionDisplay.textContent = dim.c + ' x ' + dim.r;
    }
  }
}
