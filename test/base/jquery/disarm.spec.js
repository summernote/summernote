import { describe, it, expect } from 'vitest';
import $ from 'jquery';
import disarm from '@summernote/editor/jquery/disarm';

describe('base:jquery.disarm', () => {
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

  it('should work with a jQuery that has no htmlPrefilter', () => {
    const { htmlPrefilter } = $;
    delete $.htmlPrefilter;
    try {
      expect(clean('<p onclick="a()">x</p><i/>y')).toBe('<p>x</p><i>y</i>');
      // the self-closing tag that .html() of old versions opens up
      expect(clean('<style/><img src=x onerror=a()>')).not.toContain('onerror');
      const start = performance.now();
      clean('<a '.repeat(100000));
      clean('<a '.repeat(100000) + '>');
      expect(performance.now() - start).toBeLessThan(3000);
    } finally {
      $.htmlPrefilter = htmlPrefilter;
    }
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

  it.each([
    '<form><input name="hasAttribute"></form>',
    '<form <noscript><input name="append">c</form>',
    '<form><input name="getAttributeNames"></form>',
  ])('should not call the controls of a form: %s', (form) => {
    expect(clean(`${form}<p onclick="a()">b</p>`)).toMatch(/<p>b<\/p>$/);
  });

  it.each(['b', 'noembed'])('should not leave its marker when "<noscript" is an attribute of <%s>', (name) => {
    const result = clean(`<${name} <noscript>k</${name}><p onclick="a()">x</p>`);
    expect(result).not.toContain('data-note-');
    expect(parse(result).querySelector('p').textContent).toBe('x');
  });

  it('should take any depth of elements that hold text', () => {
    expect(clean('<xmp>'.repeat(10000) + '<b onclick="a()">')).not.toContain('onclick');
  });
});
