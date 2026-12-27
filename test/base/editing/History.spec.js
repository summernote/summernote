/**
 * History.spec.js
 * (c) 2015~ Summernote Team
 * summernote may be freely distributed under the MIT license./
 */

import { describe, it, expect, vi } from 'vitest';
import { dispatchKey, select } from '/test/util';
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

  function type(node, text) {
    $editable[0].dispatchEvent(new InputEvent('beforeinput', { bubbles: true, data: text }));
    node.data += text;
    select(node, node.data.length);
  }

  function mouseup() {
    $editable[0].dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
  }

  it('should replace only the nodes that changed', () => {
    $editable.html('<p>a &amp; b</p><div>one<br><img alt="&lt;p>"><b>two</b> &nbsp;three</div><!-- c --><p>world</p>');
    const html = $editable.html();
    context.invoke('editor.commit');
    const [first, , , last] = $editable[0].childNodes;
    const image = $editable.find('img')[0];
    const text = $editable.find('b')[0].firstChild;
    select(text, 0, text, 3);
    context.invoke('editor.setLastRange');
    context.invoke('editor.insertText', 'x < y');
    const changed = $editable.html();
    expect(changed).toContain('x &lt; y');

    context.invoke('editor.undo');
    expect($editable.html()).toBe(html);
    context.invoke('editor.redo');
    expect($editable.html()).toBe(changed);
    expect($editable[0].firstChild).toBe(first);
    expect($editable[0].lastChild).toBe(last);
    expect($editable.find('img')[0]).toBe(image);
  });

  it('should walk back and forth through any changes', () => {
    const contents = [
      '<p>a</p><p>b</p>', '<p>b</p>', '', 'text', 'text<p>a</p>text', '<ul><li>a</li><li>b</li></ul>',
      '<ul><li>a<ul><li>b</li></ul></li></ul>', '<table><tbody><tr><td>1</td></tr></tbody></table>',
      '<table><tbody><tr><td>1</td><td>2</td></tr></tbody></table>', '<p>aaaa</p><p>aaaa</p>', '<p>aaaa</p>',
      '<p>aaaa</p><p>aaaa</p><p>aaaa</p>', '<style>a > b {}</style><p>&amp;</p>', '<style>a > c {}</style><p>&amp;amp;</p>',
      '<!-- a --><p>a</p>', '<svg viewBox="0 0 1 1"><g><path d="M0 0"></path></g></svg>',
      '<svg viewBox="0 0 1 1"><g><path d="M0 1"></path></g></svg>', '<template><p>a</p></template>', '<template><p>b</p></template>',
    ];
    const { history } = context.modules.editor;
    contents.forEach((html) => {
      $editable.html(html);
      history.recordUndo();
    });

    contents.slice(0, -1).reverse().forEach((html) => {
      history.undo();
      expect($editable.html()).toBe(html);
    });
    contents.slice(1).forEach((html) => {
      history.redo();
      expect($editable.html()).toBe(html);
    });
    history.rewind();
    expect($editable.html()).toBe('<p>hello</p><p>world</p>');
    history.redo();
    expect($editable.html()).toBe(contents[0]);
  });

  it('should not keep a copy of the contents for every step', () => {
    $editable.html('<p>paragraph</p>'.repeat(1000));
    context.invoke('editor.commit');
    for (let i = 0; i < 5; i++) {
      context.invoke('editor.insertText', 'text');
    }
    expect(JSON.stringify(context.modules.editor.history.stack).length).toBeLessThan(2000);
  });

  it('should not serialize the contents for a key that is only typed', () => {
    const { get } = Object.getOwnPropertyDescriptor(Element.prototype, 'innerHTML');
    const spy = vi.fn(get);
    Object.defineProperty($editable[0], 'innerHTML', { configurable: true, get: spy });
    context.invoke('editor.commit');
    spy.mockClear();

    dispatchKey($editable[0], 'keydown', 65);
    type(textNodeOf(0), 'a');
    dispatchKey($editable[0], 'keyup', 65);
    expect(spy).not.toHaveBeenCalled();

    context.invoke('editor.insertText', 'b');
    expect(spy).toHaveBeenCalledTimes(2); // before and after
  });

  it('should not add a step or drop the undone ones by a click', () => {
    context.invoke('editor.insertText', 'new ');
    const contents = $editable.html();
    mouseup();
    mouseup();
    context.invoke('editor.undo');
    expect($editable.html()).toBe('<p>hello</p><p>world</p>');
    mouseup();
    context.invoke('editor.redo');
    expect($editable.html()).toBe(contents);
  });
});
