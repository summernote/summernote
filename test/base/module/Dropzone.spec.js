/**
 * Dropzone.spec.js
 * (c) 2015~ Summernote Team
 * summernote may be freely distributed under the MIT license./
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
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

  function drop(contents, options) {
    createEditor(options);
    const dataTransfer = new DataTransfer();
    Object.keys(contents).forEach((type) => dataTransfer.setData(type, contents[type]));
    return drag('drop', $dropzone[0], dataTransfer);
  }

  describe('with contents that run a script', () => {
    const image = '<img src="data:image/png," onerror="window.executed = true">';

    /** An image fails to load, and so runs its handler, before this one does. */
    async function isExecuted() {
      await new Promise((resolve) => $('<img>').on('error', resolve).attr('src', 'data:image/png,').appendTo('body'));
      return !!window.executed;
    }

    beforeEach(() => {
      delete window.executed;
    });

    it('should run it if it is not sanitized', async() => {
      createEditor();
      $editable.html(image);
      expect(await isExecuted()).toBe(true);
      $editable.empty(); // destroy() copies the contents, which runs it again
    });

    ['text/html', 'text/plain', 'text/uri-list'].forEach((type) => {
      it(`should not run it from ${type}`, async() => {
        expect(drop({ [type]: image + 'dropped' }).defaultPrevented).toBe(true);

        expect(await isExecuted()).toBe(false);
        expect($editable.text()).toContain('dropped');
      });
    });

    it('should not run it if the filter of the code view is off', async() => {
      drop({ 'text/html': image + '<script>window.executed = true</script>' }, { codeviewFilter: false });

      expect(await isExecuted()).toBe(false);
      expect($editable.find('script')).toHaveLength(0);
    });

    // The filter edits a string: without the start of the title, the rest of it
    // is markup.
    it('should not run it if the filter of the code view uncovers it', async() => {
      const markup = '<img src="data:image/png," title=" onerror=window.executed=true//">';
      drop({ 'text/html': markup }, { codeviewFilterRegex: /title="/g });

      expect($editable.find('img')).toHaveLength(1);
      expect(await isExecuted()).toBe(false);
    });
  });

  it('should apply the filter of the code view to dropped html', () => {
    drop({ 'text/html': '<b>dropped</b><i>filtered</i>' }, { codeviewFilterRegex: /<i>.*?<\/i>/g });

    expect($editable.find('b')).toHaveLength(1);
    expect($editable.text()).not.toContain('filtered');
  });

  it('should leave the contents alone if nothing of the dropped html is left', () => {
    drop({ 'text/html': '<script>alert(1)</script>' });
    expect($editable.html()).toBe('<p>hello</p>');
  });

  it('should insert the plain text if nothing of the dropped html is left', () => {
    createEditor();
    const dataTransfer = new DataTransfer();
    dataTransfer.setData('text/html', '<iframe src="https://example.com/"></iframe>');
    dataTransfer.setData('text/plain', 'dropped');

    drag('drop', $dropzone[0], dataTransfer);
    expect($editable.text().match(/dropped/g)).toHaveLength(1);
  });

  ['text/html', 'text/plain'].forEach((type) => {
    it(`should notify the change by ${type} before the drop is over`, () => {
      const onChange = vi.fn();
      createEditor({ callbacks: { onChange } });
      const dataTransfer = new DataTransfer();
      dataTransfer.setData(type, 'dropped');

      drag('drop', $dropzone[0], dataTransfer);
      expect(onChange).toHaveBeenCalledTimes(1);
      expect(onChange.mock.calls[0][0]).toContain('dropped');
    });
  });

  it('should not notify a change if there is nothing to insert', () => {
    const onChange = vi.fn();
    createEditor({ callbacks: { onChange } });
    const dataTransfer = new DataTransfer();
    dataTransfer.setData('text/html', '<svg></svg>');

    drag('drop', $dropzone[0], dataTransfer);
    expect(onChange).not.toHaveBeenCalled();
  });

  it('should not insert anything into a disabled editor', () => {
    const onImageUpload = vi.fn();
    createEditor({ callbacks: { onImageUpload } });
    context.disable();
    const before = $editable.html();

    ['text/html', 'text/plain'].forEach((type) => {
      const dataTransfer = new DataTransfer();
      dataTransfer.setData(type, 'dropped');
      const event = drag('drop', $dropzone[0], dataTransfer);
      expect(event.defaultPrevented, 'the browser does not open it').toBe(true);
    });
    const dataTransfer = new DataTransfer();
    dataTransfer.items.add(new File(['image'], 'dropped.png', { type: 'image/png' }));
    drag('drop', $dropzone[0], dataTransfer);

    expect($editable.html()).toBe(before);
    expect(onImageUpload).not.toHaveBeenCalled();
  });

  it('should insert plain text as text', () => {
    drop({ 'text/plain': '<b>a</b> &lt; b' });

    expect($editable.find('b')).toHaveLength(0);
    expect($editable.text()).toContain('<b>a</b> &lt; b');
  });

  it('should keep the lines of plain text', () => {
    drop({ 'text/plain': 'one\r\ntwo\r\n' });

    const lines = $editable[0].innerText.split('\n').filter((line) => line);
    expect(lines[0]).toContain('one');
    expect(lines[1]).toContain('two');
  });

  ['text/html', 'text/plain'].forEach((type) => {
    it(`should notify the change and undo dropped ${type} in one step`, async() => {
      const onChange = vi.fn();
      drop({ [type]: 'one\ntwo' }, { callbacks: { onChange } });

      await vi.waitFor(() => expect(onChange).toHaveBeenCalled());
      await new Promise((resolve) => setTimeout(resolve, 50));
      expect(onChange).toHaveBeenCalledTimes(1);
      expect(onChange.mock.calls[0][0]).toBe($editable.html());
      expect($editable.text()).toContain('two');

      context.invoke('editor.undo');
      expect($editable.html()).toBe('<p>hello</p>');
    });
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
