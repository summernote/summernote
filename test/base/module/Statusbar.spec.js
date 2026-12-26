/**
 * Statusbar.spec.js
 * (c) 2015~ Summernote Team
 * summernote may be freely distributed under the MIT license./
 */

import { describe, it, expect, afterEach } from 'vitest';
import $ from 'jquery';
import Context from '@/js/Context';
import '@/styles/lite/summernote-lite';

describe('Statusbar', () => {
  let $editable, $codable, $statusbar;

  function createEditor(options) {
    $('body').empty(); // important !
    const $note = $('<div><p>hello</p></div>').appendTo('body');
    const context = new Context($note, $.extend({}, $.summernote.options, { height: 200 }, options));
    $editable = context.layoutInfo.editable;
    $codable = context.layoutInfo.codable;
    $statusbar = context.layoutInfo.statusbar;
  }

  function mouse(type, node, clientY) {
    node.dispatchEvent(new MouseEvent(type, { clientY, bubbles: true, cancelable: true }));
  }

  // move the mouse as much as the distance on the statusbar, and return how much the editor is resized
  function dragStatusbar(distance) {
    const top = $statusbar[0].getBoundingClientRect().top;
    mouse('mousedown', $statusbar[0], top);
    mouse('mousemove', document.body, top);
    const height = $editable.height();
    mouse('mousemove', document.body, top + distance);
    return $editable.height() - height;
  }

  afterEach(() => {
    mouse('mouseup', document.body, 0); // detach handlers from the document
  });

  it('should resize the editor until the mouse is released', () => {
    createEditor();
    expect(dragStatusbar(50)).toBeCloseTo(50, 0);

    mouse('mouseup', document.body, 0);
    const height = $editable.height();
    mouse('mousemove', document.body, 1000);
    expect($editable.height(), 'height after mouseup').toBe(height);
  });

  it('should not exceed maxHeight', () => {
    createEditor({ maxHeight: 250 });
    dragStatusbar(500);
    expect($editable.height()).toBe(250);
    expect($codable.height()).toBe(250);
  });

  // FIXME: Statusbar reads options.minheight instead of options.minHeight.
  //  - The editable is saved by its css, but the codable is not.
  it.fails('should not shrink the codable below minHeight', () => {
    createEditor({ minHeight: 100 });
    dragStatusbar(-1000);
    expect($codable.height()).toBe(100);
  });

  it('should be locked if disableResizeEditor is on', () => {
    createEditor({ disableResizeEditor: true });
    expect($statusbar.hasClass('locked')).toBe(true);
    expect(dragStatusbar(50)).toBe(0);
  });
});
