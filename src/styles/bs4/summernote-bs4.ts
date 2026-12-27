import $ from 'jquery';
import '@/js/settings';
import { bootstrap, card, register, styleTags } from '../shared/bootstrap';

import './summernote-bs4.scss';

register('bs4', {
  ...bootstrap,
  classes: { ...card, button: 'note-btn btn btn-light btn-sm' },
  placePopover($popover, direction) {
    $popover.addClass(direction);
    if (direction) {
      $popover.addClass('bs-popover-' + direction);
    }
  },
});

$.summernote.options.styleTags = styleTags;
