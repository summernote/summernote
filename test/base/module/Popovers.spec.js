/**
 * Popovers.spec.js
 * (c) 2015~ Summernote Team
 * summernote may be freely distributed under the MIT license./
 */

import { describe, it, expect } from 'vitest';
import { select } from '/test/util';
import $ from 'jquery';
import Context from '@/js/Context';
import '@/styles/lite/summernote-lite';

describe('Popovers', () => {
  let context, $editable;

  function createEditor(contents, options) {
    $('body').empty(); // important !
    const $note = $('<div></div>').html(contents).appendTo('body');
    context = new Context($note, $.extend({}, $.summernote.options, options));
    $editable = context.layoutInfo.editable;
    context.invoke('editor.focus');
  }

  function mouse(type, node) {
    node.dispatchEvent(new MouseEvent(type, { clientX: 20, clientY: 20, bubbles: true, cancelable: true }));
  }

  function isVisible(name) {
    return $(`.note-${name}-popover`).is(':visible');
  }

  describe('AirPopover', () => {
    beforeEach(() => {
      createEditor('<p>hello</p>', { airMode: true });
    });

    function selectByMouse(start, end) {
      const textNode = $editable.find('p')[0].firstChild;
      select(textNode, start, textNode, end);
      mouse('mouseup', $editable[0]);
    }

    it('should be shown on the selection only', () => {
      expect(isVisible('air'), 'visible at first').toBe(false);
      selectByMouse(1, 3);
      expect(isVisible('air'), 'visible on the selection').toBe(true);
      selectByMouse(2, 2);
      expect(isVisible('air'), 'visible on the caret').toBe(false);
    });

    it('should format the selection', () => {
      selectByMouse(1, 3);
      $('.note-air-popover .note-btn-bold').trigger('click');
      expect($editable.html()).toBe('<p>h<b>el</b>lo</p>');
    });

    it('should be hidden when the editor is disabled', () => {
      selectByMouse(1, 3);
      expect(isVisible('air'), 'visible on the selection').toBe(true);
      context.disable();
      expect(isVisible('air'), 'visible after disable').toBe(false);
    });

    it('should be placed at the pointer when a scroll shows it', () => {
      const textNode = $editable.find('p')[0].firstChild;
      mouse('mousedown', $editable[0]);
      select(textNode, 1, textNode, 3);
      $editable.trigger('scroll');
      expect(isVisible('air'), 'visible on the selection').toBe(true);
      expect($('.note-air-popover')[0].style.left).not.toBe('');
      expect($('.note-air-popover')[0].style.top).not.toBe('');
    });

    it('should not be moved by a scroll before the pointer was used', () => {
      const textNode = $editable.find('p')[0].firstChild;
      select(textNode, 1, textNode, 3);
      $editable.trigger('scroll');
      expect($('.note-air-popover')[0].style.left).toBe('');
      expect($('.note-air-popover')[0].style.top).toBe('');
    });
  });

  describe('LinkPopover', () => {
    it('should be shown on the link and unlink it', () => {
      createEditor('<p>hello <a href="https://summernote.org/">world</a></p>');
      select($editable.find('p')[0].firstChild, 1);
      mouse('mouseup', $editable[0]);
      expect(isVisible('link'), 'visible out of the link').toBe(false);

      select($editable.find('a')[0].firstChild, 2);
      mouse('mouseup', $editable[0]);
      expect(isVisible('link'), 'visible on the link').toBe(true);
      expect($('.note-link-popover a').attr('href')).toBe('https://summernote.org/');

      $('.note-link-popover .note-icon-chain-broken').closest('button').trigger('click');
      expect($editable.html()).toBe('<p>hello world</p>');
    });
  });

  describe('LinkPopover without href', () => {
    it('should not show the URL of the previous link', () => {
      createEditor('<p><a href="https://summernote.org/">world</a> <a name="top">anchor</a></p>');
      select($editable.find('a')[0].firstChild, 2);
      mouse('mouseup', $editable[0]);
      const $link = $('.note-link-popover a').first();
      expect($link.text()).toBe('https://summernote.org/');

      select($editable.find('a')[1].firstChild, 2);
      mouse('mouseup', $editable[0]);
      expect(isVisible('link')).toBe(true);
      expect($link.text()).toBe('');
      expect($link.attr('href')).toBeUndefined();
    });
  });

  describe('ImagePopover', () => {
    it('should be shown at the image without an event', () => {
      createEditor('<p><img src="data:image/png," style="width: 50px; height: 50px"></p>', { popatmouse: true });
      context.invoke('imagePopover.update', $editable.find('img')[0]);
      expect(isVisible('image')).toBe(true);
    });
  });

  describe('TablePopover', () => {
    it('should be shown on the cell and add a row', () => {
      createEditor('<table><tbody><tr><td>cell</td></tr></tbody></table>');
      const cell = $editable.find('td')[0];
      select(cell.firstChild, 1);
      mouse('mousedown', cell);
      mouse('mouseup', cell);
      expect(isVisible('table')).toBe(true);

      $('.note-table-popover .note-icon-row-below').closest('button').trigger('click');
      expect($editable.find('tr')).toHaveLength(2);
    });
  });

  describe('Handle', () => {
    it('should resize an image as one step that keeps the text typed before', () => {
      createEditor('<p>hello</p><p><img src="data:image/png," style="width: 50px; height: 50px;"></p>');
      const text = $editable.find('p')[0].firstChild;
      const image = $editable.find('img')[0];
      text.data = 'hello typed';
      const typed = $editable.html();

      mouse('mousedown', image);
      mouse('mousedown', $('.note-control-sizing')[0]);
      document.dispatchEvent(new MouseEvent('mousemove', { clientX: 200, clientY: 300, bubbles: true }));
      mouse('mouseup', document);
      expect($editable.html()).not.toBe(typed);

      context.invoke('editor.undo');
      expect($editable.html()).toBe(typed);
    });
  });
});
