import $ from 'jquery';
import dom from '../core/dom';
import type Context from '../Context';
import type { EventHandler, LangInfo, Settings } from '../types';

export default class Handle {
  context: Context;
  $document: JQuery<Document>;
  $editingArea: JQuery;
  options: Settings;
  lang: LangInfo;
  events: Record<string, EventHandler>;
  $handle!: JQuery;
  /** Removes the listeners of the drag that is under way. */
  endDrag?: () => void;

  constructor(context: Context) {
    this.context = context;
    this.$document = $(document);
    this.$editingArea = context.layoutInfo.editingArea;
    this.options = context.options;
    this.lang = this.options.langInfo;

    this.events = {
      'summernote.mousedown': (we: JQuery.TriggeredEvent, e: JQuery.TriggeredEvent) => {
        if (this.update(e.target, e)) {
          e.preventDefault();
        }
      },
      'summernote.keyup summernote.scroll summernote.change summernote.dialog.shown': () => {
        this.update();
      },
      'summernote.disable summernote.blur': () => {
        this.hide();
      },
      'summernote.codeview.toggled': () => {
        this.update();
      },
    };
  }

  initialize() {
    this.$handle = $([
      '<div class="note-handle">',
        '<div class="note-control-selection">',
          '<div class="note-control-selection-bg"></div>',
          '<div class="note-control-holder note-control-nw"></div>',
          '<div class="note-control-holder note-control-ne"></div>',
          '<div class="note-control-holder note-control-sw"></div>',
          '<div class="',
            (this.options.disableResizeImage ? 'note-control-holder' : 'note-control-sizing'),
          ' note-control-se"></div>',
          (this.options.disableResizeImage ? '' : '<div class="note-control-selection-info"></div>'),
        '</div>',
      '</div>',
    ].join('')).prependTo(this.$editingArea);

    this.$handle.on('mousedown', (event) => {
      if (dom.isControlSizing(event.target)) {
        event.preventDefault();
        event.stopPropagation();
        this.endDrag?.();
        this.context.invoke('editor.beforeCommand');

        const $target: JQuery = this.$handle.find('.note-control-selection').data('target');
        const posStart = $target.offset()!;
        const scrollTop = this.$document.scrollTop()!;

        const onMouseMove = (event: JQuery.MouseMoveEvent) => {
          this.context.invoke('editor.resizeTo', {
            x: event.clientX - posStart.left,
            y: event.clientY - (posStart.top - scrollTop),
          }, $target, !event.shiftKey);

          this.update($target[0], event);
        };

        const onMouseUp = (event: JQuery.MouseUpEvent) => {
          event.preventDefault();
          this.endDrag?.();
          this.context.invoke('editor.afterCommand');
        };

        this.endDrag = () => {
          this.$document.off('mousemove', onMouseMove).off('mouseup', onMouseUp);
          this.endDrag = undefined;
        };
        this.$document.on('mousemove', onMouseMove).on('mouseup', onMouseUp);

        if (!$target.data('ratio')) { // original ratio.
          $target.data('ratio', $target.height()! / $target.width()!);
        }
      }
    });

    // Listen for scrolling on the handle overlay.
    this.$handle.on('wheel', (event) => {
      event.preventDefault();
      this.update();
    });
  }

  destroy() {
    this.endDrag?.();
    this.$handle.remove();
  }

  update(target?: Node | null, event?: JQuery.TriggeredEvent): boolean {
    if (this.context.isDisabled()) {
      return false;
    }

    const isImage = dom.isImg(target);
    const $selection = this.$handle.find('.note-control-selection');

    this.context.invoke('imagePopover.update', target, event);

    if (isImage) {
      const $image = $(target);

      const areaRect = this.$editingArea[0].getBoundingClientRect();
      const imageRect = target.getBoundingClientRect();

      $selection.css({
        display: 'block',
        left: imageRect.left - areaRect.left,
        top: imageRect.top - areaRect.top,
        width: imageRect.width,
        height: imageRect.height,
      }).data('target', $image); // save current image element.

      const origImageObj = new Image();
      origImageObj.src = $image.attr('src')!;

      const sizingText = imageRect.width + 'x' + imageRect.height + ' (' + this.lang.image.original + ': ' + origImageObj.width + 'x' + origImageObj.height + ')';
      $selection.find('.note-control-selection-info').text(sizingText);
      this.context.invoke('editor.saveTarget', target);
    } else {
      this.hide();
    }

    return isImage;
  }

  /**
   * hide
   *
   * @param {jQuery} $handle
   */
  hide() {
    this.context.invoke('editor.clearTarget');
    this.$handle.children().hide();
  }
}
