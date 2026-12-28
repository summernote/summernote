import { discard, setContents } from '@summernote/core/contents';
import { hide } from '@summernote/core/css';
import { parseMarkup } from '@summernote/core/markup';
import { getHost } from '@summernote/editor/host';
import { setAttribute } from '@summernote/core/attributes';
import renderer from '@summernote/editor/renderer';
import { addKeyboard, updateTabStop } from './keyboard';
import type {
  ButtonOptions,
  CheckboxOptions,
  DialogOptions,
  DropdownOptions,
  EventHandler,
  PaletteOptions,
  PopoverOptions,
  Settings,
  UI,
} from '@summernote/editor/types';

type Container = Settings['container'] | undefined;

/** What a style has of its own: class names, pieces of markup and drivers of its widgets. */
export interface StyleAdapter {
  classes: {
    editor: string;
    toolbar: string;
    editable: string;
    buttonGroup: string;
    button: string;
    swatch: string;
    checkbox: string;
  };

  /** The element of a dropdown, without its closing tag. */
  dropdown: string;
  dropdownCheck: string;
  /** An item without its content, which goes into the link. */
  dropdownItem(attributes: string): string;
  /** Whether the buttons with a dropdown need the icon of a caret. */
  caret: boolean;

  /** The class names of a dialog, and what those of its parts start with. */
  modal: string;
  modalPart: string;
  /** Around the content of a dialog. */
  modalWrapper: [open: string, close: string];
  modalHeader(title: string, closeLabel: string): string;

  /** The arrow comes first. */
  popover: string;
  placePopover(popover: HTMLElement, direction: string): void;

  /** Attributes of the label and the input of a checkbox, and what is before its text. */
  checkbox(text: string): { label: string; input: string; gap: string };

  /** The attribute from which the tooltip of a color takes its text. */
  swatchTitle: string;
  /** Whether a palette that does not say so shows tooltips. */
  swatchTooltips: boolean;

  addTooltip(button: HTMLElement, title: string, container: Container, isToggle: boolean): void;
  addSwatchTooltips(palette: HTMLElement, container: Container): void;
  /** Lets the button open the dropdown next to it, unless the page does so. */
  addDropdown?(button: HTMLElement, container: Container): void;
  /** Called with the links of a dropdown that has a list of items. */
  bindItems?(dropdown: HTMLElement, links: HTMLElement[], options: DropdownOptions): void;
  addModal?(dialog: HTMLElement, options: DialogOptions): void;
  onModal(dialogs: HTMLElement[], event: 'shown' | 'hidden', handler: EventHandler): void;
  toggleModal(dialogs: HTMLElement[], method: 'show' | 'hide'): void;
}

const icon = function(iconClassName: string, tagName?: string): string {
  if (iconClassName.match(/^</)) {
    return iconClassName;
  }
  tagName = tagName || 'i';
  return '<' + tagName + ' class="' + iconClassName + '"></' + tagName + '>';
};

const div = (className: string, attributes = '') => renderer.create(`<div class="${className}"${attributes}></div>`);

/** Creates `$.summernote.ui_template` of a style. */
export default function createUI(style: StyleAdapter): (options: Settings) => UI {
  const { classes } = style;
  const editableAttributes = ' contentEditable="true" role="textbox" aria-multiline="true"';
  const output = '<output class="note-status-output" role="status" aria-live="polite"></output>';

  const editor = div(classes.editor);
  const toolbar = renderer.create(`<div class="${classes.toolbar}" role="toolbar"></div>`, addKeyboard);
  const editingArea = div('note-editing-area');
  const codable = renderer.create('<textarea class="note-codable" aria-multiline="true"></textarea>');
  const editable = div(classes.editable, editableAttributes);
  const statusbar = renderer.create([
    output,
    '<div class="note-statusbar" role="status">',
      '<div class="note-resizebar" aria-label="Resize">',
        '<div class="note-icon-bar"></div>',
        '<div class="note-icon-bar"></div>',
        '<div class="note-icon-bar"></div>',
      '</div>',
    '</div>',
  ].join(''));
  const airEditor = div('note-editor note-airframe');
  const airEditable = renderer.create(`<div class="note-editable"${editableAttributes}></div>${output}`);
  const buttonGroup = div(classes.buttonGroup);

  const createDropdown = (markup: string, isCheck: boolean) => renderer.create<DropdownOptions>(markup, (node, options) => {
    if (Array.isArray(options.items)) {
      const links: HTMLElement[] = [];
      setContents(node, '');
      options.items.forEach((item) => {
        const value = typeof item === 'string' ? item : item.value || '';
        const option = typeof item === 'object' && !isCheck ? item.option : undefined;
        const content = options.template ? options.template(item) : item;

        const contents = parseMarkup(style.dropdownItem([
          `data-value="${value}" aria-label="${value}"`,
          option !== undefined ? `data-option="${option}"` : '',
          isCheck ? 'role="menuitemradio" aria-checked="false"' : 'role="menuitem"',
        ].join(' ')));
        const link = contents.querySelector('a')!;
        getHost().setContents(link, isCheck ? [icon(options.checkClassName!), ' ', content] : content);
        links.push(link);
        node.appendChild(contents);
      });
      style.bindItems?.(node, links, options);
    } else {
      getHost().setContents(node, options.items);
    }
    // Only a list of items is a menu, as others hold groups, palettes and such.
    node.setAttribute('role', Array.isArray(options.items) ? 'menu' : 'group');
    setAttribute(node, 'aria-label', options.title);

    if (options.codeviewKeepButton) {
      node.classList.add('note-codeview-keep');
    }
  });

  const dialog = renderer.create<DialogOptions>(
    `<div class="${style.modal}" aria-hidden="false" tabindex="-1" role="dialog"></div>`,
    (node, options) => {
      const part = (name: string, content?: string) => `<div class="${style.modalPart}${name}">${content}</div>`;
      const [open, close] = style.modalWrapper;

      if (options.fade) {
        node.classList.add('fade');
      }
      setAttribute(node, 'aria-label', options.title);
      getHost().setContents(node, open + part('content', [
        options.title ? part('header', style.modalHeader(options.title, options.lang?.modal?.close ?? 'Close')) : '',
        part('body', options.body),
        options.footer ? part('footer', options.footer) : '',
      ].join('')) + close);
      style.addModal?.(node, options);
    }
  );

  const popover = renderer.create<PopoverOptions>(style.popover, (node, options) => {
    style.placePopover(node, options.direction !== undefined ? options.direction : 'bottom');
    // `contents` replaces the arrow as well
    if (options.hideArrow && node.firstElementChild) {
      hide(node.firstElementChild as HTMLElement);
    }
  });

  const checkbox = renderer.create<CheckboxOptions>(`<div class="${classes.checkbox}"></div>`, (node, options) => {
    const text = options.text || '';
    const { label, input, gap } = style.checkbox(text);
    const id = options.id ? `note-${options.id}` : '';
    getHost().setContents(node, [
      `<label${label}${id && ` for="${id}"`}>`,
        `<input type="checkbox"${input}${id && ` id="${id}"`}${options.checked ? ' checked' : ''}`,
        ` aria-checked="${options.checked ? 'true' : 'false'}"/>`,
        gap + text,
      '</label>',
    ].join(''));
  });

  return (editorOptions) => ({
    editor,
    toolbar,
    editingArea,
    codable,
    editable,
    statusbar,
    airEditor,
    airEditable,
    buttonGroup,
    dropdown: createDropdown(style.dropdown, false),
    dropdownCheck: createDropdown(style.dropdownCheck, true),
    dropdownButtonContents: (contents, options) => (
      style.caret ? contents + ' ' + icon(options.icons.caret, 'span') : contents
    ),
    dialog,
    popover,
    checkbox,
    icon,
    options: editorOptions,

    palette: renderer.create<PaletteOptions>('<div class="note-color-palette"></div>', (node, options) => {
      setContents(node, options.colors.map((colors, row) => (
        '<div class="note-color-row">' + colors.map((color, col) => {
          const name = options.colorsName[row][col];
          return `<button type="button" class="${classes.swatch}" style="background-color:${color}"` +
            ` data-event="${options.eventName}" data-value="${color}" ${style.swatchTitle}="${name}"` +
            ` aria-label="${name}" data-toggle="button" tabindex="-1"></button>`;
        }).join('') + '</div>'
      )).join(''));

      if (options.tooltip ?? style.swatchTooltips) {
        style.addSwatchTooltips(node, options.container || editorOptions.container);
      }
    }),

    button: renderer.create<ButtonOptions>(
      `<button type="button" class="${classes.button}" tabindex="-1"></button>`,
      (node, options = {}) => {
        const isToggle = options.data?.toggle === 'dropdown';
        const container = options.container || editorOptions.container;
        // Lite: a click hides the tooltip before the dropdown stops the event.
        if (options.tooltip) {
          style.addTooltip(node, options.tooltip, container, isToggle);
        }
        if (isToggle) {
          node.setAttribute('aria-expanded', 'false');
          style.addDropdown?.(node, container);
        }
        if (options.codeviewButton || options.codeviewKeepButton) {
          node.classList.add('note-codeview-keep');
        }
      }
    ),

    toggleBtn($btn, isEnable) {
      const buttons = Array.from($btn);
      buttons.forEach((button) => {
        button.classList.toggle('disabled', !isEnable);
        setAttribute(button, 'disabled', isEnable ? null : 'disabled');
      });
      const toolbars = buttons.map((button) => button.closest('.note-toolbar'));
      new Set(toolbars).forEach((toolbar) => toolbar && updateTabStop([toolbar]));
    },

    updateTabStop: ($toolbar) => updateTabStop(Array.from($toolbar)),

    toggleBtnActive($btn, isActive) {
      // whatever is not a boolean switches the state
      const force = typeof isActive === 'boolean' ? isActive : undefined;
      Array.from($btn).forEach((button) => {
        button.setAttribute('aria-pressed', String(button.classList.toggle('active', force)));
      });
    },

    onDialogShown: ($dialog, handler) => style.onModal(Array.from($dialog), 'shown', handler),
    onDialogHidden: ($dialog, handler) => style.onModal(Array.from($dialog), 'hidden', handler),
    showDialog: ($dialog) => style.toggleModal(Array.from($dialog), 'show'),
    hideDialog: ($dialog) => style.toggleModal(Array.from($dialog), 'hide'),

    createLayout($note) {
      const $editor = (editorOptions.airMode
        ? airEditor([editingArea([codable(), airEditable()])])
        : editorOptions.toolbarPosition === 'bottom'
          ? editor([editingArea([codable(), editable()]), toolbar(), statusbar()])
          : editor([toolbar(), editingArea([codable(), editable()]), statusbar()])
      ).render();

      const editorNode = $editor[0];
      const find = (selector: string) => getHost().wrap(editorNode.querySelectorAll<HTMLElement>(selector));

      const note = $note[$note.length - 1];
      note?.parentNode?.insertBefore(editorNode, note.nextSibling);

      return {
        note: $note,
        editor: $editor,
        toolbar: find('.note-toolbar'),
        editingArea: find('.note-editing-area'),
        editable: find('.note-editable'),
        codable: find('.note-codable'),
        statusbar: find('.note-statusbar'),
      };
    },

    removeLayout($note, layoutInfo) {
      const notes = Array.from($note);
      const markup = layoutInfo.editable[0]?.innerHTML;
      notes.forEach((note) => getHost().setContents(note, markup));
      discard(Array.from(layoutInfo.editor));
      notes.forEach((note) => getHost().show(note));
    },
  });
}
