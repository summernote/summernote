import $ from 'jquery';
import func from '../core/func';
import lists from '../core/lists';
import dom from '../core/dom';
import range from '../core/range';
import key from '../core/key';
import type Context from '../Context';
import type { WrappedRange } from '../core/range';
import type { EventHandler, Hint, HintItem, Settings, UI } from '../types';

const POPOVER_DIST = 5;

/** A global regex would continue after its last match instead of at the start. */
const matchOf = ({ match }: Hint): RegExp => (
  match.global ? new RegExp(match.source, match.flags.replace('g', '')) : match
);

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

    this.ui = context.ui || $.summernote.ui;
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
    this.$popover = this.ui.popover({
      className: 'note-hint-popover',
      hideArrow: true,
      direction: '',
    }).render().appendTo(this.options.container!);

    this.$popover.hide();
    this.$content = this.$popover.find('.popover-content,.note-popover-content');
    this.$content.on('click', '.note-hint-item', (event: JQuery.TriggeredEvent) => {
      this.$content.find('.active').removeClass('active');
      $(event.currentTarget).addClass('active');
      this.replace();
    });

    this.$popover.on('mousedown', (event: JQuery.TriggeredEvent) => { event.preventDefault(); });
  }

  destroy(): void {
    this.$popover.remove();
  }

  selectItem($item: JQuery): void {
    this.$content.find('.active').removeClass('active');
    $item.addClass('active');

    this.$content[0].scrollTop = $item[0].offsetTop - (this.$content.innerHeight()! / 2);
  }

  moveDown(): void {
    const $current = this.$content.find('.note-hint-item.active');
    const $next = $current.next();

    if ($next.length) {
      this.selectItem($next);
    } else {
      let $nextGroup = $current.parent().next();

      if (!$nextGroup.length) {
        $nextGroup = this.$content.find('.note-hint-group').first();
      }

      this.selectItem($nextGroup.find('.note-hint-item').first());
    }
  }

  moveUp(): void {
    const $current = this.$content.find('.note-hint-item.active');
    const $prev = $current.prev();

    if ($prev.length) {
      this.selectItem($prev);
    } else {
      let $prevGroup = $current.parent().prev();

      if (!$prevGroup.length) {
        $prevGroup = this.$content.find('.note-hint-group').last();
      }

      this.selectItem($prevGroup.find('.note-hint-item').last());
    }
  }

  replace(): void {
    const $item = this.$content.find('.note-hint-item.active');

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
        $(node).after(blank);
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
    const hint = this.hints[$item.data('index')];
    const item: HintItem = $item.data('item');
    let node = hint.content ? hint.content(item) : item;
    if (typeof node === 'string') {
      node = dom.createText(node);
    }
    return node;
  }

  createItemTemplates(hintIdx: number, items: HintItem[]): JQuery[] {
    const hint = this.hints[hintIdx];
    return items.map((item , idx) => {
      const $item = $('<div class="note-hint-item"></div>');
      $item.append(hint.template ? hint.template(item) : item + '');
      $item.data({
        'index': hintIdx,
        'item': item,
      });

      if (hintIdx === 0 && idx === 0) {
        $item.addClass('active');
      }

      return $item;
    });
  }

  handleKeydown(event: JQuery.TriggeredEvent): void {
    if (!this.$popover.is(':visible')) {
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
    const $group = $('<div class="note-hint-group note-hint-group-' + idx + '"></div>');
    this.searchKeyword(idx, keyword, (items) => {
      items = items || [];
      if (items.length) {
        $group.html(this.createItemTemplates(idx, items) as unknown as JQuery.Node);
        this.show();
      }
    });

    return $group;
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
        this.$content.empty();

        const bnd = func.rect2bnd(lists.last(wordRange.getClientRects()));
        const containerOffset = $(this.options.container as HTMLElement).offset()!;
        if (bnd) {
          bnd.top -= containerOffset.top;
          bnd.left -= containerOffset.left;

          this.$popover.hide();
          this.lastWordRange = wordRange;
          this.hints.forEach((hint, idx) => {
            if (matchOf(hint).test(keyword)) {
              this.createGroup(idx, keyword).appendTo(this.$content);
            }
          });
          // select first .note-hint-item
          this.$content.find('.note-hint-item').first().addClass('active');

          // set position for popover after group is created
          if (this.direction === 'top') {
            this.$popover.css({
              left: bnd.left,
              top: bnd.top - this.$popover.outerHeight()! - POPOVER_DIST,
            });
          } else {
            this.$popover.css({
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
    this.$popover.show();
  }

  hide(): void {
    this.$popover.hide();
  }
}
