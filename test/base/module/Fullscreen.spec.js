/**
 * Fullscreen.spec.js
 * (c) 2015~ Summernote Team
 * summernote may be freely distributed under the MIT license./
 */

import { describe, it, expect } from 'vitest';
import $ from 'jquery';
import Context from '@/js/Context';
import Fullscreen from '@/js/module/Fullscreen';
import '@/styles/lite/summernote-lite';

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

  it('should keep the fullscreen height when leaving code view', () => {
    const { editor, editable } = context.layoutInfo;
    editor.appendTo('body');
    fullscreen.toggle();
    const height = editable[0].style.height;
    context.invoke('codeview.activate');
    context.invoke('codeview.deactivate');
    const restoredHeight = editable[0].style.height;
    fullscreen.toggle();
    editor.remove();
    expect(restoredHeight).to.equal(height);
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
});
