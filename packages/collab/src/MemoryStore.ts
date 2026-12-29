import { applyOps, clampPoint, mapPointByDiff } from './doc';
import { repair } from './repair';
import type { Schema } from './schema';
import type { Anchor, Doc, Op, Peer, Point, Store, StoreChange } from './types';

/** A document of one user, that nobody else sees. */
export class MemoryStore implements Store {
  private doc: Doc;
  private undos: Doc[] = [];
  private redos: Doc[] = [];
  private listeners = new Set<(change: StoreChange) => void>();

  constructor(private readonly schema: Schema, doc: Doc = { blocks: [] }) {
    this.doc = repair(schema, doc);
  }

  getDoc(): Doc {
    return this.doc;
  }

  apply(ops: readonly Op[]): void {
    const doc = repair(this.schema, applyOps(this.doc, ops));
    this.undos.push(this.doc);
    this.redos = [];
    this.doc = doc;
  }

  subscribe(listener: (change: StoreChange) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private travel(from: Doc[], to: Doc[], source: 'undo' | 'redo'): boolean {
    const doc = from.pop();
    if (!doc) {
      return false;
    }
    to.push(this.doc);
    this.doc = doc;
    this.listeners.forEach((listener) => listener({ source }));
    return true;
  }

  undo(): boolean {
    return this.travel(this.undos, this.redos, 'undo');
  }

  redo(): boolean {
    return this.travel(this.redos, this.undos, 'redo');
  }

  canUndo(): boolean {
    return this.undos.length > 0;
  }

  canRedo(): boolean {
    return this.redos.length > 0;
  }

  anchor(point: Point): Anchor {
    const { doc } = this;
    return { resolve: () => clampPoint(this.doc, mapPointByDiff(doc, this.doc, point)) };
  }

  setSelection(): void {
    // nobody to show it to
  }

  getPeers(): readonly Peer[] {
    return [];
  }

  subscribePeers(): () => void {
    return () => undefined;
  }

  destroy(): void {
    this.listeners.clear();
  }
}
