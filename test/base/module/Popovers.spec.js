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
});
