import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { dispatchKey, select } from '/test/util';
import $ from 'jquery';
import '/packages/summernote/src/styles/lite/summernote-lite';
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

    it('should reach the modules when a site triggers it', () => {
      const $textarea = $('<textarea></textarea>').appendTo('body').summernote();
      $textarea.next().find('.note-editable').html('<p>set by a site</p>');
      $textarea.trigger('summernote.change');
      expect($textarea.val()).toBe('<p>set by a site</p>');
      $textarea.summernote('destroy');
    });

    it('should call the callback before the handlers', () => {
      const order = [];
      $note.on('summernote.change', () => order.push('event'))
        .summernote({ callbacks: { onChange: () => order.push('callback') } });
      change();
      expect(order).toEqual(['callback', 'event']);
    });
  });

  // .trigger() reaches only what was bound with jQuery, so these listeners of the
  // editor have to stay that way.
  describe('triggered by a site with jQuery', () => {
    it('should reach the editable', async() => {
      const callbacks = { onChange: vi.fn(), onKeydown: vi.fn(), onFocus: vi.fn(), onPaste: vi.fn() };
      $note.summernote({ callbacks });
      $editable = $note.next().find('.note-editable');
      $editable.html('<p>set</p>').trigger('input');
      await vi.waitFor(() => expect(callbacks.onChange).toHaveBeenCalledTimes(1));
      expect(callbacks.onChange.mock.lastCall[0]).toBe('<p>set</p>');
      $editable.trigger($.Event('keydown', { keyCode: 65 }));
      expect(callbacks.onKeydown).toHaveBeenCalledTimes(1);

      $editable.trigger('focus');
      callbacks.onFocus.mockClear();
      $editable[0].focus(); // which does nothing, as it has the focus
      expect(callbacks.onFocus).not.toHaveBeenCalled();
      $editable.trigger('focus');
      expect(callbacks.onFocus).toHaveBeenCalledTimes(1);
    });

    it('should reach the code view', () => {
      const onChangeCodeview = vi.fn();
      $note.summernote({ callbacks: { onChangeCodeview } }).summernote('codeview.activate');
      $note.next().find('.note-codable').val('<p>set</p>').trigger('input');
      expect(onChangeCodeview.mock.lastCall[0]).toBe('<p>set</p>');
    });

    it('should reach the window', () => {
      $note.summernote().summernote('fullscreen.toggle');
      $editable = $note.next().find('.note-editable');
      const { height } = $editable[0].style;
      $editable[0].style.height = '1px';
      $(window).trigger('resize');
      expect($editable[0].style.height).toBe(height);
    });
  });

  // The name has a dot, which is a namespace to jQuery and part of the name here.
  describe('bound with addEventListener', () => {
    const removals = [];

    function listen(node, name, handler) {
      node.addEventListener(name, handler);
      removals.push(() => node.removeEventListener(name, handler));
      return handler;
    }

    /** Listen on a node in both ways. */
    function listenBoth($node, name) {
      const native = listen($node[0], name, vi.fn());
      const handler = vi.fn();
      $node.on(`${name}.contract`, handler);
      return { native, handler };
    }

    afterEach(() => {
      removals.splice(0).forEach((remove) => remove());
    });

    it('should get the same arguments as the handlers of jQuery', () => {
      const names = ['init', 'before.command', 'change', 'disable', 'destroy'];
      const both = names.map((name) => listenBoth($note, `summernote.${name}`));
      $note.summernote();
      context = $note.data('summernote');
      $note.summernote('insertText', 'new');
      $note.summernote('disable');
      $note.summernote('destroy');

      both.forEach(({ native, handler }, idx) => {
        const name = `summernote.${names[idx]}`;
        expect(native, name).toHaveBeenCalledTimes(1);
        expect(handler, name).toHaveBeenCalledTimes(1);
        const [event, ...rest] = native.mock.lastCall;
        expect(rest).toEqual([]);
        expect(event).toBeInstanceOf(CustomEvent);
        expect(event.type).toBe(name);
        expect(event.target).toBe($note[0]);
        expect(native.mock.contexts[0]).toBe($note[0]);
        const args = handler.mock.lastCall.slice(1);
        expect(event.detail).toHaveLength(args.length);
        event.detail.forEach((arg, idx) => expect(arg).toBe(args[idx]));
      });
    });

    it('should be called after the callback and the handlers of jQuery', () => {
      const order = [];
      listen($note[0], 'summernote.change', () => order.push('native'));
      $note.on('summernote.change', () => order.push('jQuery'));
      $note.parent().on('summernote.change.contract', () => order.push('jQuery on the parent'));
      $note.summernote({ callbacks: { onChange: () => order.push('callback') } });
      $note.summernote('code', '<p>new</p>');
      $note.parent().off('.contract');
      expect(order).toEqual(['callback', 'jQuery', 'jQuery on the parent', 'native']);
    });

    it('should bubble, once for each listener', () => {
      const $parent = $('<div></div>').insertBefore($note).append($note);
      const nodes = [$note, $parent, $(document)].map(($node) => listenBoth($node, 'summernote.change'));
      const { native, handler } = listenBoth($(window), 'summernote.change');
      $note.summernote();
      $note.summernote('code', '<p>new</p>');
      $(window).off('.contract');
      [...nodes, { native, handler }].forEach(({ native, handler }) => {
        expect(native).toHaveBeenCalledTimes(1);
        expect(native.mock.lastCall[0].target).toBe($note[0]);
        expect(handler).toHaveBeenCalledTimes(1);
        expect(handler.mock.lastCall[0].target).toBe($note[0]);
      });
    });

    it('should tell two editors apart', () => {
      const $other = $('<div class="note"><p>other</p></div>').appendTo('body');
      const own = listenBoth($note, 'summernote.change');
      const other = listenBoth($other, 'summernote.change');
      const page = listenBoth($(document), 'summernote.change');
      $note.summernote();
      $other.summernote();
      $other.summernote('code', '<p>new</p>');
      $other.summernote('destroy');

      Object.values(own).forEach((spy) => expect(spy).not.toHaveBeenCalled());
      [...Object.values(other), ...Object.values(page)].forEach((spy) => {
        expect(spy).toHaveBeenCalledTimes(1);
        expect(spy.mock.lastCall[0].target).toBe($other[0]);
      });
    });

    it('should be called once after a reset and when the editor is created again', () => {
      const { native, handler } = listenBoth($note, 'summernote.change');
      const page = listenBoth($(document), 'summernote.change');
      const spies = [native, page.native, page.handler];
      const change = () => {
        spies.forEach((spy) => spy.mockClear());
        $note.summernote('code', `<p>${Math.random()}</p>`);
        spies.forEach((spy) => expect(spy).toHaveBeenCalledTimes(1));
      };
      $note.summernote();
      $note.summernote('reset');
      handler.mockClear();
      change();
      expect(handler).toHaveBeenCalledTimes(1);

      // which removes the handlers of jQuery from the note in this style
      $note.summernote('destroy');
      $note.summernote();
      change();
      expect(handler).toHaveBeenCalledTimes(1);
    });

    it('should know when a handler of jQuery prevented the default', () => {
      $note.summernote();
      context = $note.data('summernote');
      const seen = [];
      listen($note[0], 'summernote.mine', (event) => seen.push(event.defaultPrevented));
      expect(context.triggerEvent('mine')).toBe(true);

      $note.one('summernote.mine', (event) => event.preventDefault());
      expect(context.triggerEvent('mine')).toBe(false);
      $note.one('summernote.mine', () => false);
      expect(context.triggerEvent('mine')).toBe(false);
      expect(context.triggerEvent('mine')).toBe(true);
      expect(seen).toEqual([false, true, true, false]);
    });

    it('should prevent the default for jQuery and who triggered the event', () => {
      $note.summernote();
      context = $note.data('summernote');
      const handler = vi.fn();
      $note.on('summernote.mine', handler);
      listen(document, 'summernote.mine', (event) => event.preventDefault());
      expect(context.triggerEvent('mine')).toBe(false);
      expect(handler.mock.lastCall[0].isDefaultPrevented()).toBe(true);
    });

    it('should reach the event of a key in the arguments', () => {
      listen($note[0], 'summernote.keydown', (event) => event.detail[0].preventDefault());
      $note.summernote();
      $editable = $note.next().find('.note-editable');
      expect(dispatchKey($editable[0], 'keydown', 13).defaultPrevented).toBe(true);
    });

    it('should not get back what a site triggers itself', () => {
      const { native, handler } = listenBoth($note, 'summernote.change');
      const onChange = vi.fn();
      $note.summernote({ callbacks: { onChange } });

      $note.trigger('summernote.change', ['mine']);
      expect(handler).toHaveBeenCalledTimes(1);
      expect(native).not.toHaveBeenCalled();

      $note[0].dispatchEvent(new CustomEvent('summernote.change', { bubbles: true }));
      expect(handler).toHaveBeenCalledTimes(1);
      expect(native).toHaveBeenCalledTimes(1);
      expect(onChange).not.toHaveBeenCalled();
    });

    // .trigger() of jQuery calls what an element has under the name of the event
    it('should not call a property of the note more often than jQuery does', () => {
      $note.summernote();
      $note[0].onsummernote = vi.fn();
      $note[0].summernote = vi.fn();
      $note[0]['summernote.change'] = $note[0]['onsummernote.change'] = vi.fn();
      $note.summernote('code', '<p>new</p>');
      expect($note[0].onsummernote).toHaveBeenCalledTimes(1);
      expect($note[0].summernote).toHaveBeenCalledTimes(1);
      expect($note[0]['summernote.change']).not.toHaveBeenCalled();
    });

    it('should not get in the way of namespaces of jQuery', () => {
      const own = vi.fn();
      const { native } = listenBoth($note, 'summernote.change');
      $note.on('summernote.change.myplugin', own).summernote();
      $note.summernote('code', '<p>1</p>');
      $note.off('.myplugin');
      $note.summernote('code', '<p>2</p>');
      expect(own).toHaveBeenCalledTimes(1);
      expect(native).toHaveBeenCalledTimes(2);
    });
  });
});
