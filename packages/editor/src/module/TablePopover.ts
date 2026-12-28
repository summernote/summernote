import env from '@summernote/core/env';
import lists from '@summernote/core/lists';
import dom from '@summernote/core/dom';
import { discard } from '@summernote/core/contents';
import { getStyle, hide } from '@summernote/core/css';
import { belowOf } from '@summernote/core/geometry';
import { getHost } from '../host';
import { find, offsetOfContainer, setAllStyles } from '../elements';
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

    this.ui = context.ui || getHost().statics.ui;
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
    this.$popover = getHost().appendTo(this.ui.popover({
      className: 'note-table-popover',
    }).render(), this.options.container);
    const $content = find(this.$popover, '.popover-content,.note-popover-content');

    this.context.invoke('buttons.build', $content, this.options.popover.table);

    // [workaround] Disable Firefox's default table editor
    if (env.isFF) {
      document.execCommand('enableInlineTableEditing', false, false as unknown as string);
    }

    getHost().on(this.$popover, 'mousedown', (event) => { event.preventDefault(); });
    document.addEventListener('selectionchange', this.onSelectionChange);
  }

  destroy(): void {
    document.removeEventListener('selectionchange', this.onSelectionChange);
    discard(Array.from(this.$popover));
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
      const pos = belowOf(target as HTMLElement);
      const containerOffset = offsetOfContainer(this.options.container);
      pos.top -= containerOffset.top;
      pos.left -= containerOffset.left;

      setAllStyles(this.$popover, {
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
    if (this.$popover.length && getStyle(this.$popover[0], 'display') === 'none') {
      return;
    }
    const cells: HTMLTableCellElement[] = this.context.invoke('cellSelection.getCells') || [];
    const { table } = this.context.modules.editor as Editor;
    this.ui.toggleBtn(find(this.$popover, '.note-btn-merge-cells'), table.canMerge(cells));
    this.ui.toggleBtn(find(this.$popover, '.note-btn-split-cell'), cells.some((cell) => table.canSplit(cell)));
  }

  hide(): void {
    Array.from(this.$popover).forEach(hide);
  }
}
