/**
 * Dialogs.spec.js
 * (c) 2015~ Summernote Team
 * summernote may be freely distributed under the MIT license./
 */

import { describe, it, expect, vi } from 'vitest';
import $ from 'jquery';
import env from '@summernote/core/env';
import key from '@summernote/core/key';
import Context from '@summernote/editor/Context';
import '/packages/summernote/src/styles/lite/summernote-lite';

describe('Dialogs', () => {
  const names = ['linkDialog', 'imageDialog', 'videoDialog', 'helpDialog'];
  let context;

  function createEditor(options) {
    $('body').empty(); // important !
    const $note = $('<div><p>hello</p></div>').appendTo('body');
    $('<div class="holder"></div><div class="holder"></div>').appendTo('body');
    context = new Context($note, $.extend(true, {}, $.summernote.options, options));
    return context.modules;
  }

  const parents = (modules) => names.map((name) => modules[name].$dialog.get().map((node) => node.parentNode));

  describe('container', () => {
    it('should be the editor by default, or the body', () => {
      let modules = createEditor();
      expect(parents(modules)).toEqual(names.map(() => [context.layoutInfo.editor[0]]));
      modules = createEditor({ dialogsInBody: true });
      expect(parents(modules)).toEqual(names.map(() => [document.body]));
    });

    it('should be what a selector, an element or a jQuery object says', () => {
      let modules = createEditor({ container: '.holder:last-child' });
      const holder = () => $('.holder')[1];
      expect(parents(modules)).toEqual(names.map(() => [holder()]));

      const element = document.createElement('div');
      modules = createEditor({ container: element });
      expect(parents(modules)).toEqual(names.map(() => [element]));
      modules = createEditor({ container: $(element) });
      expect(parents(modules)).toEqual(names.map(() => [element]));
    });

    it('should get a dialog each if there are several', () => {
      const modules = createEditor({ container: '.holder' });
      expect(parents(modules)).toEqual(names.map(() => $('.holder').get()));

      modules.linkDialog.show();
      modules.linkDialog.$dialog.find('.note-link-url').val('a').trigger('input');
      expect(modules.linkDialog.$dialog.find('.note-link-text').get().map((node) => node.value)).toEqual(['a', 'a']);
      context.destroy();
      expect($('.holder').children()).toHaveLength(0);
    });

    it('should be allowed to be missing', () => {
      const modules = createEditor({ container: '.nowhere' });
      expect(parents(modules)).toEqual(names.map(() => []));
    });
  });

  it('should drop the handlers of sites with the dialog', () => {
    const modules = createEditor();
    names.forEach((name) => {
      const { $dialog } = modules[name];
      const onClick = vi.fn();
      const $button = $dialog.find('button').first().on('click.site', onClick);
      modules[name].destroy();
      $button.trigger('click');
      expect($dialog[0].isConnected).toBe(false);
      expect(onClick).not.toHaveBeenCalled();
    });
  });

  it('should click the button by ENTER for plugins', () => {
    const modules = createEditor();
    ['linkDialog', 'imageDialog', 'videoDialog'].forEach((name) => {
      const $inputs = $('<input><input>');
      const onClick = vi.fn();
      modules[name].bindEnterKey($inputs, $('<button></button>').on('click', onClick));
      const event = $.Event('keypress', { keyCode: key.code.ENTER });
      $inputs.last().trigger(event);
      expect(event.isDefaultPrevented()).toBe(true);
      $inputs.first().trigger($.Event('keypress', { keyCode: key.code.SPACE }));
      expect(onClick).toHaveBeenCalledTimes(1);
    });
  });

  describe('link', () => {
    const checkbox = (modules) => modules.linkDialog.$dialog.find('.sn-checkbox-open-in-new-window');

    it('should have the checkbox of the style', () => {
      expect(checkbox(createEditor())[0].outerHTML).toBe(
        '<div class="checkbox sn-checkbox-open-in-new-window"><label>' +
        '<input type="checkbox" role="checkbox" checked="" aria-checked="true">Open in new window</label></div>'
      );
      expect(checkbox(createEditor({ disableLinkTarget: true }))).toHaveLength(0);
    });

    it('should leave the checkbox alone if nothing says how it is', () => {
      const { linkDialog } = createEditor();
      context.options.linkTargetBlank = undefined;
      linkDialog.showLinkDialog({ text: 'a' });
      expect(checkbox(context.modules).find('input').prop('checked')).toBe(true);
      expect(linkDialog.$dialog.find('.note-link-url').val()).toBe('');
    });

    it('should settle with what was entered, or fail', () => {
      const { linkDialog } = createEditor();
      const onDone = vi.fn();
      const onFail = vi.fn();
      linkDialog.showLinkDialog({ text: 'a', url: 'http://a.b', isNewWindow: false }).done(onDone).fail(onFail);
      const $button = linkDialog.$dialog.find('.note-link-btn');
      const $text = linkDialog.$dialog.find('.note-link-text');
      $text.val('').trigger('input');
      expect($button.prop('disabled')).toBe(true);
      $text.val('<b>').trigger('input');
      expect($button.prop('disabled')).toBe(false);
      $button.trigger('click');
      expect(onDone.mock.calls).toEqual([[{ range: undefined, url: 'http://a.b', text: '<b>', isNewWindow: false }]]);

      linkDialog.showLinkDialog({ text: 'a' }).done(onDone).fail(onFail);
      expect(onFail).not.toHaveBeenCalled();
      context.ui.hideDialog(linkDialog.$dialog);
      expect(onFail).toHaveBeenCalledTimes(1);
      expect(onDone).toHaveBeenCalledTimes(1);
    });

    it('should remove all handlers of its fields when it is hidden', () => {
      const { linkDialog } = createEditor();
      const onInput = vi.fn();
      const $url = linkDialog.$dialog.find('.note-link-url').on('input.site', onInput);
      linkDialog.showLinkDialog({ text: 'a' });
      $url.trigger('input');
      expect(onInput).toHaveBeenCalledTimes(1);
      context.ui.hideDialog(linkDialog.$dialog);
      $url.trigger('input');
      expect(onInput).toHaveBeenCalledTimes(1);
    });
  });

  it('should replace the file input each time the image dialog is shown', () => {
    const { imageDialog } = createEditor();
    const input = () => imageDialog.$dialog.find('.note-image-input');
    const first = input()[0];
    const onChange = vi.fn();
    const onDone = vi.fn();
    input().on('change', onChange);
    const files = new DataTransfer();
    files.items.add(new File(['a'], 'a.png'));
    first.files = files.files;

    imageDialog.showImageDialog().done(onDone);
    expect(input()).toHaveLength(1);
    expect(input()[0]).not.toBe(first);
    expect(input()[0].outerHTML).toBe(first.outerHTML);
    expect(input()[0].files).toHaveLength(0);
    expect(first.isConnected).toBe(false);

    $(first).trigger('change');
    expect(onChange).not.toHaveBeenCalled();
    expect(onDone).not.toHaveBeenCalled();
    input().trigger('change');
    expect(onDone).toHaveBeenCalledWith(input()[0].files);
  });

  it('should list the shortcuts as before', () => {
    const map = { 'CTRL+B': 'bold', 'CTRL+X': 'unknown', 'CTRL+Y': '' };
    const { helpDialog } = createEditor();
    context.options.keyMap = { [env.isMac ? 'mac' : 'pc']: map };
    context.memo('help.bold', '<i>Bold</i> &amp; more');
    const row = (name, text) => '<div class="help-list-item"></div>' +
      `<label style="width: 180px; margin-right: 10px;"><kbd>${name}</kbd></label><span>${text}</span>`;
    expect(helpDialog.createShortcutList()).toBe(
      row('CTRL+B', '<i>Bold</i> &amp; more') + row('CTRL+X', 'unknown') + row('CTRL+Y', '')
    );
    expect(helpDialog.$dialog.find('.note-modal-body').attr('style')).toBe('max-height: 300px; overflow: scroll;');
  });

  describe('video', () => {
    const allow = 'webkitallowfullscreen="" mozallowfullscreen="" allowfullscreen=""';
    const extra = 'scrolling="no" allowtransparency="true"';
    const frame = (attributes) => `<iframe ${attributes} class="note-video-clip"></iframe>`;

    it.each([
      ['https://youtu.be/wZZ7oFKsKzY?t=42', frame('frameborder="0" src="//www.youtube.com/embed/wZZ7oFKsKzY?start=42" width="640" height="360"')],
      ['https://drive.google.com/file/d/abc_1/view', frame('frameborder="0" src="https://drive.google.com/file/d/abc_1/preview" width="640" height="480"')],
      ['https://www.instagram.com/p/C6y2/', frame(`frameborder="0" src="https://instagram.com/p/C6y2/embed/" width="612" height="710" ${extra}`)],
      ['https://vine.co/v/abc', '<iframe frameborder="0" src="//vine.co/v/abc/embed/simple" width="600" height="600" class="vine-embed note-video-clip"></iframe>'],
      ['https://vimeo.com/123', frame(`${allow} frameborder="0" src="//player.vimeo.com/video/123" width="640" height="360"`)],
      ['https://www.dailymotion.com/video/x1', frame('frameborder="0" src="//www.dailymotion.com/embed/video/x1" width="640" height="360"')],
      ['http://v.youku.com/v_show/id_XMg==.html', frame(`${allow} frameborder="0" height="498" width="510" src="//player.youku.com/embed/XMg"`)],
      ['https://a.example/videos/watch/1?start=5&loop=1', frame('allowfullscreen="" sandbox="allow-same-origin allow-scripts allow-popups" frameborder="0" src="//a.example/videos/embed/1?start=5&amp;loop=1" width="560" height="315"')],
      ['http://v.qq.com/x/page/p03.html', frame(`${allow} frameborder="0" height="310" width="500" src="https://v.qq.com/txp/iframe/player.html?vid=p03&amp;amp;auto=0"`)],
      ['http://localhost/a.mp4', '<video controls="" src="http://localhost/a.mp4" width="640" height="360" class="note-video-clip"></video>'],
      ['https://www.facebook.com/a/videos/1/', frame(`frameborder="0" src="https://www.facebook.com/plugins/video.php?href=www.facebook.com%2Fa%2Fvideos%2F1&amp;show_text=0&amp;width=560" width="560" height="301" ${extra}`)],
    ])('should keep the markup for %s', (url, markup) => {
      expect(createEditor().videoDialog.createVideoNode(url).outerHTML).toBe(markup);
    });
  });
});
