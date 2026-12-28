import { isSection } from '@summernote/core/blocks';
import dom from '@summernote/core/dom';
import key from '@summernote/core/key';
import lists from '@summernote/core/lists';
import { createElementFrom } from '@summernote/core/markup';
import range from '@summernote/core/range';
import type Context from '../Context';
import type { EventHandler } from '../types';
import type { WrappedRange } from '@summernote/core/range';
import type Editor from './Editor';

/** Whether a node shows nothing between two blocks, so that no caret fits there. */
function isFormatting(node: Node): boolean {
  return node.nodeType === Node.COMMENT_NODE || (dom.isText(node) && !node.data.trim());
}

function sibling(node: Node, isForward: boolean): Node | null {
  let next: Node | null = node;
  do {
    next = isForward ? next.nextSibling : next.previousSibling;
  } while (next && isFormatting(next));
  return next;
}

/** Get the first or last child that shows something. */
function edgeChild(node: Node, isLast: boolean): Node | null {
  const child = isLast ? node.lastChild : node.firstChild;
  return child && isFormatting(child) ? sibling(child, !isLast) : child;
}

/** Get the table that a node starts or ends with. */
function edgeTable(node: Node, isLast: boolean): HTMLTableElement | null {
  let child = edgeChild(node, isLast);
  while (child && !dom.isTable(child)) {
    child = edgeChild(child, isLast);
  }
  return child;
}

function listCells(table: HTMLTableElement): HTMLTableCellElement[] {
  return Array.from(table.rows).flatMap((row) => Array.from(row.cells));
}

/**
 * Lets the caret leave a table that starts or ends the document, where browsers
 * have no place for it. The paragraph that it goes to is removed again if the
 * caret leaves it empty.
 */
export default class TableCaret {
  context: Context;
  editable: HTMLElement;
  events: Record<string, EventHandler>;
  para: HTMLElement | null;
  onSelectionChange: () => void;

  constructor(context: Context) {
    this.context = context;
    this.editable = context.layoutInfo.editable[0];
    this.para = null;
    this.onSelectionChange = this.dropPara.bind(this);
    this.events = {
      'summernote.keydown': (we: JQuery.TriggeredEvent, event: JQuery.TriggeredEvent) => this.handleKey(event),
      'summernote.mouseup': (we: JQuery.TriggeredEvent, event: JQuery.TriggeredEvent) => this.handleClick(event),
    };
  }

  get editor(): Editor {
    return this.context.modules.editor as Editor;
  }

  initialize() {
    document.addEventListener('selectionchange', this.onSelectionChange);
  }

  destroy() {
    document.removeEventListener('selectionchange', this.onSelectionChange);
  }

  private dropPara() {
    const rng = range.create();
    if (!this.para || (rng && this.para.contains(rng.sc))) {
      return;
    }
    if (dom.isEmpty(this.para)) {
      this.para.remove();
    }
    this.para = null;
  }

  private handleKey(event: JQuery.TriggeredEvent) {
    const { keyCode } = event;
    const rng = range.create();
    if (event.isDefaultPrevented() || (event.originalEvent as KeyboardEvent | undefined)?.isComposing ||
        event.shiftKey || event.ctrlKey || event.altKey || event.metaKey ||
        !rng || !rng.isCollapsed() || !this.editable.contains(rng.sc)) {
      return;
    }
    if (keyCode === key.code.BACKSPACE) {
      this.enterTable(event, rng);
      return;
    }

    const cell = dom.ancestor(rng.sc, dom.isCell);
    if (!cell || !key.isMove(keyCode)) {
      return;
    }
    const isVertical = keyCode === key.code.UP || keyCode === key.code.DOWN;
    const isForward = isVertical
      ? keyCode === key.code.DOWN
      : (keyCode === key.code.RIGHT) === (getComputedStyle(cell).direction !== 'rtl');
    const edge = this.findEdge(cell, isVertical, isForward);
    if (edge && (isVertical ? this.isInEdgeLine(rng, cell, isForward) : this.isAtEdge(rng, cell, isForward))) {
      event.preventDefault();
      this.leave(edge, isForward);
    }
  }

  /** Go below or above a table by a click on the empty part of the editable. */
  private handleClick(event: JQuery.TriggeredEvent) {
    const rng = range.create();
    if (event.target !== this.editable || event.button !== 0 || this.context.isDisabled() || (rng && !rng.isCollapsed())) {
      return;
    }
    const isForward = [true, false].find((isForward) => {
      const rect = edgeTable(this.editable, isForward)?.getBoundingClientRect();
      return rect && (isForward ? event.clientY! > rect.bottom : event.clientY! < rect.top);
    });
    if (isForward !== undefined) {
      this.leave(edgeChild(this.editable, isForward)!, isForward);
    }
  }

  /**
   * Find the child of the editable around a table with nothing before or after
   * it. The given cell is at that end of the table.
   */
  private findEdge(cell: HTMLElement, isVertical: boolean, isForward: boolean): Node | null {
    let node: Node = cell;
    while (node !== this.editable) {
      if (dom.isCell(node)) {
        const table = node.closest('table')!;
        const cells = listCells(table);
        const isLast = isVertical
          ? this.editor.table.isInEdgeRow(node, isForward)
          : node === (isForward ? lists.last(cells) : cells[0]);
        if (!isLast || (!isForward && table.caption)) {
          return null;
        }
        node = table;
      }
      if (sibling(node, isForward)) {
        return null;
      }
      if (node.parentNode === this.editable) {
        return node;
      }
      node = node.parentNode!;
    }
    return null;
  }

  /** Whether the caret is in the first or last line of a cell. */
  private isInEdgeLine(rng: WrappedRange, cell: HTMLElement, isForward: boolean): boolean {
    if (dom.isEmpty(cell)) {
      return true;
    }
    const element = dom.isElement(rng.sc) ? (rng.sc.childNodes[rng.so] as Element | undefined) || rng.sc : null;
    // a caret in an empty line has no rectangle of its own
    const caret = rng.getClientRects()[0] || (dom.isElement(element) ? element : rng.sc.parentElement!).getBoundingClientRect();
    const content = range.create(cell, 0, cell, dom.nodeLength(cell)).nativeRange().getBoundingClientRect();
    const space = isForward ? content.bottom - caret.bottom : caret.top - content.top;
    return space < caret.height / 2;
  }

  /** Whether nothing but the <br> that holds a line open is between the caret and the end of a cell. */
  private isAtEdge(rng: WrappedRange, cell: HTMLElement, isForward: boolean): boolean {
    const point = rng.getStartPoint();
    if (!isForward) {
      return dom.isLeftEdgePointOf(point, cell);
    }
    if (dom.isRightEdgePointOf(point, cell)) {
      return true;
    }
    const next = dom.isText(point.node) && point.offset === point.node.length
      ? point.node.nextSibling
      : point.node.childNodes[point.offset];
    return dom.isBR(next) && dom.isRightEdgePointOf({ node: next.parentNode!, offset: dom.position(next) + 1 }, cell);
  }

  private leave(edge: Node, isForward: boolean) {
    this.editor.history.openStep(); // which the text typed in the paragraph belongs to
    const para = createElementFrom(dom.emptyPara);
    this.editable.insertBefore(para, isForward ? edge.nextSibling : edge);
    this.para = para;
    this.editor.setLastRange(range.create(para, 0).select());
    para.scrollIntoView({ block: 'nearest' });
  }

  /**
   * Backspace behind a table goes to its last cell, and removes only an empty
   * paragraph. Chromium and WebKit would move the text into the cell.
   */
  private enterTable(event: JQuery.TriggeredEvent, rng: WrappedRange) {
    let node = rng.sc;
    let previous: Node | null = rng.so ? node.childNodes[rng.so - 1] || null : null;
    if (rng.so && !previous) {
      return; // in a text
    }
    while (!previous) {
      if (!dom.isPurePara(node) && !dom.isInline(node) && !isSection(node)) {
        return; // a list item, a quote or a cell, which have a behaviour of their own
      }
      previous = sibling(node, false);
      node = previous ? node : node.parentNode!;
    }
    const table = dom.isTable(previous) ? previous : edgeTable(previous, true);
    const cell = table && lists.last(listCells(table));
    if (!cell) {
      return;
    }

    event.preventDefault();
    const { editor } = this;
    const isCommand = node !== this.para && dom.isPurePara(node) && editor.table.isBlank(node);
    if (isCommand) {
      editor.beforeCommand();
      (node as HTMLElement).remove();
    }
    editor.setLastRange(editor.table.createRangeAtEnd(cell).select());
    if (isCommand) {
      editor.afterCommand();
    }
  }
}
