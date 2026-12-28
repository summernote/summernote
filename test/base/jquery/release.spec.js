import { afterEach, beforeEach, describe, it, expect } from 'vitest';
import $ from 'jquery';
import Context from '@summernote/editor/Context';
import '/packages/summernote/src/styles/lite/summernote-lite';

describe('data and handlers of the contents', () => {
  const { range } = $.summernote;
  let context, $editable, $td, removed;

  beforeEach(() => {
    removed = 0;
    $.event.special.widgetremoved = { remove: () => { removed++; } };
    const $note = $('<div><table><tbody><tr><td><b>a</b></td></tr></tbody></table></div>').appendTo('body');
    context = new Context($note, $.summernote.options);
    $editable = context.layoutInfo.editable;
    $td = $editable.find('td').data('note', 1);
    $td.find('b').on('widgetremoved', () => {});
    context.invoke('editor.setLastRange', range.create($td.find('b')[0].firstChild, 0).select());
  });

  afterEach(() => {
    delete $.event.special.widgetremoved;
    $('body').empty();
  });

  function expectDropped() {
    expect($td[0].isConnected).toBe(false);
    expect($td.data('note')).toBe(undefined);
    expect(removed).toBe(1);
  }

  it('should go with a table', () => {
    context.invoke('editor.deleteTable');
    expectDropped();
  });

  it('should go with a row', () => {
    context.invoke('editor.deleteRow');
    expectDropped();
  });

  it('should go with a reset', () => {
    context.modules.editor.history.reset();
    expectDropped();
    expect($editable.html()).toBe('');
  });

  it('should go with what undo replaces', () => {
    $td.html('changed').data('note', 1).append($('<b></b>').on('widgetremoved', () => {}));
    removed = 0;
    context.modules.editor.history.recordUndo();
    context.invoke('editor.undo');
    expect($editable.find('td').html()).toBe('<b>a</b>');
    expect(removed).toBe(1);
  });

  it('should stay when nodes only move', () => {
    context.invoke('editor.addRow', 'bottom');
    expect($td.data('note')).toBe(1);
    expect(removed).toBe(0);
  });
});

describe('undo', () => {
  it('should not run scripts in the contents', () => {
    const markup = '<p>a<script>window.runs = (window.runs || 0) + 1</script></p>';
    const context = new Context($('<div></div>').appendTo('body'), $.summernote.options);
    const { history } = context.modules.editor;
    const { editable } = context.layoutInfo;
    editable[0].innerHTML = markup;
    history.recordUndo();
    editable[0].textContent = '';
    history.applySnapshot({ contents: markup, bookmark: null });
    history.applySnapshot({ contents: '', bookmark: null });
    // as a whole, because the parser changes it
    history.applySnapshot({ contents: '<p>b<p>c<script>window.runs = 5</script>', bookmark: null });
    expect(editable.find('script').length).toBe(1);
    expect(window.runs).toBe(undefined);
    $('body').empty();
  });
});
