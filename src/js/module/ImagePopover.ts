import $ from 'jquery';
import lists from '../core/lists';
import dom from '../core/dom';
import type Context from '../Context';
import type { EventHandler, Settings, UI } from '../types';

/**
 * Image popover module
 *  mouse events that show/hide popover will be handled by Handle.js.
 *  Handle.js will receive the events and invoke 'imagePopover.update'.
 */
export default class ImagePopover {
  context: Context;
  ui: UI;
  editable: HTMLElement;
  options: Settings;
  events: Record<string, EventHandler>;
  $popover!: JQuery;

  constructor(context: Context) {
    this.context = context;
    this.ui = context.ui || $.summernote.ui;

    this.editable = context.layoutInfo.editable[0];
    this.options = context.options;

    this.events = {
      'summernote.disable summernote.dialog.shown': () => {
        this.hide();
      },
      'summernote.blur': (we: JQuery.TriggeredEvent, event: JQuery.TriggeredEvent & { originalEvent?: FocusEvent }) => {
        if (event.originalEvent && event.originalEvent.relatedTarget) {
          if (!this.$popover[0].contains(event.originalEvent.relatedTarget as Node)) {
            this.hide();
          }
        } else {
          this.hide();
        }
      },
    };
  }

  shouldInitialize(): boolean {
    return !lists.isEmpty(this.options.popover.image);
  }

  initialize(): void {
    this.$popover = this.ui.popover({
      className: 'note-image-popover',
    }).render().appendTo(this.options.container!);
    const $content = this.$popover.find('.popover-content,.note-popover-content');
    this.context.invoke('buttons.build', $content, this.options.popover.image);

    this.$popover.on('mousedown', (event: JQuery.TriggeredEvent) => { event.preventDefault(); });
  }

  destroy(): void {
    this.$popover.remove();
  }

  update(target?: Node | null, event?: JQuery.TriggeredEvent): void {
    if (dom.isImg(target)) {
      const position = $(target as HTMLElement).offset()!;
      const containerOffset = $(this.options.container as HTMLElement).offset()!;
      let pos = {} as JQuery.Coordinates;
      if (this.options.popatmouse && event) {
        pos.left = event.pageX! - 20;
        pos.top = event.pageY!;
      } else {
        pos = position;
      }
      pos.top -= containerOffset.top;
      pos.left -= containerOffset.left;

      this.$popover.css({
        display: 'block',
        left: pos.left,
        top: pos.top,
      });
    } else {
      this.hide();
    }
  }

  hide(): void {
    this.$popover.hide();
  }
}
