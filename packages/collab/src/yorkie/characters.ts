import type { Text } from '@yorkie-js/sdk';
import type { Edit } from './FlatText';

type Node = NonNullable<ReturnType<ReturnType<Text['getTreeByID']>['lastEntry']>>['value'];

/** Characters that were typed together. Yorkie numbers them from `offset`. */
export interface Piece {
  id: ReturnType<Node['getID']>;
  length: number;
  value: Node['getValue'] extends () => infer Value ? Value : never;
}

/** What identifies the characters of a Text, in their order. */
export function readPieces(text: Text | undefined): Piece[] {
  let node = text?.getTreeByID().lastEntry()?.value;
  while (node?.getPrev()) {
    node = node.getPrev();
  }
  const pieces: Piece[] = [];
  for (; node; node = node.getNext()) {
    if (node.getLength()) {
      pieces.push({ id: node.getID(), length: node.getLength(), value: node.getValue() });
    }
  }
  return pieces;
}

const toKeys = (pieces: readonly Piece[]) => pieces.flatMap(({ id, length }) => {
  const time = id.getCreatedAt().toIDString();
  return Array.from({ length }, (_, idx) => `${time}:${id.getOffset() + idx}`);
});

// they are other objects after a snapshot
const isSame = (a: Piece, b: Piece) => a.length === b.length && (a.id === b.id || a.id.equals(b.id));

export const samePieces = (a: readonly Piece[], b: readonly Piece[]) => (
  a.length === b.length && a.every((piece, idx) => isSame(piece, b[idx]))
);

/**
 * What was deleted and inserted between two versions. Characters never change
 * their order, so this is exact, also after a snapshot. The indexes in the events
 * of Yorkie can be wrong next to deleted text.
 */
export function compare(before: readonly Piece[], after: readonly Piece[], text: string): Edit[] {
  const shorter = Math.min(before.length, after.length);
  let start = 0;
  let at = 0;
  while (start < shorter && isSame(before[start], after[start])) {
    at += after[start++].length;
  }
  let end = 0;
  while (end < shorter - start && isSame(before[before.length - 1 - end], after[after.length - 1 - end])) {
    end++;
  }
  const a = toKeys(before.slice(start, before.length - end));
  const b = toKeys(after.slice(start, after.length - end));
  const known = new Set(a);
  const left = new Set(b);

  const edits: Edit[] = [];
  let idx = 0;
  let next = 0;
  while (idx < a.length || next < b.length) {
    const from = idx;
    while (idx < a.length && (next === b.length || !left.has(a[idx]))) {
      idx++;
    }
    if (idx > from) {
      edits.push({ type: 'delete', at, length: idx - from });
    }
    const first = next;
    while (next < b.length && (idx === a.length || !known.has(b[next]))) {
      next++;
    }
    if (next > first) {
      edits.push({ type: 'insert', at, text: text.slice(at, at + next - first), attrs: {} });
      at += next - first;
    }
    while (idx < a.length && next < b.length && left.has(a[idx]) && known.has(b[next])) {
      idx++;
      next++;
      at++;
    }
  }
  return edits;
}
