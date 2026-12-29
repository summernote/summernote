import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { basicSchema, Schema } from '@summernote/collab/schema';
import { MemoryStore } from '@summernote/collab/MemoryStore';
import { Editor } from '@summernote/collab/Editor';
import { Toolbar } from '@summernote/collab/Toolbar';

describe('collab toolbar', () => {
  let element;
  let editor;
  let toolbar;

  const button = (label) => element.querySelector(`[aria-label="${label}"]`);
  const select = (from, to) => editor.dispatch({ selection: { anchor: { block: 0, offset: from }, head: { block: 0, offset: to } } });
  const inlines = () => editor.state.doc.blocks[0].inlines;

  function create(schema = basicSchema) {
    editor = new Editor(schema, new MemoryStore(schema));
    editor.dispatch({ ops: [{ type: 'insertText', at: { block: 0, offset: 0 }, text: 'abc', marks: {} }] });
    toolbar = new Toolbar(editor, element);
  }

  beforeEach(() => {
    element = document.body.appendChild(document.createElement('div'));
  });

  afterEach(() => {
    vi.restoreAllMocks();
    element.remove();
  });

  it('should toggle marks and lists, and show them', () => {
    create();
    select(0, 3);
    expect(button('Bold').getAttribute('aria-pressed')).toBe('false');
    button('Bold').click();
    expect(button('Bold').getAttribute('aria-pressed')).toBe('true');
    expect(inlines()).toEqual([{ text: 'abc', marks: { bold: 'true' } }]);
    button('Numbered list').click();
    expect(button('Numbered list').getAttribute('aria-pressed')).toBe('true');
    expect(button('Bulleted list').getAttribute('aria-pressed')).toBe('false');
    expect(button('Kind of block').selectedIndex).toBe(-1);
    button('Undo').click();
    expect(button('Redo').getAttribute('aria-disabled')).toBe('false');
    expect(button('Kind of block').value).toBe('Paragraph');
  });

  it('should set the kind of block', () => {
    create();
    button('Kind of block').value = 'Heading 2';
    button('Kind of block').dispatchEvent(new Event('change'));
    expect(editor.state.doc.blocks[0]).toMatchObject({ type: 'heading', attrs: { level: '2' } });
    expect(button('Kind of block').value).toBe('Heading 2');
  });

  it('should add, change and remove a link', () => {
    create();
    const prompt = vi.spyOn(window, 'prompt').mockReturnValue('www.example.com');
    const alert = vi.spyOn(window, 'alert').mockReturnValue(undefined);
    select(0, 3);
    button('Link').click();
    expect(inlines()[0].marks).toEqual({ link: 'https://www.example.com' });

    select(1, 1);
    prompt.mockReturnValue('javascript:alert(1)');
    button('Link').click();
    expect(prompt.mock.lastCall[1]).toBe('https://www.example.com');
    expect(alert).toHaveBeenCalledTimes(1);
    prompt.mockReturnValue('');
    button('Link').click();
    expect(inlines()).toEqual([{ text: 'abc', marks: {} }]);

    select(3, 3);
    prompt.mockReturnValue('https://a.b/');
    button('Link').click();
    expect(inlines()[1]).toEqual({ text: 'https://a.b/', marks: { link: 'https://a.b/' } });
    prompt.mockReturnValue(null);
    button('Link').click();
    expect(inlines()).toHaveLength(2);
  });

  it('should add a link where one of the selected blocks allows it', () => {
    const titled = new Schema({
      ...basicSchema.spec,
      firstBlock: 'title',
      blocks: { title: { tag: 'h1', marks: [] }, ...basicSchema.spec.blocks },
    });
    create(titled);
    editor.dispatch({ ops: [{ type: 'insertBlocks', index: 1, blocks: [{ type: 'paragraph', attrs: {}, inlines: [{ text: 'de', marks: {} }] }] }] });
    vi.spyOn(window, 'prompt').mockReturnValue('https://a.b/');
    const alert = vi.spyOn(window, 'alert').mockReturnValue(undefined);
    editor.dispatch({ selection: { anchor: { block: 1, offset: 2 }, head: { block: 0, offset: 0 } } });
    button('Link').click();
    expect(alert).not.toHaveBeenCalled();
    expect(editor.state.doc.blocks.map((block) => block.inlines[0].marks)).toEqual([{}, { link: 'https://a.b/' }]);
    select(0, 3);
    button('Link').click();
    expect(alert).toHaveBeenCalledTimes(1);
  });

  it('should be disabled if the editor is read-only', () => {
    editor = new Editor(basicSchema, new MemoryStore(basicSchema), { isReadOnly: true });
    toolbar = new Toolbar(editor, element);
    expect(Array.from(element.children).every((item) => item.disabled)).toBe(true);
  });

  it('should be one stop for Tab, and leave the focus in the editor on a click', () => {
    create();
    const stops = () => Array.from(element.children).filter((item) => item.tabIndex === 0);
    expect(stops()).toEqual([button('Kind of block')]);
    button('Kind of block').focus();
    const press = (key) => document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
    press('ArrowRight');
    expect(document.activeElement).toBe(button('Bold'));
    expect(stops()).toEqual([button('Bold')]);
    press('End');
    expect(document.activeElement).toBe(button('Redo'));
    press('ArrowRight');
    expect(document.activeElement).toBe(button('Kind of block'));
    expect(button('Bold').dispatchEvent(new MouseEvent('mousedown', { cancelable: true }))).toBe(false);
  });

  it('should have only what the schema has, and leave nothing behind', () => {
    create(new Schema({ name: 'plain', version: 1, defaultBlock: 'line', blocks: { line: { tag: 'p' } }, marks: {} }));
    expect(Array.from(element.children, (item) => item.title)).toEqual(['Undo', 'Redo']);
    toolbar.destroy();
    expect(element.childNodes).toHaveLength(0);
    expect(element.hasAttribute('role')).toBe(false);
    expect(element.hasAttribute('aria-label')).toBe(false);
    element.setAttribute('aria-label', 'Mine');
    new Toolbar(editor, element).destroy();
    expect(element.getAttribute('aria-label')).toBe('Mine');
    select(0, 1);
  });
});
