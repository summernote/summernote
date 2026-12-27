import { describe, it, expect, beforeEach, vi } from 'vitest';
import $ from 'jquery';
import Context from '@/js/Context';
import LinkPopover from '@/js/module/LinkPopover';
import '@/styles/lite/summernote-lite';
import '@/styles/lite/summernote-lite.scss';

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
