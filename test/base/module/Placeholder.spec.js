/**
 * Placeholder.spec.js
 * (c) 2015~ Summernote Team
 * summernote may be freely distributed under the MIT license./
 */

import { describe, it, assert } from 'vitest';
import $ from 'jquery';
import Context from '@summernote/editor/Context';
import '/packages/summernote/src/styles/lite/summernote-lite';

describe('Placeholder', () => {
  it('should not be initialized by placeholder attribute without inheritPlaceHolder', () => {
    var options = $.extend({}, $.summernote.options);
    var context = new Context($('<textarea placeholder="custom_placeholder"><p>hello</p></textarea>'), options);
    var $editor = context.layoutInfo.editor;

    assert.isTrue($editor.find('.note-placeholder').length === 0);
  });

  it('should be initialized by placeholder attribute with inheritPlaceHolder', () => {
    var options = $.extend({}, $.summernote.options);
    options.inheritPlaceholder = true;
    var context = new Context($('<textarea placeholder="custom_placeholder"><p>hello</p></textarea>'), options);
    var $editor = context.layoutInfo.editor;

    assert.isTrue($editor.find('.note-placeholder').length === 1);
    assert.isTrue($editor.find('.note-placeholder').html() === 'custom_placeholder');
  });

  function create(placeholder, $parent = $('<div></div>').appendTo('body')) {
    const context = new Context($('<div></div>').appendTo($parent), $.extend({}, $.summernote.options, { placeholder }));
    return { context, $placeholder: context.layoutInfo.editor.find('.note-placeholder') };
  }

  it('should be shown while the editor is empty and the code view is closed', () => {
    const { context, $placeholder } = create('write <b>here</b>');
    const isShown = () => $placeholder[0].style.display !== 'none';
    assert.equal($placeholder.html(), 'write <b>here</b>');
    assert.isTrue($placeholder.is(context.layoutInfo.editingArea.children().first()));
    assert.isTrue(isShown());
    context.invoke('codeview.toggle');
    assert.isFalse(isShown());
    context.invoke('codeview.toggle');
    assert.isTrue(isShown());
    context.code('<p>hello</p>');
    assert.isFalse(isShown());
    context.destroy();
    assert.equal($('.note-placeholder').length, 0);
  });

  it('should take nodes and run a script in the page once, as .html() does', () => {
    window.placeholderRuns = 0;
    create('a<script>window.placeholderRuns++</script>').context.destroy();
    assert.equal(window.placeholderRuns, 1);
    delete window.placeholderRuns;

    const node = $('<i>here</i>')[0];
    const { context, $placeholder } = create($(node));
    assert.equal($placeholder[0].textContent, 'here');
    context.destroy();
  });
});
