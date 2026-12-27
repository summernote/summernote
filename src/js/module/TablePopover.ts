import $ from 'jquery';
import env from '../core/env';
import lists from '../core/lists';
import dom from '../jquery/dom';
import type Context from '../Context';
import type Editor from './Editor';
import type { EventHandler, Settings, UI } from '../types';

export default class TablePopover {
  context: Context;
  ui: UI;
  options: Settings;
  events: Record<string, EventHandler>;
  $popover!: JQuery;
  onSelectionChange: () => void;

  constructor(context: Context) {
    this.context = context;

    this.ui = context.ui || $.summernote.ui;
    this.options = context.options;
    this.onSelectionChange = () => this.updateButtons();
    this.events = {
      'summernote.mousedown': (we: JQuery.TriggeredEvent, event: JQuery.TriggeredEvent) => {
        this.update(event.target);
      },
      'summernote.keyup summernote.scroll summernote.change': () => {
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
    return !lists.isEmpty(this.options.popover.table);
  }

  initialize(): void {
    this.$popover = this.ui.popover({
      className: 'note-table-popover',
    }).render().appendTo(this.options.container!);
    const $content = this.$popover.find('.popover-content,.note-popover-content');

    this.context.invoke('buttons.build', $content, this.options.popover.table);

    // [workaround] Disable Firefox's default table editor
    if (env.isFF) {
      document.execCommand('enableInlineTableEditing', false, false as unknown as string);
    }

    this.$popover.on('mousedown', (event: JQuery.TriggeredEvent) => { event.preventDefault(); });
    document.addEventListener('selectionchange', this.onSelectionChange);
  }

  destroy(): void {
    document.removeEventListener('selectionchange', this.onSelectionChange);
    this.$popover.remove();
  }

  update(target?: Element | null): boolean {
    if (this.context.isDisabled()) {
      return false;
    }

    // A link or an image deeper in the cell has its own popover, which this one
    // would cover.
    const hasOwnPopover = dom.isImg(target) || dom.ancestor(target, dom.isAnchor);
    const isCell = dom.isCell(target) || dom.isCell(target?.parentElement) ||
      (!hasOwnPopover && !!dom.ancestor(target, dom.isCell));

    if (isCell) {
      const pos = dom.posFromPlaceholder(target!);
      const containerOffset = $(this.options.container as HTMLElement).offset()!;
      pos.top -= containerOffset.top;
      pos.left -= containerOffset.left;

      this.$popover.css({
        display: 'block',
        left: pos.left,
        top: pos.top,
      });
      this.updateButtons();
    } else {
      this.hide();
    }

    return isCell;
  }

  /** Let only those buttons be used that can change the selected cells. */
  updateButtons(): void {
    if (this.$popover.css('display') === 'none') {
      return;
    }
    const cells: HTMLTableCellElement[] = this.context.invoke('cellSelection.getCells') || [];
    const { table } = this.context.modules.editor as Editor;
    this.ui.toggleBtn(this.$popover.find('.note-btn-merge-cells'), table.canMerge(cells));
    this.ui.toggleBtn(this.$popover.find('.note-btn-split-cell'), cells.some((cell) => table.canSplit(cell)));
  }

  hide(): void {
    this.$popover.hide();
  }
}
