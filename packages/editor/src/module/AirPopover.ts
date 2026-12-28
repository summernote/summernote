import lists from '@summernote/core/lists';
import func from '@summernote/core/func';
import { discard } from '@summernote/core/contents';
import { hide } from '@summernote/core/css';
import { getHost } from '../host';
import { find, offsetOfContainer, setAllStyles } from '../elements';
import type Context from '../Context';
import type { WrappedRange } from '@summernote/core/range';
import type { EventHandler, Settings, UI } from '../types';
import type { StyleInfo } from '@summernote/core/editing/Style';

const AIRMODE_POPOVER_X_OFFSET = -5;
const AIRMODE_POPOVER_Y_OFFSET = 5;

export default class AirPopover {
  context: Context;
  ui: UI;
  options: Settings;
  hidable: boolean;
  onContextmenu: boolean;
  pageX: number | null | undefined;
  pageY: number | null | undefined;
  events: Record<string, EventHandler>;
  $popover!: JQuery;

  constructor(context: Context) {
    this.context = context;
    this.ui = context.ui || getHost().statics.ui;
    this.options = context.options;

    this.hidable = true;
    this.onContextmenu = false;
    this.pageX = null;
    this.pageY = null;

    this.events = {
      'summernote.contextmenu': (event: JQuery.TriggeredEvent) => {
        if (this.options.editing) {
          event.preventDefault();
          event.stopPropagation();
          this.onContextmenu = true;
          this.update(true);
        }
      },
      'summernote.mousedown': (we: JQuery.TriggeredEvent, event: JQuery.TriggeredEvent) => {
        this.pageX = event.pageX;
        this.pageY = event.pageY;
      },
      'summernote.keyup summernote.mouseup summernote.scroll': (we: JQuery.TriggeredEvent, event: JQuery.TriggeredEvent) => {
        if (this.options.editing && !this.onContextmenu) {
          if (event.type == 'keyup') {
            let range: WrappedRange = this.context.invoke('editor.getLastRange');
            let wordRange = range.getWordRange();
            const bnd = func.rect2bnd(lists.last(wordRange.getClientRects()));
            this.pageX = bnd.left;
            this.pageY = bnd.top;
          } else if (event.type !== 'scroll') { // which has no position
            this.pageX = event.pageX;
            this.pageY = event.pageY;
          }
          if (typeof this.pageX === 'number') {
            this.update();
          }
        }
        this.onContextmenu = false;
      },
      'summernote.disable summernote.change summernote.dialog.shown summernote.blur': () => {
        this.hide();
      },
      'summernote.focusout': () => {
        if (!Array.from(this.$popover).some((popover) => popover.matches(':active,:focus'))) {
          this.hide();
        }
      },
    };
  }

  shouldInitialize(): boolean {
    return this.options.airMode && !lists.isEmpty(this.options.popover.air);
  }

  initialize(): void {
    this.$popover = getHost().appendTo(this.ui.popover({
      className: 'note-air-popover',
    }).render(), this.options.container);
    const $content = find(this.$popover, '.popover-content,.note-popover-content');

    this.context.invoke('buttons.build', $content, this.options.popover.air);

    // disable hiding this popover preemptively by 'summernote.blur' event.
    getHost().on(this.$popover, 'mousedown', () => { this.hidable = false; });
    // (re-)enable hiding after 'summernote.blur' has been handled (aka. ignored).
    getHost().on(this.$popover, 'mouseup', () => { this.hidable = true; });
  }

  destroy(): void {
    discard(Array.from(this.$popover));
  }

  update(forcelyOpen?: boolean): void {
    const styleInfo: StyleInfo = this.context.invoke('editor.currentStyle');
    if (styleInfo.range && (!styleInfo.range.isCollapsed() || forcelyOpen)) {
      let rect = {
        left: this.pageX!,
        top: this.pageY!,
      };

      const containerOffset = offsetOfContainer(this.options.container);
      rect.top -= containerOffset.top;
      rect.left -= containerOffset.left;

      setAllStyles(this.$popover, {
        display: 'block',
        left: Math.max(rect.left, 0) + AIRMODE_POPOVER_X_OFFSET,
        top: rect.top + AIRMODE_POPOVER_Y_OFFSET,
      });
      this.context.invoke('buttons.updateCurrentStyle', this.$popover);
    } else {
      this.hide();
    }
  }

  updateCodeview(isCodeview: boolean): void {
    this.ui.toggleBtnActive(find(this.$popover, '.btn-codeview'), isCodeview);
    if (isCodeview) {
      this.hide();
    }
  }

  hide(): void {
    if (this.hidable) {
      Array.from(this.$popover).forEach(hide);
    }
  }
}
