import lists from '@summernote/core/lists';
import key from '@summernote/core/key';
import { isForbiddenLink } from '@summernote/core/disarm';
import type Context from '../Context';
import range from '@summernote/core/range';
import type { EventHandler, Settings } from '../types';

const defaultScheme = 'http://';
const linkPattern = /^([A-Za-z][A-Za-z0-9+-.]*\:[\/]{2}|tel:|mailto:[A-Z0-9._%+-]+@|xmpp:[A-Z0-9._%+-]+@)?(www\.)?(.+)$/i;

export default class AutoLink {
  context: Context;
  options: Settings;
  $editable: JQuery;
  events: Record<string, EventHandler>;
  lastWordRange!: Range | null;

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
    const word = this.lastWordRange;
    if (!word) {
      return;
    }
    this.lastWordRange = null;

    const keyword = word.toString();
    const match = keyword.match(linkPattern);

    if (match && (match[1] || match[2])) {
      const link = match[1] ? keyword : defaultScheme + keyword;
      if (isForbiddenLink(link, this.options)) {
        return;
      }
      const urlText = this.options.showDomainOnlyForAutolink ?
        keyword.replace(/^(?:https?:\/\/)?(?:tel?:?)?(?:mailto?:?)?(?:xmpp?:?)?(?:www\.)?/i, '').split('/')[0]
        : keyword;
      const node = document.createElement('a');
      node.textContent = urlText;
      node.setAttribute('href', link);
      if (this.context.options.linkTargetBlank) {
        node.setAttribute('target', '_blank');
        // the same as editor.createLink
        const rel = [
          this.options.linkAddNoReferrer && 'noreferrer',
          this.options.linkAddNoOpener && 'noopener',
        ].filter(Boolean).join(' ');
        if (rel) {
          node.setAttribute('rel', rel);
        }
      }

      this.context.invoke('editor.beforeCommand');
      range.create(
        word.startContainer, word.startOffset, word.endContainer, word.endOffset
      ).replaceWithNode(node);
      this.context.invoke('editor.setLastRange');
      this.context.invoke('editor.afterCommand');
    }
  }

  handleKeydown(event: JQuery.TriggeredEvent): void {
    if (lists.contains([key.code.ENTER, key.code.SPACE], event.keyCode)) {
      // A native range follows what the key changes.
      this.lastWordRange = this.context.invoke('editor.createRange').getWordRange().nativeRange();
    }
  }

  handleKeyup(event: JQuery.TriggeredEvent): void {
    if (key.code.SPACE === event.keyCode || (key.code.ENTER === event.keyCode && !event.shiftKey)) {
      this.replace();
    }
  }
}
