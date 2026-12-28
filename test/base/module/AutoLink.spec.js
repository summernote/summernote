/**
 * AutoLink.spec.js
 * (c) 2015~ Summernote Team
 * summernote may be freely distributed under the MIT license./
 */

import { describe, it, expect, vi } from 'vitest';
import { dispatchKey, select } from '/test/util';
import $ from 'jquery';
import key from '@summernote/core/key';
import Context from '@summernote/editor/Context';
import '/packages/summernote/src/styles/lite/summernote-lite';

describe('AutoLink', () => {
  let context, $editable;

  // create an editor which has the text, and press the key at the end of it
  function typeAfter(text, keyName, { options, modifiers } = {}) {
    $('body').empty(); // important !
    const $note = $('<div></div>').append($('<p></p>').text(text)).appendTo('body');
    context = new Context($note, $.extend(true, {}, $.summernote.options, options));
    $editable = context.layoutInfo.editable;
    context.invoke('editor.focus');
    select($editable.find('p')[0].firstChild, text.length);

    dispatchKey($editable[0], 'keydown', key.code[keyName], modifiers);
    dispatchKey($editable[0], 'keyup', key.code[keyName], modifiers);
  }

  it('should link the last word by SPACE', () => {
    const onChange = vi.fn();
    typeAfter('see www.summernote.org', 'SPACE', { options: { callbacks: { onChange } } });

    const contents = '<p>see <a href="http://www.summernote.org" target="_blank">www.summernote.org</a></p>';
    expect($editable.html()).toBe(contents);
    expect(onChange.mock.lastCall[0]).toBe(contents);
  });

  it('should link the last word by ENTER', () => {
    typeAfter('https://summernote.org', 'ENTER');
    expect($editable.find('p')).toHaveLength(2);
    expect($editable.find('p').first().html())
      .toBe('<a href="https://summernote.org" target="_blank">https://summernote.org</a>');
  });

  it('should keep the scheme of the word', () => {
    ['ftp://summernote.org', 'mailto:hello@summernote.org', 'tel:123456'].forEach((url) => {
      typeAfter(url, 'SPACE');
      expect($editable.find('a').attr('href'), `link of ${url}`).toBe(url);
    });
  });

  it('should not link ordinary words', () => {
    ['summernote', 'summernote.org', '10:30'].forEach((text) => {
      typeAfter(text, 'SPACE');
      expect($editable.html()).toBe(`<p>${text}</p>`);
    });
  });

  it('should not link by the other keys', () => {
    typeAfter('www.summernote.org', 'RIGHT');
    expect($editable.html()).toBe('<p>www.summernote.org</p>');
  });

  it('should respect linkTargetBlank and showDomainOnlyForAutolink', () => {
    typeAfter('https://www.summernote.org/deep/dive', 'SPACE', {
      options: { linkTargetBlank: false, showDomainOnlyForAutolink: true },
    });
    expect($editable.html()).toBe('<p><a href="https://www.summernote.org/deep/dive">summernote.org</a></p>');
  });

  it.each([
    ['https://telegram.org/faq', 'telegram.org'],
    ['http://techcrunch.com', 'techcrunch.com'],
    ['https://mailtrap.io', 'mailtrap.io'],
    ['https://xmpp.org/about', 'xmpp.org'],
    ['ftp://ftp.summernote.org/pub', 'ftp.summernote.org'],
    ['www.telegram.org/faq', 'telegram.org'],
    ['mailto:hello@summernote.org', 'hello@summernote.org'],
    ['tel:123456', '123456'],
  ])('should show only the domain of %s', (url, text) => {
    typeAfter(url, 'SPACE', { options: { showDomainOnlyForAutolink: true } });
    expect($editable.find('a').text()).toBe(text);
  });

  it.each([
    [{ linkAddNoReferrer: true }, 'noreferrer'],
    [{ linkAddNoOpener: true }, 'noopener'],
    [{ linkAddNoReferrer: true, linkAddNoOpener: true }, 'noreferrer noopener'],
    [{ linkAddNoReferrer: true, linkAddNoOpener: true, linkTargetBlank: false }, undefined],
  ])('should set the same rel as the link dialog with %o', (options, rel) => {
    typeAfter('www.summernote.org', 'SPACE', { options });
    expect($editable.find('a')).toHaveLength(1);
    expect($editable.find('a').attr('rel')).toBe(rel);

    context.invoke('editor.createLink', { url: 'https://a.b', text: 'b', isNewWindow: context.options.linkTargetBlank });
    expect($editable.find('a[href="https://a.b"]').attr('rel')).toBe(rel);
  });

  it('should keep the typed text as it is', () => {
    typeAfter('www.summernote.org/?a=1&copy=2', 'SPACE');
    expect($editable.find('a')).toHaveLength(1);
    expect($editable.find('a').text()).toBe('www.summernote.org/?a=1&copy=2');
  });

  it('should not link a script', () => {
    ['javascript://%0aalert(1)', 'JavaScript://%0aalert(1)', 'vbscript://%0aalert(1)'].forEach((text) => {
      typeAfter(text, 'SPACE');
      expect($editable.html()).toBe(`<p>${text}</p>`);
    });
  });

  it('should link a script if the filter of the code view lets it through', () => {
    [{ codeviewFilter: false }, { codeviewFilterRegex: /<object>/g }].forEach((options) => {
      typeAfter('javascript://%0aalert(1)', 'SPACE', { options });
      expect($editable.find('a').attr('href')).toBe('javascript://%0aalert(1)');
    });
  });

  // https://github.com/summernote/summernote/issues/1759
  it('should follow the word when the key splits its text', () => {
    typeAfter('hello', 'RIGHT');
    const text = $editable.find('p')[0].firstChild;
    text.data = 'see www.summernote.org';
    select(text, text.length);
    dispatchKey($editable[0], 'keydown', key.code.SPACE);
    text.splitText(1);
    context.modules.autoLink.replace();
    expect($editable.html())
      .toBe('<p>see <a href="http://www.summernote.org" target="_blank">www.summernote.org</a></p>');
  });

  it('should use a word only once', () => {
    typeAfter('hello', 'SPACE');
    $editable.find('p')[0].firstChild.data = 'www.summernote.org';
    context.modules.autoLink.replace();
    expect($editable.find('a')).toHaveLength(0);
  });
});
