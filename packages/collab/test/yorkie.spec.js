import { describe, expect, it, vi } from 'vitest';
import { DocStatus, Document } from '@yorkie-js/sdk';
import { applyOps, blockText, caret } from '@summernote/collab/doc';
import { Editor } from '@summernote/collab/Editor';
import { repair } from '@summernote/collab/repair';
import { basicSchema, Schema } from '@summernote/collab/schema';
import { SchemaMismatchError, YorkieStore } from '@summernote/collab/yorkie/YorkieStore';
import { History } from '@summernote/collab/yorkie/History';
import { connect } from './support/relay.js';
import { openStores, p, rawContent } from './support/stores.js';

const user = { name: 'Ann', color: '#c2410c' };
const heading = (text, level = '1') => ({ type: 'heading', attrs: { level }, inlines: text ? [{ text, marks: {} }] : [] });
const at = (block, offset) => ({ block, offset });
const insert = (block, offset, text, marks = {}) => ({ type: 'insertText', at: at(block, offset), text, marks });
const texts = (store) => store.getDoc().blocks.map(blockText);
const types = (store) => store.getDoc().blocks.map(({ type }) => type);

function expectEqual({ stores, documents }) {
  stores.forEach((store, idx) => {
    expect(store.getDoc()).toEqual(stores[0].getDoc());
    expect(rawContent(documents[idx])).toEqual(rawContent(documents[0]));
  });
}

describe('collab YorkieStore', () => {
  it('should replace half of an emoji, which Yorkie refuses', () => {
    const { stores: [ann, ben], relay } = openStores(2, [p('\u{1F600}a\ud83d')]);
    ann.apply([insert(0, 0, '\ude00b')]);
    relay.sync();
    expect(texts(ann)).toEqual(['\ufffdb\u{1F600}a\ufffd']);
    expect(texts(ben)).toEqual(texts(ann));
  });

  it('should delete all of a very long document', () => {
    const { stores: [ann, ben], relay } = openStores(2, Array.from({ length: 12000 }, (_, idx) => p(`${idx}`)));
    ann.apply([{ type: 'deleteBlocks', index: 1, count: 11999 }]);
    relay.sync();
    expect(texts(ann)).toEqual(['0']);
    expect(texts(ben)).toEqual(['0']);
    expect(ann.undo()).toBe(true);
    relay.sync();
    expect(texts(ann)).toHaveLength(12000);
    expect(texts(ben)).toEqual(texts(ann));
  }, 30000);

  describe('operations', () => {
    const blocks = [heading('one'), p('two\nlines'), p(''), p('four', { bold: 'true' })];

    [
      ['insertText', [insert(1, 3, 'x\ny', { italic: 'true' })]],
      ['insertText with nothing', [insert(1, 3, '')]],
      ['insertText in an empty block', [insert(2, 0, '\u{1F600}')]],
      ['deleteText', [{ type: 'deleteText', block: 1, from: 1, to: 5 }]],
      ['deleteText of all', [{ type: 'deleteText', block: 3, from: 0, to: 4 }, insert(3, 0, 'x')]],
      ['setMark', [{ type: 'setMark', block: 1, from: 1, to: 5, name: 'link', value: 'https://a.io' }]],
      ['setMark with null', [{ type: 'setMark', block: 3, from: 1, to: 2, name: 'bold', value: null }]],
      ['splitBlock', [{ type: 'splitBlock', at: at(0, 1) }]],
      ['splitBlock at the start', [{ type: 'splitBlock', at: at(3, 0) }]],
      ['splitBlock at the end', [{ type: 'splitBlock', at: at(3, 4) }, insert(4, 0, 'x')]],
      ['mergeBlock', [{ type: 'mergeBlock', block: 0 }]],
      ['setBlock', [{ type: 'setBlock', block: 0, blockType: 'listItem', attrs: { kind: 'ordered', level: '2' } }]],
      ['insertBlocks', [{ type: 'insertBlocks', index: 4, blocks: [p('a'), heading('b', '2')] }, { type: 'insertBlocks', index: 0, blocks: [p('')] }]],
      ['deleteBlocks', [{ type: 'deleteBlocks', index: 1, count: 3 }]],
      ['deleteBlocks of all', [{ type: 'deleteBlocks', index: 0, count: 4 }]],
    ].forEach(([name, ops]) => {
      it(`should write ${name}, and take it back`, () => {
        const { stores: [ann, ben], relay } = openStores(2, blocks);
        const before = ann.getDoc();
        const after = repair(basicSchema, applyOps(before, ops));
        ann.apply(ops);
        relay.sync();
        expect(ann.getDoc()).toEqual(after);
        expect(ben.getDoc()).toEqual(after);
        if (ann.undo()) {
          expect(ann.getDoc()).toEqual(before);
          expect(ann.redo()).toBe(true);
          expect(ann.getDoc()).toEqual(after);
        }
      });
    });

    it('should keep the blocks that did not change', () => {
      const { stores: [ann, ben], relay } = openStores(2, [p('a'), p('b'), p('c')]);
      const [a, b, c] = ann.getDoc().blocks;
      ann.apply([insert(1, 1, 'x'), { type: 'splitBlock', at: at(0, 1) }]);
      expect(ann.getDoc().blocks[0]).toBe(a);
      expect(ann.getDoc().blocks[3]).toBe(c);
      ann.undo();
      expect(ann.getDoc().blocks[2]).toBe(c);
      expect(ann.getDoc().blocks[1]).not.toBe(b);
      const middle = ann.getDoc().blocks[1];
      relay.sync();
      ben.apply([{ type: 'deleteBlocks', index: 0, count: 1 }, { type: 'insertBlocks', index: 1, blocks: [p('y')] }]);
      relay.sync();
      expect(ann.getDoc().blocks[0]).toBe(middle);
      expect(ann.getDoc().blocks[2]).toBe(c);
    });

    it('should change nothing if an operation does not fit', () => {
      const { stores: [ann], documents: [document] } = openStores(1, [p('a\u{1F600}')]);
      const doc = ann.getDoc();
      const raw = rawContent(document);
      expect(() => ann.apply([insert(0, 0, 'x'), { type: 'mergeBlock', block: 0 }])).toThrow(RangeError);
      // half of a character is something that Yorkie refuses, in the middle of the update
      expect(() => ann.apply([insert(0, 0, 'x'), insert(0, 3, 'x')])).toThrow();
      expect(ann.getDoc()).toBe(doc);
      expect(rawContent(document)).toEqual(raw);
      expect(ann.canUndo()).toBe(false);
      ann.apply([insert(0, 0, 'x')]);
      expect(texts(ann)).toEqual(['xa\u{1F600}']);
    });

    it('should tell a mark from an attribute of a block with the same name', () => {
      const schema = new Schema({
        name: 'names',
        version: 1,
        defaultBlock: 'text',
        blocks: { text: { tag: 'p', attrs: { type: { default: 'a' }, color: { default: 'red' } } } },
        marks: { type: { tag: 'i' }, color: { tag: 'span', attr: 'data-color' } },
      });
      const { stores: [ann] } = openStores(1, [{ type: 'text', attrs: { type: 'b', color: 'blue' }, inlines: [{ text: 'ab', marks: {} }] }], schema);
      ann.apply([
        { type: 'setMark', block: 0, from: 0, to: 2, name: 'color', value: 'green' },
        { type: 'setMark', block: 0, from: 0, to: 1, name: 'type', value: 'true' },
      ]);
      expect(ann.getDoc().blocks).toEqual([{
        type: 'text',
        attrs: { type: 'b', color: 'blue' },
        inlines: [{ text: 'a', marks: { color: 'green', type: 'true' } }, { text: 'b', marks: { color: 'green' } }],
      }]);
    });
  });

  describe('changes at the same time', () => {
    const merge = { type: 'mergeBlock', block: 0 };

    // With a Tree of Yorkie, the clients had different documents after some of these.
    [
      ['merging and splitting', [merge], [{ type: 'splitBlock', at: at(0, 0) }], ['', 'helloworld']],
      ['merging and formatting', [merge], [{ type: 'setMark', block: 1, from: 0, to: 5, name: 'bold', value: 'true' }], ['helloworld']],
      ['merging and deleting', [merge], [{ type: 'deleteBlocks', index: 1, count: 1 }], ['hello']],
      ['merging and another type', [merge], [{ type: 'setBlock', block: 1, blockType: 'heading', attrs: { level: '2' } }], ['helloworld']],
      ['merging twice', [merge], [merge], ['helloworld']],
      ['formatting next to each other', [{ type: 'setMark', block: 0, from: 0, to: 1, name: 'bold', value: 'true' }], [{ type: 'setMark', block: 0, from: 1, to: 2, name: 'italic', value: 'true' }], ['hello', 'world']],
      // the end of the document is a place where people meet
      ['typing at the end and a new block', [insert(1, 5, '!')], [{ type: 'splitBlock', at: at(1, 5) }, insert(2, 0, 'new')], ['hello', 'world!', 'new']],
    ].forEach(([name, one, other, expected]) => {
      it(`should merge ${name}`, () => {
        [[one, other], [other, one]].forEach((ops) => {
          const all = openStores(2, [p('hello'), p('world')]);
          all.stores.forEach((store, idx) => store.apply(ops[idx]));
          all.relay.sync();
          expectEqual(all);
          expect(texts(all.stores[0])).toEqual(expected);
        });
      });
    });

    it('should write a repair with the next change', () => {
      const all = openStores(2, [p('a'), p('b')]);
      const { stores: [ann, ben], documents: [document], relay } = all;
      ann.apply([{ type: 'deleteBlocks', index: 0, count: 1 }]);
      ben.apply([{ type: 'deleteBlocks', index: 1, count: 1 }]);
      relay.sync();
      expect(ann.getDoc().blocks).toEqual([p('')]);
      expect(rawContent(document)).toEqual([]);
      ann.apply([insert(0, 0, 'x')]);
      relay.sync();
      expect(ben.getDoc().blocks).toEqual([p('x')]);
      expect(rawContent(document)).toHaveLength(2);
      expectEqual(all);
    });

    it('should keep text whose line break is gone', () => {
      const all = openStores(2, [heading('a'), p('b')]);
      const { stores: [ann, ben], documents: [document], relay } = all;
      ann.apply([{ type: 'deleteBlocks', index: 1, count: 1 }]);
      ben.apply([insert(1, 1, 'x')]);
      relay.sync();
      expect(texts(ann)).toEqual(['a', 'x']);
      expect(types(ann)).toEqual(['heading', 'paragraph']);
      expect(rawContent(document)).toHaveLength(3);
      ben.apply([insert(1, 1, 'y')]);
      relay.sync();
      expect(texts(ann)).toEqual(['a', 'xy']);
      expect(rawContent(document)).toHaveLength(5);
      expectEqual(all);
    });
  });

  describe('the content', () => {
    it('should start with an empty block, and not undo that', () => {
      const document = new Document('test');
      const store = YorkieStore.open(basicSchema, document, { user });
      expect(store.getDoc().blocks).toEqual([p('')]);
      expect(store.canUndo()).toBe(false);
      expect(store.undo()).toBe(false);
      expect(document.getRoot().schema).toBe('basic@1');
    });

    it('should use the content that is there', () => {
      const document = new Document('test');
      YorkieStore.open(basicSchema, document, { user, initial: { blocks: [p('a')] } }).destroy();
      expect(texts(YorkieStore.open(basicSchema, document, { user, initial: { blocks: [p('b')] } }))).toEqual(['a']);
      expect(texts(YorkieStore.open(basicSchema, document, { user, initial: { blocks: [p('b')] }, key: 'notes' }))).toEqual(['b']);
    });

    it('should refuse a document with another schema', () => {
      const document = new Document('test');
      YorkieStore.open(basicSchema, document, { user, initial: { blocks: [p('a')] } });
      const next = new Schema({ ...basicSchema.spec, version: 2 });
      expect(() => YorkieStore.open(next, document, { user })).toThrow(SchemaMismatchError);
      expect(document.getRoot().content.toString()).toBe('a\n');
    });

    it('should not write once somebody has replaced the schema', () => {
      const { stores: [ann], documents, relay } = openStores(2, [p('a')]);
      documents[1].update((root) => {
        root.schema = 'basic@2';
      });
      relay.sync();
      expect(() => ann.apply([insert(0, 0, 'x')])).toThrow(SchemaMismatchError);
    });

    it('should stop when somebody brings another schema', () => {
      const documents = [new Document('test'), new Document('test')];
      const relay = connect(...documents);
      relay.pause();
      const onSchemaMismatch = vi.fn();
      const [ann] = documents.map((document) => {
        const store = YorkieStore.open(basicSchema, document, { user, initial: { blocks: [p('a')] }, onSchemaMismatch });
        relay.sync();
        return store;
      });
      ann.apply([insert(0, 0, 'x')]);
      ann.apply([insert(0, 0, 'y')]);
      ann.undo();
      relay.sync();
      const listener = vi.fn();
      ann.subscribe(listener);
      const doc = ann.getDoc();
      const change = (value) => documents[1].update((root) => {
        root.schema = value;
        root.content.edit(0, 2, 'other\n', { type: 'other' });
      });
      change('basic@2');
      relay.sync();
      change('basic@2');
      relay.sync();
      expect(onSchemaMismatch.mock.calls).toEqual([[expect.any(SchemaMismatchError)]]);
      expect(onSchemaMismatch.mock.calls[0][0].actual).toBe('basic@2');
      expect(listener).not.toHaveBeenCalled();
      expect(ann.getDoc()).toBe(doc);
      const raw = rawContent(documents[0]);
      expect([ann.canUndo(), ann.canRedo(), ann.undo(), ann.redo()]).toEqual([false, false, false, false]);
      ann.setSelection(caret(at(0, 1)));
      expect(rawContent(documents[0])).toEqual(raw);
      expect(ann.getDoc()).toBe(doc);
    });

    it('should refuse a change in the middle of another one', () => {
      const document = new Document('test');
      let store;
      const errors = [];
      let isOn = false;
      const attempt = () => {
        if (isOn) {
          isOn = false;
          [() => store.apply([insert(0, 0, 'START ')]), () => store.undo()].forEach((change) => {
            try {
              change();
            } catch (error) {
              errors.push(error.message);
            }
          });
        }
      };
      // hears of a change before the store does
      document.subscribe(attempt);
      store = YorkieStore.open(basicSchema, document, { user });
      store.apply([insert(0, 0, 'a')]);
      isOn = true;
      store.apply([insert(0, 1, 'b')]);
      expect(errors).toEqual([expect.stringContaining('in the middle of'), expect.stringContaining('in the middle of')]);
      const { stores: [ann, ben], documents, relay } = openStores(2, [p('')]);
      expect(texts(store)).toEqual(['ab']);
      store.undo();
      expect(texts(store)).toEqual(['a']);
      store.undo();
      expect(texts(store)).toEqual(['']);

      // the same for a change of somebody else
      ann.destroy();
      isOn = false;
      documents[0].subscribe(attempt);
      store = YorkieStore.open(basicSchema, documents[0], { user });
      store.apply([insert(0, 0, 'a')]);
      relay.sync();
      ben.apply([insert(0, 0, 'ben ')]);
      isOn = true;
      relay.sync();
      expect(errors).toHaveLength(4);
      store.undo();
      expect(texts(store)).toEqual(['ben ']);
    });

    it('should follow the one that is kept if two people create it', () => {
      const documents = [new Document('test'), new Document('test')];
      const relay = connect(...documents);
      relay.pause();
      const stores = documents.map((document, idx) => YorkieStore.open(basicSchema, document, { user, initial: { blocks: [p(`by ${idx}`)] } }));
      stores.forEach((store, idx) => store.apply([insert(0, 0, String(idx))]));
      const listeners = stores.map((store) => {
        const listener = vi.fn();
        store.subscribe(listener);
        return listener;
      });
      relay.sync();
      expectEqual({ stores, documents });
      const [[lost, lostListener], [, keptListener]] = stores.map((store, idx) => [store, listeners[idx]]).sort(([a], [b]) => a.canUndo() - b.canUndo());
      expect(lost.canUndo()).toBe(false);
      expect(lostListener).toHaveBeenCalledWith({ source: 'remote' });
      expect(keptListener).not.toHaveBeenCalled();
      stores.forEach((store) => {
        const before = texts(store)[0];
        store.apply([insert(0, 0, 'x')]);
        relay.sync();
        expect(texts(stores[0])).toEqual([`x${before}`]);
      });
      expectEqual({ stores, documents });
    });

    it('should follow a snapshot, and still undo', () => {
      const { stores: [ann, ben], documents: [document, other], relay } = openStores(2, [p('ab')]);
      ann.apply([insert(0, 1, 'x')]);
      relay.sync();
      relay.goOffline(document);
      ben.apply([insert(0, 0, 'long ')]);
      relay.sync();
      const listener = vi.fn();
      ann.subscribe(listener);
      relay.goOnline(document, other);
      expect(listener.mock.calls).toEqual([[{ source: 'remote' }]]);
      expect(texts(ann)).toEqual(['long axb']);
      ann.undo();
      expect(texts(ann)).toEqual(['long ab']);
    });

    it('should keep the caret and the undo steps when a snapshot meets changes that are not sent yet', () => {
      const all = openStores(2, [p('one'), p('two')]);
      const { stores: [ann, ben], documents: [document, other], relay } = all;
      relay.goOffline(document);
      const editor = new Editor(basicSchema, ann);
      editor.dispatch({ selection: caret(at(1, 3)) });
      ['a', 'b', 'c'].forEach((text, idx) => editor.dispatch({ ops: [insert(1, 3 + idx, text)] }));
      ben.apply([{ type: 'insertBlocks', index: 0, blocks: [p('new')] }]);
      relay.sync();
      const seen = [];
      editor.subscribe(() => seen.push(editor.state.doc.blocks.map(blockText)));
      relay.goOnline(document, other);
      expect(seen).toEqual([['new', 'one', 'twoabc']]);
      expect(editor.state.selection).toEqual(caret(at(2, 6)));
      ['twoab', 'twoa', 'two'].forEach((text) => {
        editor.undo();
        expect(texts(ann)).toEqual(['new', 'one', text]);
      });
      expect(ann.canUndo()).toBe(false);
      relay.sync();
      expectEqual(all);
    });

    it('should let a listener change the document when a snapshot comes', () => {
      const all = openStores(2, [p('hello')]);
      const { stores: [ann, ben], documents: [document, other], relay } = all;
      relay.goOffline(document);
      const unsubscribe = ann.subscribe(() => {
        unsubscribe();
        ann.apply([insert(0, 0, 'L')]);
      });
      ['a', 'b', 'c'].forEach((text, idx) => ann.apply([insert(0, 5 + idx, text)]));
      ben.apply([insert(0, 0, 'B')]);
      relay.sync();
      relay.goOnline(document, other);
      relay.sync();
      expect(texts(ann)).toEqual(['LBhelloabc']);
      expectEqual(all);
    });

    it('should read what another program has written', () => {
      const { stores: [ann, ben], documents, relay } = openStores(2, [p('a')]);
      documents[1].update(({ content }) => {
        content.edit(0, 2, 'one\ntwo\n', { type: 'constructor', 'attr:level': { a: 1 }, 'mark:bold': true, constructor: 'x' });
        content.edit(8, 8, 'x\vy', { type: 3, 'mark:link': 'javascript:alert(1)', 'mark:__proto__': 'x' });
      });
      relay.sync();
      expect(ann.getDoc().blocks).toEqual([p('one', { bold: 'true' }), p('two', { bold: 'true' }), p('x\ny')]);
      ann.apply([insert(2, 3, '!'), { type: 'splitBlock', at: at(0, 1) }]);
      relay.sync();
      expect(texts(ben)).toEqual(['o', 'ne', 'two', 'x\ny!']);
      expectEqual({ stores: [ann, ben], documents });
    });
  });

  describe('undo', () => {
    it('should take back only what one has done', () => {
      const all = openStores(2, [p('hello')]);
      const { stores: [ann, ben], relay } = all;
      const listener = vi.fn();
      ann.subscribe(listener);
      ann.apply([insert(0, 5, ' world')]);
      relay.sync();
      ben.apply([insert(0, 8, 'BEN'), insert(0, 0, '> ')]);
      ben.apply([{ type: 'setBlock', block: 0, blockType: 'heading', attrs: { level: '2' } }]);
      relay.sync();
      listener.mockClear();
      expect(ann.undo()).toBe(true);
      expect(listener.mock.calls).toEqual([[{ source: 'undo' }]]);
      expect(ann.getDoc().blocks).toEqual([heading('> helloBEN', '2')]);
      expect(ann.canUndo()).toBe(false);
      expect(ann.redo()).toBe(true);
      expect(listener).toHaveBeenLastCalledWith({ source: 'redo' });
      relay.sync();
      expectEqual(all);
      expect(texts(ben)[0].replace('BEN', '')).toBe('> hello world');
    });

    it('should not take back a format that somebody else has changed since', () => {
      const { stores: [ann, ben], relay } = openStores(2, [p('ab')]);
      const link = (from, to, value) => ({ type: 'setMark', block: 0, from, to, name: 'link', value });
      ann.apply([link(0, 2, 'https://ann.io')]);
      relay.sync();
      ben.apply([link(1, 2, 'https://ben.io')]);
      relay.sync();
      ann.undo();
      expect(ann.getDoc().blocks[0].inlines).toEqual([{ text: 'a', marks: {} }, { text: 'b', marks: { link: 'https://ben.io' } }]);
    });

    it('should bring back text that was cleaned up already', () => {
      const all = openStores(2, [heading('one'), p('two', { bold: 'true' }), p('three')]);
      const { stores: [ann], documents: [document], relay } = all;
      const before = ann.getDoc();
      ann.apply([{ type: 'deleteBlocks', index: 0, count: 2 }]);
      ann.setSelection(caret(at(0, 0)));
      ann.apply([{ type: 'deleteText', block: 0, from: 0, to: 5 }]);
      relay.sync();
      ann.setSelection(null);
      relay.sync();
      expect(document.getGarbageLen()).toBe(0);
      ann.undo();
      ann.setSelection(caret(at(0, 2)));
      ann.undo();
      relay.sync();
      expect(ann.getDoc()).toEqual(before);
      expectEqual(all);
    });

    it('should follow text that somebody types next to deleted text', () => {
      const all = openStores(2, [p('hello')]);
      const { stores: [ann, ben], relay } = all;
      ann.apply([{ type: 'splitBlock', at: at(0, 3) }]);
      ann.apply([{ type: 'deleteText', block: 1, from: 0, to: 1 }]);
      ben.apply([insert(0, 4, 'X')]);
      relay.sync();
      expect(texts(ann)).toEqual(['hel', 'Xo']);
      ann.undo();
      ann.undo();
      expect(texts(ann)).toEqual(['hellXo']);
    });

    it('should not take back a repair', () => {
      const all = openStores(2, [p('')]);
      const { stores: [ann, ben], relay } = all;
      ann.apply([{ type: 'deleteBlocks', index: 0, count: 1 }]);
      ben.apply([insert(0, 0, 'x')]);
      relay.sync();
      // writes the line break that is missing
      ann.apply([insert(0, 1, 'y')]);
      relay.sync();
      ben.apply([{ type: 'splitBlock', at: at(0, 2) }, insert(1, 0, 'ben')]);
      relay.sync();
      ann.undo();
      relay.sync();
      expect(texts(ann)).toEqual(['x', 'ben']);
      expectEqual(all);
    });

    it('should not take back a block that a repair has added', () => {
      const all = openStores(2, [p('one'), p('two')]);
      const { stores: [ann, ben], relay } = all;
      ann.apply([{ type: 'deleteBlocks', index: 0, count: 1 }]);
      ben.apply([{ type: 'deleteBlocks', index: 1, count: 1 }]);
      relay.sync();
      ann.apply([insert(0, 0, 'A')]);
      relay.sync();
      ben.apply([insert(0, 1, ' ben'), { type: 'splitBlock', at: at(0, 5) }, insert(1, 0, 'second')]);
      relay.sync();
      ann.undo();
      relay.sync();
      expect(texts(ann)).toEqual([' ben', 'second']);
      // the step before the repair moved along
      ann.undo();
      relay.sync();
      expect(texts(ann)).toEqual(['one', ' ben', 'second']);
      expectEqual(all);
    });

    it('should move many edits', () => {
      const count = 6000;
      const { stores: [ann, ben], relay } = openStores(2, Array.from({ length: count }, (_, idx) => p(String(idx))));
      ann.apply([{ type: 'deleteBlocks', index: 0, count }]);
      relay.sync();
      const editor = new Editor(basicSchema, ann);
      ben.apply([insert(0, 0, 'BEN')]);
      relay.sync();
      expect(editor.state.doc.blocks.map(blockText)).toEqual(['BEN']);
      expect(ann.undo()).toBe(true);
      expect(texts(ann).slice(0, count)).toEqual(Array.from({ length: count }, (_, idx) => String(idx)));
      expect(texts(ann)[count]).toBe('BEN');
    }, 60000);

    it('should bring back text that was typed one by one as one insertion', () => {
      const { stores: [ann], documents: [document] } = openStores(1, [p('')]);
      for (let idx = 0; idx < 20; idx++) {
        ann.apply([insert(0, idx, 'x')]);
      }
      ann.apply([{ type: 'deleteText', block: 0, from: 0, to: 20 }]);
      ann.undo();
      expect(document.getRoot().content.values()).toHaveLength(2);
    });

    it('should tell about a change of somebody else whatever happens to the history', () => {
      const { stores: [ann, ben], relay } = openStores(2, [p('')]);
      ann.apply([insert(0, 0, 'a')]);
      relay.sync();
      const listener = vi.fn();
      ann.subscribe(listener);
      const rebase = vi.spyOn(History.prototype, 'rebase').mockImplementation(() => {
        throw new RangeError('broken');
      });
      ben.apply([insert(0, 1, 'b')]);
      relay.sync();
      rebase.mockRestore();
      expect(listener).toHaveBeenCalledTimes(1);
      expect(texts(ann)).toEqual(['ab']);
      expect(ann.canUndo()).toBe(false);
    });

    it('should forget what was undone when something new happens', () => {
      const { stores: [ann, ben], relay } = openStores(2, [p('')]);
      ann.apply([insert(0, 0, 'a')]);
      ann.undo();
      ben.apply([insert(0, 0, 'b')]);
      relay.sync();
      expect(ann.canRedo()).toBe(true);
      ann.apply([insert(0, 1, 'c')]);
      expect(ann.canRedo()).toBe(false);
      expect(ann.redo()).toBe(false);
    });

    it('should remember a limited number of steps', () => {
      const { stores: [ann] } = openStores(1, [p('')]);
      for (let idx = 0; idx < 250; idx++) {
        ann.apply([insert(0, 0, 'a')]);
      }
      while (ann.canUndo()) {
        ann.undo();
      }
      expect(texts(ann)[0]).toHaveLength(50);
    });
  });

  it('should tell only about changes of others', () => {
    const { stores: [ann, ben], relay } = openStores(2, [p('a')]);
    const listener = vi.fn();
    const unsubscribe = ann.subscribe(listener);
    ann.apply([insert(0, 0, 'x')]);
    ben.setSelection(caret(at(0, 1)));
    relay.sync();
    expect(listener).not.toHaveBeenCalled();
    ben.apply([insert(0, 0, 'y')]);
    relay.sync();
    expect(listener.mock.calls).toEqual([[{ source: 'remote' }]]);
    unsubscribe();
    ben.apply([insert(0, 0, 'z')]);
    relay.sync();
    expect(listener).toHaveBeenCalledTimes(1);
    ann.destroy();
    const before = ann.getDoc();
    ben.apply([insert(0, 0, 'z')]);
    relay.sync();
    expect(ann.getDoc()).toBe(before);
  });

  describe('anchors', () => {
    [
      ['stay in front of what is typed there', at(1, 2), insert(1, 2, 'x'), at(1, 2)],
      ['stay at the start when somebody types there', at(1, 0), insert(1, 0, 'x'), at(1, 0)],
      ['stay in an empty block', at(2, 0), insert(2, 0, 'x'), at(2, 0)],
      ['move behind what is typed in front of them', at(1, 2), insert(1, 0, 'x'), at(1, 3)],
      ['stay at the end when a block follows', at(0, 3), { type: 'splitBlock', at: at(0, 3) }, at(0, 3)],
      ['stay in their block when one is added in front', at(1, 0), { type: 'splitBlock', at: at(0, 3) }, at(2, 0)],
      ['stay in their empty block when one is added in front', at(2, 0), { type: 'insertBlocks', index: 2, blocks: [p('x'), p('')] }, at(4, 0)],
      ['stay at the start when the rest is split off', at(1, 0), { type: 'splitBlock', at: at(1, 1) }, at(1, 0)],
      ['follow their text into the block before', at(1, 0), { type: 'mergeBlock', block: 0 }, at(0, 3)],
      ['go where their text was', at(1, 2), { type: 'deleteText', block: 1, from: 0, to: 3 }, at(1, 0)],
      ['stay at the start when the text goes', at(1, 0), { type: 'deleteText', block: 1, from: 0, to: 3 }, at(1, 0)],
    ].forEach(([name, point, op, expected]) => {
      it(`should ${name}`, () => {
        const { stores: [ann, ben], relay } = openStores(2, [p('one'), p('two'), p('')]);
        const anchor = ann.anchor(point);
        expect(anchor.resolve()).toEqual(point);
        // not later, as the deleted text is cleaned up once everybody knows
        let resolved;
        ann.subscribe(() => {
          resolved = anchor.resolve();
        });
        ben.apply([op]);
        relay.sync();
        expect(resolved).toEqual(expected);
      });
    });

    it('should be null when the text around it was cleaned up', () => {
      const { stores: [ann, ben], relay } = openStores(2, [p('one')]);
      const anchor = ann.anchor(at(0, 2));
      ben.apply([{ type: 'deleteText', block: 0, from: 0, to: 3 }]);
      relay.sync();
      expect(anchor.resolve()).toBeNull();
    });

    it('should keep the carets of editors through the clean up', () => {
      const { stores, documents, relay } = openStores(2, [p('one two'), p('three')]);
      const [ann, ben] = stores.map((store) => new Editor(basicSchema, store));
      ann.dispatch({ selection: { anchor: at(0, 5), head: at(1, 2) } });
      relay.sync();
      ben.dispatch({ ops: [{ type: 'deleteText', block: 0, from: 3, to: 7 }, { type: 'deleteText', block: 1, from: 0, to: 4 }] });
      relay.sync();
      ben.dispatch({ selection: caret(at(0, 0)) });
      relay.sync();
      expect(documents[1].getGarbageLen()).toBe(0);
      const selection = { anchor: at(0, 3), head: at(1, 0) };
      expect(ann.state.selection).toEqual(selection);
      expect(stores[1].getPeers()[0].selection).toEqual(selection);
    });
  });

  describe('peers', () => {
    it('should show the selections of the others', () => {
      const { stores: [ann, ben], relay } = openStores(2, [p('one'), p('two')]);
      const listener = vi.fn();
      ann.subscribePeers(listener);
      const [peer] = ann.getPeers();
      expect(peer).toMatchObject({ name: 'User 1', color: '#123456', selection: null });
      ann.setSelection(caret(at(0, 0)));
      expect(listener).not.toHaveBeenCalled();
      ben.setSelection({ anchor: at(1, 3), head: at(0, 1) });
      relay.sync();
      expect(listener).toHaveBeenCalledTimes(1);
      expect(ann.getPeers()[0].selection).toEqual({ anchor: at(1, 3), head: at(0, 1) });
      ann.apply([insert(0, 0, 'xy')]);
      expect(ann.getPeers()[0].selection).toEqual({ anchor: at(1, 3), head: at(0, 3) });
      relay.disconnect();
      expect(ann.getPeers()).toEqual([]);
      expect(listener).toHaveBeenCalledTimes(2);
    });

    it('should not show the selection of a store that was destroyed', () => {
      const { stores: [ann, ben], documents: [, other], relay } = openStores(2, [p('one')]);
      const notes = YorkieStore.open(basicSchema, other, { user, key: 'notes' });
      notes.setSelection(caret(at(0, 0)));
      ben.setSelection(caret(at(0, 1)));
      relay.sync();
      expect(ann.getPeers()[0].selection).toEqual(caret(at(0, 1)));
      const { notes: before } = other.getMyPresence();
      expect(before.selection).not.toBeNull();
      ben.destroy();
      relay.sync();
      expect(ann.getPeers()[0].selection).toBeNull();
      expect(other.getMyPresence().notes).toEqual(before);
      other.applyStatus(DocStatus.Removed);
      expect(() => notes.destroy()).not.toThrow();
    });

    it('should not trust what they send', () => {
      const { stores: [ann], documents: [, other], relay } = openStores(2, [p('one')]);
      const [good] = other.getRoot().content.indexRangeToPosRange([1, 1]);
      const time = good.id.createdAt;
      const broken = [
        1, 'x', [], [good, good], [{ left: good, right: null, isEnd: false }],
        ...[{ lamport: 'x' }, { lamport: 1 }, { actorID: null }, { delimiter: -1 }, { lamport: '999' }].map((change) => {
          const left = { ...good, id: { ...good.id, createdAt: { ...time, ...change } } };
          return [{ left, right: null, isEnd: false }, { left, right: null, isEnd: false }];
        }),
      ];
      broken.forEach((selection) => {
        other.update((root, presence) => presence.set({ content: { name: 1, color: 'red;} * {', selection } }));
        relay.sync();
        expect(ann.getPeers()).toMatchObject([{ name: '', color: 'gray', selection: null }]);
      });
      [null, 'x', 1].forEach((content) => {
        other.update((root, presence) => presence.set({ content }));
        relay.sync();
        expect(ann.getPeers()).toEqual([]);
      });
    });
  });

  it('should keep deleted text while a listener has made a change that others do not know', () => {
    const all = openStores(3, [p('hello')]);
    const { stores: [ann, ben, cho], relay } = all;
    const unsubscribe = ann.subscribe(() => {
      unsubscribe();
      // Ann does not know yet that the text around it is gone
      ann.apply([insert(0, 4, 'A')]);
    });
    ben.apply([insert(0, 0, 'B')]);
    cho.apply([{ type: 'deleteText', block: 0, from: 0, to: 5 }]);
    relay.sync();
    expect(texts(ann)).toEqual(['BA']);
    expectEqual(all);
  });
});
