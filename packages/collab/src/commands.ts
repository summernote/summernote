import {
  applyOp, blockLength, blockText, caret, clampSelection, comparePoints, isCollapsed, sameRecord, selectionRange, sliceInlines,
} from './doc';
import type { Editor } from './Editor';
import type { Schema } from './schema';
import type { Attrs, Block, Doc, Inline, Marks, Op, Point, Selection } from './types';

/** The type that a block at this index gets when somebody asks for `type`. */
function typeAt(schema: Schema, index: number, type: string): string {
  const { defaultBlock, firstBlock } = schema.spec;
  if (firstBlock && index === 0) {
    return firstBlock;
  }
  return type === firstBlock || !schema.block(type) ? defaultBlock : type;
}

// More runs of text than this are inserted as a block and merged.
const MAX_INSERTS = 50;

/** Collects operations, and keeps the document valid. */
class Change {
  readonly ops: Op[] = [];

  constructor(private readonly schema: Schema, public doc: Doc) {}

  add(op: Op): void {
    this.doc = applyOp(this.doc, op);
    this.ops.push(op);
  }

  setBlock(index: number, type: string, attrs: Attrs = {}): void {
    const block = this.doc.blocks[index];
    const blockType = typeAt(this.schema, index, type);
    const cleaned = this.schema.cleanAttrs(blockType, attrs);
    if (block.type !== blockType || !sameRecord(block.attrs, cleaned)) {
      this.add({ type: 'setBlock', block: index, blockType, attrs: cleaned });
    }
    this.cleanMarks(index);
  }

  merge(index: number): void {
    this.add({ type: 'mergeBlock', block: index });
    this.cleanMarks(index);
  }

  deleteRange(from: Point, to: Point): void {
    if (from.block === to.block) {
      this.deleteText(from.block, from.offset, to.offset);
      return;
    }
    this.deleteText(from.block, from.offset, blockLength(this.doc.blocks[from.block]));
    this.deleteText(to.block, 0, to.offset);
    if (to.block > from.block + 1) {
      this.add({ type: 'deleteBlocks', index: from.block + 1, count: to.block - from.block - 1 });
    }
    this.merge(from.block);
  }

  /** Returns the point behind the text. */
  insertInlines(at: Point, inlines: readonly Inline[]): Point {
    const { type } = this.doc.blocks[at.block];
    const cleaned = inlines.filter(({ text }) => text).map(({ text, marks }) => ({ text, marks: this.schema.cleanMarks(type, marks) }));
    if (cleaned.length > MAX_INSERTS) {
      this.insertAsBlock(at, cleaned);
    } else {
      cleaned.reduce((offset, { text, marks }) => {
        this.add({ type: 'insertText', at: { block: at.block, offset }, text, marks });
        return offset + text.length;
      }, at.offset);
    }
    return { block: at.block, offset: at.offset + cleaned.reduce((length, { text }) => length + text.length, 0) };
  }

  /** Each operation goes through the whole block, so many of them take too long. */
  private insertAsBlock({ block: index, offset }: Point, inlines: readonly Inline[]): void {
    const block = this.doc.blocks[index];
    const isInside = offset > 0 && offset < blockLength(block);
    if (isInside) {
      this.add({ type: 'splitBlock', at: { block: index, offset } });
    }
    this.add({ type: 'insertBlocks', index: offset > 0 ? index + 1 : index, blocks: [{ ...block, inlines }] });
    this.merge(index);
    if (isInside) {
      this.merge(index);
    }
  }

  private deleteText(block: number, from: number, to: number): void {
    if (from < to) {
      this.add({ type: 'deleteText', block, from, to });
    }
  }

  private cleanMarks(index: number): void {
    const { type, inlines } = this.doc.blocks[index];
    let from = 0;
    inlines.forEach(({ text, marks }) => {
      const to = from + text.length;
      Object.keys(marks).filter((name) => !this.schema.allowsMark(type, name, marks[name])).forEach((name) => {
        this.add({ type: 'setMark', block: index, from, to, name, value: null });
      });
      from = to;
    });
  }
}

function startChange({ schema, state }: Editor): Change {
  return new Change(schema, state.doc);
}

function commit(editor: Editor, { ops }: Change, selection?: Selection, storedMarks?: Marks | null): boolean {
  if (!ops.length) {
    return false;
  }
  editor.dispatch({ ops, selection, storedMarks });
  return true;
}

function sortedRange(doc: Doc, from: Point, to: Point) {
  return selectionRange(clampSelection(doc, { anchor: from, head: to }));
}

/** The marks that text typed at a point gets. */
function marksAtPoint(schema: Schema, { type, inlines }: Block, offset: number): Marks {
  const before: Marks | undefined = offset > 0 ? sliceInlines(inlines, offset - 1, offset)[0]?.marks : undefined;
  const after: Marks | undefined = sliceInlines(inlines, offset, offset + 1)[0]?.marks;
  const marks = Object.entries(before || after || {}).filter(([name, value]) => (
    schema.mark(name)?.inclusive !== false || (before?.[name] === value && after?.[name] === value)
  ));
  return schema.cleanMarks(type, Object.fromEntries(marks));
}

interface Segment {
  block: number;
  from: number;
  to: number;
  inlines: Inline[];
}

/** The selected text of each block. */
function selectedText({ state }: Editor): Segment[] {
  const { from, to } = selectionRange(state.selection);
  return state.doc.blocks.slice(from.block, to.block + 1).map((block, idx) => {
    const index = from.block + idx;
    const start = index === from.block ? from.offset : 0;
    const end = index === to.block ? to.offset : blockLength(block);
    return { block: index, from: start, to: end, inlines: sliceInlines(block.inlines, start, end) };
  }).filter((segment) => segment.inlines.length);
}

/**
 * Indexes of the selected blocks. Without the last one if only its start is
 * selected, as a triple click does.
 */
function selectedBlocks({ state }: Editor): number[] {
  const { from, to } = selectionRange(state.selection);
  const last = to.block > from.block && to.offset === 0 ? to.block - 1 : to.block;
  return Array.from({ length: last - from.block + 1 }, (_, idx) => from.block + idx);
}

/** The text around a caret that has the same value of a mark. Null if the caret is not inside of it. */
function markAround({ state }: Editor, name: string): Segment | null {
  const { block, offset } = state.selection.head;
  const { inlines } = state.doc.blocks[block];
  let found: Segment | null = null;
  let current: Segment | null = null;
  let start = 0;
  inlines.forEach((inline) => {
    const end = start + inline.text.length;
    if (inline.marks[name] === undefined) {
      current = null;
    } else if (current && current.inlines[0].marks[name] === inline.marks[name]) {
      current.to = end;
      current.inlines.push(inline);
    } else {
      current = { block, from: start, to: end, inlines: [inline] };
    }
    if (current && current.from < offset && offset < end) {
      found = current;
    }
    start = end;
  });
  return found;
}

/** The marks at the caret, or of the first selected character. */
export function marksAt(editor: Editor): Marks {
  const { schema, state } = editor;
  if (state.storedMarks) {
    return state.storedMarks;
  }
  if (!isCollapsed(state.selection)) {
    return selectedText(editor)[0]?.inlines[0].marks || {};
  }
  const { block, offset } = state.selection.head;
  return marksAtPoint(schema, state.doc.blocks[block], offset);
}

/** Whether the caret, or all selected text that can have the mark, has it. */
export function isMarkActive(editor: Editor, name: string): boolean {
  const { schema, state } = editor;
  if (isCollapsed(state.selection)) {
    return marksAt(editor)[name] !== undefined;
  }
  const inlines = selectedText(editor).filter(({ block }) => canHaveMark(schema, state.doc.blocks[block].type, name))
    .flatMap((segment) => segment.inlines);
  return inlines.length > 0 && inlines.every(({ marks }) => marks[name] !== undefined);
}

function canHaveMark(schema: Schema, type: string, name: string): boolean {
  const allowed = schema.block(type)?.marks;
  return !allowed || allowed.includes(name);
}

/** The block where the selection starts. */
export function activeBlock({ state }: Editor): Block {
  return state.doc.blocks[selectionRange(state.selection).from.block];
}

/** Replaces the selection. */
export function insertText(editor: Editor, text: string): boolean {
  const { from, to } = selectionRange(editor.state.selection);
  return replaceText(editor, from, to, text);
}

/** The text gets the marks of the text it replaces, or of the place. The caret ends up behind it. */
export function replaceText(editor: Editor, from: Point, to: Point, text: string): boolean {
  const { schema, state } = editor;
  const range = sortedRange(state.doc, from, to);
  const { head } = state.selection;
  const block = state.doc.blocks[range.from.block];
  const isAtCaret = comparePoints(range.from, head) <= 0 && comparePoints(head, range.to) <= 0;
  const replaced = range.to.block > range.from.block ? Infinity : range.to.offset;
  const marks = (isAtCaret && state.storedMarks) || sliceInlines(block.inlines, range.from.offset, replaced)[0]?.marks ||
    marksAtPoint(schema, block, range.from.offset);

  const change = startChange(editor);
  change.deleteRange(range.from, range.to);
  return commit(editor, change, caret(change.insertInlines(range.from, [{ text, marks }])));
}

export function insertLineBreak(editor: Editor): boolean {
  return insertText(editor, '\n');
}

export function deleteRange(editor: Editor, from: Point, to: Point): boolean {
  const range = sortedRange(editor.state.doc, from, to);
  const change = startChange(editor);
  change.deleteRange(range.from, range.to);
  return commit(editor, change, caret(range.from));
}

export function deleteSelection(editor: Editor): boolean {
  const { anchor, head } = editor.state.selection;
  return deleteRange(editor, anchor, head);
}

/** Enter */
export function insertParagraph(editor: Editor): boolean {
  const { schema, state } = editor;
  const { defaultBlock } = schema.spec;
  const { from, to } = selectionRange(state.selection);
  if (isCollapsed(state.selection) && !blockLength(state.doc.blocks[from.block]) && leaveList(editor, from.block)) {
    return true;
  }

  const marks = marksAt(editor);
  const change = startChange(editor);
  change.deleteRange(from, to);
  const block = change.doc.blocks[from.block];
  const length = blockLength(block);
  const next = schema.block(block.type)?.next;
  change.add({ type: 'splitBlock', at: from });

  const isAtEnd = from.offset === length;
  if (!isAtEnd && from.offset === 0 && next !== undefined && next !== block.type) {
    change.setBlock(from.block, defaultBlock);
  }
  // the first block of some schemas has a type that no other can have
  const isUnique = block.type === schema.spec.firstBlock;
  const type = isAtEnd || isUnique ? next ?? block.type : block.type;
  change.setBlock(from.block + 1, type, type === block.type ? block.attrs : {});
  const isContinued = isAtEnd && change.doc.blocks[from.block + 1].type === block.type && Object.keys(marks).length > 0;
  return commit(editor, change, caret({ block: from.block + 1, offset: 0 }), isContinued ? marks : null);
}

/** A list item moves one level up, or stops being one. */
function leaveList(editor: Editor, index: number): boolean {
  const { schema, state } = editor;
  if (!schema.block(state.doc.blocks[index].type)?.isListItem) {
    return false;
  }
  const change = startChange(editor);
  if (!shiftLevel(change, schema, index, -1)) {
    change.setBlock(index, schema.spec.defaultBlock);
  }
  return commit(editor, change);
}

function shiftLevel(change: Change, schema: Schema, index: number, by: number): boolean {
  const { type, attrs } = change.doc.blocks[index];
  const level = String(Number(attrs.level) + by);
  if (!schema.block(type)?.isListItem || Number(level) < 0 || schema.cleanAttrs(type, { ...attrs, level }).level !== level) {
    return false;
  }
  change.setBlock(index, type, { ...attrs, level });
  return true;
}

function graphemeAt(text: string, offset: number): { from: number; to: number } {
  const found = new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(text).containing(offset);
  return found ? { from: found.index, to: found.index + found.segment.length } : { from: offset, to: offset + 1 };
}

/** Backspace */
export function deleteBackward(editor: Editor): boolean {
  const { schema, state } = editor;
  if (!isCollapsed(state.selection)) {
    return deleteSelection(editor);
  }
  const { block: index, offset } = state.selection.head;
  if (offset > 0) {
    const { from } = graphemeAt(blockText(state.doc.blocks[index]), offset - 1);
    return deleteRange(editor, { block: index, offset: from }, { block: index, offset });
  }
  if (leaveList(editor, index)) {
    return true;
  }
  const change = startChange(editor);
  if (state.doc.blocks[index].type !== schema.spec.defaultBlock) {
    change.setBlock(index, schema.spec.defaultBlock);
    return commit(editor, change);
  }
  if (index === 0) {
    return false;
  }
  change.merge(index - 1);
  return commit(editor, change, caret({ block: index - 1, offset: blockLength(state.doc.blocks[index - 1]) }));
}

/** Delete */
export function deleteForward(editor: Editor): boolean {
  const { state } = editor;
  if (!isCollapsed(state.selection)) {
    return deleteSelection(editor);
  }
  const { block: index, offset } = state.selection.head;
  const block = state.doc.blocks[index];
  if (offset < blockLength(block)) {
    const { to } = graphemeAt(blockText(block), offset);
    return deleteRange(editor, { block: index, offset }, { block: index, offset: to });
  }
  const next = state.doc.blocks[index + 1];
  if (!next) {
    return false;
  }
  const change = startChange(editor);
  change.merge(index);
  if (!blockLength(block)) {
    // as if the empty block was deleted
    change.setBlock(index, next.type, next.attrs);
  }
  return commit(editor, change, caret({ block: index, offset }));
}

function setMarkOf(editor: Editor, segments: readonly Segment[], name: string, value: string | null): boolean {
  const change = startChange(editor);
  segments.filter(({ inlines }) => inlines.some(({ marks }) => (marks[name] ?? null) !== value)).forEach(({ block, from, to }) => {
    change.add({ type: 'setMark', block, from, to, name, value });
  });
  return commit(editor, change);
}

/** With a caret, only for the text that is typed next. */
export function toggleMark(editor: Editor, name: string, value = 'true'): boolean {
  const { schema, state } = editor;
  if (isCollapsed(state.selection)) {
    return storeMark(editor, name, marksAt(editor)[name] === value ? null : value);
  }
  const segments = selectedText(editor).filter(({ block }) => schema.allowsMark(state.doc.blocks[block].type, name, value));
  const isActive = segments.every(({ inlines }) => inlines.every(({ marks }) => marks[name] === value));
  return setMarkOf(editor, segments, name, isActive ? null : value);
}

/**
 * A null value removes the mark. With a caret, only for the text that is typed
 * next, or for a whole link if the caret is inside of one.
 */
export function setMark(editor: Editor, name: string, value: string | null): boolean {
  const { schema, state } = editor;
  const canHave = ({ block }: { block: number }) => value === null || schema.allowsMark(state.doc.blocks[block].type, name, value);
  if (!isCollapsed(state.selection)) {
    return setMarkOf(editor, selectedText(editor).filter(canHave), name, value);
  }
  const link = schema.mark(name)?.inclusive === false ? markAround(editor, name) : null;
  return link ? canHave(link) && setMarkOf(editor, [link], name, value) : storeMark(editor, name, value);
}

function storeMark(editor: Editor, name: string, value: string | null): boolean {
  const { schema, state } = editor;
  const { [name]: current = null, ...others } = marksAt(editor);
  if (current === value || (value !== null && !schema.allowsMark(state.doc.blocks[state.selection.head.block].type, name, value))) {
    return false;
  }
  editor.dispatch({ storedMarks: value === null ? others : { ...others, [name]: value } });
  return true;
}

/** Attributes that are not given stay if the block has this type already. */
export function setBlock(editor: Editor, type: string, attrs: Attrs = {}): boolean {
  const { schema, state } = editor;
  const change = startChange(editor);
  selectedBlocks(editor).filter((index) => typeAt(schema, index, type) === type).forEach((index) => {
    const block = state.doc.blocks[index];
    change.setBlock(index, type, block.type === type ? { ...block.attrs, ...attrs } : attrs);
  });
  return commit(editor, change);
}

/** Back to the default type if all selected blocks are of this one. */
export function toggleBlock(editor: Editor, type: string, attrs: Attrs = {}): boolean {
  const { schema, state } = editor;
  const blocks = selectedBlocks(editor).filter((index) => typeAt(schema, index, type) === type).map((index) => state.doc.blocks[index]);
  const isActive = blocks.length > 0 && blocks.every((block) => (
    block.type === type && Object.keys(attrs).every((name) => block.attrs[name] === attrs[name])
  ));
  return isActive ? setBlock(editor, schema.spec.defaultBlock) : setBlock(editor, type, attrs);
}

/** `kind` is "bullet" or "ordered". Items keep their level. */
export function toggleList(editor: Editor, kind: string): boolean {
  const type = Object.keys(editor.schema.spec.blocks).find((name) => editor.schema.block(name)?.isListItem);
  return type !== undefined && toggleBlock(editor, type, { kind });
}

export function indent(editor: Editor): boolean {
  return shiftLevels(editor, 1);
}

export function outdent(editor: Editor): boolean {
  return shiftLevels(editor, -1);
}

function shiftLevels(editor: Editor, by: number): boolean {
  const change = startChange(editor);
  selectedBlocks(editor).forEach((index) => shiftLevel(change, editor.schema, index, by));
  return commit(editor, change);
}

/**
 * Pastes. The text of the first block joins the current one, and the last one
 * takes the text behind the caret.
 */
export function insertDoc(editor: Editor, doc: Doc): boolean {
  const { schema, state } = editor;
  const { from, to } = selectionRange(state.selection);
  const change = startChange(editor);
  change.deleteRange(from, to);
  const [first, ...others] = doc.blocks;
  if (!first) {
    return commit(editor, change, caret(from));
  }
  // plain text in an empty list item leaves it one
  if (!blockLength(change.doc.blocks[from.block]) && typeAt(schema, from.block, first.type) !== schema.spec.defaultBlock) {
    change.setBlock(from.block, first.type, first.attrs);
  }
  const last = others.pop();
  if (!last) {
    return commit(editor, change, caret(change.insertInlines(from, first.inlines)));
  }

  change.add({ type: 'splitBlock', at: from });
  change.insertInlines(from, first.inlines);
  const index = from.block + 1;
  if (others.length) {
    change.add({
      type: 'insertBlocks',
      index,
      blocks: others.map((block) => {
        const type = typeAt(schema, index, block.type);
        const inlines = block.inlines.map(({ text, marks }) => ({ text, marks: schema.cleanMarks(type, marks) }));
        return { ...schema.createBlock(type, block.attrs), inlines };
      }),
    });
  }
  const end = index + others.length;
  change.setBlock(end, last.type, last.attrs);
  return commit(editor, change, caret(change.insertInlines({ block: end, offset: 0 }, last.inlines)));
}

export function selectAll(editor: Editor): boolean {
  const { doc, selection } = editor.state;
  const block = doc.blocks.length - 1;
  const all = { anchor: { block: 0, offset: 0 }, head: { block, offset: blockLength(doc.blocks[block]) } };
  if (comparePoints(selection.anchor, all.anchor) === 0 && comparePoints(selection.head, all.head) === 0) {
    return false;
  }
  editor.dispatch({ selection: all });
  return true;
}
