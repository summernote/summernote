import $ from 'jquery';
import { addClass, setAttribute } from '@summernote/core/attributes';
import createUI, { type StyleAdapter } from './createUI';

export const TOOLTIP: BootstrapTooltipOptions = { trigger: 'hover', placement: 'bottom' };

/** What Bootstrap 4 and 5 have in common, and Bootstrap 3 for the most part. */
export const bootstrap = {
  dropdown: '<div class="note-dropdown-menu dropdown-menu">',
  dropdownCheck: '<div class="note-dropdown-menu dropdown-menu note-check">',
  dropdownItem: (attributes) => `<a class="dropdown-item" href="#" ${attributes}></a>`,
  caret: false,

  modal: 'modal note-modal',
  modalPart: 'modal-',
  modalWrapper: ['<div class="modal-dialog">', '</div>'],
  modalHeader: (title, closeLabel) => `<h4 class="modal-title">${title}</h4>` + closeButton(closeLabel),

  popover: [
    '<div class="note-popover popover in">',
      '<div class="arrow"></div>',
      '<div class="popover-content note-children-container"></div>',
    '</div>',
  ].join(''),
  placePopover: addClass,

  checkbox: (text) => ({
    label: ' class="form-check-label"',
    input: ` class="form-check-input" aria-label="${text}"`,
    gap: ' ',
  }),

  swatchTitle: 'title',
  swatchTooltips: false,

  addTooltip: (button, title, container) => {
    const $button = $(button);
    setAttribute(button, 'title', title);
    setAttribute(button, 'aria-label', title);
    $button.tooltip({ container, ...TOOLTIP })
      .on('click', () => $button.tooltip('hide'));
  },
  addSwatchTooltips: (palette, container) => {
    $(palette).tooltip({ selector: '.note-color-btn', container, ...TOOLTIP });
  },
  onModal: (dialogs, event, handler) => $(dialogs).one(`${event}.bs.modal`, handler),
  toggleModal: (dialogs, method) => $(dialogs).modal(method),
} satisfies Partial<StyleAdapter>;

/** The button that closes a dialog in Bootstrap 3 and 4. */
export function closeButton(label: string): string {
  return `<button type="button" class="close" data-dismiss="modal" aria-label="${label}"><span aria-hidden="true">&times;</span></button>`;
}

/** Makes the style the one of the page. */
export function register(name: string, style: StyleAdapter): void {
  $.summernote = $.extend($.summernote, {
    ui_template: createUI(style),
    interface: name,
  });
}

/** The class names of the frame and the styles of text since Bootstrap 4. */
export const card = {
  editor: 'note-editor note-frame card',
  toolbar: 'note-toolbar card-header',
  editable: 'note-editable card-block',
  buttonGroup: 'note-btn-group btn-group',
  swatch: 'note-color-btn',
  checkbox: 'form-check',
};

export const styleTags = [
  'p',
  { title: 'Blockquote', tag: 'blockquote', className: 'blockquote', value: 'blockquote' },
  'pre', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
];
