/** Values are strings, as the attributes of a Yorkie Text are. */
export type Attrs = Readonly<Record<string, string>>;
/** By name. The value of a mark without one, such as bold, is "true". */
export type Marks = Readonly<Record<string, string>>;

export interface Inline {
  readonly text: string;
  readonly marks: Marks;
}

/**
 * A line of text. Its inlines are canonical: none is empty, and two next to each
 * other differ in their marks. Blocks are immutable, so an unchanged one stays the
 * same object, which the view relies on.
 */
export interface Block {
  readonly type: string;
  readonly attrs: Attrs;
  readonly inlines: readonly Inline[];
}

/** A flat list: blocks do not nest. A list item has its level as an attribute. */
export interface Doc {
  readonly blocks: readonly Block[];
}

/** `offset` counts UTF-16 units of the text of the block. */
export interface Point {
  readonly block: number;
  readonly offset: number;
}

export interface Selection {
  readonly anchor: Point;
  readonly head: Point;
}

/** Everything that can happen to a document. Each one maps to edits of the shared text. */
export type Op =
  | { type: 'insertText'; at: Point; text: string; marks: Marks }
  | { type: 'deleteText'; block: number; from: number; to: number }
  /** A null value removes the mark. */
  | { type: 'setMark'; block: number; from: number; to: number; name: string; value: string | null }
  /** The new block, which gets the text after the point, has the type and attributes of the old one. */
  | { type: 'splitBlock'; at: Point }
  /** Appends the contents of the next block to this one and removes the next one. */
  | { type: 'mergeBlock'; block: number }
  | { type: 'setBlock'; block: number; blockType: string; attrs: Attrs }
  | { type: 'insertBlocks'; index: number; blocks: readonly Block[] }
  | { type: 'deleteBlocks'; index: number; count: number };

/** A place that moves with the text around it, also when others edit. */
export interface Anchor {
  /** Null if the place cannot be found anymore. */
  resolve(): Point | null;
}

export interface Peer {
  readonly id: string;
  readonly name: string;
  readonly color: string;
  readonly selection: Selection | null;
}

/** A change that did not come from `apply()`. */
export interface StoreChange {
  readonly source: 'remote' | 'undo' | 'redo';
}

/** Holds the document. `getDoc()` always returns one that the schema allows. */
export interface Store {
  getDoc(): Doc;
  /** All of the operations or none, as one undo step. Does not call the listeners of `subscribe()`. */
  apply(ops: readonly Op[]): void;
  subscribe(listener: (change: StoreChange) => void): () => void;
  undo(): boolean;
  redo(): boolean;
  canUndo(): boolean;
  canRedo(): boolean;
  anchor(point: Point): Anchor;
  /** Shows the selection to the others. */
  setSelection(selection: Selection | null): void;
  getPeers(): readonly Peer[];
  subscribePeers(listener: () => void): () => void;
  destroy(): void;
}

export interface EditorState {
  readonly doc: Doc;
  readonly selection: Selection;
  /** What the next typed text gets, or null for the marks at the caret. */
  readonly storedMarks: Marks | null;
}

export interface Transaction {
  ops?: readonly Op[];
  /** In the document after the operations. Without it, the selection is mapped. */
  selection?: Selection;
  storedMarks?: Marks | null;
}

export interface EditorChange {
  readonly source: 'local' | StoreChange['source'];
  readonly before: EditorState;
  readonly docChanged: boolean;
}
