import { afterEach, describe, expect, it, vi } from 'vitest';
import { handleKey } from '@summernote/collab/keymap';
import { caret } from '@summernote/collab/doc';
import { basicSchema, Schema } from '@summernote/collab/schema';
import { MemoryStore } from '@summernote/collab/MemoryStore';
import { Editor } from '@summernote/collab/Editor';

const text = (type, attrs = {}) => ({ type, attrs, inlines: [{ text: 'abc', marks: {} }] });
const plainSchema = new Schema({ name: 'plain', version: 1, defaultBlock: 'line', blocks: { line: { tag: 'p' } }, marks: {} });

function edit(block = text('paragraph'), schema = basicSchema) {
  const editor = new Editor(schema, new MemoryStore(schema, { blocks: [block] }));
  editor.dispatch({ selection: { anchor: { block: 0, offset: 0 }, head: { block: 0, offset: 3 } } });
  return editor;
}

function press(editor, key, options = {}) {
  const event = new KeyboardEvent('keydown', { key, cancelable: true, ...options });
  const isHandled = handleKey(editor, event);
  expect(event.defaultPrevented).toBe(isHandled);
  return isHandled;
}

const marks = (editor) => Object.keys(editor.state.doc.blocks[0].inlines[0].marks);

describe('collab keymap', () => {
  afterEach(() => vi.restoreAllMocks());

  describe.each([['MacIntel', 'metaKey', 'ctrlKey'], ['Win32', 'ctrlKey', 'metaKey']])('on %s', (platform, mod, other) => {
    const usePlatform = () => vi.spyOn(navigator, 'platform', 'get').mockReturnValue(platform);

    it('should toggle marks', () => {
      usePlatform();
      [['b', 'bold'], ['i', 'italic'], ['u', 'underline']].forEach(([key, name]) => {
        const editor = edit();
        expect(press(editor, key)).toBe(false);
        expect(press(editor, key, { [other]: true })).toBe(false);
        expect(press(editor, key, { [mod]: true, [other]: true })).toBe(false);
        expect(press(editor, key, { [mod]: true, shiftKey: true })).toBe(false);
        expect(marks(editor)).toEqual([]);
        expect(press(editor, key, { [mod]: true })).toBe(true);
        expect(marks(editor)).toEqual([name]);
      });
    });

    it('should undo and redo', () => {
      usePlatform();
      const editor = edit();
      press(editor, 'b', { [mod]: true });
      expect(press(editor, 'z', { [mod]: true })).toBe(true);
      expect(marks(editor)).toEqual([]);
      expect(press(editor, 'z', { [mod]: true })).toBe(true);
      expect(press(editor, 'Z', { [mod]: true, shiftKey: true })).toBe(true);
      expect(marks(editor)).toEqual(['bold']);
      press(editor, 'z', { [mod]: true });
      expect(press(editor, 'y', { [mod]: true })).toBe(true);
      expect(marks(editor)).toEqual(['bold']);
    });

    it('should set the type of a block', () => {
      usePlatform();
      const editor = edit();
      const type = (digit) => press(editor, '\u00ba', { code: `Digit${digit}`, [mod]: true, altKey: true });
      [1, 2, 3].forEach((level) => {
        expect(type(level)).toBe(true);
        expect(editor.state.doc.blocks[0]).toMatchObject({ type: 'heading', attrs: { level: String(level) } });
      });
      expect(type(4)).toBe(false);
      expect(type(0)).toBe(true);
      expect(editor.state.doc.blocks[0].type).toBe('paragraph');
    });

    it('should use the place of a key that is not Latin', () => {
      usePlatform();
      const editor = edit();
      expect(press(editor, '\u3160', { code: 'KeyB', [mod]: true })).toBe(true);
      expect(marks(editor)).toEqual(['bold']);
      // Dvorak
      expect(press(editor, 'x', { code: 'KeyB', [mod]: true })).toBe(false);
      expect(press(editor, ';', { code: 'KeyZ', [mod]: true })).toBe(false);
    });

    it('should do nothing while composing, or with AltGraph', () => {
      usePlatform();
      const editor = edit();
      expect(press(editor, 'b', { [mod]: true, isComposing: true })).toBe(false);
      expect(press(editor, 'b', { [mod]: true, keyCode: 229 })).toBe(false);
      expect(press(editor, '@', { code: 'Digit0', [mod]: true, altKey: true, modifierAltGraph: true })).toBe(false);
      expect(marks(editor)).toEqual([]);
    });

    it('should leave out what the schema does not have', () => {
      usePlatform();
      const editor = edit(text('line'), plainSchema);
      expect(press(editor, 'b', { [mod]: true })).toBe(false);
      expect(press(editor, '1', { code: 'Digit1', [mod]: true, altKey: true })).toBe(false);
      expect(press(editor, '0', { code: 'Digit0', [mod]: true, altKey: true })).toBe(false);
      expect(press(editor, 'z', { [mod]: true })).toBe(true);
    });
  });

  it('should indent items with Tab, and leave the editor elsewhere', () => {
    const editor = edit(text('listItem', { kind: 'bullet', level: '6' }));
    const level = () => editor.state.doc.blocks[0].attrs.level;
    expect(press(editor, 'Tab', { ctrlKey: true })).toBe(false);
    expect(press(editor, 'Tab')).toBe(true);
    expect(press(editor, 'Tab')).toBe(true);
    expect(level()).toBe('7');
    expect(press(editor, 'Tab', { shiftKey: true })).toBe(true);
    expect(level()).toBe('6');

    const top = edit(text('listItem', { kind: 'bullet', level: '0' }));
    expect(press(top, 'Tab', { shiftKey: true })).toBe(false);
    const paragraph = edit();
    paragraph.dispatch({ selection: caret({ block: 0, offset: 1 }) });
    expect(press(paragraph, 'Tab')).toBe(false);
    expect(press(paragraph, 'Tab', { shiftKey: true })).toBe(false);
  });
});
