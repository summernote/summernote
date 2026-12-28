/**
 * ImageDialog.spec.js
 * (c) 2015~ Summernote Team
 * summernote may be freely distributed under the MIT license./
 */

import { describe, it, expect, vi } from 'vitest';
import { select } from '/test/util';
import $ from 'jquery';
import key from '@summernote/core/key';
import Context from '@summernote/editor/Context';
import '/packages/summernote/src/styles/lite/summernote-lite';

describe('ImageDialog', () => {
  const imageUrl = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAYAAAAGCAYAAADgzO9IAAAAF0lEQVQYGWP8////fwYsgAmLGFiIHhIAT+oECGHuN2UAAAAASUVORK5CYII=';
  let context, $editable, $dialog;

  function createEditor(options) {
    $('body').empty(); // important !
    const $note = $('<div><p>hello</p></div>').appendTo('body');
    context = new Context($note, $.extend(true, {}, $.summernote.options, options));
    $editable = context.layoutInfo.editable;
    $dialog = context.modules.imageDialog.$dialog;

    context.invoke('editor.focus');
    select($editable.find('p')[0].firstChild, 2);
    context.invoke('editor.setLastRange');
    context.invoke('imageDialog.show');
  }

  // The dialog is a jQuery promise, which calls back asynchronously.
  function waitForClose() {
    return vi.waitFor(() => expect($dialog.is(':visible'), 'dialog is visible').toBe(false));
  }

  function typeUrl(url) {
    $dialog.find('.note-image-url').val(url).trigger('input');
  }

  it('should insert the image of the url at the caret', async() => {
    createEditor();
    const $button = $dialog.find('.note-image-btn');
    expect($dialog.is(':visible'), 'dialog is visible').toBe(true);
    expect($button.prop('disabled'), 'button is disabled').toBe(true);

    typeUrl(imageUrl);
    expect($button.prop('disabled'), 'button is disabled').toBe(false);

    $button.trigger('click');
    await waitForClose();
    await vi.waitFor(() => expect($editable.find('img')).toHaveLength(1));
    expect($editable.find('img').attr('src')).toBe(imageUrl);
    expect($editable.find('img')[0].previousSibling.textContent).toBe('he');
  });

  it('should hand the url over to onImageLinkInsert by ENTER', async() => {
    const onImageLinkInsert = vi.fn();
    createEditor({ callbacks: { onImageLinkInsert } });

    typeUrl(imageUrl);
    $dialog.find('.note-image-url').trigger($.Event('keypress', { keyCode: key.code.ENTER }));

    await vi.waitFor(() => expect(onImageLinkInsert).toHaveBeenCalledWith(imageUrl));
    expect($dialog.is(':visible'), 'dialog is visible').toBe(false);
    expect($editable.find('img')).toHaveLength(0);
  });

  it('should hand selected files over to onImageUpload', async() => {
    const onImageUpload = vi.fn();
    createEditor({ callbacks: { onImageUpload } });
    const dataTransfer = new DataTransfer();
    dataTransfer.items.add(new File(['image'], 'selected.png', { type: 'image/png' }));

    const input = $dialog.find('.note-image-input')[0];
    input.files = dataTransfer.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));

    await vi.waitFor(() => expect(onImageUpload).toHaveBeenCalledTimes(1));
    expect(Array.from(onImageUpload.mock.calls[0][0], (file) => file.name)).toEqual(['selected.png']);
    expect($dialog.is(':visible'), 'dialog is visible').toBe(false);
  });

  it('should show and respect maximumImageFileSize', () => {
    const onImageUploadError = vi.fn();
    createEditor({ maximumImageFileSize: 1536, callbacks: { onImageUploadError } });
    const lang = $.summernote.lang['en-US'].image;
    expect($dialog.find('small').text()).toBe(lang.maximumFileSize + ' : 1.5 KB');

    context.invoke('editor.insertImagesOrCallback', [new File(['a'.repeat(1537)], 'big.png')]);
    expect(onImageUploadError).toHaveBeenCalledWith(lang.maximumFileSizeError);
  });

  it('should restore the caret when it is dismissed', async() => {
    createEditor();
    $dialog.find('.close').trigger('click');

    expect($dialog.is(':visible'), 'dialog is visible').toBe(false);
    await vi.waitFor(() => {
      const selection = window.getSelection();
      expect(selection.anchorNode).toBe($editable.find('p')[0].firstChild);
      expect(selection.anchorOffset).toBe(2);
    });
    expect($editable.html()).toBe('<p>hello</p>');
  });
});
