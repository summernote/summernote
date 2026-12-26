import { describe, it, expect, afterEach } from 'vitest';
import $ from 'jquery';
import Context from '@/js/Context';
import '@/styles/lite/summernote-lite';

describe('Toolbar', () => {
  afterEach(() => {
    window.scrollTo(0, 0);
    $('body').empty();
  });

  it('should follow the scroll even if otherStaticBar matches nothing', () => {
    $('body').empty();
    const $note = $('<div><p>hello</p></div>').appendTo('body');
    $('<div style="height: 5000px">').appendTo('body');
    const context = new Context($note, $.extend({}, $.summernote.options, {
      followingToolbar: true,
      otherStaticBar: '.missing',
      height: 2000,
    }));

    window.scrollTo(0, 500);
    context.invoke('toolbar.followScroll');

    const toolbar = context.layoutInfo.toolbar[0];
    expect(toolbar.style.position).toBe('fixed');
    expect(toolbar.style.top).toBe('0px');
    context.destroy();
  });
});
