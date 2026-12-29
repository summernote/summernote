import { DocEventType, DocStatus, OpSource, Text } from '@yorkie-js/sdk';
import type { Document, Indexable, TextPosStruct, Unsubscribe } from '@yorkie-js/sdk';
import { applyOp, applyOps, blockLength, blockText, clampPoint, sameBlock } from '../doc';
import { repair, repairOps } from '../repair';
import type { Schema } from '../schema';
import type { Anchor, Block, Doc, Op, Peer, Point, Selection, Store, StoreChange } from '../types';
import { compare, readPieces, samePieces } from './characters';
import { END, FlatText, writeEdits } from './FlatText';
import type { Edit } from './FlatText';
import { History } from './History';
import { startOfBlock, toEdits } from './toEdits';

/** The content is a Text, and next to it is the id of its schema. */
type Root = Record<string, unknown>;
/**
 * A place behind a character. At the start of a block that is the line break of the
 * block before, so there it takes the character that follows to tell the two apart.
 */
type Pos = { left: TextPosStruct; right: TextPosStruct | null; isEnd: boolean };
type PeerData = { name: string; color: string; selection: [Pos, Pos] | null };
type StoreDocument = Document<Root, Record<string, PeerData>>;

export interface YorkieStoreOptions {
  /** How the others see this user. */
  user: { name: string; color: string };
  /** What a new document starts with. It is not used if there is content already. */
  initial?: Doc;
  /**
   * The name of the content in the root of the document and in the presence,
   * for a document with several editors. "content" if left out.
   */
  key?: string;
  /**
   * Called once when somebody else brings another schema while the store is open.
   * It keeps the last document from then on, and `apply()` throws.
   */
  onSchemaMismatch?: (error: SchemaMismatchError) => void;
}

/** The document was written with another schema, or with another version of it. */
export class SchemaMismatchError extends Error {
  constructor(readonly expected: string, readonly actual: string) {
    super(`The document has the schema "${actual}", not "${expected}".`);
    this.name = 'SchemaMismatchError';
  }
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;
const isCount = (value: unknown) => Number.isSafeInteger(value) && Number(value) >= 0;

function isTextPos(value: unknown): value is TextPosStruct {
  if (!isRecord(value) || !isCount(value.relativeOffset) || !isRecord(value.id) || !isCount(value.id.offset) || !isRecord(value.id.createdAt)) {
    return false;
  }
  const { lamport, delimiter, actorID } = value.id.createdAt;
  return typeof lamport === 'string' && /^\d{1,19}$/.test(lamport) && isCount(delimiter) && typeof actorID === 'string';
}

const isPos = (value: unknown): value is Pos => (
  isRecord(value) && isTextPos(value.left) && (value.right === null || isTextPos(value.right)) && typeof value.isEnd === 'boolean'
);

/**
 * Holds the document in a Yorkie Text. The caller attaches the document, and
 * detaches it after `destroy()`.
 *
 * The content belongs to the store: nobody else on this page may change it, with
 * `document.update()` or with the history of the document. The store does not hear
 * of that. Other keys of the root are free.
 *
 * Two people can open a new document at the same moment, and both create the
 * content. Yorkie keeps one of the two, and what was typed into the other one
 * until then is gone.
 */
export class YorkieStore implements Store {
  private readonly contentKey: string;
  private readonly schemaKey: string;
  private readonly history = new History();
  /** The content, and what it means before and after the repair. */
  private text = '';
  private pieces: ReturnType<typeof readPieces> = [];
  private rawDoc: Doc = { blocks: [] };
  private doc: Doc = { blocks: [] };
  private contentId: string | undefined;
  private flat = FlatText.read([]);
  private isWriting = false;
  private isMismatch = false;
  private published = '';
  private readonly listeners = new Set<(change: StoreChange) => void>();
  private readonly peerListeners = new Set<() => void>();
  private readonly unsubscribes: Unsubscribe[];

  /**
   * Throws a `SchemaMismatchError` if the document has another schema. Attach the
   * document before, or else its content is not known yet and gets replaced.
   */
  static open<R, P extends Indexable>(schema: Schema, document: Document<R, P>, options: YorkieStoreOptions): YorkieStore {
    return new YorkieStore(schema, document as unknown as StoreDocument, options);
  }

  private constructor(
    private readonly schema: Schema,
    private readonly document: StoreDocument,
    private readonly options: YorkieStoreOptions,
  ) {
    const { key = 'content', initial = { blocks: [] } } = options;
    this.contentKey = key;
    this.schemaKey = key === 'content' ? 'schema' : `${key}Schema`;
    this.checkSchema();
    if (!this.getText()) {
      document.update((root) => {
        const { blocks } = repair(schema, initial);
        writeEdits(this.createContent(root), FlatText.read([]), toEdits({ blocks: [] }, { type: 'insertBlocks', index: 0, blocks }));
      });
    }
    this.read();
    this.publish(null);
    this.unsubscribes = [
      document.subscribe(({ type }) => {
        // Before a snapshot, the document reports each own change that was not sent yet
        // once more. Its content is that of the snapshot with only some of them then.
        if (type !== DocEventType.LocalChange) {
          this.onRemoteChange();
        }
      }),
      document.subscribe('presence', (event) => {
        if (event.source === OpSource.Remote || event.type === DocEventType.Initialized) {
          this.peerListeners.forEach((listener) => listener());
        }
      }),
    ];
  }

  getDoc(): Doc {
    return this.doc;
  }

  apply(ops: readonly Op[]): void {
    if (!ops.length) {
      return;
    }
    this.checkSchema();
    // throws if they do not fit, before anything is written
    applyOps(this.doc, ops);
    const { repairs, undo } = this.write((root, flat) => this.writeOps(root, flat, ops));
    // Others can have written into a repair since, so it is not taken back.
    this.rebase(() => repairs);
    this.history.push(undo);
  }

  subscribe(listener: (change: StoreChange) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  undo(): boolean {
    return this.travel('undo');
  }

  redo(): boolean {
    return this.travel('redo');
  }

  canUndo(): boolean {
    return this.history.canUndo && !this.findMismatch();
  }

  canRedo(): boolean {
    return this.history.canRedo && !this.findMismatch();
  }

  /**
   * It stays behind the character in front of it, or at the start of the text. So
   * what somebody else types at a caret goes behind the caret.
   */
  anchor(point: Point): Anchor {
    const pos = this.toPos(point);
    return { resolve: () => pos && this.toPoint(pos) };
  }

  setSelection(selection: Selection | null): void {
    const anchor = selection && this.toPos(selection.anchor);
    const head = selection && this.toPos(selection.head);
    this.publish(anchor && head && [anchor, head]);
  }

  /** The points are those of the current document, so ask again after each change of it. */
  getPeers(): readonly Peer[] {
    return this.document.getOthersPresences().flatMap(({ clientID, presence }) => {
      const data: unknown = presence[this.contentKey];
      if (!isRecord(data)) {
        return [];
      }
      const { name, color, selection } = data;
      const points = Array.isArray(selection) && selection.length === 2 && selection.every(isPos) ? selection.map((pos) => this.toPoint(pos)) : [];
      const [anchor, head] = points;
      return [{
        id: clientID,
        name: typeof name === 'string' ? name : '',
        color: typeof color === 'string' && /^[#\w\s(),.%/-]{1,64}$/.test(color) ? color : 'gray',
        selection: anchor && head ? { anchor, head } : null,
      }];
    });
  }

  subscribePeers(listener: () => void): () => void {
    this.peerListeners.add(listener);
    return () => this.peerListeners.delete(listener);
  }

  destroy(): void {
    if (this.document.getStatus() === DocStatus.Attached) {
      this.publish(null);
    }
    this.unsubscribes.forEach((unsubscribe) => unsubscribe());
    this.listeners.clear();
    this.peerListeners.clear();
  }

  private getText(root: Root = this.document.getRoot()): Text | undefined {
    const content = root[this.contentKey];
    return content instanceof Text && root[this.schemaKey] === this.schema.id ? content : undefined;
  }

  private findMismatch(): SchemaMismatchError | null {
    const root: Root = this.document.getRoot();
    const id = root[this.schemaKey];
    const isOther = id !== this.schema.id && (id !== undefined || root[this.contentKey] !== undefined);
    return isOther ? new SchemaMismatchError(this.schema.id, String(id)) : null;
  }

  private checkSchema(): void {
    const error = this.findMismatch();
    if (error) {
      throw error;
    }
  }

  /** Inside of an update. */
  private createContent(root: Root): Text {
    root[this.contentKey] = new Text();
    root[this.schemaKey] = this.schema.id;
    return this.getText(root)!;
  }

  /** Inside of an update. Writes the repair first. `undo` takes back the operations. */
  private writeOps(root: Root, flat: FlatText, ops: readonly Op[]): { repairs: Edit[]; undo: Edit[] } {
    const text = this.getText(root) || this.createContent(root);
    let doc = this.rawDoc;
    const repairs: Edit[] = [];
    if (this.text && !this.text.endsWith(END)) {
      // somebody deleted the last line break, and somebody else typed in front of it
      repairs.push({ type: 'insert', at: this.text.length, text: END, attrs: {} });
      writeEdits(text, flat, repairs);
    }
    repairOps(this.schema, doc).forEach((op) => {
      const edits = toEdits(doc, op);
      writeEdits(text, flat, edits);
      repairs.push(...edits);
      doc = applyOp(doc, op);
    });
    const undos = ops.map((op) => {
      const undo = writeEdits(text, flat, toEdits(doc, op));
      doc = applyOp(doc, op);
      return undo;
    });
    return { repairs, undo: undos.reverse().flat() };
  }

  /** `change` gets a copy of the content that it can change as well. */
  private write<T>(change: (root: Root, flat: FlatText) => T): T {
    // The document calls its listeners before it returns, and maybe others before this store.
    if (this.isWriting || !samePieces(readPieces(this.getText()), this.pieces)) {
      throw new Error('The document is in the middle of a change. Use subscribe() of the store to react to one.');
    }
    let result: T | undefined;
    this.isWriting = true;
    try {
      this.document.update((root) => {
        result = change(root, this.flat.copy());
      });
    } finally {
      this.isWriting = false;
    }
    this.read();
    return result as T;
  }

  private travel(source: 'undo' | 'redo'): boolean {
    if (!(source === 'undo' ? this.canUndo() : this.canRedo())) {
      return false;
    }
    const edits = this.history.next(source);
    this.history.travel(source, this.write((root, flat) => {
      const text = this.getText(root);
      return text ? writeEdits(text, flat, edits) : [];
    }));
    this.emit({ source });
    return true;
  }

  /** Blocks that did not change stay the same objects, and are not repaired again. */
  private read(): void {
    const text = this.getText();
    this.contentId = text?.getID().toIDString();
    this.pieces = readPieces(text);
    this.flat = FlatText.read(this.pieces);
    this.text = this.flat.toString();

    const before = this.rawDoc.blocks;
    const { blocks } = this.flat.toDoc();
    const shorter = Math.min(before.length, blocks.length);
    let start = 0;
    while (start < shorter && sameBlock(before[start], blocks[start])) {
      start++;
    }
    if (start && start === before.length && start === blocks.length) {
      return;
    }
    // the first block has rules of its own, so it is never one of the last ones
    const longest = shorter - Math.max(start, 1);
    let end = 0;
    while (end < longest && sameBlock(before[before.length - 1 - end], blocks[blocks.length - 1 - end])) {
      end++;
    }

    const last = this.doc.blocks;
    const changed = last.slice(start, last.length - end);
    const known = new Map<string, Block[]>();
    changed.forEach((block) => {
      const key = blockText(block);
      const same = known.get(key);
      if (same) {
        same.push(block);
      } else {
        known.set(key, [block]);
      }
    });
    const middle = repair(this.schema, { blocks: blocks.slice(start, blocks.length - end) }, start > 0).blocks.map((block) => {
      const same = known.get(blockText(block)) || [];
      const found = same.findIndex((each) => sameBlock(each, block));
      return found < 0 ? block : same.splice(found, 1)[0];
    });
    this.rawDoc = { blocks };
    if (middle.length !== changed.length || middle.some((block, idx) => block !== changed[idx])) {
      this.doc = { blocks: [...last.slice(0, start), ...middle, ...last.slice(last.length - end)] };
    }
  }

  private onRemoteChange(): void {
    const error = this.findMismatch();
    if (error) {
      if (!this.isMismatch) {
        this.isMismatch = true;
        this.options.onSchemaMismatch?.(error);
      }
      return;
    }
    this.isMismatch = false;
    const { doc, pieces, contentId } = this;
    this.read();
    if (this.contentId === contentId) {
      this.rebase(() => compare(pieces, this.pieces, this.text));
    } else {
      // somebody else created the content as well
      this.history.clear();
    }
    if (this.doc !== doc) {
      this.emit({ source: 'remote' });
    }
  }

  /** The listeners have to hear of a change even if this fails. */
  private rebase(findEdits: () => Edit[]): void {
    try {
      this.history.rebase(findEdits());
    } catch (e) {
      this.history.clear();
    }
  }

  private emit(change: StoreChange): void {
    this.listeners.forEach((listener) => listener(change));
  }

  private toPos({ block, offset }: Point): Pos | null {
    const text = this.getText();
    // a repaired document can have more blocks
    if (!text || !this.rawDoc.blocks[block]) {
      return null;
    }
    const start = startOfBlock(this.rawDoc, block);
    const index = start + Math.min(offset, blockLength(this.rawDoc.blocks[block]));
    const hasRight = index === start && index < this.text.length;
    const [left, right] = text.indexRangeToPosRange([index, hasRight ? index + 1 : index]);
    return { left, right: hasRight ? right : null, isEnd: hasRight && this.text[index] === END };
  }

  private toPoint({ left, right, isEnd }: Pos): Point | null {
    let index: number;
    try {
      const text = this.getText()!;
      // the end of a range is the one that stays behind its character
      [, index] = text.posRangeToIndexRange([left, left]);
      if (right) {
        // new blocks in front of this one, but not the end of this one
        const [, end] = text.posRangeToIndexRange([right, right]);
        index += this.text.slice(index, Math.max(index, isEnd ? end - 1 : end)).lastIndexOf(END) + 1;
      }
    } catch (e) {
      // the text around it was removed for good, or the content was replaced
      return null;
    }
    const lines = this.text.slice(0, index).split(END);
    return clampPoint(this.doc, { block: lines.length - 1, offset: lines[lines.length - 1].length });
  }

  /** Not with `addToHistory`, so undo does not see it. */
  private publish(selection: [Pos, Pos] | null): void {
    const { name, color } = this.options.user;
    const data: PeerData = { name, color, selection };
    const published = JSON.stringify(data);
    if (published !== this.published && this.document.getStatus() !== DocStatus.Removed) {
      this.published = published;
      this.document.update((root, presence) => presence.set({ [this.contentKey]: data }));
    }
  }
}
