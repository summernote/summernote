import { describe, it, expect } from 'vitest';
import { findLineStart } from '@summernote/core/lineEnd';

describe('findLineStart', () => {
  const newline = '<br class="Apple-interchange-newline">';

  [
    ['Chromium', `<meta charset='utf-8'><p style="color: red">a</p>${newline}`],
    ['Chromium on Windows', `<html>\r\n<body>\r\n<!--StartFragment--><p>a</p>${newline}<!--EndFragment-->\r\n</body>\r\n</html>`],
    ['Chromium before an empty line', '<meta charset=\'utf-8\'><p>a</p><p><br style="color: red">'],
    ['Firefox', '<p>a</p><p></p>'],
    ['Firefox on Windows', '<html><body>\n<!--StartFragment--><p>a</p><p></p><!--EndFragment-->\n</body>\n</html>'],
    ['a line with a filler', `<p>a<br></p>${newline}`],
  ].forEach(([name, markup]) => {
    it(`should find it behind a paragraph from ${name}`, () => {
      expect(findLineStart(markup)).to.equal('paragraph');
    });
  });

  [
    `<p>a</p><p>b</p>${newline}`, `<h1>a</h1>${newline}`, `<ul><li>a</li></ul>${newline}`,
    '<li>a</li><li></li>', '<blockquote><p>a</p><p></p></blockquote>',
  ].forEach((markup) => {
    it(`should find it behind other contents: ${markup}`, () => {
      expect(findLineStart(markup)).to.equal('other');
    });
  });

  [
    '', 'a', '<p>a</p>', '<p>a</p><p>b</p>', '<p>a</p><p><br></p>', 'a<br>', '<p>a</p><br>', '<p></p>', newline,
    `<p>a</p><p><br></p>${newline}`, '<p>a</p><p><br></p><p></p>', '<table><tbody><tr><td>a</td><td></td></tr></tbody></table>',
  ].forEach((markup) => {
    it(`should not find it in ${markup || 'nothing'}`, () => {
      expect(findLineStart(markup)).to.equal(null);
    });
  });
});
