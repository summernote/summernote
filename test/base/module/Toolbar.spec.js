import { describe, it, expect, afterEach } from 'vitest';
import $ from 'jquery';
import Context from '@summernote/editor/Context';
import '/packages/summernote/src/styles/lite/summernote-lite';

describe('Toolbar', () => {
  afterEach(() => {
    window.scrollTo(0, 0);
    $('body').empty();
  });

  it('should follow the scroll even if otherStaticBar matches nothing', () => {
    $('body').empty();
    const $note = $('<div><p>hello</p></div>').appendTo('body');
    $('<div style="height: 5000px">').appendTo('body');
    const context = new Context($note, $.extend({}, $.summernote.options, {
      followingToolbar: true,
      otherStaticBar: '.missing',
      height: 2000,
    }));

    window.scrollTo(0, 500);
    context.invoke('toolbar.followScroll');

    const toolbar = context.layoutInfo.toolbar[0];
    expect(toolbar.style.position).toBe('fixed');
    expect(toolbar.style.top).toBe('0px');
    context.destroy();
  });

  describe('with a toolbarContainer', () => {
    const create = (toolbarContainer, options) => new Context(
      $('<div><p>hello</p></div>').appendTo('body'),
      $.extend({}, $.summernote.options, { toolbarContainer, toolbar: [['font', ['bold', 'codeview']]] }, options),
    );

    [
      ['a selector', () => '#bar'],
      ['an element', () => document.getElementById('bar')],
      ['a jQuery object', () => $('#bar')],
    ].forEach(([name, containerOf]) => {
      it(`should be in the container given as ${name}, also after a reset`, () => {
        $('body').html('<div id="bar"><i></i></div>');
        const context = create(containerOf());
        const toolbar = context.layoutInfo.toolbar[0];
        const bar = document.getElementById('bar');
        expect(bar.lastChild).toBe(toolbar);

        context.invoke('toolbar.updateFullscreen', true);
        expect(context.layoutInfo.editor[0].firstChild).toBe(toolbar);
        context.invoke('toolbar.updateFullscreen', false);
        expect(bar.lastChild).toBe(toolbar);

        context.reset();
        expect(bar.lastChild).toBe(toolbar);
        expect(toolbar.querySelectorAll('button')).toHaveLength(2);

        context.destroy();
        expect(document.querySelector('.note-toolbar')).toBeNull();
      });
    });

    it('should stay in the editor if there is no such container', () => {
      const context = create('.missing');
      expect(context.layoutInfo.toolbar[0].parentNode).toBe(context.layoutInfo.editor[0]);
      context.destroy();
    });

    it('should put copies that work into all but the last of several containers', () => {
      $('body').html('<div class="bar"></div><div class="bar"></div>');
      const context = create('.bar');
      const [first, last] = document.querySelectorAll('.bar');
      expect(last.children).toHaveLength(1);
      expect(last.firstChild).toBe(context.layoutInfo.toolbar[0]);

      $(first).find('.btn-codeview').first().trigger('click');
      expect(context.invoke('codeview.isActivated')).toBe(true);
      context.destroy();
    });
  });

  it('should hand jQuery objects to the ui, also empty ones', () => {
    const context = new Context($('<div><p>hello</p></div>').appendTo('body'), $.extend({}, $.summernote.options, {
      toolbar: [['view', ['bold', 'codeview']]],
    }));
    const calls = [];
    const record = (name) => ($btn, state) => calls.push([name, $btn instanceof $, $btn.length, state]);
    context.modules.toolbar.ui = { toggleBtn: record('toggleBtn'), toggleBtnActive: record('toggleBtnActive') };

    context.invoke('toolbar.updateFullscreen', false);
    context.invoke('toolbar.updateCodeview', true);
    context.invoke('toolbar.activate', true);
    expect(calls).toEqual([
      ['toggleBtnActive', true, 0, false],
      ['toggleBtnActive', true, 1, true],
      ['toggleBtn', true, 1, false],
      ['toggleBtn', true, 2, true],
    ]);
    context.destroy();
  });

  it('should drop the handlers and data of the buttons with them', () => {
    const context = new Context($('<div><p>hello</p></div>').appendTo('body'), $.extend({}, $.summernote.options));
    const $button = context.layoutInfo.toolbar.find('.note-btn-bold').data('mine', 1);
    context.destroy();
    expect($button.data('mine')).toBeUndefined();
  });
});
