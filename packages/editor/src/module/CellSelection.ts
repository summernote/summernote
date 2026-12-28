import dom from '@summernote/core/dom';
import key from '@summernote/core/key';
import { createElementFrom } from '@summernote/core/markup';
import range from '@summernote/core/range';
import { getHost } from '../host';
import type Context from '../Context';
import type { EventHandler } from '../types';
import type { StyleInfo } from '@summernote/core/editing/Style';
import type Editor from './Editor';

/** Commands that format text, so that they have nothing to do in a blank cell. */
const INLINE_COMMANDS = [
  'bold', 'italic', 'underline', 'strikethrough', 'superscript', 'subscript', 'removeFormat',
  'fontName', 'fontSize', 'fontSizeUnit', 'color', 'foreColor', 'backColor',
] as const;

const BLOCK_COMMANDS = [
  'justifyLeft', 'justifyCenter', 'justifyRight', 'justifyFull', 'formatBlock', 'lineHeight',
  'insertOrderedList', 'insertUnorderedList', 'indent', 'outdent',
] as const;

type CommandName = (typeof INLINE_COMMANDS)[number] | (typeof BLOCK_COMMANDS)[number];

/** The style that tells whether a command is on, and would turn it off. */
const TOGGLES: Partial<Record<CommandName, [name: keyof StyleInfo, value: string]>> = {
  bold: ['font-bold', 'bold'],
  italic: ['font-italic', 'italic'],
  underline: ['font-underline', 'underline'],
  strikethrough: ['font-strikethrough', 'strikethrough'],
  superscript: ['font-superscript', 'superscript'],
  subscript: ['font-subscript', 'subscript'],
  insertOrderedList: ['list-style', 'ordered'],
  insertUnorderedList: ['list-style', 'unordered'],
};

/** The code of every key that goes to an input method, which starts a composition. */
const KEY_CODE_IME = 229;

/**
 * Selects a rectangle of cells with the mouse, the same way in every browser.
 *
 * It is drawn over the editable and not marked in it, as everything in there is
 * content. The caret waits in the first cell, for what works at a caret.
 */
export default class CellSelection {
  context: Context;
  $editable: JQuery;
  editable: HTMLElement;
  events: Record<string, EventHandler>;
  /** The selected cells in reading order, else none. */
  cells: HTMLTableCellElement[];
  box: HTMLElement;
  /** Where the selection starts: what was clicked, or where the caret was. */
  from: Node | null;
  /** The cell that the mouse was last over while its button is held down. */
  to: Node | null;
  /** Where the mouse button was pressed. */
  anchor: CaretPosition | null;
  onMouseMove: (event: MouseEvent) => void;
  onMouseUp: (event: MouseEvent) => void;
  onSelectionChange: () => void;

  constructor(context: Context) {
    this.context = context;
    this.$editable = context.layoutInfo.editable;
    this.editable = this.$editable[0];
    this.cells = [];
    this.box = createElementFrom('<div class="note-cell-selection"></div>');
    this.from = null;
    this.to = null;
    this.anchor = null;
    this.onMouseMove = this.drag.bind(this);
    this.onMouseUp = this.drop.bind(this);
    this.onSelectionChange = () => {
      // the browser still selects text below the box while the mouse moves
      if (this.cells.length && !this.to && !this.isCaretInFirstCell()) {
        this.clear();
      }
    };

    this.events = {
      'summernote.mousedown': (we: JQuery.TriggeredEvent, event: JQuery.TriggeredEvent) => this.start(event),
      'summernote.mouseup': () => {
        // it opens by itself for selected text only
        if (this.isActive() && this.context.options.editing) {
          this.context.invoke('airPopover.update', true);
        }
      },
      'summernote.keydown': (we: JQuery.TriggeredEvent, event: JQuery.TriggeredEvent) => this.handleKey(event),
      'summernote.copy': (we: JQuery.TriggeredEvent, event: JQuery.TriggeredEvent) => this.copy(event),
      'summernote.change': () => {
        // such as a row that was added between the selected ones
        if (this.isActive() && !this.editor.table.isRectangle(this.cells)) {
          this.clear();
        }
      },
      'summernote.disable summernote.codeview.toggled': () => this.clear(),
    };
  }

  get editor(): Editor {
    return this.context.modules.editor as Editor;
  }

  initialize() {
    const on = (types: string, handler: EventHandler) => getHost().on(this.editable, types, handler);
    on('beforeinput.cellSelection compositionstart.cellSelection', (event: JQuery.TriggeredEvent) => {
      const { inputType, isComposing, data } = event.originalEvent as InputEvent;
      if (event.type === 'compositionstart') {
        this.replace();
      } else if (inputType === 'insertText' && !isComposing && this.isActive()) {
        // text without a key, as from an emoji picker; WebKit would lose it when the cell changes here
        event.preventDefault();
        this.replace();
        document.execCommand('insertText', false, data!);
      }
    });
    on('beforecopy.cellSelection beforecut.cellSelection', (event: JQuery.TriggeredEvent) => {
      // Without selected text, WebKit has no copy event unless this asks for it.
      if (this.isActive()) {
        event.preventDefault();
      }
    });
    on('cut.cellSelection', (event: JQuery.TriggeredEvent) => {
      if (this.isActive() && !event.isDefaultPrevented()) {
        this.copy(event);
        this.empty();
      }
    });
    document.addEventListener('selectionchange', this.onSelectionChange);

    BLOCK_COMMANDS.forEach((name) => this.extend(name, false));
    INLINE_COMMANDS.forEach((name) => this.extend(name, true));
  }

  destroy() {
    this.clear();
    getHost().off(this.editable, '.cellSelection');
    document.removeEventListener('selectionchange', this.onSelectionChange);
  }

  /** Whether cells are selected. An undo, for example, replaces them. */
  isActive(): boolean {
    if (this.cells.length && !this.cells.every((cell) => this.editable.contains(cell))) {
      this.clear();
    }
    return this.cells.length > 0;
  }

  /**
   * Get the selected cells, those that a text selection goes across, or the one
   * at the caret.
   */
  getCells(): HTMLTableCellElement[] {
    if (this.isActive()) {
      return this.cells;
    }
    let rng = range.create();
    if (!rng || !this.editable.contains(rng.sc)) {
      rng = this.editor.getLastRange();
    }
    const cells = this.editor.table.findCells(rng.sc, rng.ec);
    // a triple click selects up to the start of the next cell
    const last = dom.ancestor(rng.ec, dom.isCell);
    if (cells.length > 1 && dom.isLeftEdgePointOf(rng.getEndPoint(), last)) {
      const all = Array.from(last!.closest('table')!.rows).flatMap((row) => Array.from(row.cells));
      return this.editor.table.findCells(rng.sc, all[all.indexOf(last!) - 1] || rng.sc);
    }
    return cells;
  }

  clear() {
    this.stop();
    this.cells = [];
    this.box.remove();
    this.editable.classList.remove('note-selecting-cells');
  }

  private stop() {
    this.to = null;
    document.removeEventListener('mousemove', this.onMouseMove, true);
    document.removeEventListener('mouseup', this.onMouseUp, true);
  }

  /** @return whether several cells are between the two nodes */
  private select(from: Node, to: Node): boolean {
    const cells = this.editor.table.findCells(from, to);
    if (cells.length < 2) {
      return false;
    }
    if (!this.cells.length) {
      this.editable.classList.add('note-selecting-cells');
      this.context.layoutInfo.editingArea[0].appendChild(this.box);
      requestAnimationFrame(() => this.follow());
    }
    this.cells = cells;
    this.draw();
    return true;
  }

  private start(event: JQuery.TriggeredEvent) {
    const isExtending = event.shiftKey && event.button === 0 && !event.isDefaultPrevented() && !this.context.isDisabled();
    const from = this.isActive() ? this.from : document.getSelection()!.anchorNode;

    if (isExtending && from && this.editable.contains(from) && this.select(from, event.target)) {
      event.preventDefault(); // which would select text, and cells in Firefox
      this.from = from;
      this.editor.focus();
      this.track(event.target);
      return;
    }

    this.clear();
    if (event.button === 0 && !event.isDefaultPrevented() && !this.context.isDisabled() && dom.ancestor(event.target, dom.isCell)) {
      this.from = isExtending && from ? from : event.target;
      this.anchor = this.getCaretPosition(event);
      this.track(event.target);
    }
  }

  private track(target: Node) {
    this.to = dom.ancestor(target, dom.isCell);
    document.addEventListener('mousemove', this.onMouseMove, true);
    document.addEventListener('mouseup', this.onMouseUp, true);
  }

  private drag(event: MouseEvent) {
    if (!(event.buttons & 1)) { // released where the page did not notice
      this.drop(event);
      return;
    }
    // the popover of the table may be above the cells
    const target = document.elementsFromPoint(event.clientX, event.clientY)
      .find((element) => element !== this.editable && this.editable.contains(element));
    const to = dom.ancestor(target, dom.isCell);
    if (!target || to === this.to || dom.isTable(target) || /^T/.test(target.nodeName) && !to) {
      return;
    }

    this.to = to || target;
    if (this.select(this.from!, target)) {
      this.context.invoke('tablePopover.hide');
    } else if (this.cells.length) {
      // back to the text that the browser has selected all along
      this.cells = [];
      this.box.remove();
      this.editable.classList.remove('note-selecting-cells');
    }
  }

  private drop(event: MouseEvent) {
    this.stop();
    if (this.isActive()) {
      this.moveCaret();
      this.context.invoke('tablePopover.update', this.cells[this.cells.length - 1]);
      return;
    }
    // Firefox selects whole cells by itself: for a Ctrl+click, or if the mouse
    // was over another cell on its way. Make it the text between the two points.
    const rng = range.create();
    const end = this.getCaretPosition(event);
    if (this.anchor && end && rng && dom.isCell(rng.sc.childNodes[rng.so]) && this.editable.contains(rng.sc)) {
      const { offsetNode, offset } = this.anchor;
      document.getSelection()!.setBaseAndExtent(offsetNode, offset, end.offsetNode, end.offset);
      this.editor.setLastRange();
    }
  }

  private getCaretPosition(event: { clientX?: number; clientY?: number }): CaretPosition | null {
    const position = document.caretPositionFromPoint?.(event.clientX!, event.clientY!);
    return position && this.editable.contains(position.offsetNode) ? position : null;
  }

  private selectContents(cell: HTMLTableCellElement) {
    this.editor.setLastRange(range.create(cell, 0, cell, dom.nodeLength(cell)).normalize().select());
  }

  private moveCaret() {
    this.editor.setLastRange(range.create(this.cells[0], 0).normalize().select());
  }

  private isCaretInFirstCell(): boolean {
    const rng = range.create();
    return !!rng && rng.isCollapsed() && this.cells[0].contains(rng.sc);
  }

  /** Keep the box over the cells, whatever moves them: scrolling, a new size, a command. */
  private follow() {
    if (this.isActive()) {
      this.draw();
      requestAnimationFrame(() => this.follow());
    }
  }

  private draw() {
    const rects = this.cells.map((cell) => cell.getBoundingClientRect());
    const box = {
      top: Math.min(...rects.map((rect) => rect.top)),
      left: Math.min(...rects.map((rect) => rect.left)),
      bottom: Math.max(...rects.map((rect) => rect.bottom)),
      right: Math.max(...rects.map((rect) => rect.right)),
    };
    // only what the scrolling elements around the cells show
    for (let node = this.cells[0].closest('table') as HTMLElement; this.editable.contains(node); node = node.parentElement!) {
      if (getComputedStyle(node).overflow !== 'visible') {
        const rect = node.getBoundingClientRect();
        box.top = Math.max(box.top, rect.top);
        box.left = Math.max(box.left, rect.left);
        box.bottom = Math.min(box.bottom, rect.bottom);
        box.right = Math.min(box.right, rect.right);
      }
    }
    const area = this.context.layoutInfo.editingArea[0].getBoundingClientRect();
    Object.assign(this.box.style, {
      top: `${box.top - area.top}px`,
      left: `${box.left - area.left}px`,
      width: `${Math.max(box.right - box.left, 0)}px`,
      height: `${Math.max(box.bottom - box.top, 0)}px`,
      display: box.right > box.left && box.bottom > box.top ? 'block' : 'none',
    });
  }

  private handleKey(event: JQuery.TriggeredEvent) {
    if (!this.isActive() || event.isDefaultPrevented() || (event.originalEvent as KeyboardEvent | undefined)?.isComposing) {
      return;
    }
    const isShortCut = event.metaKey || (event.ctrlKey && !event.altKey);
    if (event.key?.length === 1 && !isShortCut && event.keyCode !== KEY_CODE_IME && event.keyCode !== key.code.SPACE) {
      // Before the editor looks whether there is room for more text. A space is
      // left to beforeinput, as its key also ends an undo step.
      this.replace();
    } else if (key.isRemove(event.keyCode)) {
      event.preventDefault();
      this.empty();
    } else if (key.isMove(event.keyCode) || key.isNavigation(event.keyCode) ||
        [key.code.ESCAPE, key.code.ENTER, key.code.TAB].includes(event.keyCode!)) {
      this.clear();
    }
  }

  private blank() {
    this.cells.filter((cell) => cell.innerHTML !== dom.blank).forEach((cell) => {
      cell.innerHTML = dom.blank;
    });
    this.moveCaret();
  }

  /** Remove the content of the selected cells (command). */
  private empty() {
    this.editor.beforeCommand();
    this.blank();
    this.editor.afterCommand();
  }

  /** The length of the text that replace() removes. */
  getTextLength(): number {
    return this.isActive() ? this.cells.reduce((sum, cell) => sum + cell.textContent!.length, 0) : 0;
  }

  /** Make room for the input that follows, which is undone together with this. */
  replace() {
    if (this.isActive()) {
      this.editor.history.openStep();
      this.blank();
      this.clear();
    }
  }

  private copy(event: JQuery.TriggeredEvent) {
    const data = (event.originalEvent as ClipboardEvent | undefined)?.clipboardData;
    if (!data || !this.isActive() || event.isDefaultPrevented()) {
      return;
    }
    const rows = new Map<Node, string[]>();
    this.cells.forEach((cell) => {
      const row = cell.parentNode!;
      rows.set(row, (rows.get(row) || []).concat(cell.innerText.trim().replace(/\s*[\n\t]\s*/g, ' ')));
    });
    data.setData('text/html', this.editor.table.copyCells(this.cells).outerHTML);
    data.setData('text/plain', Array.from(rows.values(), (texts) => texts.join('\t')).join('\n'));
    event.preventDefault();
  }

  /** Let a command of the editor run in each of the selected cells. */
  private extend(name: CommandName, isInline: boolean) {
    const editor = this.editor as unknown as Record<string, (...args: unknown[]) => unknown>;
    const command = editor[name];
    editor[name] = (...args) => {
      if (!this.isActive()) {
        return command.apply(editor, args);
      }
      this.runInCells(name, isInline, () => command.apply(editor, args));
    };
  }

  private runInCells(name: CommandName, isInline: boolean, run: () => void) {
    const { editor } = this;
    let cells = this.cells.filter((cell) => !isInline || !editor.table.isBlank(cell));
    const toggle = TOGGLES[name];
    if (toggle) {
      // as in text that is partly bold: first all of it, then none
      const rest = cells.filter((cell) => {
        this.selectContents(cell);
        return editor.currentStyle()[toggle[0]] !== toggle[1];
      });
      cells = rest.length ? rest : cells;
    }

    // One undo step and one change event for all cells
    const { beforeCommand, afterCommand } = editor;
    let isPreventTrigger = cells.length > 0;
    this.moveCaret();
    editor.beforeCommand();
    editor.beforeCommand = () => {};
    editor.afterCommand = (isPrevented) => {
      isPreventTrigger = isPreventTrigger && !!isPrevented;
    };
    try {
      cells.forEach((cell) => {
        this.selectContents(cell);
        run();
      });
    } finally {
      editor.beforeCommand = beforeCommand;
      editor.afterCommand = afterCommand;
    }
    this.moveCaret();
    editor.afterCommand(isPreventTrigger);
  }
}
