/**
 * Format.spec.js
 * (c) 2015~ Summernote Team
 * summernote may be freely distributed under the MIT license./
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick } from '/test/util';
import { formatCases, formatWithCSSCases, runFormatCase, textOfFormatCase } from '/test/support/format-cases';
import $ from 'jquery';
import Context from '@summernote/editor/Context';
import range from '@summernote/core/range';
import * as format from '@summernote/core/editing/Format';
import '/packages/summernote/src/styles/lite/summernote-lite';

describe('Format', () => {
  let context, editor, editable;

  function create(options = {}) {
    $('body').empty(); // important !
    const $note = $('<div><p>hello</p></div>').appendTo('body');
    context = new Context($note, $.extend({}, $.summernote.options, options));
    editor = context.modules.editor;
    editable = context.layoutInfo.editable[0];
  }

  const run = (command, value, before) => runFormatCase(editor, editable, [command, value, before]).html;

  beforeEach(() => create());

  describe.each([
    ['tags', { styleWithCSS: false }, formatCases],
    ['styles', { styleWithCSS: true }, formatWithCSSCases],
  ])('with %s', (_, options, cases) => {
    beforeEach(() => create(options));

    it.each(cases)('should do %s(%s) on %s', (...args) => {
      const { html, text } = runFormatCase(editor, editable, args);
      expect(html).toBe(args[3]);
      expect(text).toBe(textOfFormatCase(args));
    });
  });

  describe('formatBlock', () => {
    it.each(['td', 'li'])('should put a block into an empty %s', (name) => {
      editable.innerHTML = name === 'td' ? '<table><tbody><tr><td></td></tr></tbody></table>' : '<ul><li></li></ul>';
      const box = editable.querySelector(name);
      range.create(box, 0).select();
      editor.setLastRange();
      editor.formatBlock('h2');
      expect(box.innerHTML).toBe('<h2><br></h2>');
      expect(box.firstChild.contains(window.getSelection().anchorNode)).toBe(true);
    });

    it('should keep a block that is not editable', () => {
      const locked = '<div contenteditable="false">x</div>';
      editable.innerHTML = `<p>a</p>${locked}<p>b</p>`;
      range.create(editable.firstChild.firstChild, 0, editable.lastChild.firstChild, 1).select();
      editor.setLastRange();
      editor.formatBlock('h2');
      expect(editable.innerHTML).toBe(`<h2>a</h2>${locked}<h2>b</h2>`);
    });
  });

  describe('toggles', () => {
    const toggles = ['bold', 'italic', 'underline', 'strikethrough', 'superscript', 'subscript'];

    it.each(toggles)('should give back the contents when %s is pressed twice', (command) => {
      const before = '<h2>a[b</h2><ul><li>c<a href="#">d</a></li></ul><p><span style="font-size: 24px;">e</span>f]g</p>';
      run(command, null, before);
      expect(editable.innerHTML).not.toBe(before.replace(/[[\]]/g, ''));
      editor[command]();
      expect(editable.innerHTML).toBe(before.replace(/[[\]]/g, ''));
    });

    it.each(toggles)('should show %s in the toolbar state only if all of the text has it', (command) => {
      const state = () => editor.currentStyle(editable)[`font-${command}`];
      run(command, null, '<p>[ab]cd</p>');
      expect(state()).toBe(command);
      range.create(editable.querySelector('p'), 0, editable.querySelector('p'), 2).select();
      expect(state()).toBe('normal');
    });

    it('should put a line on each font size, so that it fits the text (#4790)', () => {
      expect(run('strikethrough', null, '<p>[<span style="font-size: 12px;">a</span><span style="font-size: 36px;">b</span>]</p>'))
        .toBe('<p><span style="font-size: 12px;"><strike>a</strike></span><span style="font-size: 36px;"><strike>b</strike></span></p>');
    });

    it('should not change what is locked', () => {
      expect(run('bold', null, '<p>[a<span contenteditable="false">b</span>c]</p>'))
        .toBe('<p><b>a</b><span contenteditable="false">b</span><b>c</b></p>');
    });

    it('should take <b> for bold whatever a style sheet makes of it (#4645)', () => {
      $('<style>.note-editable b { font-weight: 300; }</style>').appendTo('body');
      expect(run('bold', null, '<p>[ab]</p>')).toBe('<p><b>ab</b></p>');
      editor.bold();
      expect(editable.innerHTML).toBe('<p>ab</p>');
    });
  });

  describe('events', () => {
    it.each([
      ['bold', null, 'formatBold'],
      ['justifyRight', null, 'formatJustifyRight'],
      ['foreColor', '#ff0000', ''], // Chromium knows no type for it
      ['formatBlock', 'h2', ''],
      ['removeFormat', null, 'formatRemove'],
    ])('should send one input and one change event for %s', async(command, value, inputType) => {
      const before = '<p>[a<i>b</i>]</p>';
      const inputs = [];
      const change = vi.fn();
      await nextTick();
      editable.addEventListener('input', (event) => inputs.push(event.inputType));
      context.layoutInfo.note.on('summernote.change', change);
      const after = run(command, value, before);
      await new Promise((resolve) => setTimeout(resolve, 50));
      expect(inputs).toEqual([inputType]);
      expect(change).toHaveBeenCalledTimes(1);
      expect(change.mock.calls[0][1]).toBe(after);
    });

    it('should undo a command in one step', () => {
      editor.history.reset();
      run('bold', null, '<p>[ab]</p>');
      editor.undo();
      expect(editable.innerHTML).toBe('<p>ab</p>');
    });

    it('should not touch a selection outside the editor', () => {
      const $other = $('<p>other</p>').appendTo('body');
      range.createFromNode($other[0]).select();
      editor.applyFormat('bold');
      expect($other.html()).toBe('other');
    });
  });

  describe('unlink', () => {
    it('should remove the link around the caret', () => {
      expect(run('unlink', null, '<p>x<a href="#"><b>a|b</b>c</a>y</p>')).toBe('<p>x<b>ab</b>cy</p>');
    });
  });

  describe('fontStyling', () => {
    it('should leave one span when a size is set on a part and then on all', () => {
      run('fontSize', 24, '<p>a[b]c</p>');
      range.createFromNode(editable.querySelector('p')).select();
      editor.setLastRange();
      editor.fontSize(30);
      expect(editable.innerHTML).toBe('<p><span style="font-size: 30px;">abc</span></p>');
    });

    it('should put the size around a line, so that the line fits the text (#4790)', () => {
      expect(run('fontSize', 24, '<p><strike>[ab]</strike></p>'))
        .toBe('<p><span style="font-size: 24px;"><strike>ab</strike></span></p>');
    });

    it.each([
      ['bold', '<b><span style="font-family: Impact;">\ufeff</span></b>'],
      ['italic', '<i><span style="font-family: Impact;">\ufeff</span></i>'],
      ['underline', '<u><span style="font-family: Impact;">\ufeff</span></u>'],
    ])('should keep %s that waits for the next text (#4713)', (command, markup) => {
      run(command, null, '<p>ab|</p>');
      editor.fontName('Impact');
      expect(editable.innerHTML.replace(/["']Impact["']|&quot;/g, 'Impact')).toBe(`<p>ab${markup}</p>`);
    });

    it('should keep the format around the caret, or the end of it', () => {
      expect(run('fontSize', 24, '<p><b>a|b</b></p>'))
        .toBe('<p><b>a<span style="font-size: 24px;">\ufeff</span>b</b></p>');

      run('bold', null, '<p><b>ab|</b></p>');
      editor.fontSize(24);
      expect(editable.innerHTML).toBe('<p><b>ab</b><span style="font-size: 24px;">\ufeff</span></p>');
    });

    it('should leave a link only at its end', () => {
      expect(run('fontSize', 24, '<p><a href="#">ab|</a></p>'))
        .toBe('<p><a href="#">ab</a><span style="font-size: 24px;">\ufeff</span></p>');
      expect(run('fontSize', 24, '<p><a href="#">a|b</a></p>'))
        .toBe('<p><a href="#">a<span style="font-size: 24px;">\ufeff</span>b</a></p>');
    });
  });

  describe('createLink', () => {
    it.each([
      ['around other elements (#4733)', '<p>[a<b>b</b><span style="font-size: 24px;">c</span>]</p>',
        '<p><a href="http://a.b">a<b>b</b><span style="font-size: 24px;">c</span></a></p>'],
      ['for each paragraph', '<p>a[b</p><p>c]d</p>',
        '<p>a<a href="http://a.b">b</a></p><p><a href="http://a.b">c</a>d</p>'],
      ['instead of the one inside', '<p>[a<a href="#">b</a>c]</p>', '<p><a href="http://a.b">abc</a></p>'],
      ['and keep one with its attributes', '<p>a<a href="#" class="k">[bc]</a></p>',
        '<p>a<a href="http://a.b" class="k">bc</a></p>'],
      ['and none inside another', '<p>[a<a href="#">b]c</a></p>',
        '<p><a href="http://a.b">ab</a><a href="#">c</a></p>'],
    ])('should make one link %s', (_, before, after) => {
      run('setLastRange', null, before);
      const rng = editor.getLastRange();
      editor.createLink({ url: 'http://a.b', text: rng.toString(), range: rng });
      expect(editable.innerHTML).toBe(after);
    });
  });

  describe('isOn', () => {
    it('should not change the contents', () => {
      run('underline', null, '<p>[abc]</p>');
      const text = editable.querySelector('u').firstChild;
      const rng = range.create(text, 1, text, 2);
      expect(format.isOn(rng, 'underline')).toBe(true);
      expect(format.isOn(rng, 'bold')).toBe(false);
      expect(editable.querySelector('u').childNodes.length).toBe(1);
    });
  });
});
