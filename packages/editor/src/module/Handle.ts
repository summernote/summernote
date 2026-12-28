import dom from '@summernote/core/dom';
import { discard } from '@summernote/core/contents';
import { hide, setStyles } from '@summernote/core/css';
import { heightOf, offsetOf, widthOf } from '@summernote/core/geometry';
import { createElementFrom } from '@summernote/core/markup';
import { getHost } from '../host';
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
    this.$document = getHost().wrap(document) as unknown as JQuery<Document>;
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
    const handle = createElementFrom([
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
    ].join(''));
    this.$editingArea[0].insertBefore(handle, this.$editingArea[0].firstChild);
    this.$handle = getHost().wrap(handle);

    getHost().on(this.$handle, 'mousedown', (event) => {
      if (dom.isControlSizing(event.target)) {
        event.preventDefault();
        event.stopPropagation();
        this.endDrag?.();
        this.context.invoke('editor.beforeCommand');

        const $target: JQuery = getHost().getData(this.$handle[0].querySelector('.note-control-selection')!, 'target');
        const posStart = offsetOf($target[0]);
        const scrollTop = window.pageYOffset;

        const onMouseMove = (event: JQuery.TriggeredEvent) => {
          this.context.invoke('editor.resizeTo', {
            x: event.clientX! - posStart.left,
            y: event.clientY! - (posStart.top - scrollTop),
          }, $target, !event.shiftKey);

          this.update($target[0], event);
        };

        const onMouseUp = (event: JQuery.TriggeredEvent) => {
          event.preventDefault();
          this.endDrag?.();
          this.context.invoke('editor.afterCommand');
        };

        this.endDrag = () => {
          getHost().off(this.$document, 'mousemove', onMouseMove);
          getHost().off(this.$document, 'mouseup', onMouseUp);
          this.endDrag = undefined;
        };
        getHost().on(this.$document, 'mousemove', onMouseMove);
        getHost().on(this.$document, 'mouseup', onMouseUp);

        if (!getHost().getData($target[0], 'ratio')) { // original ratio.
          getHost().setData($target[0], 'ratio', heightOf($target[0]) / widthOf($target[0]));
        }
      }
    });

    // Listen for scrolling on the handle overlay.
    getHost().on(this.$handle, 'wheel', (event) => {
      event.preventDefault();
      this.update();
    });
  }

  destroy() {
    this.endDrag?.();
    discard(Array.from(this.$handle));
  }

  update(target?: Node | null, event?: JQuery.TriggeredEvent): boolean {
    if (this.context.isDisabled()) {
      return false;
    }

    const isImage = dom.isImg(target);
    const selection = this.$handle[0].querySelector<HTMLElement>('.note-control-selection');

    this.context.invoke('imagePopover.update', target, event);

    if (isImage) {
      const areaRect = this.$editingArea[0].getBoundingClientRect();
      const imageRect = target.getBoundingClientRect();

      if (selection) {
        setStyles(selection, {
          display: 'block',
          left: imageRect.left - areaRect.left,
          top: imageRect.top - areaRect.top,
          width: imageRect.width,
          height: imageRect.height,
        });
        getHost().setData(selection, 'target', getHost().wrap(target)); // save current image element.
      }

      const origImageObj = new Image();
      const src = target.getAttribute('src');
      if (src !== null) {
        origImageObj.src = src;
      }

      const sizingText = imageRect.width + 'x' + imageRect.height + ' (' + this.lang.image.original + ': ' + origImageObj.width + 'x' + origImageObj.height + ')';
      const info = selection?.querySelector('.note-control-selection-info');
      if (info) {
        info.textContent = sizingText;
      }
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
    (Array.from(this.$handle[0].children) as HTMLElement[]).forEach(hide);
  }
}
