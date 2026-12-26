/**
 * Dropzone.spec.js
 * (c) 2015~ Summernote Team
 * summernote may be freely distributed under the MIT license./
 */

import { describe, it, expect, vi, afterEach } from 'vitest';
import $ from 'jquery';
import Context from '@/js/Context';
import '@/styles/lite/summernote-lite';

describe('Dropzone', () => {
  let context, $editor, $editable, $dropzone;

  function createEditor(options) {
    $('body').empty(); // important !
    const $note = $('<div><p>hello</p></div>').appendTo('body');
    context = new Context($note, $.extend(true, {}, $.summernote.options, options));
    $editor = context.layoutInfo.editor;
    $editable = context.layoutInfo.editable;
    $dropzone = $editor.find('.note-dropzone');
  }

  function drag(type, node, dataTransfer = new DataTransfer()) {
    const event = new DragEvent(type, { dataTransfer, bubbles: true, cancelable: true });
    node.dispatchEvent(event);
    return event;
  }

  afterEach(() => {
    context.destroy(); // detach handlers from the document
  });

  it('should be shown while something is dragged over the document', () => {
    createEditor();
    const lang = $.summernote.lang['en-US'].image;

    drag('dragenter', document.body);
    expect($editor.hasClass('dragover'), 'dropzone is shown').toBe(true);
    expect($dropzone.text()).toBe(lang.dragImageHere);

    drag('dragenter', $dropzone[0]);
    expect($dropzone.text()).toBe(lang.dropImage);

    drag('dragleave', $dropzone[0]);
    expect($editor.hasClass('dragover'), 'dropzone is shown').toBe(true);
    expect($dropzone.text()).toBe(lang.dragImageHere);

    drag('dragleave', document.body);
    expect($editor.hasClass('dragover'), 'dropzone is shown').toBe(false);
  });

  it('should hand dropped files over to onImageUpload', () => {
    const onImageUpload = vi.fn();
    createEditor({ callbacks: { onImageUpload } });
    const dataTransfer = new DataTransfer();
    dataTransfer.items.add(new File(['image'], 'dropped.png', { type: 'image/png' }));

    drag('dragenter', document.body);
    const event = drag('drop', $dropzone[0], dataTransfer);

    expect(onImageUpload).toHaveBeenCalledTimes(1);
    expect(Array.from(onImageUpload.mock.calls[0][0], (file) => file.name)).toEqual(['dropped.png']);
    expect(event.defaultPrevented, 'opening the file is prevented').toBe(true);
    expect($editor.hasClass('dragover'), 'dropzone is shown').toBe(false);
  });

  it('should insert dropped html', () => {
    createEditor();
    const dataTransfer = new DataTransfer();
    dataTransfer.setData('text/html', '<b>dropped</b>');

    drag('drop', $dropzone[0], dataTransfer);
    expect($editable.find('b').text()).toBe('dropped');
  });

  // A selection dragged from a page has both text/plain and text/html.
  it('should insert dropped contents once', () => {
    createEditor();
    const dataTransfer = new DataTransfer();
    dataTransfer.setData('text/plain', 'dropped');
    dataTransfer.setData('text/html', '<b>dropped</b>');

    drag('drop', $dropzone[0], dataTransfer);
    expect($editable.text().match(/dropped/g)).toHaveLength(1);
    expect($editable.find('b').text()).toBe('dropped');
  });

  it('should insert a dropped link once', () => {
    createEditor();
    const dataTransfer = new DataTransfer();
    dataTransfer.setData('text/uri-list', 'https://summernote.org/');
    dataTransfer.setData('text/plain', 'https://summernote.org/');
    dataTransfer.setData('text/html', '<a href="https://summernote.org/">home</a>');

    drag('drop', $dropzone[0], dataTransfer);
    expect($editable.find('a').text()).toBe('home');
    expect($editable.text()).not.toContain('https://');
  });

  it('should insert the plain text if the html is over the limit', () => {
    createEditor({ maxTextLength: 15 });
    const dataTransfer = new DataTransfer();
    dataTransfer.setData('text/plain', 'dropped');
    dataTransfer.setData('text/html', '<b>dropped</b>');

    drag('drop', $dropzone[0], dataTransfer);
    expect($editable.text().match(/dropped/g)).toHaveLength(1);
    expect($editable.find('b')).toHaveLength(0);
  });

  it('should not read other types as html', () => {
    createEditor();
    const before = $editable.html();
    const dataTransfer = new DataTransfer();
    dataTransfer.setData('application/x-custom', '<b>dropped</b>');

    drag('drop', $dropzone[0], dataTransfer);
    expect($editable.html()).toBe(before);
  });

  it('should insert dropped plain text', () => {
    createEditor();
    const dataTransfer = new DataTransfer();
    dataTransfer.setData('text/plain', 'dropped');

    drag('drop', $dropzone[0], dataTransfer);
    expect($editable.text().match(/dropped/g)).toHaveLength(1);
  });

  it('should do nothing if disableDragAndDrop is on', () => {
    const onImageUpload = vi.fn();
    createEditor({ disableDragAndDrop: true, callbacks: { onImageUpload } });
    const dataTransfer = new DataTransfer();
    dataTransfer.items.add(new File(['image'], 'dropped.png', { type: 'image/png' }));

    drag('dragenter', document.body);
    expect($editor.hasClass('dragover'), 'dropzone is shown').toBe(false);
    expect(drag('drop', $dropzone[0], dataTransfer).defaultPrevented, 'opening the file is prevented').toBe(true);
    expect(onImageUpload).not.toHaveBeenCalled();
  });

  it('should not listen to the document after destroy', () => {
    createEditor();
    context.invoke('dropzone.destroy');

    drag('dragenter', document.body);
    expect($editor.hasClass('dragover'), 'dropzone is shown').toBe(false);
  });
});
