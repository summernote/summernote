/**
 * Clipboard.spec.js
 * (c) 2015~ Summernote Team
 * summernote may be freely distributed under the MIT license./
 */

import { describe, it, expect, vi } from 'vitest';
import $ from 'jquery';
import Context from '@/js/Context';
import '@/styles/lite/summernote-lite';

describe('Clipboard', () => {
  const pixel = 'iVBORw0KGgoAAAANSUhEUgAAAAYAAAAGCAYAAADgzO9IAAAAF0lEQVQYGWP8////fwYsgAmLGFiIHhIAT+oECGHuN2UAAAAASUVORK5CYII=';
  let context, $editable;

  function createEditor(options) {
    $('body').empty(); // important !
    const $note = $('<div><p>hello</p></div>').appendTo('body');
    context = new Context($note, $.extend(true, {}, $.summernote.options, options));
    $editable = context.layoutInfo.editable;
    context.invoke('editor.focus');
  }

  function createImageFile() {
    const bytes = Uint8Array.from(atob(pixel), (char) => char.charCodeAt(0));
    return new File([bytes], 'pixel.png', { type: 'image/png' });
  }

  function paste({ text, file }) {
    const clipboardData = new DataTransfer();
    if (text) { clipboardData.setData('text/plain', text); }
    if (file) { clipboardData.items.add(file); }

    const event = new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true });
    $editable.find('p')[0].dispatchEvent(event);
    return event;
  }

  it('should hand a pasted image over to onImageUpload', () => {
    const onImageUpload = vi.fn();
    createEditor({ callbacks: { onImageUpload } });

    const event = paste({ file: createImageFile() });

    expect(onImageUpload).toHaveBeenCalledTimes(1);
    expect(Array.from(onImageUpload.mock.calls[0][0], (file) => file.name)).toEqual(['pixel.png']);
    expect(event.defaultPrevented, 'default paste is prevented').toBe(true);
  });

  it('should insert a pasted image as data URL without onImageUpload', async() => {
    createEditor();
    paste({ file: createImageFile() });

    await vi.waitFor(() => expect($editable.find('img')).toHaveLength(1));
    expect($editable.find('img').attr('src')).toBe('data:image/png;base64,' + pixel);
    expect($editable.find('img').attr('data-filename')).toBe('pixel.png');
  });

  it('should leave a pasted image alone if allowClipboardImagePasting is off', () => {
    const onImageUpload = vi.fn();
    createEditor({ allowClipboardImagePasting: false, callbacks: { onImageUpload } });

    const event = paste({ file: createImageFile() });

    expect(onImageUpload).not.toHaveBeenCalled();
    expect(event.defaultPrevented, 'default paste is prevented').toBe(false);
  });

  it('should block text which exceeds maxTextLength', () => {
    createEditor({ maxTextLength: 10 });

    expect(paste({ text: '12345' }).defaultPrevented, 'paste up to the limit is prevented').toBe(false);
    expect(paste({ text: '123456' }).defaultPrevented, 'paste over the limit is prevented').toBe(true);
  });

  it('should record the pasted contents to undo and notify the change', async() => {
    const onChange = vi.fn();
    createEditor({ callbacks: { onChange } });

    paste({ text: ' world' });
    // Synthetic events do not have default actions, so do what the browser does.
    $editable.html('<p>hello world</p>');

    await vi.waitFor(() => expect(onChange).toHaveBeenCalled());
    expect(onChange.mock.calls[0][0]).toBe('<p>hello world</p>');
    context.invoke('editor.undo');
    expect($editable.html()).toBe('<p>hello</p>');
    context.invoke('editor.redo');
    expect($editable.html()).toBe('<p>hello world</p>');
  });

  it('should ignore paste when the editor is disabled', () => {
    const onImageUpload = vi.fn();
    createEditor({ maxTextLength: 1, callbacks: { onImageUpload } });
    context.disable();

    const event = paste({ text: 'long text', file: createImageFile() });

    expect(onImageUpload).not.toHaveBeenCalled();
    expect(event.defaultPrevented, 'default paste is prevented').toBe(false);
  });
});
