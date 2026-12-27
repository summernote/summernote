import $ from 'jquery';
import type { Settings } from '@/js/types';

export interface DropdownUIOptions {
  container?: Settings['container'];
  /** The element that the dropdown must fit in, the container by default. */
  target?: Settings['container'];
}

/** Closes the dropdown of each button group. */
function close($groups: JQuery): void {
  $groups.removeClass('open').children('[aria-expanded]').removeClass('active').attr('aria-expanded', 'false');
}

class DropdownUI {
  $button: JQuery;
  options: DropdownUIOptions;

  constructor($node: JQuery, options: DropdownUIOptions) {
    this.$button = $node;
    this.options = $.extend({}, {
      target: options.container,
    }, options);
    this.setEvent();
  }

  setEvent(): void {
    this.$button.on('click', (e) => {
      this.toggle();
      e.stopImmediatePropagation();
    });
  }

  clear(): void {
    close($('.note-btn-group.open'));
  }

  show(): void {
    this.$button.addClass('active').attr('aria-expanded', 'true');
    this.$button.parent().addClass('open');

    var $dropdown = this.$button.next();
    var offset = $dropdown.offset()!;
    var width = $dropdown.outerWidth()!;
    var windowWidth = $(window).width()!;
    var targetMarginRight = parseFloat($(this.options.target as JQuery).css('margin-right'));

    if (offset.left + width > windowWidth - targetMarginRight) {
      $dropdown.css('margin-left', windowWidth - targetMarginRight - (offset.left + width));
    } else {
      $dropdown.css('margin-left', '');
    }

    // Open above the button if the dropdown fits only there.
    $dropdown.css({ top: '', bottom: '' });
    const { bottom, height } = $dropdown[0].getBoundingClientRect();
    if (bottom > window.innerHeight && this.$button[0].getBoundingClientRect().top > height) {
      $dropdown.css({ top: 'auto', bottom: '100%' });
    }
  }

  hide(): void {
    close(this.$button.parent());
  }

  toggle(): void {
    var isOpened = this.$button.parent().hasClass('open');

    this.clear();

    if (isOpened) {
      this.hide();
    } else {
      this.show();
    }
  }
}

$(document).on('click.note-dropdown-menu', function(e) {
  const $menu = $(e.target).closest('.note-dropdown-menu');
  close($menu.length ? $menu.parent() : $('.note-btn-group.open'));
});

export default DropdownUI;
