import $ from 'jquery';
import '@/js/settings';
import { bootstrap, card, register, styleTags } from '../shared/bootstrap';

import './summernote-bs5.scss';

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

  // An element has either a tooltip or a dropdown.
  addTooltip($button, title, container, isToggle) {
    if (isToggle) {
      $button.attr({ title, 'aria-label': title });
    } else {
      bootstrap.addTooltip($button, title, container);
    }
  },
  addDropdown: ($button) => $button.removeAttr('data-toggle').attr('data-bs-toggle', 'dropdown'),
});

$.summernote.options.styleTags = styleTags;
