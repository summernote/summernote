import $ from 'jquery';
import '@/js/settings';
import createUI from '../shared/createUI';
import type { Settings, UI } from '@/js/types';

import './summernote-lite.scss';
import TooltipUI from './js/TooltipUI';
import DropdownUI from './js/DropdownUI';
import ModalUI from './js/ModalUI';
import createHelpers from './js/helpers';

const createShared = createUI({
  classes: {
    editor: 'note-editor note-frame',
    toolbar: 'note-toolbar',
    editable: 'note-editable',
    buttonGroup: 'note-btn-group',
    button: 'note-btn',
    swatch: 'note-btn note-color-btn',
    checkbox: 'checkbox',
  },

  dropdown: '<div class="note-dropdown-menu" role="list">',
  dropdownCheck: '<div class="note-dropdown-menu note-check" role="list">',
  dropdownItem: (value, attributes) => (
    `<a class="note-dropdown-item" href="#" ${attributes} role="listitem" aria-label="${value}"></a>`
  ),
  caret: true,

  modal: 'note-modal',
  modalPart: 'note-modal-',
  modalWrapper: ['', ''],
  modalHeader: (title, closeLabel) => (
    `<button type="button" class="close" aria-label="${closeLabel}"><i class="note-icon-close" aria-hidden="true"></i></button>` +
    `<h4 class="note-modal-title">${title}</h4>`
  ),

  popover: [
    '<div class="note-popover bottom">',
      '<div class="note-popover-arrow"></div>',
      '<div class="popover-content note-children-container"></div>',
    '</div>',
  ].join(''),
  placePopover: ($popover, direction) => $popover.addClass(direction).hide(),

  checkbox: () => ({ label: '', input: ' role="checkbox"', gap: '' }),

  swatchTitle: 'data-title',
  swatchTooltips: true,

  addTooltip($button, title, container) {
    $button.attr({ 'aria-label': title });
    if (container && $(container as JQuery).length) {
      const tooltip = new TooltipUI($button, { title, container });
      $button.data('_lite_tooltip', tooltip).on('click', () => tooltip.hide());
    } else {
      console.warn('Summernote: Tooltip container not found, please set the container property for the Summernote Config, skipping tooltip initialization');
    }
  },
  addSwatchTooltips($palette, container) {
    if (container && $(container as JQuery).length) {
      $palette.find('.note-color-btn').each((idx, node) => {
        $(node).data('_lite_tooltip', new TooltipUI($(node), { container }));
      });
    } else {
      console.warn('Summernote: Tooltip container not found, skipping tooltip initialization for color buttons');
    }
  },
  addDropdown: ($button, container) => $button.data('_lite_dropdown', new DropdownUI($button, { container })),
  bindItems($dropdown, $links, { items, itemClick }) {
    $links.forEach(($link, idx) => $link.data('item', items![idx]));
    $dropdown.on('click', '> .note-dropdown-item', function(event) {
      const $link = $(this);
      const item = $link.data('item');

      if (item.click) {
        item.click($link);
      } else if (itemClick) {
        itemClick(event, item, $link.data('value'));
      }
    });
  },
  addModal: ($dialog, options) => $dialog.data('modal', new ModalUI($dialog, options)),
  onModal: ($dialog, event, handler) => $dialog.one(event === 'shown' ? 'note.modal.show' : 'note.modal.hide', handler),
  toggleModal: ($dialog, method) => $dialog.data('modal')[method](),
});

$.summernote = $.extend($.summernote, {
  ui_template: (options: Settings) => {
    const ui = createShared(options);
    return Object.assign({}, ui, createHelpers(ui), {
      removeLayout($note, layoutInfo) {
        ui.removeLayout($note, layoutInfo);
        $note.off('summernote'); // remove summernote custom event
      },
    } as Pick<UI, 'removeLayout'>);
  },
  interface: 'lite',
});
