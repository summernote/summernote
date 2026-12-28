import func from '@summernote/core/func';
import lists from '@summernote/core/lists';
import dom from '@summernote/core/dom';
import { discard, setContents } from '@summernote/core/contents';
import { hide, show } from '@summernote/core/css';
import { innerHeightOf, isVisible, outerHeightOf } from '@summernote/core/geometry';
import { createElementFrom } from '@summernote/core/markup';
import { getHost } from '../host';
import { find, findAll, offsetOfContainer, setAllStyles } from '../elements';
import range from '@summernote/core/range';
import key from '@summernote/core/key';
import type Context from '../Context';
import type { WrappedRange } from '@summernote/core/range';
import type { EventHandler, Hint, HintItem, Settings, UI } from '../types';

const POPOVER_DIST = 5;

/** A global regex would continue after its last match instead of at the start. */
const matchOf = ({ match }: Hint): RegExp => (
  match.global ? new RegExp(match.source, match.flags.replace('g', '')) : match
);

const isElement = (element: Element | null): element is HTMLElement => !!element;

function activate($content: JQuery, items: HTMLElement[]): void {
  findAll($content, '.active').forEach((element) => element.classList.remove('active'));
  items.forEach((item) => item.classList.add('active'));
}

export default class HintPopover {
  context: Context;
  ui: UI;
  $editable: JQuery;
  options: Settings;
  hint: Hint | Hint[];
  direction: Settings['hintDirection'];
  hints: Hint[];
  events: Record<string, EventHandler>;
  lastWordRange!: WrappedRange | null;
  matchingWord!: string | null;
  $popover!: JQuery;
  $content!: JQuery;

  constructor(context: Context) {
    this.context = context;

    this.ui = context.ui || getHost().statics.ui;
    this.$editable = context.layoutInfo.editable;
    this.options = context.options;
    this.hint = this.options.hint || [];
    this.direction = this.options.hintDirection || 'bottom';
    this.hints = Array.isArray(this.hint) ? this.hint : [this.hint];

    this.events = {
      'summernote.keyup': (we: JQuery.TriggeredEvent, event: JQuery.TriggeredEvent) => {
        if (!event.isDefaultPrevented()) {
          this.handleKeyup(event);
        }
      },
      'summernote.keydown': (we: JQuery.TriggeredEvent, event: JQuery.TriggeredEvent) => {
        this.handleKeydown(event);
      },
      'summernote.disable summernote.dialog.shown summernote.blur': () => {
        this.hide();
      },
    };
  }

  shouldInitialize(): boolean {
    return this.hints.length > 0;
  }

  initialize(): void {
    this.lastWordRange = null;
    this.matchingWord = null;
    this.$popover = getHost().appendTo(this.ui.popover({
      className: 'note-hint-popover',
      hideArrow: true,
      direction: '',
    }).render(), this.options.container);

    Array.from(this.$popover).forEach(hide);
    this.$content = find(this.$popover, '.popover-content,.note-popover-content');
    getHost().delegate(this.$content, 'click', '.note-hint-item', (event) => {
      activate(this.$content, [event.currentTarget as HTMLElement]);
      this.replace();
    });

    getHost().on(this.$popover, 'mousedown', (event) => { event.preventDefault(); });
  }

  destroy(): void {
    discard(Array.from(this.$popover));
  }

  selectItem($item: JQuery): void {
    activate(this.$content, Array.from($item));

    this.$content[0].scrollTop = $item[0].offsetTop - (innerHeightOf(this.$content[0]) / 2);
  }

  moveDown(): void {
    const current = findAll(this.$content, '.note-hint-item.active');
    const next = current.map((item) => item.nextElementSibling).filter(isElement);

    if (next.length) {
      this.selectItem(getHost().wrap(next));
    } else {
      const group = current.map((item) => item.parentElement!.nextElementSibling).filter(isElement)[0] ||
        findAll(this.$content, '.note-hint-group')[0];

      this.selectItem(getHost().wrap(group?.querySelector('.note-hint-item')));
    }
  }

  moveUp(): void {
    const current = findAll(this.$content, '.note-hint-item.active');
    const previous = current.map((item) => item.previousElementSibling).filter(isElement);

    if (previous.length) {
      this.selectItem(getHost().wrap(previous));
    } else {
      const group = lists.last(current.map((item) => item.parentElement!.previousElementSibling).filter(isElement)) ||
        lists.last(findAll(this.$content, '.note-hint-group'));

      this.selectItem(getHost().wrap(group && lists.last(Array.from(group.querySelectorAll('.note-hint-item')))));
    }
  }

  replace(): void {
    const $item = find(this.$content, '.note-hint-item.active');

    if ($item.length) {
      var node = this.nodeFromItem($item);
      // If matchingWord length = 0 -> capture OK / open hint / but as mention capture "" (\w*)
      if (this.matchingWord !== null && this.matchingWord.length === 0) {
        this.lastWordRange!.so = this.lastWordRange!.eo;
      // Else si > 0 and normal case -> adjust range "before" for correct position of insertion
      } else if (this.matchingWord !== null && this.matchingWord.length > 0 && !this.lastWordRange!.isCollapsed()) {
        let rangeCompute = this.lastWordRange!.eo - this.lastWordRange!.so - this.matchingWord.length;
        if (rangeCompute > 0) {
          this.lastWordRange!.so += rangeCompute;
        }
      }
      this.context.invoke('editor.beforeCommand');
      this.lastWordRange!.insertNode(node);

      if (this.options.hintSelect === 'next') {
        var blank = document.createTextNode('');
        node.parentNode?.insertBefore(blank, node.nextSibling);
        range.createFromNodeBefore(blank).select();
      } else {
        range.createFromNodeAfter(node).select();
      }

      this.lastWordRange = null;
      this.hide();
      this.context.invoke('editor.setLastRange');
      this.context.invoke('editor.afterCommand');
    }
  }

  nodeFromItem($item: JQuery): Node {
    const hint = this.hints[getHost().getData($item[0], 'index')];
    const item: HintItem = getHost().getData($item[0], 'item');
    let node = hint.content ? hint.content(item) : item;
    if (typeof node === 'string') {
      node = dom.createText(node);
    }
    return node;
  }

  createItemTemplates(hintIdx: number, items: HintItem[]): JQuery[] {
    const hint = this.hints[hintIdx];
    return items.map((item , idx) => {
      const host = getHost();
      const element = createElementFrom('<div class="note-hint-item"></div>');
      host.append(element, hint.template ? hint.template(item) : item + '');
      host.setData(element, 'index', hintIdx);
      host.setData(element, 'item', item);

      if (hintIdx === 0 && idx === 0) {
        element.classList.add('active');
      }

      return host.wrap(element);
    });
  }

  handleKeydown(event: JQuery.TriggeredEvent): void {
    if (!Array.from(this.$popover).some(isVisible)) {
      return;
    }

    if (event.keyCode === key.code.ENTER) {
      event.preventDefault();
      this.replace();
    } else if (event.keyCode === key.code.UP) {
      event.preventDefault();
      this.moveUp();
    } else if (event.keyCode === key.code.DOWN) {
      event.preventDefault();
      this.moveDown();
    }
  }

  searchKeyword(index: number, keyword: string, callback: (items?: HintItem[] | null) => void): void {
    const hint = this.hints[index];
    const matches = hint && matchOf(hint).exec(keyword);
    if (matches && hint.search) {
      this.matchingWord = matches[0];
      hint.search(matches[1], callback);
    } else {
      callback();
    }
  }

  createGroup(idx: number, keyword: string): JQuery {
    const group = createElementFrom('<div class="note-hint-group note-hint-group-' + idx + '"></div>');
    this.searchKeyword(idx, keyword, (items) => {
      items = items || [];
      if (items.length) {
        getHost().setContents(group, this.createItemTemplates(idx, items));
        this.show();
      }
    });

    return getHost().wrap(group);
  }

  handleKeyup(event: JQuery.TriggeredEvent): void {
    if (!lists.contains([key.code.ENTER, key.code.UP, key.code.DOWN], event.keyCode)) {
      let range: WrappedRange = this.context.invoke('editor.getLastRange');
      let wordRange: WrappedRange | null, keyword: string;
      if (this.options.hintMode === 'words') {
        wordRange = range.getWordsRange(range as unknown as boolean);
        keyword = wordRange.toString();

        // the last hint that matches up to the caret
        wordRange = this.hints.map(matchOf)
          .filter((match) => match.test(keyword))
          .map((match) => range.getWordsMatchRange(match))
          .filter(Boolean)
          .pop() || null;

        if (!wordRange) {
          this.hide();
          return;
        }

        keyword = wordRange.toString();
      } else {
        wordRange = range.getWordRange();
        keyword = wordRange.toString();
      }

      if (this.hints.length && keyword) {
        Array.from(this.$content).forEach((content) => setContents(content, ''));

        const bnd = func.rect2bnd(lists.last(wordRange.getClientRects()));
        const containerOffset = offsetOfContainer(this.options.container);
        if (bnd) {
          bnd.top -= containerOffset.top;
          bnd.left -= containerOffset.left;

          Array.from(this.$popover).forEach(hide);
          this.lastWordRange = wordRange;
          this.hints.forEach((hint, idx) => {
            if (matchOf(hint).test(keyword)) {
              getHost().appendTo(this.createGroup(idx, keyword), this.$content);
            }
          });
          // select first .note-hint-item
          findAll(this.$content, '.note-hint-item')[0]?.classList.add('active');

          // set position for popover after group is created
          if (this.direction === 'top' && this.$popover.length) {
            setAllStyles(this.$popover, {
              left: bnd.left,
              top: bnd.top - outerHeightOf(this.$popover[0]) - POPOVER_DIST,
            });
          } else {
            setAllStyles(this.$popover, {
              left: bnd.left,
              top: bnd.top + bnd.height + POPOVER_DIST,
            });
          }
        }
      } else {
        this.hide();
      }
    }
  }

  show(): void {
    Array.from(this.$popover).forEach(show);
  }

  hide(): void {
    Array.from(this.$popover).forEach(hide);
  }
}
