import { Document } from '@yorkie-js/sdk';
import { basicSchema } from '@summernote/collab/schema';
import { YorkieStore } from '@summernote/collab/yorkie/YorkieStore';
import { connect } from './relay.js';

export const p = (text, marks = {}) => ({ type: 'paragraph', attrs: {}, inlines: text ? [{ text, marks }] : [] });

/** Stores on documents that exchange their changes when `relay.sync()` is called. */
export function openStores(count, blocks, schema = basicSchema) {
  const documents = Array.from({ length: count }, () => new Document('test'));
  const relay = connect(...documents);
  relay.pause();
  const stores = documents.map((document, idx) => {
    const store = YorkieStore.open(schema, document, { user: { name: `User ${idx}`, color: '#123456' }, initial: { blocks } });
    relay.sync();
    return store;
  });
  return { documents, relay, stores };
}

/** Each character of the Text with its attributes. */
export function rawContent(document) {
  return document.getRoot().content.values().flatMap(({ content, attributes }) => (
    [...content].map((character) => `${JSON.stringify(character)} ${JSON.stringify(Object.entries(attributes).sort())}`)
  ));
}
