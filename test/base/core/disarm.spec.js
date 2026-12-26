import { describe, it, expect } from 'vitest';
import disarm from '@/js/core/disarm';

describe('base:core.disarm', () => {
  const IMAGE = '<img src=x onerror=X=1>';
  const clean = (markup) => disarm(markup, () => false);
  const parse = (markup) => {
    const contents = document.createElement('div'); // of the page, where scripts run
    contents.innerHTML = markup;
    return contents;
  };

  it.each([
    ['', ''], ['', IMAGE], [IMAGE, ''],
  ])('should not take markup for its own stand-in of <noscript> (%s, %s)', (before, after) => {
    const markup = `${before}<!--<noembed data-note-noscript="">--><noembed>abc</noembed><!--</noembed>${IMAGE}-->text${after}`;
    const contents = parse(clean(markup));
    expect(contents.querySelector('[onerror]')).toBe(null);
    expect(contents.textContent).toContain('text');
  });

  it('should keep a <noscript> next to what it removes', () => {
    expect(clean('<noscript><img src="a.png"></noscript><!--<noscript>--><b onclick="a()">b</b>'))
      .toBe('<noscript><img src="a.png"></noscript><!--<noscript>--><b>b</b>');
  });

  it('should keep a comment about a handler', () => {
    expect(clean('<!-- <b onclick="a()"> --><i>a</i>')).toBe('<!-- <b onclick="a()"> --><i>a</i>');
  });

  it.each(['<a ', '<a b="', '<a b=\'', '<a b=c '])('should not take long for many open tags: %s', (tag) => {
    const start = performance.now();
    clean(tag.repeat(100000));
    expect(performance.now() - start).toBeLessThan(3000);
  });

  it('should find a handler behind many attributes', () => {
    expect(clean(`<b ${'a=b '.repeat(20000)}onclick="a()">b</b>`)).not.toContain('onclick');
  });
});
