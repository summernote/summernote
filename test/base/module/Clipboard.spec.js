/**
 * Clipboard.spec.js
 * (c) 2015~ Summernote Team
 * summernote may be freely distributed under the MIT license./
 */

import { describe, it, expect, vi } from 'vitest';
import $ from 'jquery';
import Context from '@summernote/editor/Context';
import env from '@summernote/core/env';
import '/packages/summernote/src/styles/lite/summernote-lite';
import * as clipboard from '../../support/clipboard';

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

  function paste({ text, html, file }) {
    const clipboardData = new DataTransfer();
    if (text) { clipboardData.setData('text/plain', text); }
    if (html) { clipboardData.setData('text/html', html); }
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

  describe('over selected cells', () => {
    const table = '<p>x</p><table><tbody><tr><td>ab</td><td>cd</td></tr></tbody></table>';
    const office = '<p><o:p></o:p>1234</p>';

    function selectCells(options) {
      createEditor(options);
      $editable.html(table);
      context.invoke('editor.commit');
      const cells = $editable.find('td');
      context.modules.cellSelection.select(cells[0], cells[1]);
      context.modules.cellSelection.moveCaret();
    }

    it.each([['text', { text: '123456' }], ['Word', { html: '<p><o:p></o:p>123456</p>' }]])('should keep them if %s is too long', (_, data) => {
      selectCells({ maxTextLength: 6 });
      expect(paste(data).defaultPrevented).toBe(true);
      expect($editable.html()).toBe(table);
    });

    it('should count what is replaced', () => {
      selectCells({ maxTextLength: 6 });
      expect(paste({ text: '1234' }).defaultPrevented).toBe(false);
      selectCells({ maxTextLength: 6 });
      paste({ html: office });
      expect($editable.find('td').first().text()).toBe('1234');
    });

    it('should insert an image in one step', async() => {
      selectCells();
      paste({ file: createImageFile() });
      await vi.waitFor(() => expect($editable.find('td').first().find('img')).toHaveLength(1));
      expect($editable.find('td').text()).toBe('abcd');
      context.invoke('editor.undo');
      expect($editable.html()).toBe(table);
    });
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

  const word = (body) => `<html xmlns:o="urn:schemas-microsoft-com:office:office"><body>${body}</body></html>`;

  it('should paste the HTML of Word cleaned, as one step to undo', async() => {
    const onChange = vi.fn();
    createEditor({ callbacks: { onChange } });

    const event = paste({ text: 'text', html: clipboard.wordWindows });
    // the timer of a paste by the browser
    await new Promise((resolve) => setTimeout(resolve, 30));

    expect(event.defaultPrevented, 'default paste is prevented').toBe(true);
    expect($editable.html()).toContain(clipboard.wordCleaned);
    expect(onChange).toHaveBeenCalledTimes(1);
    context.invoke('editor.undo');
    expect($editable.html()).toBe('<p>hello</p>');
    context.invoke('editor.redo');
    expect($editable.html()).toContain(clipboard.wordCleaned);
  });

  it('should prefer the HTML of an application to its picture', () => {
    const onImageUpload = vi.fn();
    createEditor({ callbacks: { onImageUpload } });

    paste({ html: clipboard.excel, file: createImageFile() });

    expect(onImageUpload).not.toHaveBeenCalled();
    expect($editable.find('td')).toHaveLength(3);
  });

  it('should paste the image if the HTML of an application is only its name', () => {
    const onImageUpload = vi.fn();
    createEditor({ callbacks: { onImageUpload } });

    paste({ html: word('<p class=MsoNormal><img src="file:///C:/image.png"><o:p></o:p></p>'), file: createImageFile() });

    expect(onImageUpload).toHaveBeenCalledTimes(1);
    expect($editable.html()).toBe('<p>hello</p>');
  });

  it('should paste an image of a page as before', () => {
    const onImageUpload = vi.fn();
    createEditor({ callbacks: { onImageUpload } });

    paste({ html: '<meta charset="utf-8"><img src="https://example.com/a.png">', file: createImageFile() });

    expect(onImageUpload).toHaveBeenCalledTimes(1);
  });

  it('should leave the paste to onPaste if that prevents the default', () => {
    const onPaste = vi.fn((event) => event.preventDefault());
    createEditor({ callbacks: { onPaste } });

    paste({ html: clipboard.wordWindows });

    expect(onPaste).toHaveBeenCalledTimes(1);
    expect($editable.html()).toBe('<p>hello</p>');
  });

  it.each([
    ['onPaste', (prevent) => ({ onPaste: prevent })],
    ['a jQuery handler of summernote.paste', (prevent) => {
      context.$note.on('summernote.paste', (_, event) => prevent(event));
    }],
    ['a native listener of summernote.paste', (prevent) => {
      context.$note[0].addEventListener('summernote.paste', ({ detail }) => prevent(detail[0]));
    }],
  ])('should not take a pasted image if %s prevents the default', (_, listen) => {
    const onImageUpload = vi.fn();
    const onPaste = vi.fn((event) => event.preventDefault());
    createEditor({ callbacks: { onImageUpload } });
    Object.assign(context.options.callbacks, listen(onPaste));

    paste({ text: 'text', file: createImageFile() });

    expect(onPaste).toHaveBeenCalledTimes(1);
    expect(onImageUpload).not.toHaveBeenCalled();
  });

  it('should not insert a pasted image as data URL if onPaste prevents the default', async() => {
    const onChange = vi.fn();
    createEditor({ callbacks: { onChange, onPaste: (event) => event.preventDefault() } });
    const insertImages = vi.spyOn(context.modules.editor, 'insertImagesAsDataURL');

    paste({ file: createImageFile() });
    // what the site pastes in its own way
    $editable.html('<p>mine</p>');

    await vi.waitFor(() => expect(onChange).toHaveBeenCalled());
    expect(insertImages).not.toHaveBeenCalled();
    expect(onChange.mock.lastCall[0]).toBe('<p>mine</p>');
    context.invoke('editor.undo');
    expect($editable.html()).toBe('<p>hello</p>');
  });

  it('should leave all HTML to the browser without cleanPaste', () => {
    createEditor({ cleanPaste: false });

    expect(paste({ html: clipboard.wordWindows }).defaultPrevented).toBe(false);
    expect(paste({ html: '<style>p { color: red }</style><p>a</p>' }).defaultPrevented).toBe(false);
  });

  it('should leave the HTML of pages to the browser, except for style sheets in Firefox', () => {
    createEditor({ codeviewFilter: false });

    expect(paste({ html: clipboard.webPage }).defaultPrevented).toBe(false);
    expect(paste({ html: '<style>p { color: red }</style><p>a</p>' }).defaultPrevented).toBe(env.isFF);
  });

  it('should not paste more than maxTextLength', () => {
    createEditor({ maxTextLength: 20 });

    expect(paste({ html: clipboard.wordWindows }).defaultPrevented).toBe(true);
    expect($editable.html()).toBe('<p>hello</p>');
    paste({ html: word('<p>123456789012345</p>') });
    expect($editable.text()).toHaveLength(20);
  });
});
