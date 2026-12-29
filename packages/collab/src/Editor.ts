import { applyOp, caret, clampSelection, comparePoints, endOfChange, mapPoint, mapPointByDiff } from './doc';
import type { Schema } from './schema';
import type { Anchor, EditorChange, EditorState, Selection, Store, StoreChange, Transaction } from './types';

const sameSelection = (a: Selection, b: Selection) => (
  comparePoints(a.anchor, b.anchor) === 0 && comparePoints(a.head, b.head) === 0
);

/** The state of one editor. It knows no DOM: a view shows it and sends transactions. */
export class Editor {
  state: EditorState;
  readonly isReadOnly: boolean;
  private listeners = new Set<(change: EditorChange) => void>();
  private anchors: { anchor: Anchor; head: Anchor };
  private unsubscribe: () => void;

  constructor(readonly schema: Schema, readonly store: Store, { isReadOnly = false }: { isReadOnly?: boolean } = {}) {
    this.isReadOnly = isReadOnly;
    this.state = { doc: store.getDoc(), selection: caret({ block: 0, offset: 0 }), storedMarks: null };
    this.anchors = this.createAnchors();
    this.unsubscribe = store.subscribe((change) => this.onStoreChange(change));
  }

  /** Called after each change of the state. */
  subscribe(listener: (change: EditorChange) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** A read-only editor takes selections, but ignores transactions with operations. */
  dispatch({ ops = [], selection, storedMarks }: Transaction): void {
    if (this.isReadOnly && ops.length) {
      return;
    }
    const before = this.state;
    let mapped = before.selection;
    let { doc } = before;
    // checks the operations before the store gets them
    ops.forEach((op) => {
      mapped = { anchor: mapPoint(doc, op, mapped.anchor), head: mapPoint(doc, op, mapped.head) };
      doc = applyOp(doc, op);
    });
    if (ops.length) {
      this.store.apply(ops);
      doc = this.store.getDoc();
    }
    const next = clampSelection(doc, selection || mapped);
    const isMoved = !sameSelection(next, before.selection);
    this.state = {
      doc,
      selection: next,
      storedMarks: storedMarks !== undefined ? storedMarks : ops.length || isMoved ? null : before.storedMarks,
    };
    if (ops.length || isMoved) {
      this.publishSelection();
    }
    this.emit({ source: 'local', before, docChanged: ops.length > 0 });
  }

  undo(): boolean {
    return !this.isReadOnly && this.store.undo();
  }

  redo(): boolean {
    return !this.isReadOnly && this.store.redo();
  }

  destroy(): void {
    this.unsubscribe();
    this.listeners.clear();
  }

  private onStoreChange({ source }: StoreChange) {
    const before = this.state;
    const doc = this.store.getDoc();
    const { anchor, head } = before.selection;
    let selection: Selection;
    if (source === 'remote') {
      selection = {
        anchor: this.anchors.anchor.resolve() || mapPointByDiff(before.doc, doc, anchor),
        head: this.anchors.head.resolve() || mapPointByDiff(before.doc, doc, head),
      };
    } else {
      selection = caret(endOfChange(before.doc, doc));
    }
    this.state = { doc, selection: clampSelection(doc, selection), storedMarks: source === 'remote' ? before.storedMarks : null };
    this.publishSelection();
    this.emit({ source, before, docChanged: true });
  }

  private createAnchors() {
    const { anchor, head } = this.state.selection;
    return { anchor: this.store.anchor(anchor), head: this.store.anchor(head) };
  }

  private publishSelection() {
    this.anchors = this.createAnchors();
    this.store.setSelection(this.state.selection);
  }

  private emit(change: EditorChange) {
    this.listeners.forEach((listener) => listener(change));
  }
}
