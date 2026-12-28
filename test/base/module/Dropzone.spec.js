/**
 * Dropzone.spec.js
 * (c) 2015~ Summernote Team
 * summernote may be freely distributed under the MIT license./
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import $ from 'jquery';
import Context from '@summernote/editor/Context';
import '/packages/summernote/src/styles/lite/summernote-lite';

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

  describe('with disableDragAndDrop', () => {
    const outside = () => {
      const dataTransfer = new DataTransfer();
      dataTransfer.setData('text/html', '<b id="dropped">dropped</b>');
      return dataTransfer;
    };

    /** Whether the browser is kept from inserting or opening what is dropped. */
    function isRefused(node, dataTransfer = outside()) {
      const over = drag('dragover', node, dataTransfer).defaultPrevented;
      const drop = drag('drop', node, dataTransfer).defaultPrevented;
      expect(over, 'dragover and drop go together').toBe(drop);
      return drop;
    }

    it('should not show the dropzone or upload files', () => {
      const onImageUpload = vi.fn();
      createEditor({ disableDragAndDrop: true, callbacks: { onImageUpload } });
      const dataTransfer = new DataTransfer();
      dataTransfer.items.add(new File(['image'], 'dropped.png', { type: 'image/png' }));

      drag('dragenter', document.body);
      expect($editor.hasClass('dragover'), 'dropzone is shown').toBe(false);
      expect(isRefused($editable.find('p')[0], dataTransfer)).toBe(true);
      expect(onImageUpload).not.toHaveBeenCalled();
    });

    [false, true].forEach((airMode) => {
      it(`should refuse contents from outside of the editor, airMode: ${airMode}`, () => {
        createEditor({ disableDragAndDrop: true, airMode });

        expect(isRefused($editable[0])).toBe(true);
        expect(isRefused($editable.find('p')[0])).toBe(true);
        expect($editable.html()).toBe('<p>hello</p>');
      });
    });

    it('should refuse them over the placeholder and in a disabled editor', () => {
      createEditor({ disableDragAndDrop: true, placeholder: 'write here' });
      expect(isRefused($editor.find('.note-placeholder')[0])).toBe(true);

      context.disable();
      expect(isRefused($editable[0])).toBe(true);
    });

    it('should leave the rest of the page and the code view alone', () => {
      createEditor({ disableDragAndDrop: true });
      expect(isRefused(document.body)).toBe(false);
      expect(isRefused($('<textarea>').appendTo('body')[0])).toBe(false);

      context.invoke('codeview.activate');
      expect(isRefused($editor.find('.note-codable')[0])).toBe(false);
    });

    it('should let the browser move a selection of the editor until the drag is over', () => {
      createEditor({ disableDragAndDrop: true });
      const text = $editable.find('p')[0].firstChild;

      drag('dragstart', text);
      expect(isRefused($editable[0])).toBe(false);

      drag('dragend', text);
      expect(isRefused($editable[0])).toBe(true);
    });

    // Its dragend, if there is one, does not reach the editor.
    it('should refuse contents after a selection was moved out of the editor', () => {
      createEditor({ disableDragAndDrop: true });
      const text = $editable.find('p')[0].firstChild;

      drag('dragstart', text);
      text.remove();
      expect(isRefused($editable[0])).toBe(true);
    });

    it('should refuse contents after a drag that a page script stopped', () => {
      createEditor({ disableDragAndDrop: true });
      $editable.on('dragstart', (event) => event.preventDefault());

      drag('dragstart', $editable.find('p')[0].firstChild);
      expect(isRefused($editable[0])).toBe(true);
    });

    it('should know its own drag if the page stops the events', () => {
      createEditor({ disableDragAndDrop: true });
      $editable.on('dragstart dragend', (event) => event.stopPropagation());
      const text = $editable.find('p')[0].firstChild;

      drag('dragstart', text);
      expect(isRefused($editable[0])).toBe(false);
      drag('dragend', text);
      expect(isRefused($editable[0])).toBe(true);
    });

    it('should refuse the selection of another editor', () => {
      createEditor({ disableDragAndDrop: true });
      const other = new Context($('<div><p>other</p></div>').appendTo('body'), context.options);

      drag('dragstart', other.layoutInfo.editable.find('p')[0].firstChild);
      expect(isRefused($editable[0])).toBe(true);
      other.destroy();
    });

    it('should leave the drop to the handlers of the page', () => {
      createEditor({ disableDragAndDrop: true });
      const onDrop = vi.fn();
      $editable.on('drop', onDrop);
      $(document).on('drop', onDrop);

      drag('drop', $editable.find('p')[0], outside());
      $(document).off('drop', onDrop);
      expect(onDrop).toHaveBeenCalledTimes(2);
    });

    it('should stop with destroy and go on after reset', () => {
      createEditor({ disableDragAndDrop: true });
      context.reset();
      expect(isRefused($editable[0])).toBe(true);

      context.invoke('dropzone.destroy');
      expect(isRefused($editable[0])).toBe(false);
    });
  });

  it('should not listen to the document after destroy', () => {
    createEditor();
    context.invoke('dropzone.destroy');

    drag('dragenter', document.body);
    expect($editor.hasClass('dragover'), 'dropzone is shown').toBe(false);
  });

  it('should count a node once, and give up at the body', () => {
    createEditor();
    const $page = $('<p><b></b></p>').appendTo('body');
    const isShown = () => $editor.hasClass('dragover');

    drag('dragenter', $page[0]);
    drag('dragenter', $page[0]);
    drag('dragenter', $page.find('b')[0]);
    drag('dragleave', $page[0]);
    expect(isShown()).toBe(true);
    drag('dragleave', $page.find('b')[0]);
    expect(isShown()).toBe(false);

    drag('dragenter', $page[0]);
    drag('dragleave', document.body);
    expect(isShown()).toBe(false);
    drag('dragenter', $page[0]);
    expect(isShown()).toBe(true);
  });

  it('should cover the editor, but only one that has a size', () => {
    createEditor();
    expect($editor.children().first().is($dropzone)).toBe(true);
    drag('dragenter', document.body);
    expect($dropzone.width()).toBeCloseTo($editor.width(), 1);
    expect($dropzone.height()).toBeCloseTo($editor.height(), 1);
    drag('dragleave', document.body);

    $editor.css({ width: 0 });
    drag('dragenter', document.body);
    expect($editor.hasClass('dragover')).toBe(false);
  });

  it('should keep the browser from opening what is over the dropzone, and drop its data with it', () => {
    createEditor();
    const onDragover = vi.fn();
    $(document).on('dragover', onDragover);
    expect(drag('dragover', $dropzone[0]).defaultPrevented).toBe(true);
    $(document).off('dragover', onDragover);
    expect(onDragover).not.toHaveBeenCalled();

    $dropzone.data('site', 1);
    context.invoke('dropzone.destroy');
    expect($dropzone.data('site')).toBeUndefined();
    expect($dropzone[0].isConnected).toBe(false);
  });
});
