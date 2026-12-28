/**
 * bs5-alone.spec.js
 * (c) 2015~ Summernote Team
 * summernote may be freely distributed under the MIT license./
 */

import { describe, it, expect, vi } from 'vitest';
import $ from 'jquery';
import '/packages/summernote/src/styles/bs5/summernote-bs5';

describe('Style bs5 without the scripts of Bootstrap', () => {
  it('should edit, and warn that a dialog can not open', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const $note = $('<div><p>hello</p></div>').appendTo('body').summernote();
    $note.next().find('.note-btn-bold').trigger('click');
    expect(warn).not.toHaveBeenCalled();

    $note.summernote('linkDialog.show');
    expect(warn).toHaveBeenCalledTimes(1);
    $note.summernote('destroy');
    expect($('.note-editor')).toHaveLength(0);
    warn.mockRestore();
  });
});
