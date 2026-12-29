import type { Attrs, Block, Doc, Inline, Marks, Op, Point, Selection } from './types';

export function sameRecord(a: Attrs | Marks, b: Attrs | Marks): boolean {
  const names = Object.keys(a);
  return a === b || (names.length === Object.keys(b).length && names.every((name) => a[name] === b[name]));
}

export function sameBlock(a: Block, b: Block): boolean {
  return a === b || (
    a.type === b.type && sameRecord(a.attrs, b.attrs) && a.inlines.length === b.inlines.length &&
    a.inlines.every((inline, idx) => inline.text === b.inlines[idx].text && sameRecord(inline.marks, b.inlines[idx].marks))
  );
}

export function blockText(block: Block): string {
  return block.inlines.map((inline) => inline.text).join('');
}

export function blockLength(block: Block): number {
  return block.inlines.reduce((length, inline) => length + inline.text.length, 0);
}

/** Drop empty inlines, and join those with the same marks. */
export function joinInlines(inlines: readonly Inline[]): Inline[] {
  const joined: Inline[] = [];
  inlines.filter(({ text }) => text).forEach((inline) => {
    const last = joined[joined.length - 1];
    if (last && sameRecord(last.marks, inline.marks)) {
      joined[joined.length - 1] = { text: last.text + inline.text, marks: last.marks };
    } else {
      joined.push(inline);
    }
  });
  return joined;
}

/** The inlines between two offsets. */
export function sliceInlines(inlines: readonly Inline[], from: number, to = Infinity): Inline[] {
  let start = 0;
  return inlines.map((inline) => {
    const text = inline.text.slice(Math.max(0, from - start), Math.max(0, to - start));
    start += inline.text.length;
    return { text, marks: inline.marks };
  }).filter((inline) => inline.text);
}

export function comparePoints(a: Point, b: Point): number {
  return a.block - b.block || a.offset - b.offset;
}

export function selectionRange({ anchor, head }: Selection): { from: Point; to: Point } {
  return comparePoints(anchor, head) <= 0 ? { from: anchor, to: head } : { from: head, to: anchor };
}

export function isCollapsed({ anchor, head }: Selection): boolean {
  return comparePoints(anchor, head) === 0;
}

export function caret(point: Point): Selection {
  return { anchor: point, head: point };
}

/** The nearest point that the document has. */
export function clampPoint(doc: Doc, point: Point): Point {
  const block = Math.max(0, Math.min(point.block, doc.blocks.length - 1));
  const length = blockLength(doc.blocks[block]);
  if (block !== point.block) {
    return { block, offset: point.block < block ? 0 : length };
  }
  return { block, offset: Math.max(0, Math.min(point.offset, length)) };
}

export function clampSelection(doc: Doc, { anchor, head }: Selection): Selection {
  return { anchor: clampPoint(doc, anchor), head: clampPoint(doc, head) };
}

function splice(doc: Doc, index: number, count: number, ...blocks: Block[]): Doc {
  return { blocks: [...doc.blocks.slice(0, index), ...blocks, ...doc.blocks.slice(index + count)] };
}

function check(isValid: boolean, op: Op): asserts isValid {
  if (!isValid) {
    throw new RangeError(`The document has no such place: ${JSON.stringify(op)}`);
  }
}

/** The document after an operation. Throws if the operation does not fit it. */
export function applyOp(doc: Doc, op: Op): Doc {
  const blockAt = (index: number) => {
    check(Number.isInteger(index) && index >= 0 && index < doc.blocks.length, op);
    return doc.blocks[index];
  };
  const checkRange = (block: Block, from: number, to: number) => {
    check(Number.isInteger(from) && Number.isInteger(to) && from >= 0 && from <= to && to <= blockLength(block), op);
  };
  const replaceText = (index: number, from: number, to: number, inlines: readonly Inline[]) => {
    const block = blockAt(index);
    checkRange(block, from, to);
    return splice(doc, index, 1, {
      ...block,
      inlines: joinInlines([...sliceInlines(block.inlines, 0, from), ...inlines, ...sliceInlines(block.inlines, to)]),
    });
  };

  switch (op.type) {
    case 'insertText':
      return replaceText(op.at.block, op.at.offset, op.at.offset, [{ text: op.text, marks: op.marks }]);
    case 'deleteText':
      return replaceText(op.block, op.from, op.to, []);
    case 'setMark':
      return replaceText(op.block, op.from, op.to, sliceInlines(blockAt(op.block).inlines, op.from, op.to).map(({ text, marks }) => {
        const others = Object.fromEntries(Object.entries(marks).filter(([name]) => name !== op.name));
        return { text, marks: op.value === null ? others : { ...others, [op.name]: op.value } };
      }));
    case 'splitBlock': {
      const block = blockAt(op.at.block);
      checkRange(block, op.at.offset, op.at.offset);
      return splice(doc, op.at.block, 1,
        { ...block, inlines: sliceInlines(block.inlines, 0, op.at.offset) },
        { ...block, inlines: sliceInlines(block.inlines, op.at.offset) });
    }
    case 'mergeBlock': {
      const block = blockAt(op.block);
      return splice(doc, op.block, 2, { ...block, inlines: joinInlines([...block.inlines, ...blockAt(op.block + 1).inlines]) });
    }
    case 'setBlock':
      return splice(doc, op.block, 1, { ...blockAt(op.block), type: op.blockType, attrs: op.attrs });
    case 'insertBlocks':
      check(Number.isInteger(op.index) && op.index >= 0 && op.index <= doc.blocks.length, op);
      return splice(doc, op.index, 0, ...op.blocks.map((block) => ({ ...block, inlines: joinInlines(block.inlines) })));
    case 'deleteBlocks':
      check(op.count >= 0 && op.index >= 0 && op.index + op.count <= doc.blocks.length, op);
      return splice(doc, op.index, op.count);
  }
}

export function applyOps(doc: Doc, ops: readonly Op[]): Doc {
  return ops.reduce(applyOp, doc);
}

/** Where a point is after an operation. A point where text is inserted ends up behind it. */
export function mapPoint(doc: Doc, op: Op, point: Point): Point {
  const { block, offset } = point;
  switch (op.type) {
    case 'insertText':
      return block === op.at.block && offset >= op.at.offset ? { block, offset: offset + op.text.length } : point;
    case 'deleteText':
      return block === op.block && offset > op.from ? { block, offset: Math.max(op.from, offset - (op.to - op.from)) } : point;
    case 'splitBlock':
      if (block === op.at.block && offset >= op.at.offset) {
        return { block: block + 1, offset: offset - op.at.offset };
      }
      return block > op.at.block ? { block: block + 1, offset } : point;
    case 'mergeBlock':
      if (block === op.block + 1) {
        return { block: op.block, offset: blockLength(doc.blocks[op.block]) + offset };
      }
      return block > op.block ? { block: block - 1, offset } : point;
    case 'insertBlocks':
      return block >= op.index ? { block: block + op.blocks.length, offset } : point;
    case 'deleteBlocks':
      if (block >= op.index + op.count) {
        return { block: block - op.count, offset };
      }
      // to the end of the block before
      return block >= op.index ? { block: Math.max(0, op.index - 1), offset: op.index ? blockLength(doc.blocks[op.index - 1]) : 0 } : point;
    default:
      return point;
  }
}

/** What differs between two versions of a document, taken as one change. */
function diffDocs(before: Doc, after: Doc) {
  const a = before.blocks;
  const b = after.blocks;
  const max = Math.min(a.length, b.length);
  let start = 0;
  while (start < max && sameBlock(a[start], b[start])) {
    start++;
  }
  let end = 0;
  while (end < max - start && sameBlock(a[a.length - 1 - end], b[b.length - 1 - end])) {
    end++;
  }

  // a line break stands for the border of two blocks
  const linesOf = (blocks: readonly Block[]) => blocks.slice(start, blocks.length - end).map(blockText);
  const linesA = linesOf(a);
  const linesB = linesOf(b);
  const textA = linesA.join('\n');
  const textB = linesB.join('\n');
  const longest = Math.min(textA.length, textB.length);
  let left = 0;
  while (left < longest && textA[left] === textB[left]) {
    left++;
  }
  let right = 0;
  while (right < longest - left && textA[textA.length - 1 - right] === textB[textB.length - 1 - right]) {
    right++;
  }
  // two characters of two units can end with the same one
  if (right && /[\uDC00-\uDFFF]/.test(textB[textB.length - right])) {
    right--;
  }

  return {
    start,
    end,
    left,
    right,
    linesA,
    lengthA: textA.length,
    lengthB: textB.length,
    /** The point in the new version at an offset in the text that differs. */
    pointAt(offset: number): Point {
      let rest = offset;
      let line = 0;
      while (line < linesB.length - 1 && rest > linesB[line].length) {
        rest -= linesB[line].length + 1;
        line++;
      }
      return clampPoint(after, { block: start + line, offset: rest });
    },
  };
}

/**
 * Where a point is in another version of the document, when only the two
 * versions are known.
 */
export function mapPointByDiff(before: Doc, after: Doc, point: Point): Point {
  const { start, end, left, right, linesA, lengthA, lengthB, pointAt } = diffDocs(before, after);
  if (point.block < start) {
    return point;
  }
  if (point.block >= before.blocks.length - end) {
    return { block: point.block + after.blocks.length - before.blocks.length, offset: point.offset };
  }
  const at = linesA.slice(0, point.block - start).reduce((sum, line) => sum + line.length + 1, 0) + point.offset;
  if (at <= left) {
    return pointAt(at);
  }
  return pointAt(at >= lengthA - right ? at + lengthB - lengthA : lengthB - right);
}

/** The end of what differs, in the new version. Undo puts the caret there. */
export function endOfChange(before: Doc, after: Doc): Point {
  const { lengthB, right, pointAt } = diffDocs(before, after);
  return pointAt(lengthB - right);
}
