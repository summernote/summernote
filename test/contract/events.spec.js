import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { dispatchKey, select } from '/test/util';
import $ from 'jquery';
import '@/styles/lite/summernote-lite';
import { BROKEN_IMAGE, expectJQuery, expectJQueryEvent } from './util';

// Sites read `$editable.find()`, `event.originalEvent` and the like in these, so
// they need the same jQuery objects whatever the editor uses inside.
describe('Callbacks and events', () => {
  let $note, $editable, context;

  beforeEach(() => {
    $('body').empty();
    $note = $('<div class="note"><p>hello</p></div>').appendTo('body');
  });

  afterEach(() => {
    $note.summernote('destroy');
    $(document).off('.contract');
  });

  /** Listen in both ways, before the editor is there, as a page does. */
  function open(name, options) {
    const callback = vi.fn();
    const handler = vi.fn();
    const callbackName = 'on' + name.split('.').map((word) => word[0].toUpperCase() + word.slice(1)).join('');
    $note.on(`summernote.${name}`, handler).summernote({ ...options, callbacks: { [callbackName]: callback } });
    context = $note.data('summernote');
    $editable = context.layoutInfo.editable;

    /** The arguments of the last call, after checking that both got the same. */
    return () => {
      expect(callback, callbackName).toHaveBeenCalled();
      expect(handler, `summernote.${name}`).toHaveBeenCalledTimes(callback.mock.calls.length);
      const args = callback.mock.lastCall;
      const [event, ...rest] = handler.mock.lastCall;
      expectJQueryEvent(event);
      expect(event.target).toBe($note[0]);
      expect(rest).toHaveLength(args.length);
      rest.forEach((arg, idx) => expect(arg).toBe(args[idx]));
      expect(callback.mock.contexts.at(-1), 'this of the callback').toBe($note[0]);
      expect(handler.mock.contexts.at(-1), 'this of the handler').toBe($note[0]);
      return args;
    };
  }

  it('init should give the layout', () => {
    const [layoutInfo, ...rest] = open('init')();
    expect(rest).toEqual([]);
    expect(layoutInfo).toBe(context.layoutInfo);
    expect(Object.keys(layoutInfo).sort()).toEqual([
      'codable', 'editable', 'editingArea', 'editor', 'note', 'statusbar', 'toolbar',
    ]);
    Object.values(layoutInfo).forEach(($part) => {
      expectJQuery($part);
      expect($part).toHaveLength(1);
    });
    expect(layoutInfo.note[0]).toBe($note[0]);
    expect(layoutInfo.editor[0]).toBe($note.next()[0]);
    expect(layoutInfo.editable.closest('.note-editor').is(layoutInfo.editor)).toBe(true);
  });

  it('init should give empty jQuery objects for what air mode lacks', () => {
    const [layoutInfo] = open('init', { airMode: true })();
    expectJQuery(layoutInfo.toolbar, []);
    expectJQuery(layoutInfo.statusbar, []);
    expectJQuery(layoutInfo.editable);
    expect(layoutInfo.editable).toHaveLength(1);
  });

  it.each([
    ['code()', () => $note.summernote('code', '<p>new</p>'), '<p>new</p>'],
    ['a command', () => $note.summernote('insertText', 'new'), '<p>newhello</p>'],
    ['undo()', () => {
      $note.summernote('insertText', 'new');
      $note.summernote('undo');
    }, '<p>hello</p>'],
    ['typing', () => {
      $editable.find('p').text('typed');
      $editable[0].dispatchEvent(new InputEvent('input', { bubbles: true }));
    }, '<p>typed</p>'],
  ])('change should give the contents and $editable after %s', async(name, run, contents) => {
    const last = open('change');
    select($editable.find('p')[0].firstChild, 0);
    $note.summernote('editor.setLastRange');
    run();
    await vi.waitFor(() => last());
    const [html, $target, ...rest] = last();
    expect(html).toBe(contents);
    expectJQuery($target, [$editable[0]]);
    expect(rest).toEqual([]);
  });

  it.each([
    ['keydown', () => dispatchKey($editable.find('p')[0], 'keydown', 65)],
    ['enter', () => dispatchKey($editable.find('p')[0], 'keydown', 13)],
    ['keyup', () => dispatchKey($editable.find('p')[0], 'keyup', 65)],
    ['mousedown', () => new MouseEvent('mousedown', { bubbles: true })],
    ['mouseup', () => new MouseEvent('mouseup', { bubbles: true })],
    ['scroll', () => new Event('scroll')],
    ['copy', () => new ClipboardEvent('copy', { bubbles: true, clipboardData: new DataTransfer() })],
    ['paste', () => new ClipboardEvent('paste', { bubbles: true, clipboardData: new DataTransfer() })],
    ['focus', () => new FocusEvent('focus')],
    ['blur', () => new FocusEvent('blur')],
    ['contextmenu', () => new MouseEvent('contextmenu', { bubbles: true, cancelable: true }), { airMode: true, overrideContextMenu: true }],
  ])('%s should give the jQuery event', (name, dispatch, options) => {
    const last = open(name, options);
    let native = dispatch();
    if (!native.target) {
      $editable[0].dispatchEvent(native);
    }
    const [event, ...rest] = last();
    expectJQueryEvent(event, native);
    expect(rest).toEqual([]);
    if (native.keyCode) {
      expect(event.keyCode).toBe(native.keyCode);
    }
  });

  // jQuery 3 makes these events itself, out of those that do not bubble.
  it.each([
    ['focusin', () => $editable[0].focus()],
    ['focusout', () => {
      $editable[0].focus();
      $editable[0].blur();
    }],
  ])('%s should give a jQuery event', (name, run) => {
    const last = open(name);
    $editable[0].blur();
    run();
    const [event, ...rest] = last();
    expectJQueryEvent(event);
    expect(event.type).toBe(name);
    expect(event.target).toBe($editable[0]);
    expect(rest).toEqual([]);
  });

  it('should skip its own handling of a key when a callback prevents the default', () => {
    const onKeydown = vi.fn((event) => event.preventDefault());
    $note.summernote({ callbacks: { onKeydown }, keyMap: { pc: { ENTER: 'insertHorizontalRule' }, mac: { ENTER: 'insertHorizontalRule' } } });
    $editable = $note.next().find('.note-editable');
    select($editable.find('p')[0].firstChild, 5);
    const native = dispatchKey($editable[0], 'keydown', 13);
    expect(onKeydown.mock.calls[0][0].isDefaultPrevented()).toBe(true);
    expect(native.defaultPrevented).toBe(true);
    expect($editable.find('hr')).toHaveLength(0);

    onKeydown.mockImplementation(() => {});
    dispatchKey($editable[0], 'keydown', 13);
    expect($editable.find('hr')).toHaveLength(1);
  });

  it('before.command should give the contents', () => {
    const last = open('before.command');
    $note.summernote('insertText', 'new');
    expect(last()).toEqual(['<p>hello</p>']);
  });

  it('disable should tell the state', () => {
    const last = open('disable');
    $note.summernote('disable');
    expect(last()).toEqual([true]);
    $note.summernote('enable');
    expect(last()).toEqual([false]);
  });

  it('destroy should give the context', () => {
    const last = open('destroy');
    $note.summernote('destroy');
    const [destroyed, ...rest] = last();
    expect(destroyed).toBe(context);
    expect(rest).toEqual([]);
    expectJQuery(destroyed.layoutInfo.editable);
  });

  it('media.delete should give the removed element and $editable', () => {
    const last = open('media.delete');
    const image = $('<img alt="">').appendTo($editable.find('p'))[0];
    $note.summernote('editor.saveTarget', image);
    $note.summernote('editor.removeMedia');
    const [$target, $root, ...rest] = last();
    expectJQuery($target, [image]);
    expect(image.isConnected).toBe(false);
    expectJQuery($root, [$editable[0]]);
    expect(rest).toEqual([]);
  });

  it('image.upload should give the files', () => {
    const last = open('image.upload');
    const files = [new File(['x'], 'x.png', { type: 'image/png' })];
    $note.summernote('editor.insertImagesOrCallback', files);
    expect(last()).toHaveLength(1);
    expect(last()[0]).toBe(files);
  });

  it('image.upload.error should give the image that failed to load', async() => {
    const last = open('image.upload.error');
    $note.summernote('insertImage', BROKEN_IMAGE);
    await vi.waitFor(() => last());
    const [$image, ...rest] = last();
    expectJQuery($image);
    expect($image.is('img')).toBe(true);
    expect($image.attr('src')).toBe(BROKEN_IMAGE);
    expect(rest).toEqual([]);
  });

  it('image.upload.error should give the message for a file that is too big', () => {
    const last = open('image.upload.error', { maximumImageFileSize: 1 });
    $note.summernote('editor.insertImagesAsDataURL', [new File(['xx'], 'x.png')]);
    expect(last()).toEqual([$.summernote.lang['en-US'].image.maximumFileSizeError]);
  });

  it('dialog.shown and image.link.insert should come from the dialogs', async() => {
    const shown = open('dialog.shown');
    const onImageLinkInsert = vi.fn();
    context.options.callbacks.onImageLinkInsert = onImageLinkInsert;
    $note.summernote('imageDialog.show');
    await vi.waitFor(() => expect(shown()).toEqual([]));

    const $dialog = $('.note-image-url').closest('.note-modal');
    $dialog.find('.note-image-url').val('http://localhost/a.png').trigger('input');
    $dialog.find('.note-image-btn').trigger('click');
    await vi.waitFor(() => expect(onImageLinkInsert).toHaveBeenCalledTimes(1));
    expect(onImageLinkInsert.mock.lastCall).toEqual(['http://localhost/a.png']);
    expect(onImageLinkInsert.mock.contexts[0]).toBe($note[0]);
  });

  it('the code view should give its source, $codable and the jQuery event', () => {
    const toggled = open('codeview.toggled');
    const onChangeCodeview = vi.fn();
    const onBlurCodeview = vi.fn();
    Object.assign(context.options.callbacks, { onChangeCodeview, onBlurCodeview });
    $note.summernote('codeview.toggle');
    expect(toggled()).toEqual([]);

    const { codable } = context.layoutInfo;
    codable.val('<p>source</p>');
    codable[0].dispatchEvent(new InputEvent('input', { bubbles: true }));
    expect(onChangeCodeview.mock.lastCall).toHaveLength(2);
    expect(onChangeCodeview.mock.lastCall[0]).toBe('<p>source</p>');
    expectJQuery(onChangeCodeview.mock.lastCall[1], [codable[0]]);

    const native = new FocusEvent('blur');
    codable[0].dispatchEvent(native);
    expect(onBlurCodeview.mock.lastCall).toHaveLength(2);
    expect(onBlurCodeview.mock.lastCall[0]).toBe('<p>source</p>');
    expectJQueryEvent(onBlurCodeview.mock.lastCall[1], native);
  });

  it('onApplyCustomStyle should give the chosen item, the context and a way back', () => {
    const onApplyCustomStyle = vi.fn();
    $note.summernote({ callbacks: { onApplyCustomStyle } });
    context = $note.data('summernote');
    select(context.layoutInfo.editable.find('p')[0].firstChild, 2);
    const item = $note.next().find('.dropdown-style [data-value="h2"]')[0];
    item.click();

    expect(onApplyCustomStyle).toHaveBeenCalledTimes(1);
    const [$target, ownContext, onFormatBlock, tagName] = onApplyCustomStyle.mock.lastCall;
    expectJQuery($target, [item]);
    expect(ownContext).toBe(context);
    expect(tagName).toBe('h2');
    expect(onApplyCustomStyle.mock.contexts[0]).toBe(context.modules.editor);
    expect($note.summernote('code')).toBe('<p>hello</p>');
    onFormatBlock('h2', $('<h2 class="big"></h2>'));
    expect($note.summernote('code')).toBe('<h2 class="big">hello</h2>');
  });

  describe('bound with jQuery', () => {
    const change = () => $note.summernote('code', `<p>${Math.random()}</p>`);

    it('should reach handlers with dots and namespaces in the name', () => {
      const upload = vi.fn();
      const error = vi.fn();
      const own = vi.fn();
      $note.on('summernote.image.upload', upload)
        .on('summernote.image.upload.error', error)
        .on('summernote.image.upload.mine', own)
        .summernote();
      context = $note.data('summernote');
      const files = [new File(['x'], 'x.png')];
      error.mockClear();
      context.triggerEvent('image.upload', files);
      expect(upload).toHaveBeenCalledTimes(1);
      expect(upload.mock.lastCall[1]).toBe(files);
      expect(own).toHaveBeenCalledTimes(1);

      error.mockClear();
      context.triggerEvent('image.upload.error', 'message');
      expect(error).toHaveBeenCalledTimes(1);
      expect(error.mock.lastCall[1]).toBe('message');
      expect(upload, 'the shorter name').toHaveBeenCalledTimes(1);

      $note.off('.mine');
      context.triggerEvent('image.upload', files);
      expect(own).toHaveBeenCalledTimes(1);
      expect(upload).toHaveBeenCalledTimes(2);
    });

    it('should bind several names, bind once and unbind', () => {
      const both = vi.fn();
      const once = vi.fn();
      $note.summernote();
      $note.on('summernote.change summernote.disable', both).one('summernote.change', once);
      change();
      change();
      $note.summernote('disable');
      expect(both).toHaveBeenCalledTimes(3);
      expect(once).toHaveBeenCalledTimes(1);

      $note.off('summernote.change', both);
      change();
      expect(both).toHaveBeenCalledTimes(3);
      $note.summernote('enable');
      expect(both).toHaveBeenCalledTimes(4);
    });

    it('should bubble to delegated handlers', () => {
      const handler = vi.fn();
      $note.summernote();
      $(document).on('summernote.change.contract', '.note', handler);
      $note.summernote('code', '<p>new</p>');
      expect(handler).toHaveBeenCalledTimes(1);
      expect(handler.mock.contexts[0]).toBe($note[0]);
      expect(handler.mock.lastCall[1]).toBe('<p>new</p>');
      expectJQuery(handler.mock.lastCall[2]);
    });

    it('should call the callback before the handlers', () => {
      const order = [];
      $note.on('summernote.change', () => order.push('event'))
        .summernote({ callbacks: { onChange: () => order.push('callback') } });
      change();
      expect(order).toEqual(['callback', 'event']);
    });
  });
});
