/**
 * AutoReplace.spec.js
 * (c) 2015~ Summernote Team
 * summernote may be freely distributed under the MIT license./
 */

import { describe, it, expect, vi } from 'vitest';
import { dispatchKey, select } from '/test/util';
import $ from 'jquery';
import key from '@summernote/core/key';
import Context from '@summernote/editor/Context';
import '/packages/summernote/src/styles/lite/summernote-lite';

describe('AutoReplace', () => {
  let $editable, match, context;

  // create an editor which has the text, and press the key at the end of it
  function typeAfter(text, keyCode, char) {
    $('body').empty(); // important !
    const $note = $(`<div><p>${text}</p></div>`).appendTo('body');
    match = vi.fn((keyword, callback) => callback({ omw: 'on my way' }[keyword]));
    context = new Context($note, $.extend({}, $.summernote.options, { replace: { match } }));
    $editable = context.layoutInfo.editable;
    context.invoke('editor.focus');
    select($editable.find('p')[0].firstChild, text.length);

    dispatchKey($editable[0], 'keydown', keyCode, { key: char });
    dispatchKey($editable[0], 'keyup', keyCode, { key: char });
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

  it('should replace by punctuation marks', () => {
    [[190, '.'], [188, ','], [186, ';'], [59, ';'], [191, '/']].forEach(([keyCode, char]) => {
      typeAfter('omw', keyCode, char);
      expect($editable.text(), char).toBe('on my way');
    });
  });

  it.each([
    ['an element', () => $('<select><option>on my way</option></select>')[0]],
    ['a jQuery object', () => $('<select><option>on my way</option></select>')],
  ])('should take %s as an answer', (name, create) => {
    typeAfter('x', key.code.RIGHT);
    match.mockImplementation((keyword, callback) => callback(create()));
    dispatchKey($editable[0], 'keydown', key.code.SPACE);
    dispatchKey($editable[0], 'keyup', key.code.SPACE);
    expect($editable.html()).toBe('<p><select><option>on my way</option></select></p>');
  });

  it('should keep the word for an empty jQuery object', () => {
    typeAfter('x', key.code.RIGHT);
    match.mockImplementation((keyword, callback) => callback($()));
    dispatchKey($editable[0], 'keydown', key.code.SPACE);
    dispatchKey($editable[0], 'keyup', key.code.SPACE);
    expect($editable.html()).toBe('<p>x</p>');
  });

  it('should ignore an answer that comes after the module was removed', () => {
    typeAfter('omw', key.code.SPACE);
    const text = $editable.find('p')[0].firstChild;
    text.data = 'omw';
    select(text, 3);
    match.mockImplementation(() => {});
    dispatchKey($editable[0], 'keydown', key.code.SPACE);
    dispatchKey($editable[0], 'keyup', key.code.SPACE);
    const [keyword, callback] = match.mock.calls[1];
    expect(keyword).toBe('omw');

    context.removeModule('autoReplace');
    callback('on my way');
    expect($editable.text()).toBe('omw');
  });

  it('should take an answer while the next key is down', () => {
    typeAfter('x', key.code.RIGHT);
    const answers = [];
    match.mockImplementation((keyword, callback) => answers.push(() => callback({ omw: 'on my way' }[keyword])));
    $editable.html('<p>omw</p>');
    const text = $editable.find('p')[0].firstChild;
    select(text, 3);
    dispatchKey($editable[0], 'keydown', 190, { key: '.' });
    text.appendData('.');
    select(text, 4);
    dispatchKey($editable[0], 'keyup', 190, { key: '.' });

    dispatchKey($editable[0], 'keydown', key.code.SPACE);
    answers[0]();
    dispatchKey($editable[0], 'keyup', key.code.SPACE);
    answers.slice(1).forEach((answer) => answer());
    expect($editable.text()).toBe('on my way.');
  });

  it('should not take a letter for a punctuation mark', () => {
    typeAfter('omw', 186, '\u00fc'); // the semicolon key on a German keyboard
    expect(match).not.toHaveBeenCalled();
  });

  it('should be undone without the typed text, and tell the change once', () => {
    typeAfter('hello', key.code.RIGHT);
    const text = $editable.find('p')[0].firstChild;
    text.data = 'hello omw';
    select(text, text.length);
    dispatchKey($editable[0], 'keydown', key.code.SPACE);
    const onChange = vi.fn();
    context.$note.on('summernote.change', (event, contents) => onChange(contents));
    dispatchKey($editable[0], 'keyup', key.code.SPACE);
    expect(onChange.mock.calls).toEqual([['<p>hello on my way</p>']]);

    context.invoke('editor.undo');
    expect($editable.html()).toBe('<p>hello omw</p>');
  });
});
