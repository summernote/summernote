import { describe, expect, it } from 'vitest';
import { applyOps, blockText, caret, endOfChange, mapPointByDiff } from '@summernote/collab/doc';
import { repair } from '@summernote/collab/repair';
import { basicSchema } from '@summernote/collab/schema';
import { MemoryStore } from '@summernote/collab/MemoryStore';
import { Editor } from '@summernote/collab/Editor';

const p = (text, marks = {}) => ({ type: 'paragraph', attrs: {}, inlines: text ? [{ text, marks }] : [] });
const texts = (doc) => doc.blocks.map(blockText);

describe('collab doc', () => {
  it('should split, merge and format', () => {
    const doc = applyOps({ blocks: [p('hello world')] }, [
      { type: 'setMark', block: 0, from: 2, to: 8, name: 'bold', value: 'true' },
      { type: 'splitBlock', at: { block: 0, offset: 5 } },
    ]);
    expect(doc.blocks.map((block) => block.inlines.map((inline) => inline.text))).toEqual([['he', 'llo'], [' wo', 'rld']]);
    expect(applyOps(doc, [{ type: 'mergeBlock', block: 0 }]).blocks[0].inlines).toHaveLength(3);
  });

  it('should map points by what differs', () => {
    const before = { blocks: [p('a'), p('hello world'), p('z')] };
    const after = { blocks: [p('a'), p('hello'), p('X world'), p('z')] };
    expect(mapPointByDiff(before, after, { block: 1, offset: 3 })).toEqual({ block: 1, offset: 3 });
    expect(mapPointByDiff(before, after, { block: 1, offset: 8 })).toEqual({ block: 2, offset: 4 });
    expect(mapPointByDiff(before, after, { block: 2, offset: 1 })).toEqual({ block: 3, offset: 1 });
    expect(endOfChange({ blocks: [p('ac')] }, { blocks: [p('abc')] })).toEqual({ block: 0, offset: 2 });
  });

  it('should repair what the schema does not allow', () => {
    const doc = repair(basicSchema, { blocks: [
      { type: 'heading', attrs: { level: '9', x: 'y' }, inlines: [{ text: 'a', marks: { bold: 'true', italic: 'true' } }] },
      { type: 'constructor', attrs: {}, inlines: [{ text: 'b', marks: { link: 'javascript:alert(1)' } }] },
    ] });
    expect(doc.blocks[0]).toEqual({ type: 'heading', attrs: { level: '1' }, inlines: [{ text: 'a', marks: { italic: 'true' } }] });
    expect(doc.blocks[1]).toEqual(p('b'));
    expect(repair(basicSchema, { blocks: [] }).blocks).toEqual([p('')]);
  });

  it('should undo with the caret at the change', () => {
    const editor = new Editor(basicSchema, new MemoryStore(basicSchema, { blocks: [p('ac')] }));
    editor.dispatch({ selection: caret({ block: 0, offset: 1 }) });
    editor.dispatch({ ops: [{ type: 'insertText', at: { block: 0, offset: 1 }, text: 'b', marks: {} }] });
    expect(texts(editor.state.doc)).toEqual(['abc']);
    expect(editor.state.selection.head.offset).toBe(2);
    editor.undo();
    expect(texts(editor.state.doc)).toEqual(['ac']);
    expect(editor.state.selection.head.offset).toBe(1);
    editor.redo();
    expect(editor.state.selection.head.offset).toBe(2);
  });
});

describe('read-only collab editor', () => {
  it('should move the selection and change nothing', () => {
    const store = new MemoryStore(basicSchema, { blocks: [p('ab')] });
    store.apply([{ type: 'insertText', at: { block: 0, offset: 2 }, text: 'c', marks: {} }]);
    const editor = new Editor(basicSchema, store, { isReadOnly: true });
    editor.dispatch({ selection: caret({ block: 0, offset: 1 }) });
    editor.dispatch({ ops: [{ type: 'deleteText', block: 0, from: 0, to: 1 }] });
    expect(editor.undo()).toBe(false);
    expect(texts(editor.state.doc)).toEqual(['abc']);
    expect(editor.state.selection.head.offset).toBe(1);
  });
});
