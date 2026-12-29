import { Editor } from '@summernote/collab/Editor';
import { basicSchema } from '@summernote/collab/schema';
import { EditorView } from '@summernote/collab/view/EditorView';
import { RemoteStore } from './RemoteStore.js';

export const p = (text = '', marks = {}) => ({ type: 'paragraph', attrs: {}, inlines: text ? [{ text, marks }] : [] });

export function createView(blocks, { isReadOnly, schema = basicSchema, parent = document.body, ...options } = {}) {
  const element = parent.ownerDocument.createElement('div');
  element.style.cssText = 'white-space: pre-wrap; font: 16px/20px monospace; width: 380px;';
  parent.appendChild(element);
  const store = new RemoteStore(schema, { blocks: blocks.map((block) => typeof block === 'string' ? p(block) : block) });
  const editor = new Editor(schema, store, { isReadOnly });
  const view = new EditorView(editor, element, options);
  return {
    element,
    store,
    editor,
    view,
    texts: () => editor.state.doc.blocks.map(({ inlines }) => inlines.map(({ text }) => text).join('')),
    head: () => [editor.state.selection.head.block, editor.state.selection.head.offset],
    setCaret(block, offset, headBlock = block, headOffset = offset) {
      view.focus();
      editor.dispatch({ selection: { anchor: { block, offset }, head: { block: headBlock, offset: headOffset } } });
    },
    destroy() {
      view.destroy();
      element.remove();
    },
  };
}
