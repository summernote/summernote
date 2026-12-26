import $ from 'jquery';
import lists from '../core/lists';
import dom from '../core/dom';
import key from '../core/key';
import range from '../core/range';

export default class AutoReplace {
  constructor(context) {
    this.context = context;
    this.options = context.options.replace || {};

    this.keys = [key.code.ENTER, key.code.SPACE, key.code.SLASH];
    // compared by character, as their key codes depend on the keyboard layout
    this.marks = ['.', ',', ';'];
    this.terminatorCode = null;

    this.events = {
      'summernote.keyup': (we, event) => {
        if (!event.isDefaultPrevented()) {
          this.handleKeyup(event);
        }
      },
      'summernote.keydown': (we, event) => {
        this.handleKeydown(event);
      },
    };
  }

  shouldInitialize() {
    return !!this.options.match;
  }

  initialize() {
    this.isActive = true;
    this.lastWord = null;
  }

  destroy() {
    this.isActive = false; // an answer may still be on its way
    this.lastWord = null;
  }

  replace() {
    const word = this.lastWord;
    if (!word) {
      return;
    }
    this.lastWord = null;

    // The answer may come later. The native range follows what is typed until
    // then, and a word that was edited is left alone.
    const keyword = word.toString();
    const current = word.nativeRange();
    this.options.match(keyword, (match) => {
      if (match && this.isActive && current.toString() === keyword) {
        let node = '';

        if (typeof match === 'string') {
          node = dom.createText(match);
        } else if (match instanceof $) {
          node = match[0];
        } else if (match instanceof Node) {
          node = match;
        }

        if (!node) return;
        range.create(
          current.startContainer, current.startOffset, current.endContainer, current.endOffset
        ).replaceWithNode(node);
        this.context.invoke('editor.focus');
      }
    });
  }

  isTerminator(event) {
    return lists.contains(this.keys, event.keyCode) || lists.contains(this.marks, event.key);
  }

  handleKeydown(event) {
    const isTerminator = this.isTerminator(event);

    // this forces it to remember the last whole word, even if multiple termination keys are pressed
    // before the previous key is let go.
    if (isTerminator && !this.terminatorCode) {
      this.lastWord = this.context.invoke('editor.createRange').getWordRange();
    }
    this.terminatorCode = isTerminator ? event.keyCode : null;
  }

  handleKeyup(event) {
    if (event.keyCode === this.terminatorCode) {
      this.terminatorCode = null;
    }
    if (this.isTerminator(event)) {
      this.replace();
    }
  }
}
