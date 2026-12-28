/**
 * Fullscreen.spec.js
 * (c) 2015~ Summernote Team
 * summernote may be freely distributed under the MIT license./
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import $ from 'jquery';
import Context from '@summernote/editor/Context';
import Fullscreen from '@summernote/editor/module/Fullscreen';
import '/packages/summernote/src/styles/lite/summernote-lite';

describe('Fullscreen', () => {
  var fullscreen, context;

  beforeEach(() => {
    var options = $.extend({}, $.summernote.options);
    context = new Context($('<div><p>hello</p></div>'), options);
    fullscreen = new Fullscreen(context);
  });

  it('should toggle fullscreen mode', () => {
    expect(fullscreen.isFullscreen()).to.be.false;
    fullscreen.toggle();
    expect(fullscreen.isFullscreen()).to.be.true;
    fullscreen.toggle();
    expect(fullscreen.isFullscreen()).to.be.false;
  });

  it('should restore the max height', () => {
    const $editable = context.layoutInfo.editable.css('max-height', '300px');
    fullscreen.toggle();
    expect($editable[0].style.maxHeight).to.equal('');
    fullscreen.toggle();
    expect($editable[0].style.maxHeight).to.equal('300px');
  });

  it('should not set a max height that was not there', () => {
    fullscreen.toggle();
    fullscreen.toggle();
    expect(context.layoutInfo.editable[0].style.maxHeight).to.equal('');
  });

  it('should resize CodeMirror', () => {
    const heights = [];
    context.layoutInfo.codable.data('cmEditor', { setSize: (width, height) => heights.push(height) });
    context.layoutInfo.editable.css('height', '150px');
    context.layoutInfo.editor.appendTo('body');
    fullscreen.toggle();
    const height = $(window).height() - context.layoutInfo.toolbar.outerHeight();
    fullscreen.toggle();
    context.layoutInfo.editor.remove();
    expect(heights).to.deep.equal([height, '150px']);
  });

  it('should restore the height while the code view is active', () => {
    const { editor, editable } = context.layoutInfo;
    editor.appendTo('body');
    editable.css({ boxSizing: 'border-box', padding: '10px', height: '150px' });
    context.invoke('codeview.activate');
    fullscreen.toggle();
    fullscreen.toggle();
    editor.remove();
    expect(editable[0].style.height).to.equal('150px');
  });

  describe('with its editor in the page', () => {
    let editor, editable, codable;

    beforeEach(() => {
      ({ editor, editable, codable } = context.layoutInfo);
      $('<div style="height: 400px"></div>').append(editor).appendTo('body');
    });

    afterEach(() => {
      editor.parent().remove();
    });

    it('should keep the fullscreen height when leaving code view', () => {
      fullscreen.toggle();
      context.invoke('codeview.activate');
      fullscreen.resizeTo({ h: 300 });
      context.invoke('codeview.deactivate');
      const height = editable[0].style.height;
      fullscreen.toggle();
      expect(height).to.equal('300px');
    });

    [
      ['height', 'padding: 10px; border: 1px solid'],
      ['height of a border box', 'box-sizing: border-box; padding: 10px; border: 1px solid'],
      ['height in percent', 'padding: 10px'],
    ].forEach(([name, style]) => {
      ['shown', 'hidden', 'in a hidden parent', 'hidden in a hidden parent'].forEach((state) => {
        it(`should restore the ${name} of a style sheet, ${state}`, () => {
          const height = name.endsWith('percent') ? '50%' : '150.5px';
          const $style = $(`<style>.note-editor .note-editing-area { height: 300px } .note-editor .note-editable { height: ${height} }</style>`).appendTo('head');
          editable.attr('style', style + (state.startsWith('hidden') ? '; display: none' : ''));
          editor.parent().toggle(!state.endsWith('parent'));
          const expected = editable.css('height');
          fullscreen.toggle();
          fullscreen.toggle();
          $style.remove();
          expect(editable[0].style.height).to.equal(expected);
        });
      });
    });

    it('should set heights like jQuery does', () => {
      const $expected = $('<div></div>');
      [100, '200', '50%', -5, '-5px', '', 30.5, 'auto', NaN, undefined, null].forEach((h) => {
        [editable, codable, $expected].forEach(($node) => $node[0].style.height = '10px');
        fullscreen.resizeTo({ h });
        $expected.css('height', h);
        expect([editable[0].style.height, codable[0].style.height], String(h))
          .to.deep.equal([$expected[0].style.height, $expected[0].style.height]);
      });
    });

    it('should mark the html and the body', () => {
      fullscreen.toggle();
      expect($('html, body').filter('.note-fullscreen-body').length).to.equal(2);
      fullscreen.toggle();
      expect($('.note-fullscreen-body').length).to.equal(0);
    });
  });

  it('should keep the height without a toolbar', () => {
    const air = new Context($('<div><p>hello</p></div>'), $.extend({}, $.summernote.options, { airMode: true }));
    const { editable } = air.layoutInfo;
    editable.css('height', '150px');
    air.invoke('fullscreen.toggle');
    expect(editable[0].style.height).to.equal('150px');
    air.invoke('fullscreen.toggle');
    expect(editable[0].style.height).to.equal('150px');
  });

  it('should leave the height alone if a site made it fullscreen', () => {
    context.layoutInfo.editor.addClass('fullscreen');
    context.layoutInfo.editable.css({ height: '150px', maxHeight: '300px' });
    fullscreen.toggle();
    expect(fullscreen.isFullscreen()).to.be.false;
    expect(context.layoutInfo.editable[0].style.height).to.equal('150px');
    expect(context.layoutInfo.editable[0].style.maxHeight).to.equal('300px');
  });
});
