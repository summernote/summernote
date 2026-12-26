/**
 * History.spec.js
 * (c) 2015~ Summernote Team
 * summernote may be freely distributed under the MIT license./
 */

import { describe, it, expect } from 'vitest';
import { select } from '/test/util';
import $ from 'jquery';
import Context from '@/js/Context';
import '@/styles/lite/summernote-lite';

describe('History', () => {
  let context, $editable;

  beforeEach(() => {
    $('body').empty(); // important !
    const $note = $('<div><p>hello</p><p>world</p></div>').appendTo('body');
    context = new Context($note, $.summernote.options);
    $editable = context.layoutInfo.editable;
    context.invoke('editor.focus');
  });

  function textNodeOf(idx) {
    return $editable.find('p').eq(idx).contents()[0];
  }

  function moveCaretToStart() {
    select(textNodeOf(0), 0);
  }

  function expectSelection(startNode, startOffset, text) {
    const selection = window.getSelection();
    expect(selection.toString(), 'selected text').toBe(text);

    const nativeRange = selection.getRangeAt(0);
    expect($editable[0].contains(nativeRange.startContainer), 'selection is in the editor').toBe(true);
    expect(nativeRange.startContainer.textContent, 'text of the start container').toBe(startNode.textContent);
    expect(nativeRange.startContainer === startNode, 'selection starts from the expected node').toBe(true);
    expect(nativeRange.startOffset, 'start offset').toBe(startOffset);
  }

  it('should restore a caret in an empty text, which the contents do not have', () => {
    $editable.html('<p><b></b></p>');
    const text = $editable.find('b')[0].appendChild(document.createTextNode(''));
    select(text, 0);
    context.invoke('editor.commit');
    context.invoke('editor.setLastRange');
    context.invoke('editor.insertText', 'x');
    context.invoke('editor.undo');

    expect($editable.html()).toBe('<p><b></b></p>');
    expect(window.getSelection().anchorNode).toBe($editable.find('b')[0]);
  });

  it('should restore the selection as well as the contents by undo and redo', () => {
    select(textNodeOf(1), 1, textNodeOf(1), 4);
    // the selection made by mouse is recorded on mouseup
    $editable[0].dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
    context.invoke('editor.bold');
    expect($editable.html()).toBe('<p>hello</p><p>w<b>orl</b>d</p>');

    moveCaretToStart();
    context.invoke('editor.undo');
    expect($editable.html()).toBe('<p>hello</p><p>world</p>');
    expectSelection(textNodeOf(1), 1, 'orl');

    moveCaretToStart();
    context.invoke('editor.redo');
    expect($editable.html()).toBe('<p>hello</p><p>w<b>orl</b>d</p>');
    expectSelection($editable.find('b')[0].firstChild, 0, 'orl');
  });

  it('should discard undone steps after a new command', () => {
    context.invoke('editor.insertText', 'first ');
    context.invoke('editor.undo');
    context.invoke('editor.insertText', 'second ');
    const contents = $editable.html();
    expect(contents).toContain('second ');

    context.invoke('editor.redo');
    expect($editable.html()).toBe(contents);
    context.invoke('editor.undo');
    expect($editable.html()).toBe('<p>hello</p><p>world</p>');
  });

  it('should keep the contents but forget the steps by commit', () => {
    context.invoke('editor.insertText', 'new ');
    const contents = $editable.html();

    context.invoke('editor.commit');
    context.invoke('editor.undo');
    expect($editable.html()).toBe(contents);
  });
});
