import $ from 'jquery';
import '@/js/settings';
import { bootstrap, card, register, styleTags, TOOLTIP } from '../shared/bootstrap';

import './summernote-bs5.scss';

/**
 * Bootstrap 5 adds its plugins to jQuery only if it finds jQuery when it loads,
 * so its own classes come first. They are global unless a bundler loads them.
 */
const nativeOf = <Name extends keyof Bootstrap5>(name: Name): Bootstrap5[Name] | undefined => {
  const native = window.bootstrap?.[name];
  // Bootstrap 4 has a global of the same name with other classes
  return typeof native?.getInstance === 'function' ? native : undefined;
};

register('bs5', {
  ...bootstrap,
  classes: { ...card, button: 'note-btn btn btn-outline-secondary btn-sm' },
  modalHeader: (title, closeLabel) => (
    `<h4 class="modal-title">${title}</h4>` +
    `<button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="${closeLabel}"></button>`
  ),
  popover: [
    '<div class="note-popover popover bs-popover-auto show">',
      '<div class="popover-arrow"></div>',
      '<div class="popover-body note-popover-content note-children-container"></div>',
    '</div>',
  ].join(''),
  placePopover: ($popover, direction) => $popover.attr('data-popper-placement', direction),

  addTooltip($button, title, container, isToggle) {
    const Tooltip = nativeOf('Tooltip');

    $button.attr({ title, 'aria-label': title });
    if (isToggle) {
      return; // an element has either a tooltip or a dropdown
    }
    if (Tooltip) {
      const tooltip = new Tooltip($button[0], { container: container || false, ...TOOLTIP });
      $button.on('click', () => tooltip.hide());
    } else if ('tooltip' in $button) {
      bootstrap.addTooltip($button, title, container);
    }
  },
  addSwatchTooltips($palette, container) {
    const Tooltip = nativeOf('Tooltip');

    if (Tooltip) {
      new Tooltip($palette[0], { selector: '.note-color-btn', container: container || false, ...TOOLTIP });
    } else if ('tooltip' in $palette) {
      bootstrap.addSwatchTooltips($palette, container);
    }
  },
  addDropdown: ($button) => $button.removeAttr('data-toggle').attr('data-bs-toggle', 'dropdown'),

  onModal($dialog, event, handler) {
    if (nativeOf('Modal')) {
      // jQuery may not see the event, whose name is a type and a namespace to it
      $dialog.each((idx, node) => {
        node.addEventListener(`${event}.bs.modal`, (event) => handler.call(node, $.Event(event as unknown as string)), { once: true });
      });
    } else {
      bootstrap.onModal($dialog, event, handler);
    }
  },
  toggleModal($dialog, method) {
    const Modal = nativeOf('Modal');

    if (Modal) {
      $dialog.each((idx, node) => {
        (Modal.getInstance(node) || new Modal(node))[method]();
      });
    } else if ('modal' in $dialog) {
      bootstrap.toggleModal($dialog, method);
    } else if (method === 'show') {
      console.warn('Summernote: Bootstrap not found, so the dialog can not open. Load its script, or set window.bootstrap if it is part of a bundle');
    }
  },
});

$.summernote.options.styleTags = styleTags;
