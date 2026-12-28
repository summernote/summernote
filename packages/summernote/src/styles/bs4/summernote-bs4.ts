import $ from 'jquery';
import '../../js/settings';
import { addClass } from '@summernote/core/attributes';
import { bootstrap, card, register, styleTags } from '../shared/bootstrap';

import './summernote-bs4.scss';

register('bs4', {
  ...bootstrap,
  classes: { ...card, button: 'note-btn btn btn-light btn-sm' },
  placePopover(popover, direction) {
    addClass(popover, direction);
    if (direction) {
      addClass(popover, 'bs-popover-' + direction);
    }
  },
});

$.summernote.options.styleTags = styleTags;
