import '../styles/global-jquery';
import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import { dispatchKey, select } from '/test/util';
import $ from 'jquery';
import '/packages/summernote/src/styles/lite/summernote-lite';

describe('plugin:specialchars', () => {
  let $note, $editable, $dialog;

  beforeAll(() => $.getScript('/plugin/specialchars/summernote-ext-specialchars.js'));

  beforeEach(() => {
    $note = $('<div><p>hello</p></div>').appendTo('body');
    $note.summernote();
    $editable = $note.next('.note-editor').find('.note-editable');
    $editable.trigger('focus');
    select($editable.find('p')[0].firstChild, 5);
    $note.summernote('editor.setLastRange');
    $note.summernote('specialchars.show');
    $dialog = $('.note-specialchar-node').closest('.note-modal');
  });

  afterEach(() => {
    $note.summernote('destroy');
    $note.remove();
  });

  it('should insert the clicked character', async() => {
    expect($dialog.is(':visible')).toBe(true);
    $dialog.find('.note-specialchar-node').eq(5).trigger('click');
    await vi.waitFor(() => expect($editable.text()).toBe('hello\u00a2'));
    expect($dialog.is(':visible')).toBe(false);
  });

  it('should insert the character chosen with the keyboard', async() => {
    dispatchKey(document.body, 'keydown', 39);
    dispatchKey(document.body, 'keydown', 13);
    await vi.waitFor(() => expect($editable.text()).toBe('hello"'));
    expect($dialog.is(':visible')).toBe(false);
  });
});
