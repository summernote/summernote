import $ from 'jquery';
import lists from '../core/lists';
import dom from '../jquery/dom';
import type Context from '../Context';
import type { WrappedRange } from '../core/range';
import type { EventHandler, Settings, UI } from '../types';

export default class LinkPopover {
  context: Context;
  ui: UI;
  options: Settings;
  events: Record<string, EventHandler>;
  $popover!: JQuery;

  constructor(context: Context) {
    this.context = context;

    this.ui = context.ui || $.summernote.ui;
    this.options = context.options;
    this.events = {
      'summernote.keyup summernote.mouseup summernote.change summernote.scroll': () => {
        this.update();
      },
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
    return !lists.isEmpty(this.options.popover.link);
  }

  initialize(): void {
    this.$popover = this.ui.popover({
      className: 'note-link-popover',
      callback: ($node) => {
        const $content = $node.find('.popover-content,.note-popover-content');
        $content.prepend('<span><a target="_blank"></a>&nbsp;</span>');
      },
    }).render().appendTo(this.options.container!);
    const $content = this.$popover.find('.popover-content,.note-popover-content');

    this.context.invoke('buttons.build', $content, this.options.popover.link);

    this.$popover.on('mousedown', (event: JQuery.TriggeredEvent) => { event.preventDefault(); });
  }

  destroy(): void {
    this.$popover.remove();
  }

  update(): void {
    // Prevent focusing on editable when invoke('code') is executed
    if (!this.context.invoke('editor.hasFocus')) {
      this.hide();
      return;
    }

    const rng: WrappedRange = this.context.invoke('editor.getLastRange');
    if (rng.isCollapsed() && rng.isOnAnchor()) {
      const anchor = dom.ancestor(rng.sc, dom.isAnchor)!;
      const href = $(anchor).attr('href');
      this.$popover.find('a').attr('href', href ?? null).text(href ?? '');

      const pos = dom.posFromPlaceholder(anchor);
      const containerOffset = $(this.options.container as HTMLElement).offset()!;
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
