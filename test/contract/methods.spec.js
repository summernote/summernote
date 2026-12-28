import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { dispatchKey, select } from '/test/util';
import $ from 'jquery';
import '/packages/summernote/src/styles/lite/summernote-lite';
import { BROKEN_IMAGE, IMAGE, expectJQuery, expectJQueryPromise } from './util';

describe('Module methods that take or return jQuery objects', () => {
  let $note, $editable;

  function open(options) {
    $note.summernote(options);
    $editable = $note.next().find('.note-editable');
    $editable.trigger('focus');
    select($editable.find('p')[0].firstChild, 5);
    $note.summernote('editor.setLastRange');
  }

  beforeEach(() => {
    $('body').empty();
    $note = $('<div><p>hello</p></div>').appendTo('body');
    open();
  });

  afterEach(() => {
    $note.summernote('destroy');
  });

  describe('insertImage', () => {
    it('should return a jQuery promise that is done after the insertion', async() => {
      const done = vi.fn(() => expect($editable.find('img')).toHaveLength(1));
      const fail = vi.fn();
      const always = vi.fn();
      const promise = $note.summernote('insertImage', IMAGE, 'name.gif');
      expectJQueryPromise(promise);
      expect(promise.state()).toBe('pending');
      expectJQueryPromise(promise.done(done).fail(fail).always(always));
      await promise;
      await $.when(promise);
      expect(promise.state()).toBe('resolved');
      expect(done).toHaveBeenCalledTimes(1);
      expect(always).toHaveBeenCalledTimes(1);
      expect(fail).not.toHaveBeenCalled();
      expect($editable.find('img').attr('data-filename')).toBe('name.gif');
    });

    it('should give the image as a jQuery object to a function', async() => {
      const edit = vi.fn(($image) => $image.addClass('mine').attr('alt', 'text'));
      await $note.summernote('insertImage', IMAGE, edit);
      expect(edit).toHaveBeenCalledTimes(1);
      expectJQuery(edit.mock.calls[0][0], [$editable.find('img')[0]]);
      expect($editable.find('img.mine[alt=text]')).toHaveLength(1);
    });

    it('should fail with the image as a jQuery object', async() => {
      const fail = vi.fn();
      const done = vi.fn();
      const promise = $note.summernote('insertImage', BROKEN_IMAGE).done(done).fail(fail);
      await vi.waitFor(() => expect(fail).toHaveBeenCalledTimes(1));
      expect(promise.state()).toBe('rejected');
      expect(done).not.toHaveBeenCalled();
      expectJQuery(fail.mock.calls[0][0]);
      expect(fail.mock.calls[0][0].attr('src')).toBe(BROKEN_IMAGE);
      expect($editable.find('img')).toHaveLength(0);
    });
  });

  it('styleFromNode should take a jQuery object', () => {
    $editable.html('<p style="font-size: 20px; text-align: center; font-family: Arial">a</p>');
    const style = $note.summernote('editor.styleFromNode', $editable.find('p'));
    expect(style).toMatchObject({ 'font-family': 'Arial', 'font-size': 20, 'text-align': 'center' });
    expect(style['font-size-unit'][0]).toBe('px');
  });

  it.each(['editor.onFormatBlock', 'editor.formatBlock'])('%s should copy the class of a jQuery object', (method) => {
    $note.summernote(method, 'h2', $('<h2 class="big red"></h2>'));
    expect($note.summernote('code')).toBe('<h2 class="big red">hello</h2>');
    // the tag may be inside, as in the items of the style menu
    $note.summernote(method, 'h3', $('<a><h3 class="small"></h3></a>'));
    expect($note.summernote('code')).toBe('<h3 class="small">hello</h3>');
    $note.summernote(method, 'p');
    expect($editable.children()[0].nodeName).toBe('P');
    $note.summernote(method, 'h4', $());
    expect($editable.children()[0].nodeName).toBe('H4');
  });

  it('resizeTo should take a jQuery object, and its ratio from the data', () => {
    const $image = $('<img alt="">').appendTo($editable.find('p'));
    $note.summernote('editor.resizeTo', { x: 30, y: 40 }, $image);
    expect([$image[0].style.width, $image[0].style.height]).toEqual(['30px', '40px']);
    $image.data('ratio', 2);
    $note.summernote('editor.resizeTo', { x: 30, y: 40 }, $image, true);
    expect([$image[0].style.width, $image[0].style.height]).toEqual(['30px', '60px']);
    $image.data('ratio', 1);
    $note.summernote('editor.resizeTo', { x: 30, y: 40 }, $image, true);
    expect([$image[0].style.width, $image[0].style.height]).toEqual(['40px', '40px']);
  });

  it('the target should be an element', () => {
    const image = $('<img alt="">').appendTo($editable.find('p'))[0];
    $note.summernote('editor.saveTarget', image);
    expect($note.summernote('editor.restoreTarget')).toBe(image);
    $note.summernote('editor.floatMe', 'left');
    expect(image.style.float).toBe('left');
    $note.summernote('editor.clearTarget');
    expect($note.summernote('editor.restoreTarget')).toBeFalsy();
  });

  it('buttons should build into a jQuery object, and show the style there', () => {
    const $container = $('<div></div>').appendTo('body');
    $note.summernote('buttons.build', $container, [['font', ['bold', 'italic']], ['link']]);
    expect($container.children('.note-font').children('button')).toHaveLength(2);
    expect($container.children()).toHaveLength(2);

    $editable.html('<p><b>bold</b></p>');
    select($editable.find('b')[0].firstChild, 0, $editable.find('b')[0].firstChild, 4);
    $note.summernote('buttons.updateCurrentStyle', $container);
    expect($container.find('.note-btn-bold').hasClass('active')).toBe(true);
    expect($container.find('.note-btn-italic').hasClass('active')).toBe(false);
  });

  it.each([
    ['imageDialog.showImageDialog', 'imageDialog'],
    ['videoDialog.showVideoDialog', 'videoDialog'],
    ['linkDialog.showLinkDialog', 'linkDialog', { text: 'a', url: 'http://localhost' }],
  ])('%s should return a jQuery promise that fails when it is closed', async(method, module, ...args) => {
    const fail = vi.fn();
    const promise = $note.summernote(method, ...args);
    expectJQueryPromise(promise);
    promise.fail(fail);
    expect(promise.state()).toBe('pending');
    $.summernote.ui.hideDialog($note.data('summernote').modules[module].$dialog);
    await vi.waitFor(() => expect(fail).toHaveBeenCalledTimes(1));
    expect(promise.state()).toBe('rejected');
  });

  it('should resolve the dialogs with what was entered', async() => {
    const done = vi.fn();
    $note.summernote('linkDialog.showLinkDialog', { text: 'a', url: 'http://localhost' }).done(done);
    const { $dialog } = $note.data('summernote').modules.linkDialog;
    await vi.waitFor(() => expect($dialog.find('.note-link-btn').prop('disabled')).toBe(false));
    $dialog.find('.note-link-btn').trigger('click');
    await vi.waitFor(() => expect(done).toHaveBeenCalledTimes(1));
    expect(done.mock.calls[0][0]).toMatchObject({ text: 'a', url: 'http://localhost', isNewWindow: true });
  });

  it.each([
    ['a jQuery object', () => $('<b>world</b>')],
    ['an element', () => $('<b>world</b>')[0]],
    ['text', () => 'world'],
  ])('replace should accept %s', (name, create) => {
    $note.summernote('destroy');
    open({ replace: { match: (keyword, callback) => callback(keyword === 'hello' ? create() : null) } });
    dispatchKey($editable[0], 'keydown', 32);
    dispatchKey($editable[0], 'keyup', 32);
    expect($editable.text()).toBe('world');
    expect($editable.find('b')).toHaveLength(name === 'text' ? 0 : 1);
  });

  it.each([
    ['a jQuery object', () => $('<b>hello world</b>')],
    ['an element', () => $('<b>hello world</b>')[0]],
    ['markup', () => '<b>hello world</b>'],
  ])('the template of a hint should return %s', async(name, create) => {
    $note.summernote('destroy');
    const template = vi.fn(create);
    open({ hint: { match: /(hel\w*)$/, search: (keyword, callback) => callback(['item']), template } });
    dispatchKey($editable[0], 'keyup', 79);
    await vi.waitFor(() => expect($('.note-hint-item').html()).toBe('<b>hello world</b>'));
    expect(template).toHaveBeenCalledWith('item');
    expect($('.note-hint-item').data('item')).toBe('item');
  });
});
