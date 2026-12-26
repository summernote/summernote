/**
 * AutoReplace.spec.js
 * (c) 2015~ Summernote Team
 * summernote may be freely distributed under the MIT license./
 */

import { describe, it, expect, vi } from 'vitest';
import { dispatchKey, select } from '/test/util';
import $ from 'jquery';
import key from '@/js/core/key';
import Context from '@/js/Context';
import '@/styles/lite/summernote-lite';

describe('AutoReplace', () => {
  let $editable, match;

  // create an editor which has the text, and press the key at the end of it
  function typeAfter(text, keyCode) {
    $('body').empty(); // important !
    const $note = $(`<div><p>${text}</p></div>`).appendTo('body');
    match = vi.fn((keyword, callback) => callback({ omw: 'on my way' }[keyword]));
    const context = new Context($note, $.extend({}, $.summernote.options, { replace: { match } }));
    $editable = context.layoutInfo.editable;
    context.invoke('editor.focus');
    select($editable.find('p')[0].firstChild, text.length);

    dispatchKey($editable[0], 'keydown', keyCode);
    dispatchKey($editable[0], 'keyup', keyCode);
  }

  it('should replace the matched last word', () => {
    typeAfter('I am omw', key.code.SPACE);
    expect(match.mock.calls.map(([keyword]) => keyword)).toEqual(['omw']);
    expect($editable.text()).toBe('I am on my way');
  });

  it('should keep the word without match', () => {
    typeAfter('omw hello', key.code.SPACE);
    expect(match.mock.calls.map(([keyword]) => keyword)).toEqual(['hello']);
    expect($editable.html()).toBe('<p>omw hello</p>');
  });

  it('should not look for a match by the other keys', () => {
    typeAfter('omw', key.code.RIGHT);
    expect(match).not.toHaveBeenCalled();
  });

  // FIXME: AutoReplace uses PERIOD, COMMA and SEMICOLON, but core/key does not have their codes.
  it.fails('should replace by punctuation marks', () => {
    typeAfter('omw', 190); // period
    expect($editable.text()).toBe('on my way');
  });
});
