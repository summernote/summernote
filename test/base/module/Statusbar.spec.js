/**
 * Statusbar.spec.js
 * (c) 2015~ Summernote Team
 * summernote may be freely distributed under the MIT license./
 */

import { describe, it, expect, afterEach } from 'vitest';
import $ from 'jquery';
import Context from '@summernote/editor/Context';
import '/packages/summernote/src/styles/lite/summernote-lite';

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

  it('should not shrink the codable below minHeight', () => {
    createEditor({ minHeight: 100 });
    dragStatusbar(-1000);
    expect($codable.height()).toBe(100);
  });

  it('should be locked if disableResizeEditor is on', () => {
    createEditor({ disableResizeEditor: true });
    expect($statusbar.hasClass('locked')).toBe(true);
    expect(dragStatusbar(50)).toBe(0);
  });

  it('should resize by the position in the window of a scrolled page', () => {
    createEditor();
    $('<div style="height: 1000px"></div>').prependTo('body');
    $('<div style="height: 3000px"></div>').appendTo('body');
    window.scrollTo(0, 900);
    const { top } = $editable[0].getBoundingClientRect();
    mouse('mousedown', $statusbar[0], 0);
    mouse('mousemove', document.body, top + 24 + 150);
    expect($editable.height()).toBeCloseTo(150, 0);
    // the code view is hidden, and so at the top of the page
    expect($codable.height()).toBeCloseTo(Math.round(top) + 24 + 150 + 900 - 24, 0);
    window.scrollTo(0, 0);
  });

  it('should not set a height that is not a number', () => {
    createEditor();
    const { height } = $editable[0].style;
    mouse('mousedown', $statusbar[0], 0);
    $(document).trigger('mousemove');
    expect($editable[0].style.height).toBe(height);
  });

  it('should listen to a mousedown that a site triggers', () => {
    createEditor();
    const event = $.Event('mousedown');
    $statusbar.trigger(event);
    expect(event.isDefaultPrevented()).toBe(true);
  });
});
