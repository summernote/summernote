import type { Edit } from './FlatText';

const MAX_STEPS = 200;

/** How many indexes of one range are in front of an index. */
const before = (at: number, length: number, index: number) => Math.max(0, Math.min(length, index - at));

const overlap = (a: number, lengthA: number, b: number, lengthB: number) => (
  Math.max(0, Math.min(a + lengthA, b + lengthB) - Math.max(a, b))
);

function withRange<T extends Exclude<Edit, { type: 'insert' }>>(edit: T, at: number, length: number): T[] {
  return length > 0 ? [{ ...edit, at, length }] : [];
}

/** Two edits of the same text. Returns what each one is after the other. */
function transformOne(edit: Edit, other: Edit): [Edit[], Edit[]] {
  // a style moves nothing
  if (edit.type === 'style') {
    return [other.type === 'style' ? [edit] : transformRange(edit, other), [other]];
  }
  if (other.type === 'style') {
    return [[edit], transformRange(other, edit)];
  }
  if (edit.type === 'insert' && other.type === 'insert') {
    return edit.at <= other.at
      ? [[edit], [{ ...other, at: other.at + edit.text.length }]]
      : [[{ ...edit, at: edit.at + other.text.length }], [other]];
  }
  return [
    edit.type === 'insert' ? transformInsert(edit, other) : transformRange(edit, other),
    other.type === 'insert' ? transformInsert(other, edit) : transformRange(other, edit),
  ];
}

function transformInsert(edit: Edit & { type: 'insert' }, other: Edit): Edit[] {
  return [other.type === 'delete' ? { ...edit, at: edit.at - before(other.at, other.length, edit.at) } : edit];
}

/** A range leaves out what was inserted into it. */
function transformRange(edit: Exclude<Edit, { type: 'insert' }>, other: Edit): Edit[] {
  const { at, length } = edit;
  if (other.type === 'delete') {
    return withRange(edit, at - before(other.at, other.length, at), length - overlap(at, length, other.at, other.length));
  }
  if (other.type === 'insert') {
    const added = other.text.length;
    if (other.at <= at) {
      return withRange(edit, at + added, length);
    }
    if (other.at < at + length) {
      const left = other.at - at;
      return [...withRange(edit, other.at + added, length - left), ...withRange(edit, at, left)];
    }
  }
  return [edit];
}

/** The same for the parts of one edit and another edit. */
function transformParts(parts: readonly Edit[], other: Edit): [Edit[], Edit[]] {
  let others = [other];
  const moved = parts.flatMap((part) => {
    // It has several parts only after an insertion, and an insertion always stays one edit.
    let own = [part];
    others = others.flatMap((each) => {
      if (!own.length) {
        return [each];
      }
      const [next, rest] = transformOne(own[0], each);
      own = next;
      return rest;
    });
    return own;
  });
  return [moved, others];
}

/** The same for lists, whose edits happen one after the other. */
function transform(edits: readonly Edit[], others: readonly Edit[]): [readonly Edit[], readonly Edit[]] {
  let rest = others;
  const moved = edits.flatMap((edit) => {
    let parts = [edit];
    rest = rest.flatMap((other) => {
      const [next, others] = transformParts(parts, other);
      parts = next;
      return others;
    });
    return parts;
  });
  return [moved, rest];
}

/**
 * The edits that take back one's own changes. Those of others move them along, so
 * they fit the text of now. The history of Yorkie can throw, or give different
 * documents, once deleted text was cleaned up.
 */
export class History {
  private undos: (readonly Edit[])[] = [];
  private redos: (readonly Edit[])[] = [];

  get canUndo(): boolean {
    return this.undos.length > 0;
  }

  get canRedo(): boolean {
    return this.redos.length > 0;
  }

  push(undo: readonly Edit[]): void {
    if (undo.length) {
      this.undos = [...this.undos, undo].slice(-MAX_STEPS);
      this.redos = [];
    }
  }

  /** The edits that the next `undo` or `redo` writes. */
  next(source: 'undo' | 'redo'): readonly Edit[] {
    const steps = source === 'undo' ? this.undos : this.redos;
    return steps[steps.length - 1] || [];
  }

  /** They are written. `back` takes them back again. */
  travel(source: 'undo' | 'redo', back: readonly Edit[]): void {
    const [from, to] = source === 'undo' ? [this.undos, this.redos] : [this.redos, this.undos];
    from.pop();
    if (back.length) {
      to.push(back);
    }
  }

  /** Somebody else changed the text. */
  rebase(others: readonly Edit[]): void {
    const move = (steps: (readonly Edit[])[]) => {
      let rest = others;
      for (let idx = steps.length - 1; idx >= 0 && rest.length; idx--) {
        [steps[idx], rest] = transform(steps[idx], rest);
      }
    };
    move(this.undos);
    move(this.redos);
    // steps with nothing left to take back
    this.undos = this.undos.filter((edits) => edits.length);
    this.redos = this.redos.filter((edits) => edits.length);
  }

  clear(): void {
    this.undos = [];
    this.redos = [];
  }
}
