import {
  deleteBackward, deleteForward, deleteRange, deleteSelection, insertLineBreak, insertParagraph, insertText, replaceText, toggleMark,
} from '../commands';
import { blockLength, comparePoints, isCollapsed } from '../doc';
import type { Editor } from '../Editor';
import { handleKey } from '../keymap';
import type { Point } from '../types';
import type { EditorView } from './EditorView';

const formats: Record<string, string> = {
  formatBold: 'strong, b',
  formatItalic: 'em, i',
  formatUnderline: 'u, ins',
  formatStrikeThrough: 's, del, strike',
  formatSuperscript: 'sup',
  formatSubscript: 'sub',
};

// The keyboards of phones lose track of the word if they are kept from deleting.
// That of iOS writes Hangul by deleting and typing again.
const isTouchKeyboard = /Android|iPhone|iPad|iPod/.test(navigator.userAgent) || (/Mac/.test(navigator.platform) && navigator.maxTouchPoints > 1);

function toggleFormat(editor: Editor, inputType: string): void {
  const elements = formats[inputType]?.split(', ') || [];
  const { marks } = editor.schema.spec;
  const name = Object.keys(marks).find((key) => elements.includes(marks[key].tag) && marks[key].attr === undefined);
  if (name) {
    toggleMark(editor, name);
  }
}

function targetRange(view: EditorView, event: InputEvent): { from: Point; to: Point } | null {
  const [range] = event.getTargetRanges();
  const from = range && view.renderer.pointAt(range.startContainer, range.startOffset);
  const to = range && view.renderer.pointAt(range.endContainer, range.endOffset);
  return from && to ? { from, to } : null;
}

const textOf = (event: InputEvent) => event.data ?? event.dataTransfer?.getData('text/plain') ?? '';

/** Returns whether the browser may go on. */
function handleDelete(view: EditorView, event: InputEvent): boolean {
  const { editor } = view;
  const { selection, doc } = editor.state;
  const { inputType } = event;
  if (!isCollapsed(selection)) {
    deleteSelection(editor);
    return false;
  }
  const { block, offset } = selection.head;
  const isForward = inputType.endsWith('Forward');
  const isAtEdge = offset === (isForward ? blockLength(doc.blocks[block]) : 0);
  if (isTouchKeyboard && !isAtEdge) {
    return true;
  }
  const range = /^deleteContent/.test(inputType) || isAtEdge ? null : targetRange(view, event);
  if (range && comparePoints(range.from, range.to) !== 0) {
    deleteRange(editor, range.from, range.to);
  } else if (isForward) {
    deleteForward(editor);
  } else {
    deleteBackward(editor);
  }
  return false;
}

/** WebKit sends no `beforeinput` if it finds nothing to delete, but a heading may become a paragraph. */
function handleDeleteAtEdge({ editor }: EditorView, { key, altKey, shiftKey }: KeyboardEvent): boolean {
  const { selection, doc } = editor.state;
  const { block, offset } = selection.head;
  // On Windows, Alt-Backspace is undo and Shift-Delete cuts.
  if (!isCollapsed(selection) || (altKey && !/Mac|iP(?:hone|ad|od)/.test(navigator.platform))) {
    return false;
  }
  if (key === 'Backspace' && offset === 0) {
    deleteBackward(editor);
    return true;
  }
  if (key === 'Delete' && !shiftKey && offset === blockLength(doc.blocks[block])) {
    deleteForward(editor);
    return true;
  }
  return false;
}

/** Typing is left to the browser where it can do no harm. The view reads the text afterwards. */
function handleText(view: EditorView, event: InputEvent): boolean {
  const { editor } = view;
  const { selection, storedMarks } = editor.state;
  const text = textOf(event);
  if (isCollapsed(selection) && !storedMarks) {
    return true;
  }
  if (text) {
    insertText(editor, text);
  }
  return false;
}

function handleReplacement(view: EditorView, event: InputEvent): boolean {
  const range = targetRange(view, event);
  if (!range) {
    return true;
  }
  replaceText(view.editor, range.from, range.to, textOf(event));
  return false;
}

/** Returns whether the browser may go on. */
function handleInput(view: EditorView, event: InputEvent): boolean {
  const { editor } = view;
  const { inputType } = event;
  if (/^history/.test(inputType)) {
    if (inputType === 'historyUndo') {
      editor.undo();
    } else {
      editor.redo();
    }
    return false;
  }
  if (/^format/.test(inputType)) {
    toggleFormat(editor, inputType);
    return false;
  }
  if (/^delete(?!By)/.test(inputType)) {
    return handleDelete(view, event);
  }
  switch (inputType) {
    case 'insertText':
      return handleText(view, event);
    case 'insertReplacementText':
      return handleReplacement(view, event);
    case 'insertParagraph':
      insertParagraph(editor);
      return false;
    case 'insertLineBreak':
      insertLineBreak(editor);
      return false;
    case 'insertFromYank':
      insertText(editor, textOf(event));
      return false;
    // these change nothing but text
    case 'insertTranspose':
    case 'insertDictationResult':
      return true;
    default:
      // paste, cut and drop have events of their own
      return false;
  }
}

export function bindInput(view: EditorView, signal: AbortSignal): void {
  const { element, editor } = view;

  element.addEventListener('beforeinput', (event) => {
    const { inputType } = event;
    if (editor.isReadOnly) {
      event.preventDefault();
      return;
    }
    if (/Composition/.test(inputType)) {
      return;
    }
    if (view.isComposing) {
      if (!/^insert(?:Paragraph|LineBreak)$/.test(inputType)) {
        if (/^(?:history|format|insertFrom)/.test(inputType)) {
          event.preventDefault();
        }
        return;
      }
      view.endComposition();
    }
    view.sync();
    // Without a way to stop the browser, the view reads what it did.
    if (event.cancelable && !handleInput(view, event)) {
      event.preventDefault();
    }
  }, { signal });

  element.addEventListener('input', () => view.readInput(), { signal });

  element.addEventListener('keydown', (event) => {
    // the key belongs to an input method, also when Safari has just ended the composition
    if (editor.isReadOnly || event.isComposing || event.keyCode === 229) {
      return;
    }
    view.endComposition();
    view.sync();
    // not on phones, where Shift is also on to start a sentence with a capital letter
    const isLineBreak = event.key === 'Enter' && event.shiftKey && !event.ctrlKey && !event.metaKey && !event.altKey && !isTouchKeyboard;
    if (isLineBreak ? insertLineBreak(editor) : handleDeleteAtEdge(view, event) || handleKey(editor, event)) {
      event.preventDefault();
    }
  }, { signal });

  element.addEventListener('compositionstart', () => view.startComposition(), { signal });
  element.addEventListener('compositionend', (event) => view.endCompositionSoon(event.data), { signal });
}
