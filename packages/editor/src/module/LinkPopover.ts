import lists from '@summernote/core/lists';
import dom from '@summernote/core/dom';
import { discard, setContents } from '@summernote/core/contents';
import { hide } from '@summernote/core/css';
import { belowOf } from '@summernote/core/geometry';
import { parseMarkup } from '@summernote/core/markup';
import { getHost } from '../host';
import { find, findAll, offsetOfContainer, setAllStyles } from '../elements';
import type Context from '../Context';
import type { WrappedRange } from '@summernote/core/range';
import type { EventHandler, Settings, UI } from '../types';

export default class LinkPopover {
  context: Context;
  ui: UI;
  options: Settings;
  events: Record<string, EventHandler>;
  $popover!: JQuery;

  constructor(context: Context) {
    this.context = context;

    this.ui = context.ui || getHost().statics.ui;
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
    this.$popover = getHost().appendTo(this.ui.popover({
      className: 'note-link-popover',
      callback: ($node) => {
        findAll($node, '.popover-content,.note-popover-content').forEach((content) => {
          content.insertBefore(parseMarkup('<span><a target="_blank"></a>&nbsp;</span>'), content.firstChild);
        });
      },
    }).render(), this.options.container);
    const $content = find(this.$popover, '.popover-content,.note-popover-content');

    this.context.invoke('buttons.build', $content, this.options.popover.link);

    getHost().on(this.$popover, 'mousedown', (event) => { event.preventDefault(); });
  }

  destroy(): void {
    discard(Array.from(this.$popover));
  }

  update(): void {
    // Prevent focusing on editable when invoke('code') is executed
    if (!this.context.invoke('editor.hasFocus')) {
      this.hide();
      return;
    }

    const rng: WrappedRange = this.context.invoke('editor.getLastRange');
    if (rng.isCollapsed() && rng.isOnAnchor()) {
      const anchor = dom.ancestor(rng.sc, dom.isAnchor) as HTMLElement;
      const href = anchor.getAttribute('href');
      findAll(this.$popover, 'a').forEach((link) => {
        if (href === null) {
          link.removeAttribute('href');
        } else {
          link.setAttribute('href', href);
        }
        setContents(link, '');
        link.textContent = href;
      });

      const pos = belowOf(anchor);
      const containerOffset = offsetOfContainer(this.options.container);
      pos.top -= containerOffset.top;
      pos.left -= containerOffset.left;

      setAllStyles(this.$popover, {
        display: 'block',
        left: pos.left,
        top: pos.top,
      });
    } else {
      this.hide();
    }
  }

  hide(): void {
    Array.from(this.$popover).forEach(hide);
  }
}
