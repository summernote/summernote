import { afterEach, describe, expect, it, vi } from 'vitest';
import { Client, Document, SyncMode } from '@yorkie-js/sdk';
import { blockText, caret } from '@summernote/collab/doc';
import { Editor } from '@summernote/collab/Editor';
import { basicSchema } from '@summernote/collab/schema';
import { YorkieStore } from '@summernote/collab/yorkie/YorkieStore';
import { createRandom, randomOps } from './support/random.js';
import { p, rawContent } from './support/stores.js';

// VITE_YORKIE_URL=http://localhost:8080 pnpm test packages/collab/test/server.spec.js
const rpcAddr = import.meta.env.VITE_YORKIE_URL;

const at = (block, offset) => ({ block, offset });
const insert = (block, offset, text) => ({ type: 'insertText', at: at(block, offset), text, marks: {} });
const texts = (store) => store.getDoc().blocks.map(blockText);

describe.skipIf(!rpcAddr)('collab with a server', () => {
  let opened = [];

  async function open(key, name) {
    const client = new Client({ rpcAddr });
    await client.activate();
    const document = new Document(key);
    await client.attach(document);
    const store = YorkieStore.open(basicSchema, document, { user: { name, color: '#123456' }, initial: { blocks: [p('hello'), p('world')] } });
    opened.push({ client, document });
    return { client, document, store };
  }

  const createKey = () => `summernote-collab-${crypto.randomUUID()}`;

  const settle = async(...all) => {
    // the first round brings everything to the server, the second one to everybody
    for (let round = 0; round < 2; round++) {
      for (const { client, document } of all) {
        await client.sync(document);
      }
    }
    all.forEach(({ store, document }) => {
      expect(store.getDoc()).toEqual(all[0].store.getDoc());
      expect(rawContent(document)).toEqual(rawContent(all[0].document));
    });
  };

  afterEach(async() => {
    const [first, ...others] = opened;
    opened = [];
    for (const { client, document } of others) {
      await client.detach(document);
      await client.deactivate();
    }
    await first.client.remove(first.document);
    await first.client.deactivate();
  });

  it('should bring changes and selections to the others', async() => {
    const key = createKey();
    const ann = await open(key, 'Ann');
    await ann.client.sync(ann.document);
    const ben = await open(key, 'Ben');
    await vi.waitFor(() => expect(ann.store.getPeers().map(({ name }) => name)).toEqual(['Ben']), 5000);

    ann.store.apply([insert(0, 5, '!')]);
    ann.store.setSelection(caret(at(0, 6)));
    ben.store.apply([{ type: 'splitBlock', at: at(1, 2) }]);
    ben.store.apply([{ type: 'setMark', block: 0, from: 1, to: 4, name: 'bold', value: 'true' }]);
    await vi.waitFor(() => {
      expect(texts(ann.store)).toEqual(['hello!', 'wo', 'rld']);
      expect(ben.store.getDoc()).toEqual(ann.store.getDoc());
      expect(ben.store.getPeers()).toMatchObject([{ name: 'Ann', selection: caret(at(0, 6)) }]);
    }, 5000);

    ben.store.undo();
    ben.store.undo();
    await vi.waitFor(() => expect(ann.store.getDoc().blocks).toEqual([p('hello!'), p('world')]), 5000);

    // somebody who comes back finds the document and the others
    ben.store.destroy();
    await ben.client.detach(ben.document);
    await vi.waitFor(() => expect(ann.store.getPeers()).toEqual([]), 5000);
    ann.store.apply([insert(1, 5, '?')]);
    await ann.client.sync(ann.document);
    const document = new Document(key);
    await ben.client.attach(document);
    ben.document = document;
    opened[1].document = document;
    ben.store = YorkieStore.open(basicSchema, document, { user: { name: 'Ben', color: '#123456' } });
    expect(texts(ben.store)).toEqual(['hello!', 'world?']);
    expect(ben.store.getPeers()).toMatchObject([{ name: 'Ann', selection: caret(at(0, 6)) }]);
  }, 30000);

  it('should follow the one that is kept if two people create it', async() => {
    const key = createKey();
    const all = await Promise.all([open(key, 'Ann'), open(key, 'Ben')]);
    await settle(...all);
    all[0].store.apply([insert(0, 0, 'x')]);
    all[1].store.apply([insert(1, 0, 'y')]);
    await settle(...all);
    expect(texts(all[0].store)).toEqual(['xhello', 'yworld']);
  }, 30000);

  it('should keep the caret and the undo steps when a snapshot comes while one is typing', async() => {
    const key = createKey();
    const ann = await open(key, 'Ann');
    await ann.client.sync(ann.document);
    const ben = await open(key, 'Ben');
    for (const { client, document } of [ann, ben]) {
      await client.changeSyncMode(document, SyncMode.Manual);
    }
    await settle(ann, ben);
    const types = [];
    ann.document.subscribe(({ type }) => types.push(type));
    const editor = new Editor(basicSchema, ann.store);
    editor.dispatch({ selection: caret(at(1, 5)) });
    // more changes than a server sends one by one
    for (let idx = 0; idx < 1200; idx++) {
      ben.store.apply([insert(0, 5, 'b')]);
    }
    ben.store.apply([{ type: 'splitBlock', at: at(0, 0) }]);
    await ben.client.sync(ben.document);

    const seen = [];
    editor.subscribe(({ source }) => source === 'remote' && seen.push(texts(ann.store)[2]));
    const syncing = ann.client.sync(ann.document);
    await Promise.resolve();
    ['x', 'y', 'z'].forEach((text, idx) => editor.dispatch({ ops: [insert(1, 5 + idx, text)] }));
    await syncing;
    expect(types).toContain('snapshot');
    expect(types.slice(types.lastIndexOf('snapshot') - 3)).toEqual(['local-change', 'local-change', 'local-change', 'snapshot']);
    expect(seen).toEqual(['worldxyz']);
    expect(editor.state.selection).toEqual(caret(at(2, 8)));
    await settle(ann, ben);
    ['worldxy', 'worldx', 'world'].forEach((text) => {
      editor.undo();
      expect(texts(ann.store)[2]).toBe(text);
    });
    expect(ann.store.canUndo()).toBe(false);
    await settle(ann, ben);
  }, 30000);

  it('should give everybody the same document after random changes', async() => {
    const random = createRandom(1);
    const key = createKey();
    const all = [await open(key, 'Ann')];
    await all[0].client.sync(all[0].document);
    all.push(await open(key, 'Ben'), await open(key, 'Cho'));
    for (const { client, document } of all) {
      await client.changeSyncMode(document, SyncMode.Manual);
    }
    for (let round = 0; round < 40; round++) {
      all.forEach(({ store }) => {
        for (let step = 1 + random.int(4); step > 0; step--) {
          if (random.chance(0.3)) {
            store[random.chance(0.6) ? 'undo' : 'redo']();
          } else {
            store.apply(randomOps(random, store.getDoc(), 1 + random.int(2)));
          }
          store.setSelection(caret(at(0, 0)));
        }
      });
      await settle(...all);
    }
    // a new client starts with what the server has stored
    const dan = await open(key, 'Dan');
    await settle(...all, dan);
  }, 60000);
});
