/**
 * HintPopover.spec.js
 * (c) 2015~ Summernote Team
 * summernote may be freely distributed under the MIT license./
 */

import { describe, it, expect, vi } from 'vitest';
import { nextTick } from '/test/util';
import $ from 'jquery';
import Context from '@summernote/editor/Context';
import range from '@summernote/core/range';
import env from '@summernote/core/env';
import key from '@summernote/core/key';
import '/packages/summernote/src/styles/lite/summernote-lite';

describe('HintPopover', () => {
  var $note, editor, context, $editable;

  function expectContents(context, markup) {
    expect(context.layoutInfo.editable.html()).to.equalsIgnoreCase(markup);
  }

  describe('Single word hint', () => {
    beforeEach(function() {
      $('body').empty(); // important !
      $note = $('<div><p>hello world</p></div>');
      $note.appendTo('body');

      var options = $.extend({}, $.summernote.options, {
        hint: {
          mentions: ['jayden', 'sam', 'alvin', 'david'],
          match: /\B#(\w*)$/,
          search: function(keyword, callback) {
            callback(
              $.grep(this.mentions, function(item) {
                return item.indexOf(keyword) === 0;
              }),
            );
          },
          content: function(item) {
            return '#' + item;
          },
        },
      });

      context = new Context($note, options);
      editor = context.modules.editor;
      $editable = context.layoutInfo.editable;

      // [workaround]
      //  - Safari does not popup hintpopover
      //  - IE8-11 can't create range in headless mode
      if (env.isMSIE || env.isSafari) {
        this.skip();
      }
    });

    it('should not be shown without matches', () => {
      $editable.trigger('keyup');
      expect($('.note-hint-popover').css('display')).to.equals('none');
    });

    it('should be shown when it matches the given condition', async() => {
      var textNode = $editable.find('p')[0].firstChild;
      editor.setLastRange(range.create(textNode, 5, textNode, 5).select());
      editor.insertText(' #');
      $editable.trigger('keyup');

      await nextTick();
      expect($('.note-hint-popover').css('display')).to.equals('block');
    });

    it('should select the best matched item with the given condition', async() => {
      var textNode = $editable.find('p')[0].firstChild;
      editor.setLastRange(range.create(textNode, 5, textNode, 5).select());
      editor.insertText(' #al');
      $editable.trigger('keyup');

      await nextTick();
      // alvin should be activated
      const item = $('.note-hint-popover').find('.note-hint-item');
      expect(item.text()).to.equals('alvin');
      expect(item.hasClass('active')).to.be.true;
    });

    it('should be replaced with the selected hint', async() => {
      var textNode = $editable.find('p')[0].firstChild;
      editor.setLastRange(range.create(textNode, 5, textNode, 5).select());
      editor.insertText(' #');
      $editable.trigger('keyup');

      var onChange = vi.fn();
      $note.on('summernote.change', onChange);

      await nextTick();
      var e = $.Event('keydown');
      e.keyCode = key.code.ENTER;
      $note.trigger('summernote.keydown', e);

      await nextTick();
      expectContents(context, '<p>hello #jayden world</p>');
      expect(onChange).toHaveBeenCalledOnce();
    });

    it('should move selection by pressing arrow key', async() => {
      var textNode = $editable.find('p')[0].firstChild;
      editor.setLastRange(range.create(textNode, 5, textNode, 5).select());
      editor.insertText(' #');
      $editable.trigger('keyup');

      await nextTick();
      var e = $.Event('keydown');
      e.keyCode = key.code.DOWN;
      $note.trigger('summernote.keydown', e);
      e.keyCode = key.code.ENTER;
      $note.trigger('summernote.keydown', e);

      await nextTick();
      expectContents(context, '<p>hello #sam world</p>');
    });

    it('should be undone without the typed text, and tell the change once', () => {
      const textNode = $editable.find('p')[0].firstChild;
      textNode.data = 'hello #al';
      editor.setLastRange(range.create(textNode, 9, textNode, 9).select());
      $editable.trigger('keyup');
      const onChange = vi.fn();
      $note.on('summernote.change', onChange);

      $editable.trigger($.Event('keydown', { keyCode: key.code.ENTER }));
      expect($editable.text()).toBe('hello #alvin');
      expect(onChange).toHaveBeenCalledTimes(1);
      context.invoke('editor.undo');
      expectContents(context, '<p>hello #al</p>');
      context.invoke('editor.undo');
      expectContents(context, '<p>hello world</p>');
    });
  });

  describe('Multiple words hint', () => {
    beforeEach(function() {
      $('body').empty();
      $note = $('<div><p>hello world</p></div>');
      $note.appendTo('body');

      var options = $.extend({}, $.summernote.options, {
        hintMode: 'words',
        hintSelect: 'next',
        hint: {
          mentions: [
            {
              name: 'Jayden Smith',
              url: 'http://example.org/person/jayden-smith',
            },
            {
              name: 'Peter Pan',
              url: 'http://example.org/person/peter-pan',
            },
            {
              name: 'Lorca',
              url: 'http://example.org/person/lorca',
            },
            {
              name: 'David Summer',
              url: 'http://example.org/person/david-summer',
            },
          ],
          match: /\B@([a-z ]*)/i,
          search: function(keyword, callback) {
            callback(
              $.grep(this.mentions, function(item) {
                return item.name.toLowerCase().indexOf(keyword.toLowerCase()) === 0;
              }),
            );
          },
          template: function(item) {
            return item.name;
          },
          content: function(item) {
            return $('<a>')
              .attr('href', item.url)
              .text('@' + item.name)
              .get(0);
          },
        },
      });

      context = new Context($note, options);
      editor = context.modules.editor;
      $editable = context.layoutInfo.editable;

      // [workaround]
      //  - Safari does not popup hintpopover
      //  - IE8-11 can't create range in headless mode
      if (env.isMSIE || env.isSafari) {
        this.skip();
      }
    });

    it('should select the best matched item with the given condition', async() => {
      var textNode = $editable.find('p')[0].firstChild;
      editor.setLastRange(range.create(textNode, 5, textNode, 5).select());
      editor.insertText(' @David S');
      $editable.trigger('keyup');

      await nextTick();
      // David Summer should be activated
      const item = $('.note-hint-popover').find('.note-hint-item');
      expect(item.text()).to.equals('David Summer');
      expect(item.hasClass('active')).to.be.true;
    });

    it('should render hint result with given content', async() => {
      var textNode = $editable.find('p')[0].firstChild;
      editor.setLastRange(range.create(textNode, 5, textNode, 5).select());
      editor.insertText(' @David S');
      $editable.trigger('keyup');

      await nextTick();
      // alvin should be activated
      var e = $.Event('keydown');
      e.keyCode = key.code.ENTER;
      $note.trigger('summernote.keydown', e);

      await nextTick();
      expectContents(context, '<p>hello <a href="http://example.org/person/david-summer">@David Summer</a> world</p>');
    });
  });

  describe('Items', () => {
    const items = [{ name: 'a' }, { name: 'b' }, { name: 'c' }];

    function open(options) {
      $('body').empty();
      $note = $('<div><p>hello world</p></div>').appendTo('body');
      const hint = { match: /\B#(\w*)$/, search: (keyword, callback) => callback(items), ...options };
      context = new Context($note, $.extend({}, $.summernote.options, { hint: [hint, hint] }));
      $editable = context.layoutInfo.editable;
      const textNode = $editable.find('p')[0].firstChild;
      context.modules.editor.setLastRange(range.create(textNode, 5, textNode, 5).select());
      context.modules.editor.insertText(' #');
      $editable.trigger('keyup');
      return context.modules.hintPopover;
    }

    const names = ($popover) => $popover.find('.note-hint-item').toArray().map((node) => node.innerHTML);

    it.each([
      ['markup', (item) => `<b>${item.name}</b>`],
      ['a node', (item) => $('<b>').text(item.name)[0]],
      ['a jQuery object', (item) => $('<b>').text(item.name)],
    ])('should be rendered by a template that returns %s', (name, template) => {
      const { $popover } = open({ template });
      expect(names($popover)).toEqual(['<b>a</b>', '<b>b</b>', '<b>c</b>', '<b>a</b>', '<b>b</b>', '<b>c</b>']);
    });

    it('should have their data and be selected by a jQuery object', () => {
      const popover = open({ template: ({ name }) => name, content: ({ name }) => name });
      const $items = popover.$popover.find('.note-hint-item');
      expect($items.eq(4).data('index')).toBe(1);
      expect($items.eq(4).data('item')).toBe(items[1]);
      expect(popover.nodeFromItem($items.eq(4)).data).toBe('b');

      popover.selectItem($items.eq(4));
      expect($items.filter('.active').toArray()).toEqual([$items[4]]);
    });

    it('should be reached in all groups, in both directions', () => {
      const popover = open({ template: ({ name }) => name });
      const $items = popover.$popover.find('.note-hint-item');
      const active = () => $items.index($items.filter('.active'));
      const move = (method) => $items.toArray().map(() => {
        popover[method]();
        return active();
      });
      expect(active()).toBe(0);
      expect(move('moveDown')).toEqual([1, 2, 3, 4, 5, 0]);
      expect(move('moveUp')).toEqual([5, 4, 3, 2, 1, 0]);
    });

    it('should be inserted by a click', () => {
      const popover = open({ template: ({ name }) => `<i>${name}</i>`, content: ({ name }) => name });
      popover.$popover.find('.note-hint-item i').eq(1).trigger('click');
      expect($editable.text()).toBe('hello b world');
      expect(popover.$popover.is(':visible')).toBe(false);
    });
  });

  describe('Match', () => {
    const search = (keyword, callback) => callback(['hello']);

    function type(options, text) {
      $('body').empty();
      $note = $('<div><p>hello world</p></div>').appendTo('body');
      context = new Context($note, $.extend({}, $.summernote.options, options));
      $editable = context.layoutInfo.editable;
      const textNode = $editable.find('p')[0].firstChild;
      context.modules.editor.setLastRange(range.create(textNode, 5, textNode, 5).select());
      context.modules.editor.insertText(text);
    }

    function isShownByKeyup() {
      $editable.trigger('keyup');
      return $('.note-hint-popover').is(':visible');
    }

    it.each([[/\B@(\w+)/, /\B:(\w+)/], [/\B:(\w+)/, /\B@(\w+)/]])('should skip a hint that matches only before the last words (%s, %s)', (...matches) => {
      type({ hintMode: 'words', hint: matches.map((match) => ({ match, search })) }, ' @David :smi');
      expect(isShownByKeyup()).toBe(true);
      expect(context.modules.hintPopover.lastWordRange.toString()).toBe(':smi');
    });

    it('should use the last of several hints that match in words mode', () => {
      type({ hintMode: 'words', hint: [/(\w{2,})/, /\B@(\w*)/].map((match) => ({ match, search })) }, ' @joh');
      expect(isShownByKeyup()).toBe(true);
      expect(context.modules.hintPopover.lastWordRange.toString()).toBe('@joh');
    });

    it.each(['word', 'words'])('should be shown on every keyup by a global regex in %s mode', (hintMode) => {
      type({ hintMode, hint: { match: /\B#(\w*)/g, search } }, ' #al');
      expect(isShownByKeyup(), 'first').toBe(true);
      expect(isShownByKeyup(), 'second').toBe(true);
    });
  });
});
