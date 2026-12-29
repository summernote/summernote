import { deleteRange, insertParagraph, insertText, replaceText } from '../commands';
import { blockLength, blockText, caret, clampSelection, comparePoints, isCollapsed, mapPointByDiff } from '../doc';
import type { Editor } from '../Editor';
import { isEmptyDoc } from '../repair';
import type { Doc, EditorChange, EditorState, Point, Selection } from '../types';
import { Composition } from './Composition';
import { PeerLayer } from './PeerLayer';
import { Renderer } from './Renderer';
import { bindClipboard } from './clipboard';
import { caretRect, offsetIn, readText, scrollIntoView } from './dom';
import { bindInput } from './input';
import { runAsOneStep } from './oneStep';
import { textChange } from './textChange';

export interface EditorViewOptions {
  placeholder?: string;
  /** What screen readers call the editor. */
  label?: string;
}

/** Stands for the border of two blocks where several are compared as one text. */
const BORDER = '\0';

/** So many changes without a pause (ms) are a fight with somebody who puts back what is drawn over. */
const MAX_FOREIGN_CHANGES = 10;
const FOREIGN_PAUSE = 1000;

/** Longer than the time between two syllables that an input method ends and starts at once. */
const COMPOSITION_END_DELAY = 20;

const sameSelection = (a: Selection, b: Selection) => (
  comparePoints(a.anchor, b.anchor) === 0 && comparePoints(a.head, b.head) === 0
);

/** Shows an editor in an element, and turns what the user does there into transactions. */
export class EditorView {
  readonly renderer: Renderer;
  private readonly peers: PeerLayer;
  private readonly observer: MutationObserver;
  private readonly listeners = new AbortController();
  private readonly unsubscribe: () => void;
  private readonly restore: () => void;
  private composition: Composition | null = null;
  private compositionTimer = 0;
  /** While several transactions belong together. */
  private isBatching = false;
  private isReadingSelection = false;
  private isPointerDown = false;
  private isDestroyed = false;
  /** Changes of the DOM without input, one soon after the other. */
  private foreignChanges = 0;
  private lastForeignChange = 0;

  constructor(readonly editor: Editor, readonly element: HTMLElement, options: EditorViewOptions = {}) {
    const root = element.getRootNode();
    if (root.nodeType === Node.DOCUMENT_FRAGMENT_NODE && 'host' in root) {
      // Safari and Firefox do not tell reliably where the selection is in there
      throw new Error('The editor does not work inside of a shadow root.');
    }
    this.restore = this.takeOver(options);
    this.renderer = new Renderer(editor.schema, element);
    this.observer = new MutationObserver((records) => {
      this.collect(records);
      this.readForeign();
    });
    this.observer.observe(element, { childList: true, characterData: true, subtree: true });
    this.peers = new PeerLayer(editor, element, this.renderer, this.listeners.signal);
    this.unsubscribe = editor.subscribe((change) => this.onChange(change));
    this.bind();
    this.update(false);
  }

  /** Whether the text in the DOM is not in the document yet, because an input method is at work. */
  get isComposing(): boolean {
    return !!this.composition && !this.composition.isEnding;
  }

  /** Whether the selection of the browser is the one of the editor. */
  get hasSelection(): boolean {
    const { element, editor } = this;
    const { anchorNode, focusNode } = this.domSelection;
    if (!element.contains(anchorNode) || !element.contains(focusNode)) {
      return false;
    }
    return editor.isReadOnly || this.hasFocus;
  }

  focus(): void {
    this.element.focus({ preventScroll: true });
    this.drawSelection(true);
    this.scrollToCaret();
  }

  destroy(): void {
    if (this.isDestroyed) {
      return;
    }
    try {
      this.endComposition();
    } finally {
      this.isDestroyed = true;
      this.unsubscribe();
      this.listeners.abort();
      this.observer.disconnect();
      this.peers.destroy();
      this.restore();
    }
  }

  /** Before anything that needs the state: takes what the browser did and did not tell yet. */
  sync(): void {
    if (this.composition?.isEnding) {
      this.endComposition();
    }
    this.readDom();
    this.readSelection();
  }

  /** After an `input` event. Only then blocks can have been joined or split by the browser. */
  readInput(): void {
    this.foreignChanges = 0;
    this.readDom(undefined, true);
  }

  /** Extensions of the browser can put back what is drawn over. After a few times they may keep it. */
  private readForeign(): void {
    this.collect(this.observer.takeRecords());
    if (this.composition || !this.renderer.isDirty) {
      return;
    }
    const now = Date.now();
    this.foreignChanges = now - this.lastForeignChange < FOREIGN_PAUSE ? this.foreignChanges + 1 : 1;
    this.lastForeignChange = now;
    if (this.foreignChanges <= MAX_FOREIGN_CHANGES) {
      this.readDom();
    }
  }

  /** Dispatches how the text in the DOM differs from the one that was drawn, and draws over the rest. */
  readDom(drawn: Doc = this.editor.state.doc, isInput = false): void {
    this.collect(this.observer.takeRecords());
    if (this.composition || !this.renderer.isDirty || this.isBatching) {
      return;
    }
    const { renderer, editor } = this;
    const lines = isInput ? renderer.lines() : [];
    let dirty = renderer.dirtyBlocks();
    const isRebuilt = isInput && (!dirty || lines.length !== renderer.elements.length);
    // without input, somebody else took blocks away, and they only have to be drawn again
    dirty = dirty || [];
    const first = isRebuilt ? 0 : dirty[0] ?? 0;
    const last = isRebuilt ? drawn.blocks.length - 1 : dirty[dirty.length - 1] ?? -1;
    const nodes = isRebuilt ? lines : renderer.elements.slice(first, last + 1);
    const before = drawn.blocks.slice(first, last + 1).map(blockText);
    const after = nodes.map(readText);
    const pointIn = (lines: string[], offset: number): Point => {
      let rest = offset;
      let line = 0;
      while (line < lines.length - 1 && rest > lines[line].length) {
        rest -= lines[line].length + BORDER.length;
        line++;
      }
      return { block: first + line, offset: rest };
    };
    const { focusNode, focusOffset } = this.domSelection;
    const line = this.hasFocus && focusNode ? nodes.findIndex((node) => node.contains(focusNode)) : -1;
    const text = after.join(BORDER);
    const caretOffset = line < 0 || !focusNode ? text.length : after.slice(0, line).reduce(
      (sum, { length }) => sum + length + BORDER.length, offsetIn(nodes[line], focusNode, focusOffset),
    );

    const change = textChange(before.join(BORDER), text, caretOffset);
    this.batch(() => {
      if (!change) {
        return;
      }
      const map = (point: Point) => drawn === editor.state.doc ? point : mapPointByDiff(drawn, editor.state.doc, point);
      const isCurrent = drawn === editor.state.doc;
      const from = map(pointIn(before, change.from));
      const to = map(pointIn(before, change.to));
      const [start, ...others] = change.text.split(BORDER);
      if (others.length) {
        runAsOneStep(editor, (copy) => {
          deleteRange(copy, from, to);
          copy.dispatch({ selection: caret(from) });
          insertText(copy, start);
          others.forEach((other) => {
            insertParagraph(copy);
            insertText(copy, other);
          });
        });
      } else {
        replaceText(editor, from, to, start);
      }
      if (line >= 0 && isCurrent) {
        this.select(caret(pointIn(after, caretOffset)));
      }
    }, () => this.update(this.hasFocus && !!change));
  }

  startComposition(): void {
    if (this.editor.isReadOnly || this.isComposing) {
      return;
    }
    this.endComposition();
    this.sync();
    this.drawSelection();
    this.composition = new Composition(this.editor.state, this.renderer);
    this.element.classList.remove('sn-collab-empty');
  }

  /** Later, since some browsers still change the DOM, and the next one may start at once. */
  endCompositionSoon(data: string): void {
    if (this.composition) {
      this.composition.isEnding = true;
      this.composition.data = data;
      window.clearTimeout(this.compositionTimer);
      this.compositionTimer = window.setTimeout(() => this.endComposition(), COMPOSITION_END_DELAY);
    }
  }

  /** Dispatches the composed text. */
  endComposition(): void {
    const { composition, editor, renderer } = this;
    if (!composition) {
      return;
    }
    window.clearTimeout(this.compositionTimer);
    this.composition = null;
    this.collect(this.observer.takeRecords());
    const { anchorNode, anchorOffset, focusNode, focusOffset } = this.domSelection;
    const change = composition.read(focusNode && { node: focusNode, offset: focusOffset });
    // where the browser has the caret, if the blocks are still those in the DOM
    const isInPlace = !composition.hasFollowed && composition.loose.size === 0 && this.hasSelection && anchorNode && focusNode;
    const anchor = isInPlace && renderer.pointAt(anchorNode, anchorOffset);
    const head = isInPlace && renderer.pointAt(focusNode, focusOffset);
    this.batch(() => {
      if (change && (change.text || comparePoints(change.from, change.to) !== 0)) {
        replaceText(editor, change.from, change.to, change.text);
      }
      if (anchor && head) {
        this.select({ anchor, head });
      }
    }, () => {
      renderer.markDirty(composition.element);
      this.update(true);
    });
  }

  private get domSelection() {
    return this.element.ownerDocument.getSelection() as globalThis.Selection;
  }

  private get hasFocus(): boolean {
    return this.element.ownerDocument.activeElement === this.element;
  }

  private takeOver({ placeholder, label }: EditorViewOptions): () => void {
    const { element, editor: { isReadOnly } } = this;
    const attributes: Record<string, string> = {
      'contenteditable': String(!isReadOnly),
      'role': 'textbox',
      'aria-multiline': 'true',
      // the translation of a browser would end up in the document
      'translate': 'no',
      ...(isReadOnly && { 'aria-readonly': 'true', 'tabindex': '0' }),
      ...(label !== undefined && { 'aria-label': label }),
      ...(placeholder !== undefined && { 'data-placeholder': placeholder, 'aria-placeholder': placeholder }),
    };
    const old = ['class', ...Object.keys(attributes)].map((name) => [name, element.getAttribute(name)] as const);
    const children = Array.from(element.childNodes);
    element.replaceChildren();
    element.classList.add('sn-collab');
    Object.entries(attributes).forEach(([name, value]) => element.setAttribute(name, value));
    return () => {
      old.forEach(([name, value]) => value === null ? element.removeAttribute(name) : element.setAttribute(name, value));
      element.replaceChildren(...children);
    };
  }

  private bind(): void {
    const { element } = this;
    const { ownerDocument } = element;
    const { signal } = this.listeners;
    bindInput(this, signal);
    bindClipboard(this, signal);
    ownerDocument.addEventListener('selectionchange', () => {
      if (!this.composition) {
        this.readForeign();
        this.readSelection();
      }
    }, { signal });

    element.addEventListener('mousedown', (event) => {
      this.isPointerDown = true;
      if (event.button === 0 && event.detail === 3 && !this.isComposing) {
        this.selectBlock(event);
      }
    }, { signal });
    // after a drag there is no mouseup, and no dragend if the dragged element is gone
    ['mouseup', 'dragend', 'drop', 'pointercancel'].forEach((type) => {
      ownerDocument.addEventListener(type, () => {
        this.isPointerDown = false;
      }, { capture: true, signal });
    });
    element.addEventListener('focus', () => {
      // the selection may have moved while another element had the focus
      if (!this.isPointerDown) {
        this.drawSelection(true);
      }
    }, { signal });
    element.addEventListener('blur', () => {
      this.isPointerDown = false;
      this.endComposition();
    }, { signal });
  }

  /** On a triple click, browsers select up to the start of the next block, and typing would join the two. */
  private selectBlock(event: MouseEvent): void {
    const block = this.renderer.elements.findIndex((element) => element.contains(event.target as Node));
    if (block >= 0) {
      event.preventDefault();
      const head = { block, offset: blockLength(this.editor.state.doc.blocks[block]) };
      this.element.focus({ preventScroll: true });
      this.select({ anchor: { block, offset: 0 }, head });
      this.drawSelection(true);
    }
  }

  private onChange({ source, before, docChanged }: EditorChange): void {
    this.composition?.follow(this.editor.state.doc);
    if (this.isBatching) {
      return;
    }
    this.collect(this.observer.takeRecords());
    if (!this.composition && docChanged && this.renderer.isDirty) {
      // typed at the same moment
      this.readDom(before.doc);
      return;
    }
    if (source === 'remote' && !this.composition) {
      this.keepMovedSelection(before);
    }
    this.update(source !== 'remote' && !this.isReadingSelection);
  }

  /** The user may have moved the caret just before, and `selectionchange` comes later. */
  private keepMovedSelection({ doc, selection }: EditorState): void {
    const moved = this.hasSelection && this.shownSelection();
    if (moved && !sameSelection(moved, selection)) {
      const map = (point: Point) => mapPointByDiff(doc, this.editor.state.doc, point);
      this.batch(() => this.select({ anchor: map(moved.anchor), head: map(moved.head) }));
    }
  }

  /** The selection of the browser in the blocks that are drawn. */
  private shownSelection(): Selection | null {
    const { anchorNode, anchorOffset, focusNode, focusOffset } = this.domSelection;
    const anchor = anchorNode && this.renderer.pointAt(anchorNode, anchorOffset);
    const head = focusNode && this.renderer.pointAt(focusNode, focusOffset);
    return anchor && head && { anchor, head };
  }

  /** `after` runs also if the store refuses a change, so nobody goes on typing what is not in the document. */
  private batch(run: () => void, after?: () => void): void {
    this.isBatching = true;
    try {
      run();
    } finally {
      this.isBatching = false;
      after?.();
    }
  }

  private select(selection: Selection): void {
    const next = clampSelection(this.editor.state.doc, selection);
    if (!sameSelection(next, this.editor.state.selection)) {
      this.editor.dispatch({ selection: next });
    }
  }

  /** Makes the DOM show the state. */
  private update(isScrolling: boolean): void {
    const { element, renderer, composition } = this;
    const { doc } = this.editor.state;
    const hadSelection = this.hasSelection;
    renderer.draw(doc.blocks, composition);
    element.classList.toggle('sn-collab-empty', !composition && isEmptyDoc(doc));
    this.observer.takeRecords();
    if (hadSelection || this.hasFocus) {
      this.drawSelection(hadSelection);
      if (isScrolling && !composition) {
        this.scrollToCaret();
      }
    }
    this.peers.update();
  }

  private readSelection(): void {
    if (this.composition || !this.hasSelection) {
      return;
    }
    const shown = this.shownSelection();
    if (!shown) {
      return;
    }
    this.isReadingSelection = true;
    try {
      this.select(shown);
    } finally {
      this.isReadingSelection = false;
    }
    this.drawSelection();
  }

  /**
   * Leaves the selection of the browser alone if it is there already. To set it
   * would end a composition, and moves the screen of a phone.
   */
  private drawSelection(isOwn = this.hasSelection): void {
    if (this.composition || !(this.editor.isReadOnly ? isOwn : this.hasFocus)) {
      return;
    }
    const { selection } = this.editor.state;
    const { renderer, element, domSelection } = this;
    const { anchorNode, focusNode } = domSelection;
    const shown = this.shownSelection();
    // a caret between the blocks is no place to type
    const isPlaced = !isCollapsed(selection) || (anchorNode !== element && focusNode !== element);
    if (shown && isPlaced && sameSelection(shown, selection)) {
      return;
    }
    const from = renderer.positionAt(selection.anchor);
    const to = renderer.positionAt(selection.head);
    domSelection.setBaseAndExtent(from.node, from.offset, to.node, to.offset);
  }

  private scrollToCaret(): void {
    scrollIntoView(this.element, caretRect(this.renderer.positionAt(this.editor.state.selection.head)));
  }

  /** Remembers where somebody else has changed the DOM. */
  private collect(records: readonly MutationRecord[]): void {
    records.forEach(({ target }) => {
      let node: Node | null = target;
      while (node && node !== this.element && node.parentNode !== this.element) {
        node = node.parentNode;
      }
      if (node) {
        this.renderer.markDirty(node);
      }
    });
  }
}
