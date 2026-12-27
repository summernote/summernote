import $ from 'jquery';
import type Context from '../Context';

export default class Fullscreen {
  context: Context;
  $editor: JQuery;
  $toolbar: JQuery;
  $editable: JQuery;
  $codable: JQuery;
  $window: JQuery<Window>;
  $scrollbar: JQuery;
  scrollbarClassName: string;
  onResize: () => void;

  constructor(context: Context) {
    this.context = context;

    this.$editor = context.layoutInfo.editor;
    this.$toolbar = context.layoutInfo.toolbar;
    this.$editable = context.layoutInfo.editable;
    this.$codable = context.layoutInfo.codable;

    this.$window = $(window);
    this.$scrollbar = $('html, body');
    this.scrollbarClassName = 'note-fullscreen-body';

    this.onResize = () => {
      this.resizeTo({
        h: this.$window.height()! - this.$toolbar.outerHeight()!,
      });
    };
  }

  resizeTo(size: { h: number | string }) {
    this.$editable.css('height', size.h);
    this.$codable.css('height', size.h);
    if (this.$codable.data('cmEditor')) {
      this.$codable.data('cmEditor').setSize(null, size.h);
    }
  }

  /**
   * toggle fullscreen
   */
  toggle() {
    this.$editor.toggleClass('fullscreen');
    const isFullscreen = this.isFullscreen();
    this.$scrollbar.toggleClass(this.scrollbarClassName, isFullscreen);
    if (isFullscreen) {
      // jQuery measures it without its padding while the code view hides it
      this.$editable.data('orgHeight', this.$editable[0].style.height || this.$editable.css('height'));
      this.$editable.data('orgMaxHeight', this.$editable[0].style.maxHeight);
      this.$editable.css('maxHeight', '');
      this.$window.on('resize', this.onResize).trigger('resize');
    } else {
      this.$window.off('resize', this.onResize);
      this.resizeTo({ h: this.$editable.data('orgHeight') });
      this.$editable.css('maxHeight', this.$editable.data('orgMaxHeight'));
    }

    this.context.invoke('toolbar.updateFullscreen', isFullscreen);
  }

  isFullscreen(): boolean {
    return this.$editor.hasClass('fullscreen');
  }

  destroy() {
    if (this.isFullscreen()) {
      this.toggle();
    }
  }
}
