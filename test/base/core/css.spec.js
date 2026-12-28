import { afterEach, describe, it, expect } from 'vitest';
import $ from 'jquery';
import { getStyle, setStyle } from '@summernote/core/css';

describe('base:core.css', () => {
  afterEach(() => {
    $('body').empty();
  });

  it('should return the computed style of an element in the page', () => {
    const $p = $('<p style="margin-left: 10%"></p>').appendTo($('<div style="width: 200px"></div>').appendTo('body'));
    expect(getStyle($p[0], 'margin-left')).toBe('20px');
    expect(getStyle($p[0], 'margin-left')).toBe($p.css('margin-left'));
  });

  it('should return the inline style of a detached element', () => {
    const $p = $('<p style="margin-left: 10%"></p>');
    expect(getStyle($p[0], 'margin-left')).toBe('10%');
    expect(getStyle($p[0], 'margin-left')).toBe($p.css('margin-left'));
    expect(getStyle($p[0], 'font-size')).toBe('');
  });

  it.each([
    ['marginLeft', 25], ['margin-left', 25], ['lineHeight', 1.5], ['line-height', '2.0'], ['fontWeight', 700],
    ['width', '50%'], ['line-height', null], ['line-height', undefined], ['width', NaN], ['width', 'wrong'], ['width', ''],
    ['width', -5], ['height', '-5px'], ['width', '20'], ['height', 0], ['width', '-3%'], ['height', 1e-7], ['marginLeft', -5],
    ['columnCount', 2], ['order', 3], ['flex-grow', 1], ['--x', 'r'], ['--x', 1],
  ])('should set %s to %s like jQuery', (name, value) => {
    const markup = '<p style="width: 1px; line-height: 3"></p>';
    const element = $(markup)[0];
    setStyle(element, name, value);
    expect(element.outerHTML).toBe($(markup).css(name, value === undefined ? null : value)[0].outerHTML);
  });

  it.each([
    ['margin-left', '+=5'], ['marginLeft', '-=5px'], ['font-size', '+=2px'], ['opacity', '-=.5'],
    ['text-indent', '+=1px'], ['font-size', '+=1em'], ['margin-left', '+=1em'], ['margin-left', '-=12pt'],
    ['margin-left', '+=1e1'], ['margin-left', '+=-5'], ['margin-left', '-=+5px'], ['margin-left', '+=5.'],
  ])('should add to %s with %s like jQuery', (name, value) => {
    ['<p>a</p>', '<p style="margin-left: 10px; line-height: 2; font-size: 20px">a</p>'].forEach((markup) => {
      const [element, expected] = [$(markup).appendTo('body')[0], $(markup).appendTo('body')];
      setStyle(element, name, value);
      expect(element.outerHTML).toBe(expected.css(name, value)[0].outerHTML);
    });
  });

  // jQuery makes 45 lines of 40 pixels and 5
  it('should add pixels to a line height', () => {
    const element = $('<p style="line-height: 2; font-size: 20px">a</p>').appendTo('body')[0];
    setStyle(element, 'line-height', '+=5');
    expect(element.style.lineHeight).toBe('45px');
  });
});
