import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import $ from 'jquery';
import { select } from '/test/util';
import range from '@summernote/core/range';
import Context from '@summernote/editor/Context';
import '/packages/summernote/src/styles/lite/summernote-lite';

/** Wait for the selectionchange event, which comes later. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 30));

describe('The last range', () => {
  let contexts;

  function create(options) {
    const $note = $('<div><p>hello world</p></div>').appendTo('body');
    const context = new Context($note, $.extend({}, $.summernote.options, options));
    contexts.push(context);
    return context;
  }

  const textOf = (context) => context.layoutInfo.editable.find('p')[0].firstChild;
  const lastText = (context) => context.invoke('getLastRange').toString();

  async function focusAt(context, start, end) {
    context.invoke('focus');
    select(textOf(context), start, textOf(context), end);
    await settle();
  }

  beforeEach(() => {
    $('body').empty();
    contexts = [];
  });

  afterEach(() => {
    contexts.forEach((context) => context.destroy());
  });

  it('should follow the selection without a key or mouse event', async() => {
    const context = create();
    await focusAt(context, 0, 5);
    expect(lastText(context)).toBe('hello');
    await focusAt(context, 6, 11);
    expect(lastText(context)).toBe('world');
  });

  it('should be the same for bold and the font size right after the selection moved', () => {
    ['bold', 'fontSize'].forEach((command) => {
      const context = create();
      context.invoke('focus');
      select(textOf(context), 0, textOf(context), 5);
      context.invoke(command, '20');
      expect(context.layoutInfo.editable.find('b, span').text(), command).toBe('hello');
    });
  });

  it('should keep what a plugin has set until the selection moves', async() => {
    const context = create();
    const text = textOf(context);
    context.invoke('focus');
    select(text, 0, text, 5);
    context.invoke('setLastRange', range.create(text, 6, text, 11)); // the event is still to come
    await settle();
    expect(lastText(context)).toBe('world');
    context.invoke('fontSize', '20');
    expect(context.layoutInfo.editable.find('span').text()).toBe('world');

    await focusAt(context, 0, 2);
    expect(lastText(context)).toBe('he');
  });

  it('should not follow the selection of another editor', async() => {
    const context = create();
    const other = create();
    await focusAt(context, 0, 5);
    await focusAt(other, 6, 11);
    expect(lastText(context)).toBe('hello');
    expect(lastText(other)).toBe('world');
    context.invoke('fontSize', '20');
    expect(context.layoutInfo.editable.find('span').text()).toBe('hello');
    expect(other.layoutInfo.editable.find('span').length).toBe(0);
  });

  it('should not follow a selection that leaves the editor', async() => {
    const context = create();
    const after = $('<p>after</p>').appendTo('body')[0];
    await focusAt(context, 0, 5);
    select(textOf(context), 6, after, 1);
    await settle();
    expect(lastText(context)).toBe('hello');
  });

  // as on iOS, once a dropdown is opened
  it('should be used by a command if the selection is gone', async() => {
    const context = create();
    await focusAt(context, 6, 11);
    context.layoutInfo.editable[0].blur();
    document.getSelection().removeAllRanges();
    await settle();
    expect(lastText(context)).toBe('world');
    context.invoke('bold');
    expect(context.layoutInfo.editable.find('b').text()).toBe('world');
  });

  it('should not take the selection of the page for a disabled editor', async() => {
    const context = create();
    const $input = $('<input value="text">').appendTo('body');
    await focusAt(context, 0, 5);
    context.disable();
    $input.trigger('focus');
    await settle();
    context.invoke('bold');
    expect(document.activeElement).toBe($input[0]);
    expect(context.code()).toBe('<p>hello world</p>');
  });

  it('should stay as it is while the code view is open', async() => {
    const context = create();
    await focusAt(context, 0, 5);
    context.invoke('codeview.activate');
    context.layoutInfo.codable[0].setSelectionRange(2, 4);
    await settle();
    expect(lastText(context)).toBe('hello');
    context.invoke('bold');
    expect(context.layoutInfo.editable.html()).toBe('<p>hello world</p>');
    context.invoke('codeview.deactivate');
    await focusAt(context, 6, 11);
    expect(lastText(context)).toBe('world');
  });
});

describe('A selection of the document itself', () => {
  // WebKit on Linux leaves it there after some pastes
  it('should give the style of the editable', () => {
    const $note = $('<div><p>hello</p></div>').appendTo('body');
    const context = new Context($note, $.extend({}, $.summernote.options));
    const { editor } = context.modules;
    editor.focus();
    window.getSelection().collapse(document, 0);

    expect(window.getSelection().getRangeAt(0).startContainer).to.equal(document);
    expect(editor.currentStyle()['font-family']).to.equal(editor.style.fromNode(editor.editable)['font-family']);
    context.destroy();
    $note.remove();
  });
});
