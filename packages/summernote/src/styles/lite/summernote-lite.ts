import $ from 'jquery';
import '../../js/settings';
import { hide } from '@summernote/core/css';
import { getHost } from '@summernote/editor/host';
import { addClass, setAttribute } from '@summernote/core/attributes';
import createUI from '../shared/createUI';
import type { Settings, UI } from '@summernote/editor/types';

import './summernote-lite.scss';
import TooltipUI from './js/TooltipUI';
import DropdownUI, { closeOnOutsideClick } from './js/DropdownUI';
import ModalUI from './js/ModalUI';
import createHelpers from './js/helpers';

closeOnOutsideClick();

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

  dropdown: '<div class="note-dropdown-menu">',
  dropdownCheck: '<div class="note-dropdown-menu note-check">',
  dropdownItem: (attributes) => `<a class="note-dropdown-item" href="#" ${attributes}></a>`,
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
  placePopover(popover, direction) {
    addClass(popover, direction);
    hide(popover);
  },

  checkbox: () => ({ label: '', input: ' role="checkbox"', gap: '' }),

  swatchTitle: 'data-title',
  swatchTooltips: true,

  addTooltip(button, title, container) {
    setAttribute(button, 'aria-label', title);
    if (container && getHost().wrap(container).length) {
      const tooltip = new TooltipUI(button, { title, container });
      getHost().setData(button, '_lite_tooltip', tooltip);
      getHost().on(button, 'click', () => tooltip.hide());
    } else {
      console.warn('Summernote: Tooltip container not found, please set the container property for the Summernote Config, skipping tooltip initialization');
    }
  },
  addSwatchTooltips(palette, container) {
    if (container && getHost().wrap(container).length) {
      palette.querySelectorAll<HTMLElement>('.note-color-btn').forEach((node) => {
        getHost().setData(node, '_lite_tooltip', new TooltipUI(node, { container }));
      });
    } else {
      console.warn('Summernote: Tooltip container not found, skipping tooltip initialization for color buttons');
    }
  },
  addDropdown: (button, container) => getHost().setData(button, '_lite_dropdown', new DropdownUI(button, { container })),
  bindItems(dropdown, links, { items, itemClick }) {
    links.forEach((link, idx) => getHost().setData(link, 'item', items![idx]));
    getHost().delegate(dropdown, 'click', '> .note-dropdown-item', function(this: HTMLElement, event) {
      const item = getHost().getData(this, 'item');

      if (item.click) {
        item.click(getHost().wrap(this));
      } else if (itemClick) {
        itemClick(event, item, getHost().getData(this, 'value'));
      }
    });
  },
  addModal: (dialog, options) => getHost().setData(dialog, 'modal', new ModalUI(dialog, options)),
  onModal: (dialogs, event, handler) => $(dialogs).one(event === 'shown' ? 'note.modal.show' : 'note.modal.hide', handler),
  toggleModal: (dialogs, method) => getHost().getData(dialogs[0], 'modal')[method](),
});

$.summernote = $.extend($.summernote, {
  ui_template: (options: Settings) => {
    const ui = createShared(options);
    return Object.assign({}, ui, createHelpers(ui), {
      removeLayout($note, layoutInfo) {
        ui.removeLayout($note, layoutInfo);
        getHost().off($note, 'summernote'); // remove summernote custom event
      },
    } as Pick<UI, 'removeLayout'>);
  },
  interface: 'lite',
});
