import $ from 'jquery';
import lists from '../core/lists';
import key from '../core/key';
import { isForbiddenLink } from '../core/disarm';
import type Context from '../Context';
import type { WrappedRange } from '../core/range';
import type { EventHandler, Settings } from '../types';

const defaultScheme = 'http://';
const linkPattern = /^([A-Za-z][A-Za-z0-9+-.]*\:[\/]{2}|tel:|mailto:[A-Z0-9._%+-]+@|xmpp:[A-Z0-9._%+-]+@)?(www\.)?(.+)$/i;

export default class AutoLink {
  context: Context;
  options: Settings;
  $editable: JQuery;
  events: Record<string, EventHandler>;
  lastWordRange!: WrappedRange | null;

  constructor(context: Context) {
    this.context = context;
    this.options = context.options;
    this.$editable = context.layoutInfo.editable;
    this.events = {
      'summernote.keyup': (we: JQuery.TriggeredEvent, event: JQuery.TriggeredEvent) => {
        if (!event.isDefaultPrevented()) {
          this.handleKeyup(event);
        }
      },
      'summernote.keydown': (we: JQuery.TriggeredEvent, event: JQuery.TriggeredEvent) => {
        this.handleKeydown(event);
      },
    };
  }

  initialize(): void {
    this.lastWordRange = null;
  }

  destroy(): void {
    this.lastWordRange = null;
  }

  replace(): void {
    if (!this.lastWordRange) {
      return;
    }

    const keyword = this.lastWordRange.toString();
    const match = keyword.match(linkPattern);

    if (match && (match[1] || match[2])) {
      const link = match[1] ? keyword : defaultScheme + keyword;
      if (isForbiddenLink(link, this.options)) {
        return;
      }
      const urlText = this.options.showDomainOnlyForAutolink ?
        keyword.replace(/^(?:https?:\/\/)?(?:tel?:?)?(?:mailto?:?)?(?:xmpp?:?)?(?:www\.)?/i, '').split('/')[0]
        : keyword;
      const node = $('<a></a>').text(urlText).attr('href', link)[0];
      if (this.context.options.linkTargetBlank) {
        $(node).attr('target', '_blank');
      }

      this.lastWordRange.replaceWithNode(node);
      this.lastWordRange = null;
      this.context.invoke('editor.focus');
      this.context.triggerEvent('change', this.$editable.html(), this.$editable);
    }
  }

  handleKeydown(event: JQuery.TriggeredEvent): void {
    if (lists.contains([key.code.ENTER, key.code.SPACE], event.keyCode)) {
      const wordRange: WrappedRange = this.context.invoke('editor.createRange').getWordRange();
      this.lastWordRange = wordRange;
    }
  }

  handleKeyup(event: JQuery.TriggeredEvent): void {
    if (key.code.SPACE === event.keyCode || (key.code.ENTER === event.keyCode && !event.shiftKey)) {
      this.replace();
    }
  }
}
