import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest';
import { select } from '/test/util';
import $ from 'jquery';
import { expectJQueryEvent } from './util';

/**
 * The plugins that are published in `dist/plugin`. They are plain scripts that
 * use the global jQuery, as those of other people do.
 *
 * @param {String} style - $.summernote.interface
 */
export default function describePlugins(style) {
  describe(`Bundled plugins with ${style}`, () => {
    let $note, $editor, $editable, log;

    beforeAll(async() => {
      for (const name of ['hello', 'databasic', 'specialchars']) {
        await $.getScript(`/plugin/${name}/summernote-ext-${name}.js`);
      }
    });

    beforeEach(() => {
      log = vi.spyOn(console, 'log').mockImplementation(() => {});
      $('body').empty();
      $note = $('<div><p>text</p></div>').appendTo('body').summernote({
        toolbar: [['mine', ['hello', 'databasic', 'specialchars']]],
      });
      $editor = $note.next();
      $editable = $editor.find('.note-editable');
      $editable.trigger('focus');
      select($editable.find('p')[0].firstChild, 4);
      $note.summernote('editor.setLastRange');
    });

    afterEach(() => {
      $note.summernote('destroy');
      log.mockRestore();
    });

    const button = (idx) => $editor.find('.note-toolbar button').eq(idx);
    const visibleDialog = async() => {
      let $dialog;
      await vi.waitFor(() => {
        $dialog = $('.note-modal').filter(':visible');
        expect($dialog).toHaveLength(1);
      });
      return $dialog;
    };

    it('should register the plugins and their buttons', () => {
      expect(Object.keys($.summernote.plugins)).toEqual(expect.arrayContaining(['hello', 'databasic', 'specialchars']));
      expect($editor.find('.note-toolbar .note-mine button')).toHaveLength(3);
    });

    it('should use the ui of their own editor after another one was created', () => {
      const $other = $('<div></div>').appendTo('body').summernote();
      const { ui } = $note.data('summernote');
      expect($.summernote.ui).not.toBe(ui);
      const names = ['button', 'dialog'];
      const own = names.map((name) => vi.spyOn(ui, name));
      const last = names.map((name) => vi.spyOn($.summernote.ui, name));
      $note.summernote('reset');
      own.forEach((spy) => expect(spy).toHaveBeenCalled());
      last.forEach((spy) => expect(spy).not.toHaveBeenCalled());
      $other.summernote('destroy');
      own.forEach((spy) => spy.mockRestore());
    });

    it('hello should insert text and follow the events', () => {
      const [message, event, layoutInfo] = log.mock.calls[0];
      expect(message).toBe('summernote initialized');
      expectJQueryEvent(event);
      expect(layoutInfo).toBe($note.data('summernote').layoutInfo);

      expect($('.hello-panel')).toHaveLength(1);
      button(0).trigger('click');
      expect($note.summernote('code')).toBe('<p>texthello</p>');

      $note.summernote('destroy');
      expect($('.hello-panel')).toHaveLength(0);
      $note.summernote();
    });

    it('databasic should insert and edit its node with the dialog', async() => {
      const save = async(value) => {
        const $dialog = await visibleDialog();
        const $input = $dialog.find('.ext-databasic-test');
        // it is bound once the dialog is shown
        await vi.waitFor(() => {
          $input.val(value).trigger('input');
          expect($dialog.find('.ext-databasic-save').prop('disabled')).toBe(false);
          expect($dialog.find('.ext-databasic-save').text()).toMatch(/basic data container/);
        });
        await vi.waitFor(() => {
          $dialog.find('.ext-databasic-save').trigger('click');
          expect($editable.find('data.ext-databasic').attr('data-test')).toBe(value);
        });
        await vi.waitFor(() => expect($dialog.is(':visible')).toBe(false));
      };

      button(1).trigger('click');
      await save('one');
      const $data = $editable.find('data.ext-databasic');
      expect($data.text()).toBe(' Basic Data Container: one');

      select($data.find('p')[0].lastChild, 3);
      $note.summernote('databasic.update');
      const $popover = $('.ext-databasic-popover');
      expect($popover.is(':visible')).toBe(true);
      expect($popover.find('button')).toHaveLength(4);

      $popover.find('button').eq(2).trigger('click');
      expect($data[0].style.width).toBe('50%');

      select($data.find('p')[0].lastChild, 3);
      $popover.find('button').eq(0).trigger('click');
      await save('two');
      expect($editable.find('data.ext-databasic')).toHaveLength(1);
    });

    it('specialchars should insert the chosen character', async() => {
      button(2).trigger('click');
      const $dialog = await visibleDialog();
      // the characters are bound once the dialog is shown
      await vi.waitFor(() => {
        $dialog.find('.note-specialchar-node').eq(5).trigger('click');
        expect($editable.text()).toBe('text\u00a2');
      });
      await vi.waitFor(() => expect($dialog.is(':visible')).toBe(false));
    });
  });
}
