import $ from 'jquery';
import '../../js/settings';
import { setAttribute } from '@summernote/core/attributes';
import { bootstrap, card, register, styleTags, TOOLTIP } from '../shared/bootstrap';
import { precedeBootstrap } from '../shared/keyboard';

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

/**
 * Native events that came by jQuery before. A handler may open the dialog again,
 * and what it waits for then is not the second half of the same event.
 */
const delivered = new WeakSet<Event>();
const setDelivered = (event: Event) => {
  delivered.add(event);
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
  placePopover: (popover, direction) => setAttribute(popover, 'data-popper-placement', direction),

  addTooltip(button, title, container, isToggle) {
    const Tooltip = nativeOf('Tooltip');

    setAttribute(button, 'title', title);
    setAttribute(button, 'aria-label', title);
    if (isToggle) {
      return; // an element has either a tooltip or a dropdown
    }
    if (Tooltip) {
      const tooltip = new Tooltip(button, { container: container || false, ...TOOLTIP });
      $(button).on('click', () => tooltip.hide());
    } else if ('tooltip' in $.fn) {
      bootstrap.addTooltip(button, title, container);
    }
  },
  addSwatchTooltips(palette, container) {
    const Tooltip = nativeOf('Tooltip');

    if (Tooltip) {
      new Tooltip(palette, { selector: '.note-color-btn', container: container || false, ...TOOLTIP });
    } else if ('tooltip' in $.fn) {
      bootstrap.addSwatchTooltips(palette, container);
    }
  },
  addDropdown(button) {
    button.removeAttribute('data-toggle');
    button.setAttribute('data-bs-toggle', 'dropdown');
    precedeBootstrap();
  },

  // Bootstrap triggers an event with jQuery and then natively, or only natively
  // if it does not see this jQuery. The first is in time for the page, whose own
  // handlers may count on ours to be done.
  onModal(dialogs, event, handler) {
    const name = `${event}.bs.modal`;

    dialogs.forEach((node) => {
      const run = (event: Event | JQuery.TriggeredEvent) => {
        if (delivered.has(event as Event)) {
          return;
        }
        if (!(event instanceof Event)) {
          node.addEventListener(name, setDelivered, { once: true });
        }
        $(node).off(name, run);
        node.removeEventListener(name, run);
        handler.call(node, event instanceof Event ? $.Event(event as unknown as string) : event);
      };
      $(node).on(name, run);
      node.addEventListener(name, run);
    });
  },
  toggleModal(dialogs, method) {
    const Modal = nativeOf('Modal');

    if (Modal) {
      dialogs.forEach((node) => {
        (Modal.getInstance(node) || new Modal(node))[method]();
      });
    } else if ('modal' in $.fn) {
      bootstrap.toggleModal(dialogs, method);
    } else if (method === 'show') {
      console.warn('Summernote: Bootstrap not found, so the dialog can not open. Load its script, or set window.bootstrap if it is part of a bundle');
    }
  },
});

$.summernote.options.styleTags = styleTags;
