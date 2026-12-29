import { deleteRange, deleteSelection, insertDoc } from '../commands';
import { comparePoints, isCollapsed, selectionRange } from '../doc';
import { fromHTML, fromText, sliceDoc, toHTML, toText } from '../html';
import { isEmptyDoc } from '../repair';
import type { Doc, Point, Selection } from '../types';
import type { EditorView } from './EditorView';
import { pointFromCoords } from './dom';
import { runAsOneStep } from './oneStep';

const isApple = /Mac|iP(?:hone|ad|od)/.test(navigator.platform);

function write({ editor }: EditorView, data: DataTransfer): void {
  const { schema, state } = editor;
  const slice = sliceDoc(state.doc, state.selection);
  data.clearData();
  data.setData('text/html', toHTML(schema, slice));
  data.setData('text/plain', toText(slice));
}

function read({ editor }: EditorView, data: DataTransfer, isPlain: boolean): Doc | null {
  const html = isPlain ? '' : data.getData('text/html');
  const text = data.getData('text/plain');
  const doc = html ? fromHTML(editor.schema, html, { isFragment: true }) : null;
  if (doc && doc.blocks.length && !isEmptyDoc(doc)) {
    return doc;
  }
  return text ? fromText(editor.schema, text, { isFragment: true }) : null;
}

/** Where a point behind a range or in front of it is once the range is deleted. Null if it is inside. */
function withoutRange(point: Point, { from, to }: { from: Point; to: Point }): Point | null {
  if (comparePoints(point, from) <= 0) {
    return point;
  }
  if (comparePoints(point, to) < 0) {
    return null;
  }
  return point.block === to.block
    ? { block: from.block, offset: from.offset + point.offset - to.offset }
    : { block: point.block - to.block + from.block, offset: point.offset };
}

export function bindClipboard(view: EditorView, signal: AbortSignal): void {
  const { element, editor } = view;
  let isShift = false;
  let isDragging = false;

  const copy = (event: ClipboardEvent) => {
    view.endComposition();
    view.sync();
    if (!event.clipboardData || !view.hasSelection || isCollapsed(editor.state.selection)) {
      return;
    }
    event.preventDefault();
    write(view, event.clipboardData);
    if (event.type === 'cut' && !editor.isReadOnly) {
      deleteSelection(editor);
    }
  };
  element.addEventListener('copy', copy, { signal });
  element.addEventListener('cut', copy, { signal });

  // Not every browser leaves out the HTML for "paste as plain text".
  element.addEventListener('keydown', ({ shiftKey, key }) => {
    isShift = shiftKey && key !== 'Insert';
  }, { signal });
  element.addEventListener('keyup', ({ shiftKey }) => {
    isShift = shiftKey;
  }, { signal });
  element.addEventListener('blur', () => {
    isShift = false;
  }, { signal });

  element.addEventListener('paste', (event) => {
    event.preventDefault();
    if (editor.isReadOnly || !event.clipboardData) {
      return;
    }
    view.endComposition();
    view.sync();
    const doc = read(view, event.clipboardData, isShift);
    if (doc) {
      insertDoc(editor, doc);
    }
  }, { signal });

  element.addEventListener('dragstart', (event) => {
    view.sync();
    // a link is dragged without being selected
    if (event.dataTransfer && !isCollapsed(editor.state.selection)) {
      isDragging = true;
      write(view, event.dataTransfer);
      event.dataTransfer.effectAllowed = editor.isReadOnly ? 'copy' : 'copyMove';
    }
  }, { signal });
  element.addEventListener('dragend', () => {
    isDragging = false;
  }, { signal });

  element.addEventListener('drop', (event) => {
    event.preventDefault();
    const isMove = isDragging && !(isApple ? event.altKey : event.ctrlKey);
    isDragging = false;
    const position = pointFromCoords(element.ownerDocument, event.clientX, event.clientY);
    if (editor.isReadOnly || !event.dataTransfer || !position) {
      return;
    }
    view.endComposition();
    view.readDom();
    const point = view.renderer.pointAt(position.node, position.offset);
    const doc = read(view, event.dataTransfer, false);
    if (!point || !doc) {
      return;
    }
    const dragged = selectionRange(editor.state.selection);
    const target = isMove ? withoutRange(point, dragged) : point;
    if (!target) {
      return;
    }
    const caret: Selection = { anchor: target, head: target };
    element.focus({ preventScroll: true });
    runAsOneStep(editor, (copied) => {
      if (isMove) {
        deleteRange(copied, dragged.from, dragged.to);
      }
      copied.dispatch({ selection: caret });
      insertDoc(copied, doc);
    });
  }, { signal });
}
