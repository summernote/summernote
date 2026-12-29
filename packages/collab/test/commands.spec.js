import { describe, expect, it, vi } from 'vitest';
import * as commands from '@summernote/collab/commands';
import { applyOps, blockLength, caret, clampSelection } from '@summernote/collab/doc';
import { fromHTML } from '@summernote/collab/html';
import { repair } from '@summernote/collab/repair';
import { basicSchema, Schema } from '@summernote/collab/schema';
import { MemoryStore } from '@summernote/collab/MemoryStore';
import { Editor } from '@summernote/collab/Editor';

const bold = { bold: 'true' };
const italic = { italic: 'true' };
const link = { link: 'https://a.b/' };

const inline = (item) => typeof item === 'string' ? { text: item, marks: {} } : { text: item[0], marks: item[1] };
const block = (type, attrs) => (...items) => ({ type, attrs, inlines: items.map(inline) });
const p = block('paragraph', {});
const h = block('heading', { level: '2' });
const li = (level, ...items) => block('listItem', { kind: 'bullet', level: String(level) })(...items);
const ol = (level, ...items) => block('listItem', { kind: 'ordered', level: String(level) })(...items);
const title = block('title', {});

const articleSchema = new Schema({
  ...basicSchema.spec,
  name: 'article',
  firstBlock: 'title',
  blocks: { ...basicSchema.spec.blocks, title: { tag: 'h1', marks: ['italic'], next: 'paragraph' } },
});

const at = (block, offset) => ({ block, offset });

/** An editor with a selection, given as [block, offset] or [block, offset, block, offset]. */
function edit(blocks, [block, offset, headBlock = block, headOffset = offset] = [0, 0], schema = basicSchema) {
  const editor = new Editor(schema, new MemoryStore(schema, { blocks }));
  editor.dispatch({ selection: { anchor: at(block, offset), head: at(headBlock, headOffset) } });
  return editor;
}

const article = (blocks, selection) => edit(blocks, selection, articleSchema);

function expectState(editor, blocks, block, offset) {
  expect(editor.state.doc.blocks).toEqual(blocks);
  if (block !== undefined) {
    expect(editor.state.selection).toEqual(caret(at(block, offset)));
  }
}

describe('collab commands', () => {
  describe('insertText', () => {
    it('should replace the selection, over blocks as well', () => {
      const editor = edit([p('one'), li(0, 'two'), h('three')], [2, 2, 0, 1]);
      const listener = vi.fn();
      editor.subscribe(listener);
      expect(commands.insertText(editor, 'X')).toBe(true);
      expectState(editor, [p('oXree')], 0, 2);
      expect(listener).toHaveBeenCalledTimes(1);
      editor.undo();
      expect(editor.state.doc.blocks).toHaveLength(3);
    });

    it('should do nothing without text and selection', () => {
      const editor = edit([p('one')], [0, 1]);
      expect(commands.insertText(editor, '')).toBe(false);
      editor.dispatch({ selection: { anchor: at(0, 0), head: at(0, 1) } });
      expect(commands.insertText(editor, '')).toBe(true);
      expectState(editor, [p('ne')], 0, 0);
    });

    it('should take the marks at the caret, and end a link at its end', () => {
      const editor = edit([p(['ab', bold], ['cd', { ...link, ...italic }], 'e')], [0, 2]);
      commands.insertText(editor, 'X');
      expectState(editor, [p(['abX', bold], ['cd', { ...link, ...italic }], 'e')], 0, 3);
      editor.dispatch({ selection: caret(at(0, 4)) });
      expect(commands.marksAt(editor)).toEqual({ ...link, ...italic });
      editor.dispatch({ selection: caret(at(0, 5)) });
      expect(commands.marksAt(editor)).toEqual(italic);
      commands.insertText(editor, 'Y');
      expectState(editor, [p(['abX', bold], ['cd', { ...link, ...italic }], ['Y', italic], 'e')], 0, 6);
    });

    it('should not extend a link at its start', () => {
      const editor = edit([p(['ab', { ...link, ...bold }])]);
      expect(commands.marksAt(editor)).toEqual(bold);
    });

    it('should use the stored marks, but only those the block allows', () => {
      const editor = edit([h('a')], [0, 1]);
      editor.dispatch({ storedMarks: { ...bold, ...italic } });
      commands.insertText(editor, 'b');
      expectState(editor, [h('a', ['b', italic])], 0, 2);
      expect(editor.state.storedMarks).toBe(null);
    });
  });

  describe('replaceText', () => {
    it('should keep the marks of the replaced text', () => {
      const editor = edit([p('a ', ['teh', { ...link, ...bold }], ' b')], [0, 7]);
      commands.replaceText(editor, at(0, 2), at(0, 5), 'the');
      expectState(editor, [p('a ', ['the', { ...link, ...bold }], ' b')], 0, 5);
    });

    it('should use stored marks only at the caret', () => {
      const editor = edit([p('abcd')], [0, 4]);
      editor.dispatch({ storedMarks: bold });
      commands.replaceText(editor, at(0, 0), at(0, 1), 'X');
      expectState(editor, [p('Xbcd')], 0, 1);
      editor.dispatch({ storedMarks: bold });
      commands.replaceText(editor, at(0, 1), at(0, 1), 'Y');
      expectState(editor, [p('X', ['Y', bold], 'bcd')], 0, 2);
    });

    it('should work over blocks, backwards and out of range', () => {
      const editor = edit([p('ab'), p('cd')]);
      commands.replaceText(editor, at(1, 1), at(0, 1), 'X');
      expectState(editor, [p('aXd')], 0, 2);
      commands.replaceText(editor, at(0, 3), at(9, 9), '!');
      expectState(editor, [p('aXd!')], 0, 4);
    });
  });

  describe('insertParagraph', () => {
    it('should split', () => {
      const editor = edit([p('ab', ['cd', bold])], [0, 3]);
      expect(commands.insertParagraph(editor)).toBe(true);
      expectState(editor, [p('ab', ['c', bold]), p(['d', bold])], 1, 0);
      expect(editor.state.storedMarks).toBe(null);
    });

    it('should replace the selection', () => {
      const editor = edit([p('abc'), p('def')], [0, 1, 1, 1]);
      commands.insertParagraph(editor);
      expectState(editor, [p('a'), p('ef')], 1, 0);
    });

    it('should keep the marks for the next line', () => {
      const editor = edit([p(['ab', bold])], [0, 2]);
      commands.insertParagraph(editor);
      expect(editor.state.storedMarks).toEqual(bold);
      commands.insertText(editor, 'c');
      expectState(editor, [p(['ab', bold]), p(['c', bold])], 1, 1);
    });

    it('should continue a heading with a paragraph, at its end only', () => {
      let editor = edit([h(['ab', italic])], [0, 2]);
      commands.insertParagraph(editor);
      expectState(editor, [h(['ab', italic]), p()], 1, 0);
      expect(editor.state.storedMarks).toBe(null);

      editor = edit([h('ab')], [0, 1]);
      commands.insertParagraph(editor);
      expectState(editor, [h('a'), h('b')], 1, 0);
    });

    it('should leave an empty paragraph above a heading', () => {
      const editor = edit([h('ab')]);
      commands.insertParagraph(editor);
      expectState(editor, [p(), h('ab')], 1, 0);
    });

    it('should add items to a list, and leave it from an empty one', () => {
      const editor = edit([ol(1, 'ab')], [0, 2]);
      commands.insertParagraph(editor);
      expectState(editor, [ol(1, 'ab'), ol(1)], 1, 0);
      commands.insertParagraph(editor);
      expectState(editor, [ol(1, 'ab'), ol(0)], 1, 0);
      commands.insertParagraph(editor);
      expectState(editor, [ol(1, 'ab'), p()], 1, 0);
    });

    it('should leave an empty item above when it starts one', () => {
      const editor = edit([li(1, 'ab')]);
      commands.insertParagraph(editor);
      expectState(editor, [li(1), li(1, 'ab')], 1, 0);
    });

    it('should have one title only', () => {
      [[0, 'ab'], [1, 'b'], [2, '']].forEach(([offset, rest]) => {
        const editor = article([title('ab')], [0, offset]);
        commands.insertParagraph(editor);
        expectState(editor, [title(...(offset ? ['ab'.slice(0, offset)] : [])), p(...(rest ? [rest] : []))], 1, 0);
      });
    });
  });

  it('should insert a line break', () => {
    const editor = edit([p('ab')], [0, 1]);
    expect(commands.insertLineBreak(editor)).toBe(true);
    expectState(editor, [p('a\nb')], 0, 2);
  });

  describe('deleting', () => {
    it('should delete a range and remove marks that do not fit', () => {
      const editor = edit([h('abc'), p('x'), p('de', ['f', bold])]);
      expect(commands.deleteRange(editor, at(0, 1), at(0, 1))).toBe(false);
      expect(commands.deleteSelection(editor)).toBe(false);
      expect(commands.deleteRange(editor, at(2, 1), at(0, 1))).toBe(true);
      expectState(editor, [h('aef')], 0, 1);
    });

    it('should delete the selection with both keys', () => {
      [commands.deleteBackward, commands.deleteForward, commands.deleteSelection].forEach((command) => {
        const editor = edit([p('abc')], [0, 2, 0, 1]);
        expect(command(editor)).toBe(true);
        expectState(editor, [p('ac')], 0, 1);
      });
    });

    it('should delete one grapheme', () => {
      ['\u{1f468}\u200d\u{1f469}\u200d\u{1f467}', 'e\u0301', '\ud55c', '\u{1f1f0}\u{1f1f7}'].forEach((char) => {
        let editor = edit([p(`a${char}b`)], [0, 1 + char.length]);
        commands.deleteBackward(editor);
        expectState(editor, [p('ab')], 0, 1);
        editor = edit([p(`a${char}b`)], [0, 1]);
        commands.deleteForward(editor);
        expectState(editor, [p('ab')], 0, 1);
      });
    });

    it('should leave the list, then merge at the start of a block', () => {
      const editor = edit([p('a'), li(1, 'b')], [1, 0]);
      commands.deleteBackward(editor);
      expectState(editor, [p('a'), li(0, 'b')], 1, 0);
      commands.deleteBackward(editor);
      expectState(editor, [p('a'), p('b')], 1, 0);
      commands.deleteBackward(editor);
      expectState(editor, [p('ab')], 0, 1);
    });

    it('should make a heading a paragraph first', () => {
      const editor = edit([h('a')]);
      expect(commands.deleteBackward(editor)).toBe(true);
      expectState(editor, [p('a')], 0, 0);
      expect(commands.deleteBackward(editor)).toBe(false);
    });

    it('should merge the next block', () => {
      const editor = edit([h('a'), p(['b', bold])], [0, 1]);
      expect(commands.deleteForward(editor)).toBe(true);
      expectState(editor, [h('ab')], 0, 1);
      editor.dispatch({ selection: caret(at(0, 2)) });
      expect(commands.deleteForward(editor)).toBe(false);
    });

    it('should keep the next block when the current one is empty', () => {
      let editor = edit([p(), h('b')]);
      commands.deleteForward(editor);
      expectState(editor, [h('b')], 0, 0);
      editor = article([title(), li(0, ['b', bold])]);
      commands.deleteForward(editor);
      expectState(editor, [title('b')], 0, 0);
    });

    it('should keep the title', () => {
      const editor = article([title('a'), p(['b', bold])]);
      expect(commands.deleteBackward(editor)).toBe(false);
      editor.dispatch({ selection: caret(at(1, 0)) });
      commands.deleteBackward(editor);
      expectState(editor, [title('ab')], 0, 1);
      commands.selectAll(editor);
      commands.deleteBackward(editor);
      expectState(editor, [title()], 0, 0);
    });
  });

  describe('marks', () => {
    it('should toggle over blocks that allow the mark', () => {
      const editor = edit([p('abc'), h('def'), p(['g', bold], 'hi')], [0, 1, 2, 2]);
      expect(commands.isMarkActive(editor, 'bold')).toBe(false);
      expect(commands.toggleMark(editor, 'bold')).toBe(true);
      expectState(editor, [p('a', ['bc', bold]), h('def'), p(['gh', bold], 'i')]);
      expect(commands.isMarkActive(editor, 'bold')).toBe(true);
      expect(editor.state.selection).toEqual({ anchor: at(0, 1), head: at(2, 2) });
      commands.toggleMark(editor, 'bold');
      expectState(editor, [p('abc'), h('def'), p('ghi')]);
    });

    it('should not do anything where the mark is not allowed', () => {
      const editor = edit([h('def')], [0, 0, 0, 2]);
      expect(commands.toggleMark(editor, 'bold')).toBe(false);
      expect(commands.setMark(editor, 'link', 'javascript:x')).toBe(false);
      expect(commands.toggleMark(editor, 'constructor')).toBe(false);
      expect(commands.isMarkActive(editor, 'bold')).toBe(false);
      editor.dispatch({ selection: caret(at(0, 1)) });
      expect(commands.toggleMark(editor, 'bold')).toBe(false);
      expect(editor.state.storedMarks).toBe(null);
    });

    it('should only store marks at a caret', () => {
      const editor = edit([p(['ab', bold])], [0, 2]);
      expect(commands.isMarkActive(editor, 'bold')).toBe(true);
      commands.toggleMark(editor, 'bold');
      expect(editor.state.storedMarks).toEqual({});
      expect(commands.isMarkActive(editor, 'bold')).toBe(false);
      commands.toggleMark(editor, 'italic');
      expect(editor.state.storedMarks).toEqual(italic);
      expect(editor.store.canUndo()).toBe(false);
      expect(commands.setMark(editor, 'italic', null)).toBe(true);
      expect(commands.setMark(editor, 'italic', null)).toBe(false);
      expect(editor.state.storedMarks).toEqual({});
    });

    it('should set and remove a value on a selection', () => {
      const editor = edit([p('abc')], [0, 0, 0, 2]);
      commands.setMark(editor, 'link', link.link);
      expectState(editor, [p(['ab', link], 'c')]);
      expect(commands.marksAt(editor)).toEqual(link);
      expect(commands.setMark(editor, 'link', link.link)).toBe(false);
      commands.setMark(editor, 'link', null);
      expectState(editor, [p('abc')]);
    });

    it('should change the whole link around the caret', () => {
      const editor = edit([p('x', ['ab', link], ['cd', { ...link, ...bold }], ['e', { link: 'https://other/' }])], [0, 3]);
      const other = { link: 'https://c.d/' };
      expect(commands.setMark(editor, 'link', 'javascript:x')).toBe(false);
      commands.setMark(editor, 'link', other.link);
      expectState(editor, [p('x', ['ab', other], ['cd', { ...other, ...bold }], ['e', { link: 'https://other/' }])], 0, 3);
      commands.setMark(editor, 'link', null);
      expectState(editor, [p('xab', ['cd', bold], ['e', { link: 'https://other/' }])], 0, 3);
    });

    it('should store a link next to another one', () => {
      const editor = edit([p(['ab', link])], [0, 2]);
      commands.setMark(editor, 'link', 'https://c.d/');
      expect(editor.state.storedMarks).toEqual({ link: 'https://c.d/' });
      expectState(editor, [p(['ab', link])]);
    });
  });

  describe('blocks', () => {
    it('should set the type of the selected blocks', () => {
      const editor = edit([p(['a', bold]), li(1, 'b'), p('c')], [1, 1, 0, 0]);
      expect(commands.setBlock(editor, 'heading', { level: '2' })).toBe(true);
      expectState(editor, [h('a'), h('b'), p('c')]);
      expect(commands.setBlock(editor, 'heading', { level: '2' })).toBe(false);
      expect(commands.setBlock(editor, 'nothing')).toBe(false);
      expect(commands.activeBlock(editor)).toEqual(h('a'));
    });

    it('should leave out a last block of which only the start is selected', () => {
      const editor = edit([p('a'), p('b')], [0, 0, 1, 0]);
      commands.setBlock(editor, 'heading', { level: '2' });
      expectState(editor, [h('a'), p('b')]);
    });

    it('should toggle', () => {
      const editor = edit([h('a'), p('b')], [0, 0, 1, 1]);
      commands.toggleBlock(editor, 'heading', { level: '2' });
      expectState(editor, [h('a'), h('b')]);
      commands.toggleBlock(editor, 'heading', { level: '2' });
      expectState(editor, [p('a'), p('b')]);
    });

    it('should toggle lists and keep the levels', () => {
      const editor = edit([p('a'), li(2, 'b')], [0, 0, 1, 1]);
      commands.toggleList(editor, 'ordered');
      expectState(editor, [ol(0, 'a'), ol(2, 'b')]);
      commands.toggleList(editor, 'bullet');
      expectState(editor, [li(0, 'a'), li(2, 'b')]);
      commands.toggleList(editor, 'bullet');
      expectState(editor, [p('a'), p('b')]);
    });

    it('should indent items only, within the levels of the schema', () => {
      const editor = edit([p('a'), ol(0, 'b'), li(7, 'c')], [0, 0, 2, 1]);
      expect(commands.indent(editor)).toBe(true);
      expectState(editor, [p('a'), ol(1, 'b'), li(7, 'c')]);
      commands.outdent(editor);
      expect(commands.outdent(editor)).toBe(true);
      expectState(editor, [p('a'), ol(0, 'b'), li(5, 'c')]);
      editor.dispatch({ selection: caret(at(1, 0)) });
      expect(commands.outdent(editor)).toBe(false);
    });

    it('should not touch the title, or make another one', () => {
      const editor = article([title('a'), p('b')], [0, 0, 1, 1]);
      commands.toggleBlock(editor, 'heading', { level: '2' });
      expectState(editor, [title('a'), h('b')]);
      commands.toggleBlock(editor, 'heading', { level: '2' });
      expectState(editor, [title('a'), p('b')]);
      expect(commands.setBlock(editor, 'title')).toBe(false);
    });
  });

  describe('insertDoc', () => {
    it('should insert a single block inline', () => {
      const editor = edit([h('ab')], [0, 1]);
      expect(commands.insertDoc(editor, { blocks: [li(0, 'x', ['y', bold], ['z', italic])] })).toBe(true);
      expectState(editor, [h('axy', ['z', italic], 'b')], 0, 4);
    });

    it('should put several blocks around the text of the current one', () => {
      const editor = edit([p('a--b')], [0, 1, 0, 3]);
      const listener = vi.fn();
      editor.subscribe(listener);
      commands.insertDoc(editor, { blocks: [h('1'), li(1, '2'), p(['3', bold]), h('4')] });
      expectState(editor, [p('a1'), li(1, '2'), p(['3', bold]), h('4b')], 3, 1);
      expect(listener).toHaveBeenCalledTimes(1);
    });

    it('should give an empty block the type of the first one', () => {
      const editor = edit([p()]);
      commands.insertDoc(editor, { blocks: [h('1'), p('2')] });
      expectState(editor, [h('1'), p('2')], 1, 1);
    });

    it('should keep an empty item for plain text', () => {
      const editor = edit([li(1)]);
      commands.insertDoc(editor, { blocks: [p('1')] });
      expectState(editor, [li(1, '1')], 0, 1);
    });

    it('should only delete the selection without blocks', () => {
      const editor = edit([p('ab')], [0, 0, 0, 1]);
      expect(commands.insertDoc(editor, { blocks: [] })).toBe(true);
      expect(commands.insertDoc(editor, { blocks: [] })).toBe(false);
      expectState(editor, [p('b')], 0, 0);
    });

    describe('with pasted HTML', () => {
      const text = '<p>a <b>b</b><a href="https://a.b/">c</a></p>';
      const heading = '<h2>a</h2>';
      const list = '<ul><li>a</li><li>b</li></ul>';
      const inlines = ['a ', ['b', bold], ['c', link]];
      const paste = (html, blocks, selection) => {
        const editor = article(blocks, selection);
        commands.insertDoc(editor, fromHTML(articleSchema, html, { isFragment: true }));
        return editor.state.doc.blocks;
      };

      it('should keep types and formats below the title', () => {
        const blocks = [title('T'), p()];
        expect(paste(text, blocks, [1, 0])).toEqual([title('T'), p(...inlines)]);
        expect(paste(heading, blocks, [1, 0])).toEqual([title('T'), h('a')]);
        expect(paste(list, blocks, [1, 0])).toEqual([title('T'), li(0, 'a'), li(0, 'b')]);
      });

      it('should keep the title one', () => {
        expect(paste(text, [title()], [0, 0])).toEqual([title('a bc')]);
        expect(paste(heading, [title()], [0, 0])).toEqual([title('a')]);
        expect(paste(list, [title()], [0, 0])).toEqual([title('a'), li(0, 'b')]);
      });

      it('should replace a selection that starts in the title', () => {
        const blocks = [title('Tx'), p('y'), p('zU')];
        expect(paste(text, blocks, [0, 1, 2, 1])).toEqual([title('Ta bcU')]);
        expect(paste(heading, blocks, [0, 1, 2, 1])).toEqual([title('TaU')]);
        expect(paste(list, blocks, [0, 1, 2, 1])).toEqual([title('Ta'), li(0, 'bU')]);
      });
    });

    it('should insert many inlines with few operations', () => {
      const many = Array.from({ length: 3000 }, (_, idx) => [`${idx} `, idx % 2 ? bold : {}]);
      const length = many.reduce((sum, [text]) => sum + text.length, 0);
      [[0, [], ['ab']], [1, ['a'], ['b']], [2, ['ab'], []]].forEach(([offset, before, after]) => {
        const editor = edit([h('x'), p(['ab', italic]), p('y')], [1, offset]);
        const apply = vi.spyOn(editor.store, 'apply');
        commands.insertDoc(editor, { blocks: [li(0, ...many)] });
        const italics = (items) => items.map((item) => [item, italic]);
        expectState(editor, [h('x'), p(...italics(before), ...many, ...italics(after)), p('y')], 1, offset + length);
        expect(apply.mock.lastCall[0].length).toBeLessThan(5);
      });
    });

    it('should clean what the schema does not have', () => {
      const editor = article([title()]);
      const bad = block('table', { x: '1' })(['b', { ...bold, blink: 'true', link: 'javascript:x' }]);
      commands.insertDoc(editor, { blocks: [h(['a', bold]), bad, title('c'), title('d')] });
      expectState(editor, [title('a'), p(['b', bold]), p('c'), p('d')], 3, 1);
    });
  });

  it('should select everything', () => {
    const editor = edit([p('a'), p('bc')]);
    expect(commands.selectAll(editor)).toBe(true);
    expect(editor.state.selection).toEqual({ anchor: at(0, 0), head: at(1, 2) });
    expect(commands.selectAll(editor)).toBe(false);
  });

  it.each([['basic', basicSchema], ['article', articleSchema]])('should keep the document valid with random commands (%s)', (name, schema) => {
    for (let seed = 1; seed <= 60; seed++) {
      let state = seed;
      const random = (max) => {
        // mulberry32
        state = (state + 0x6d2b79f5) | 0;
        let t = Math.imul(state ^ (state >>> 15), 1 | state);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) % max;
      };
      const pick = (items) => items[random(items.length)];
      const editor = new Editor(schema, new MemoryStore(schema));
      const apply = vi.spyOn(editor.store, 'apply');
      const randomPoint = () => {
        const index = random(editor.state.doc.blocks.length);
        return at(index, random(blockLength(editor.state.doc.blocks[index]) + 1));
      };
      const randomBlock = () => pick([p, h, title, (...items) => li(random(9), ...items)])(
        ...pick([[], ['x'], [['y', { ...bold, ...link }], 'z'], [['w', italic]]])
      );
      const steps = {
        insertText: () => [pick(['a', 'bc ', '\u{1f600}'])],
        replaceText: () => [randomPoint(), randomPoint(), pick(['', 'r'])],
        insertParagraph: () => [],
        insertLineBreak: () => [],
        deleteRange: () => [randomPoint(), randomPoint()],
        deleteBackward: () => [],
        deleteForward: () => [],
        toggleMark: () => [pick(['bold', 'italic', 'underline', 'nothing'])],
        setMark: () => ['link', pick([null, 'https://a/', 'https://b/', 'javascript:x'])],
        setBlock: () => [pick(['paragraph', 'heading', 'listItem', 'title', 'nothing']), { level: String(random(4)) }],
        toggleBlock: () => ['heading', { level: '2' }],
        toggleList: () => [pick(['bullet', 'ordered'])],
        indent: () => [],
        outdent: () => [],
        insertDoc: () => [{ blocks: Array.from({ length: random(4) }, randomBlock) }],
        selectAll: () => [],
      };
      for (let step = 0; step < 80; step++) {
        if (random(2)) {
          const anchor = randomPoint();
          editor.dispatch({ selection: random(2) ? caret(anchor) : { anchor, head: randomPoint() } });
        }
        const before = editor.state;
        const command = pick(Object.keys(steps));
        apply.mockClear();
        const isDone = commands[command](editor, ...steps[command]());
        const { doc, selection } = editor.state;
        const context = `seed ${seed}, step ${step}: ${command}`;

        expect(isDone, context).toBe(editor.state !== before);
        expect(apply.mock.calls.length, context).toBeLessThanOrEqual(1);
        // the operations are valid on their own, without a repair by the store
        const own = apply.mock.calls.length ? applyOps(before.doc, apply.mock.calls[0][0]) : before.doc;
        expect(repair(schema, own), context).toBe(own);
        expect(doc, context).toEqual(own);
        expect(clampSelection(doc, selection), context).toEqual(selection);
      }
    }
  });
});
