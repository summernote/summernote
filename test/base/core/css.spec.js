import { afterEach, describe, it, expect } from 'vitest';
import $ from 'jquery';
import { getStyle, setStyle } from '@/js/core/css';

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
  ])('should set %s to %s like jQuery', (name, value) => {
    const markup = '<p style="width: 1px; line-height: 3"></p>';
    const element = $(markup)[0];
    setStyle(element, name, value);
    expect(element.outerHTML).toBe($(markup).css(name, value === undefined ? null : value)[0].outerHTML);
  });
});
