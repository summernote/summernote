/**
 * accessibleName.spec.js
 * (c) 2015~ Summernote Team
 * summernote may be freely distributed under the MIT license./
 */

import { describe, it, expect } from 'vitest';
import $ from 'jquery';
import '/packages/summernote/src/styles/lite/summernote-lite';

describe('Accessible name of the editing area', () => {
  beforeEach(() => {
    $('body').empty(); // important !
  });

  afterEach(() => {
    delete $.summernote.plugins.naming;
    delete $.summernote.lang['xx-XX'];
  });

  /** Create an editor on `#note` in the markup and return its editing area. */
  function create(markup, options) {
    $('body').html(markup);
    return $('#note').summernote(options).data('summernote').layoutInfo.editable;
  }

  it('should be a string of the language file by default', () => {
    expect(create('<div id="note"></div>').attr('aria-label')).toBe('Rich Text Editor');

    $.summernote.lang['xx-XX'] = { options: { editor: '"<b>x</b>' } };
    expect(create('<div id="note"></div>', { lang: 'xx-XX' }).attr('aria-label')).toBe('"<b>x</b>');
    $.summernote.lang['xx-XX'] = { options: {} };
    expect(create('<div id="note"></div>', { lang: 'xx-XX' }).attr('aria-label')).toBe('Rich Text Editor');
  });

  it('should be the label of the element', () => {
    const $editable = create('<label for="note"> The\n <b>"body"</b> &lt;i&gt; </label><textarea id="note"></textarea>');
    expect($editable.attr('aria-label')).toBe('The "body" <i>');
  });

  it('should be all labels of the element', () => {
    const $editable = create('<label for="note">Body</label><label for="note">(required)</label><textarea id="note"></textarea>');
    expect($editable.attr('aria-label')).toBe('Body (required)');
  });

  it('should leave the contents out of a label around the element', () => {
    const $editable = create('<label>Body <span aria-hidden="true">*</span><textarea id="note">text</textarea></label>');
    expect($editable.attr('aria-label')).toBe('Body');
  });

  it('should be the default if the label is empty', () => {
    const $editable = create('<label><textarea id="note">text</textarea></label>');
    expect($editable.attr('aria-label')).toBe('Rich Text Editor');
  });

  it('should prefer aria-label to the label', () => {
    const $editable = create('<label for="note">Label</label><textarea id="note" aria-label="Name"></textarea>');
    expect($editable.attr('aria-label')).toBe('Name');
  });

  it('should refer to the same elements as the aria-labelledby of the element', () => {
    const $editable = create('<p id="a">A</p><textarea id="note" aria-labelledby="a" aria-label="Name"></textarea>');
    expect($editable.attr('aria-labelledby')).toBe('a');
    // Used by the browser if no element has the id.
    expect($editable.attr('aria-label')).toBe('Name');
  });

  it('should not replace the name given by a plugin', () => {
    $.summernote.plugins.naming = function(context) {
      this.initialize = () => context.layoutInfo.editable.attr('aria-label', 'Plugin');
    };
    const $editable = create('<p id="a">A</p><textarea id="note" aria-labelledby="a"></textarea>');
    expect($editable.attr('aria-label')).toBe('Plugin');
    expect($editable.attr('aria-labelledby')).toBeUndefined();
  });

  it.each(['aria-label', 'aria-labelledby', 'title'])('should not replace the %s given in onInit', (name) => {
    const $editable = create('<p id="a">A</p><textarea id="note" aria-labelledby="a" aria-label="Name"></textarea>', {
      callbacks: { onInit: ({ editable }) => editable.attr(name, 'site') },
    });
    const names = ['aria-label', 'aria-labelledby', 'title'].filter((attr) => $editable.attr(attr));
    expect(names).toEqual([name]);
    expect($editable.attr(name)).toBe('site');
  });

  it('should replace an empty name', () => {
    const $editable = create('<textarea id="note" aria-label="Body"></textarea>', {
      callbacks: { onInit: ({ editable }) => editable.attr({ title: '', 'aria-label': ' ' }) },
    });
    expect($editable.attr('aria-label')).toBe('Body');
  });

  it('should name each editor of a page', () => {
    $('body').html('<label for="a">A</label><textarea id="a"></textarea><label for="b">B</label><textarea id="b"></textarea>');
    $('textarea').summernote();
    expect($('.note-editable').toArray().map((node) => node.getAttribute('aria-label'))).toEqual(['A', 'B']);
  });

  it('should keep the name after reset and leave the page as it was after destroy', () => {
    const markup = '<label for="note">Body</label><textarea id="note" aria-describedby="x"></textarea>';
    const $editable = create(markup);
    $('#note').summernote('reset');
    expect($editable.attr('aria-label')).toBe('Body');
    expect($('#note').summernote('code')).toBe('<p><br></p>');

    $('#note').summernote('code', '');
    $('#note').summernote('destroy');
    // Hiding and showing the element leaves an empty style.
    expect($('body').html().replace(' style=""', '')).toBe(markup);
  });
});
