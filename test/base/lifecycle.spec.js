import { describe, it, expect, beforeEach, vi } from 'vitest';
import $ from 'jquery';
import Context from '@/js/Context';
import LinkPopover from '@/js/module/LinkPopover';
import '@/styles/lite/summernote-lite';
import '@/styles/lite/summernote-lite.scss';

/** The number of handlers that jQuery holds for the node, also those of `summernote.*`. */
function countHandlers(node, type) {
  const events = $._data(node, 'events') || {};
  return Object.keys(events)
    .filter((key) => !type || key === type)
    .reduce((sum, key) => sum + events[key].length, 0);
}

function create(options, markup = '<div><p>hello</p></div>') {
  const $note = $(markup).appendTo('body');
  return new Context($note, $.extend({}, $.summernote.options, options));
}

beforeEach(() => {
  $('body').empty();
});

describe('The ui of a module', () => {
  it('should be the one of its own editor after a reset', () => {
    const context = create({ hint: [{ match: /x/, search: () => {} }] });
    const other = create();
    context.reset();
    Object.keys(context.modules).filter((name) => 'ui' in context.modules[name]).forEach((name) => {
      expect(context.modules[name].ui === context.ui, name).toBe(true);
    });
    context.destroy();
    other.destroy();
  });

  it('should be the last one for a context without a ui', () => {
    const popover = new LinkPopover({ options: $.summernote.options, layoutInfo: {} });
    expect(popover.ui).toBe($.summernote.ui);
  });
});

describe('Toolbar', () => {
  it('should update the buttons once for a key after a reset', () => {
    const context = create();
    context.reset();
    context.reset();
    const spy = vi.spyOn(context.modules.buttons, 'updateCurrentStyle');
    context.triggerEvent('keyup', $.Event('keyup'));
    expect(spy).toHaveBeenCalledTimes(1);
    context.destroy();
  });
});

describe('Fullscreen', () => {
  const className = 'note-fullscreen-body';

  it('should be left by a reset', () => {
    const context = create({ height: 100, maxHeight: 300 });
    const { editor, editable, codable } = context.layoutInfo;
    const { height } = editable[0].style;
    context.invoke('fullscreen.toggle');
    expect(editable[0].style.height).not.toBe(height);

    context.reset();
    expect(editor.hasClass('fullscreen')).toBe(false);
    expect($('html, body').hasClass(className)).toBe(false);
    $(window).trigger('resize');
    expect(editable[0].style.height).toBe(height);
    expect(codable[0].style.height).toBe(height);
    expect(editable[0].style.maxHeight).toBe('300px');

    context.invoke('fullscreen.toggle');
    expect($('body').hasClass(className), 'body class when opened again').toBe(true);
    context.destroy();
  });

  it('should be left by a reset from the code view', () => {
    const context = create({ height: 100 });
    const { editable } = context.layoutInfo;
    const height = editable.height();
    context.invoke('codeview.activate');
    context.invoke('fullscreen.toggle');
    context.reset();
    expect(editable.height()).toBeCloseTo(height, 0);
    context.destroy();
  });

  it('should be left by destroy', () => {
    const count = countHandlers(window, 'resize');
    const context = create();
    context.invoke('fullscreen.toggle');
    context.destroy();
    expect(countHandlers(window, 'resize')).toBe(count);
    expect($('html, body').hasClass(className)).toBe(false);
  });

  it('should be kept when another editor is destroyed', () => {
    const context = create();
    const other = create();
    context.invoke('fullscreen.toggle');
    other.destroy();
    expect($('body').hasClass(className)).toBe(true);
    context.destroy();
  });
});
