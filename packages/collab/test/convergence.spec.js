import { describe, expect, it } from 'vitest';
import { applyOps, blockLength, blockText, caret } from '@summernote/collab/doc';
import { Editor } from '@summernote/collab/Editor';
import { repair } from '@summernote/collab/repair';
import { basicSchema, Schema } from '@summernote/collab/schema';
import { createRandom, randomOps } from './support/random.js';
import { openStores, p, rawContent } from './support/stores.js';

// has a type that only the first block has
const articleSchema = new Schema({
  ...basicSchema.spec,
  name: 'article',
  firstBlock: 'title',
  blocks: { ...basicSchema.spec.blocks, title: { tag: 'h1', marks: [], next: 'paragraph' } },
});

function randomPoint(random, doc) {
  const block = random.int(doc.blocks.length);
  return { block, offset: random.int(blockLength(doc.blocks[block]) + 1) };
}

/** Everybody changes the document at the same time, again and again. */
function run(seed, count, schema) {
  const random = createRandom(seed);
  const { documents, relay, stores } = openStores(count, [p('hello'), p('world!'), p('')], schema);
  for (let round = 0; round < 8; round++) {
    const anchors = stores.map((store) => store.anchor(randomPoint(random, store.getDoc())));
    stores.forEach((store) => {
      for (let step = 1 + random.int(4); step > 0; step--) {
        if (random.chance(0.3)) {
          store[random.chance(0.6) ? 'undo' : 'redo']();
        } else {
          const before = store.getDoc();
          const ops = randomOps(random, before, 1 + random.int(2));
          store.apply(ops);
          expect(store.getDoc()).toEqual(repair(schema, applyOps(before, ops)));
        }
        store.setSelection({ anchor: randomPoint(random, store.getDoc()), head: randomPoint(random, store.getDoc()) });
      }
    });
    relay.sync();

    const doc = stores[0].getDoc();
    const raw = rawContent(documents[0]);
    expect(repair(schema, doc)).toEqual(doc);
    stores.forEach((store, idx) => {
      expect(store.getDoc()).toEqual(doc);
      expect(rawContent(documents[idx])).toEqual(raw);
      expect(documents[idx].getRootObject().toJSON()).toBe(documents[idx].getRoot().toJSON());
      // null if the text around it was cleaned up: an editor sets it again before that
      [anchors[idx].resolve(), ...store.getPeers().flatMap(({ selection }) => [selection?.anchor, selection?.head])].filter(Boolean).forEach((point) => {
        expect(point.offset).toBeLessThanOrEqual(blockLength(doc.blocks[point.block]));
      });
    });
  }
}

/** Some are offline for a while and get a snapshot then, and the first one changes the document in events. */
function runOffline(seed) {
  const random = createRandom(seed);
  const { documents, relay, stores } = openStores(3, [p('hello'), p('world!'), p('')]);
  const editors = stores.map((store) => new Editor(basicSchema, store));
  let reactions = 0;
  editors[0].subscribe(({ source }) => {
    if (source === 'remote' && reactions > 0 && random.chance(0.4)) {
      reactions--;
      if (random.chance(0.4)) {
        editors[0].undo();
      } else {
        editors[0].dispatch({ ops: randomOps(random, editors[0].state.doc, 1, ['insertText', 'setMark', 'splitBlock', 'setBlock']) });
      }
    }
  });
  for (let round = 0; round < 6; round++) {
    reactions = 4;
    // the last one is always up to date, so that it can stand for the server
    const offline = documents.slice(0, 2).filter(() => random.chance(0.5));
    offline.forEach((document) => relay.goOffline(document));
    const typed = editors.map((editor, idx) => {
      for (let step = random.int(6); step > 0; step--) {
        if (random.chance(0.3)) {
          editor[random.chance(0.6) ? 'undo' : 'redo']();
        } else {
          editor.dispatch({ ops: randomOps(random, editor.state.doc, 1 + random.int(2)) });
        }
      }
      const at = randomPoint(random, { blocks: editor.state.doc.blocks.map((block) => p(blockText(block).replace(/[\ud800-\udfff][^]*/, ''))) });
      const text = String.fromCharCode(0x4E00 + round * 3 + idx);
      editor.dispatch({ selection: caret(at) });
      editor.dispatch({ ops: [{ type: 'insertText', at, text, marks: {} }] });
      return text;
    });
    relay.sync();
    offline.forEach((document) => {
      relay.goOnline(document, random.chance(0.7) ? documents[2] : undefined);
      relay.sync();
    });

    const raw = rawContent(documents[0]);
    editors.forEach((editor, idx) => {
      const { doc, selection } = editor.state;
      expect(doc).toBe(stores[idx].getDoc());
      expect(doc).toEqual(stores[0].getDoc());
      expect(repair(basicSchema, doc)).toEqual(doc);
      expect(rawContent(documents[idx])).toEqual(raw);
      expect(documents[idx].getRootObject().toJSON()).toBe(documents[idx].getRoot().toJSON());
      // the caret is still behind what was typed last, except of the one who has reacted
      const block = doc.blocks.findIndex((each) => blockText(each).includes(typed[idx]));
      if (idx && block >= 0) {
        expect(selection).toEqual(caret({ block, offset: blockText(doc.blocks[block]).indexOf(typed[idx]) + 1 }));
      }
    });
  }
}

describe('collab convergence', () => {
  const start = Number(import.meta.env.VITE_COLLAB_SEED || 0);
  const count = Number(import.meta.env.VITE_COLLAB_RUNS || 60);

  [[2, basicSchema], [3, basicSchema], [2, articleSchema], [3, articleSchema]].forEach(([clients, schema]) => {
    it(`should give ${clients} people one valid document with the schema "${schema.id}"`, () => {
      for (let seed = start; seed < start + count; seed++) {
        try {
          run(seed, clients, schema);
        } catch (error) {
          throw new Error(`seed ${seed}: ${error.message}`, { cause: error });
        }
      }
    }, 120000);
  });

  it('should give everybody one document after a snapshot, and with listeners that change it', () => {
    for (let seed = start; seed < start + count; seed++) {
      try {
        runOffline(seed);
      } catch (error) {
        throw new Error(`seed ${seed}: ${error.message}`, { cause: error });
      }
    }
  }, 120000);

  it('should undo everything of one person and nothing of the other', () => {
    for (let seed = start; seed < start + count; seed++) {
      const random = createRandom(seed);
      const { relay, stores: [ann, ben] } = openStores(2, [p('hello'), p('world!'), p('')]);
      let typed = 0;
      for (let round = 0; round < 6; round++) {
        ann.apply(randomOps(random, ann.getDoc(), 1 + random.int(2)));
        for (let step = random.int(3); step > 0; step--) {
          ben.apply([{ type: 'insertText', at: randomPoint(random, { blocks: ben.getDoc().blocks.map((block) => p(blockText(block).replace(/[\ud800-\udfff][^]*/, ''))) }), text: String.fromCharCode(0xC0 + typed++), marks: {} }]);
        }
        relay.sync();
      }
      while (ann.canUndo()) {
        ann.undo();
        relay.sync();
      }
      // not compared by line: if the last line break was gone, Ben has written another one
      const text = ann.getDoc().blocks.map(blockText).join('');
      expect(text.replace(/[\xC0-\xFF]/g, ''), `seed ${seed}`).toBe('helloworld!');
      expect(ann.getDoc().blocks.length, `seed ${seed}`).toBeGreaterThanOrEqual(3);
      expect(text.match(/[\xC0-\xFF]/g) || [], `seed ${seed}`).toHaveLength(typed);
      expect(ben.getDoc()).toEqual(ann.getDoc());
    }
  }, 60000);
});
