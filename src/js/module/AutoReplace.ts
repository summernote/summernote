import $ from 'jquery';
import lists from '../core/lists';
import dom from '../core/dom';
import key from '../core/key';
import range from '../core/range';
import type Context from '../Context';
import type { EventHandler, Replace } from '../types';

export default class AutoReplace {
  context: Context;
  options: Partial<Replace>;
  keys: number[];
  marks: string[];
  terminatorCode: number | null | undefined;
  events: Record<string, EventHandler>;
  isActive!: boolean;
  lastWord!: Range | null;

  constructor(context: Context) {
    this.context = context;
    this.options = context.options.replace || {};

    this.keys = [key.code.ENTER, key.code.SPACE, key.code.SLASH];
    // compared by character, as their key codes depend on the keyboard layout
    this.marks = ['.', ',', ';'];
    this.terminatorCode = null;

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

  shouldInitialize(): boolean {
    return !!this.options.match;
  }

  initialize(): void {
    this.isActive = true;
    this.lastWord = null;
  }

  destroy(): void {
    this.isActive = false; // an answer may still be on its way
    this.lastWord = null;
  }

  replace(): void {
    const word = this.lastWord;
    if (!word) {
      return;
    }
    this.lastWord = null;

    // The answer may come later. A word that was edited until then is left alone.
    const keyword = word.toString();
    this.options.match!(keyword, (match) => {
      if (match && this.isActive && word.toString() === keyword) {
        let node: Node | '' | undefined = '';

        if (typeof match === 'string') {
          node = dom.createText(match);
        } else if (match instanceof $) {
          node = (match as JQuery)[0];
        } else if (match instanceof Node) {
          node = match;
        }

        if (!node) return;
        this.context.invoke('editor.beforeCommand');
        range.create(
          word.startContainer, word.startOffset, word.endContainer, word.endOffset
        ).replaceWithNode(node);
        this.context.invoke('editor.setLastRange');
        this.context.invoke('editor.afterCommand');
      }
    });
  }

  isTerminator(event: JQuery.TriggeredEvent): boolean {
    return lists.contains(this.keys, event.keyCode) || lists.contains(this.marks, event.key);
  }

  handleKeydown(event: JQuery.TriggeredEvent): void {
    const isTerminator = this.isTerminator(event);

    // this forces it to remember the last whole word, even if multiple termination keys are pressed
    // before the previous key is let go.
    if (isTerminator && !this.terminatorCode) {
      // A native range follows what is typed or replaced from now on.
      this.lastWord = this.context.invoke('editor.createRange').getWordRange().nativeRange();
    }
    this.terminatorCode = isTerminator ? event.keyCode : null;
  }

  handleKeyup(event: JQuery.TriggeredEvent): void {
    if (event.keyCode === this.terminatorCode) {
      this.terminatorCode = null;
    }
    if (this.isTerminator(event)) {
      this.replace();
    }
  }
}
