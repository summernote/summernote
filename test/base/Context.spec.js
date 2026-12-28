/**
 * Context.spec.js
 * (c) 2015~ Summernote Team
 * summernote may be freely distributed under the MIT license./
 */

import { describe, it, expect, vi } from 'vitest';
import $ from 'jquery';
import env from '@summernote/core/env';
import Context from '@summernote/editor/Context';
import 'bootstrap';
import '/packages/summernote/src/styles/lite/summernote-lite';

describe('Context lifecycle', () => {
  it('should be initialized without calling callback', () => {
    var spy = vi.fn();
    var $note = $('<div><p>hello</p></div>');
    $note.on('summernote.change', spy);

    var context = new Context($note, $.summernote.options);
    expect(spy).not.toHaveBeenCalled();

    // [workaround]
    //  - IE8-11 can't create range in headless mode
    if (!env.isMSIE) {
      context.invoke('insertText', 'hello');
      expect(spy).toHaveBeenCalled();
    }
  });

  it('should preserve user events handler after destroy', () => {
    var spy = vi.fn();
    var $note = $('<div><p>hello</p></div>');
    $note.on('click', spy);

    var context = new Context($note, $.summernote.options);
    context.destroy();

    $note.trigger('click');
    expect(spy).toHaveBeenCalled();
  });
});

describe('Context', () => {
  var context;
  beforeEach(() => {
    context = new Context($('<div><p>hello</p></div>'), $.summernote.options);
  });

  it('should get or set contents with code', () => {
    expect(context.code()).to.equalsIgnoreCase('<p>hello</p>');
    context.code('<p>hello2</p>');
    expect(context.code()).to.equalsIgnoreCase('<p>hello2</p>');
  });

  it('should enable or disable editor', () => {
    expect(context.isDisabled()).to.be.false;
    context.disable();
    expect(context.isDisabled()).to.be.true;
    context.enable();
    expect(context.isDisabled()).to.be.false;
  });

  it('should leave the first contents to the editor module', () => {
    let html;
    const Editor = $.summernote.options.modules.editor;
    class OwnEditor extends Editor {
      initialize() {
        html = this.$editable.html();
        super.initialize();
      }
    }
    const modules = $.extend({}, $.summernote.options.modules, { editor: OwnEditor });
    context = new Context($('<div><p>hello</p></div>'), $.extend({}, $.summernote.options, { modules }));
    expect(html).toBe('');
    expect(context.code()).toBe('<p>hello</p>');
  });

  it('should preserve disabled status after reset', () => {
    expect(context.isDisabled()).to.be.false;
    context.disable();
    expect(context.isDisabled()).to.be.true;
    context.reset();
    expect(context.isDisabled()).to.be.true;
  });

  it('should return undefined when invoking what is not a method', () => {
    expect(context.invoke('options')).to.equal(undefined);
    expect(context.invoke('lastRange')).to.equal(undefined);
    expect(context.invoke('editor.options')).to.equal(undefined);
    expect(context.invoke('unknown')).to.equal(undefined);
  });

  describe('reset', () => {
    const emptyPara = '<p><br></p>';

    [
      { name: 'a div', markup: '<div><p>hello</p></div>' },
      { name: 'a textarea', markup: '<textarea>&lt;p&gt;hello&lt;/p&gt;</textarea>' },
      { name: 'a div in air mode', markup: '<div><p>hello</p></div>', options: { airMode: true } },
      { name: 'a textarea in air mode', markup: '<textarea>&lt;p&gt;hello&lt;/p&gt;</textarea>', options: { airMode: true } },
    ].forEach(({ name, markup, options }) => {
      describe(`of ${name}`, () => {
        let $note, onChange;

        beforeEach(() => {
          onChange = vi.fn();
          $('body').empty();
          $note = $(markup).appendTo('body');
          context = new Context($note, $.extend({}, $.summernote.options, options, {
            placeholder: 'write here',
            callbacks: { onChange },
          }));
          context.invoke('insertText', 'typed');
          onChange.mockClear();
        });

        function expectEmpty() {
          expect(context.code()).toBe(emptyPara);
          expect(context.layoutInfo.editable.html()).toBe(emptyPara);
          expect(onChange).toHaveBeenCalled();
          onChange.mock.calls.forEach(([contents]) => expect(contents).toBe(emptyPara));
          if ($note.is('textarea')) {
            expect($note.val()).toBe(emptyPara);
          }
        }

        it('should clear the contents', () => {
          context.reset();
          expectEmpty();
          expect(context.layoutInfo.editingArea.find('.note-placeholder').css('display')).toBe('block');
        });

        it('should clear the contents of a disabled editor', () => {
          context.disable();
          context.reset();
          expectEmpty();
          expect(context.isDisabled()).toBe(true);
        });

        it('should clear the contents and close the code view', () => {
          context.invoke('codeview.activate');
          context.layoutInfo.codable.val('<p>source</p>');
          context.reset();
          expectEmpty();
          expect(context.invoke('codeview.isActivated')).toBe(false);
        });

        it('should start a new undo history', () => {
          context.reset();
          context.invoke('undo');
          expect(context.code()).toBe(emptyPara);

          context.invoke('insertText', 'new');
          context.invoke('undo');
          expect(context.code()).toBe(emptyPara);
          context.invoke('undo');
          expect(context.code()).toBe(emptyPara);
        });

        it('should stay empty after destroy', () => {
          context.reset();
          context.destroy();
          expect($note.is('textarea') ? $note.val() : $note.html()).toBe(emptyPara);
        });
      });
    });

    it('should leave the source element as it is until destroy, like code', () => {
      context.code('<p>new</p>');
      expect(context.$note.html()).toBe('<p>hello</p>');
      context.reset();
      expect(context.$note.html()).toBe('<p>hello</p>');
    });
  });
});
