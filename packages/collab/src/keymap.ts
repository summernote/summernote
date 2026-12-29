import { activeBlock, indent, outdent, setBlock, toggleMark } from './commands';
import type { Editor } from './Editor';

const markKeys: Record<string, string> = { b: 'bold', i: 'italic', u: 'underline' };

/** The letter on a Latin keyboard, also when another layout such as Korean is active. */
function letterOf({ key, code }: KeyboardEvent): string {
  if (/^[a-z]$/i.test(key)) {
    return key.toLowerCase();
  }
  // punctuation of a Latin layout, as on Dvorak, is not a letter
  return /^[\x20-\x7e]$/.test(key) ? '' : (/^Key([A-Z])$/.exec(code)?.[1] || '').toLowerCase();
}

function handleTab(editor: Editor, isShift: boolean): boolean {
  if (!editor.schema.block(activeBlock(editor).type)?.isListItem) {
    return false;
  }
  // Shift-Tab leaves the editor once there is no level left
  return isShift ? outdent(editor) : indent(editor) || true;
}

function handleBlockKey(editor: Editor, digit: string): boolean {
  const { schema } = editor;
  const [type, attrs] = digit === '0' ? ['paragraph', {}] as const : ['heading', { level: digit }] as const;
  if (!schema.block(type) || (digit !== '0' && schema.cleanAttrs(type, attrs).level !== digit)) {
    return false;
  }
  setBlock(editor, type, attrs);
  return true;
}

/**
 * Runs the command of a shortcut. Returns whether there is one, and then the
 * browser does nothing of its own.
 */
export function handleKey(editor: Editor, event: KeyboardEvent): boolean {
  const isHandled = runKey(editor, event);
  if (isHandled) {
    event.preventDefault();
  }
  return isHandled;
}

function runKey(editor: Editor, event: KeyboardEvent): boolean {
  // Safari ends a composition before the keydown, which has the code 229 then.
  // AltGraph types characters, but looks like Ctrl-Alt on Windows.
  if (event.isComposing || event.keyCode === 229 || event.getModifierState('AltGraph')) {
    return false;
  }
  const { ctrlKey, metaKey, altKey, shiftKey } = event;
  if (event.key === 'Tab') {
    return !ctrlKey && !metaKey && !altKey && handleTab(editor, shiftKey);
  }

  const isApple = /Mac|iP(?:hone|ad|od)/.test(navigator.platform);
  if (isApple ? !metaKey || ctrlKey : !ctrlKey || metaKey) {
    return false;
  }
  if (altKey) {
    const digit = /^Digit([0-3])$/.exec(event.code)?.[1];
    return !shiftKey && digit !== undefined && handleBlockKey(editor, digit);
  }
  const letter = letterOf(event);
  if (letter === 'z' || (letter === 'y' && !shiftKey)) {
    // also if there is nothing left, or the browser would undo something
    if (letter === 'z' && !shiftKey) {
      editor.undo();
    } else {
      editor.redo();
    }
    return true;
  }
  const mark = shiftKey ? undefined : markKeys[letter];
  if (!mark || !editor.schema.mark(mark)) {
    return false;
  }
  toggleMark(editor, mark);
  return true;
}
