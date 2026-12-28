import { describe, it, expect, beforeEach } from 'vitest';
import cleanOffice, { cleanPage } from '@summernote/core/cleanPaste';
import * as clipboard from '../../support/clipboard';

const word = (body, head = '') => `<html xmlns:o="urn:schemas-microsoft-com:office:office"><head>${head}</head><body>${body}</body></html>`;
const item = (list, marker, text) => `<p class=MsoListParagraph style='mso-list:${list}'><span style='mso-list:Ignore'>${marker}<span>&nbsp;&nbsp; </span></span>${text}</p>`;

describe('cleanPaste', () => {
  beforeEach(() => {
    window.executed = false;
  });

  describe('cleanOffice', () => {
    [
      ['Word for Windows', clipboard.wordWindows, clipboard.wordCleaned],
      ['Word for Mac', clipboard.wordMac, clipboard.wordCleaned],
      ['Excel', clipboard.excel, clipboard.excelCleaned],
      ['Google Docs', clipboard.googleDocs, clipboard.googleDocsCleaned],
      ['a part of a line in Google Docs', clipboard.googleDocsText, 'some <b>words</b>'],
    ].forEach(([name, markup, expected]) => {
      it(`should keep what the HTML of ${name} means`, () => {
        expect(cleanOffice(markup).innerHTML).toBe(expected);
      });
    });

    it('should leave HTML of other origins alone', () => {
      [clipboard.webPage, '<p class="MsoNormal">pasted before</p>', 'text', ''].forEach((markup) => {
        expect(cleanOffice(markup), markup).toBeNull();
      });
    });

    [
      ['a list that goes on after a paragraph', item('l0 level1 lfo1', '3.', 'c'), '<ol start="3"><li>c</li></ol>'],
      ['letters without a list definition', item('l0 level1 lfo1', 'b)', 'b') + item('l0 level1 lfo1', 'c)', 'c'), '<ol><li>b</li><li>c</li></ol>'],
      ['a list that starts at a deep level', item('l0 level3 lfo1', '·', 'a') + item('l0 level1 lfo1', '·', 'b'), '<ul><li>a</li></ul><ul><li>b</li></ul>'],
      ['a list that skips a level', item('l0 level1 lfo1', '·', 'a') + item('l0 level3 lfo1', '§', 'b'), '<ul><li>a<ul><li>b</li></ul></li></ul>'],
      ['bullets after numbers', item('l0 level1 lfo1', '1.', 'a') + item('l1 level1 lfo2', '·', 'b'), '<ol><li>a</li></ol><ul><li>b</li></ul>'],
      ['the lines of other blocks', '<section>a<figure><figcaption>b</figcaption>c</figure></section><dl><dt>d</dt><dd>e</dd></dl>', '<p>a</p><p>b</p><p>c</p><p>d</p><p>e</p>'],
      ['a numbered heading', '<h1 style="mso-list:l0 level1 lfo1"><span style="mso-list:Ignore">1.<span>&nbsp;&nbsp; </span></span>Title</h1>', '<h1>1. Title</h1>'],
      ['the hidden text and the comments of a document', '<p>a<span style="display:none">b</span><span style="mso-special-character:comment"><a>[AB1]</a></span></p><p>c</p>' +
        '<div style="mso-element:comment-list"><p>comment</p></div>', '<p>a</p><p>c</p>'],
      ['a bookmark and a link to it', '<p><a name="_Toc1">a</a> <a href="#_Toc1">b</a></p><p>c</p>', '<p>a b</p><p>c</p>'],
      ['text from right to left', '<p dir=RTL style="text-align:right">a</p><p dir=RTL style="text-align:left">b</p>', '<p dir="rtl">a</p><p dir="rtl" style="text-align: left;">b</p>'],
      ['a line with a block in it', '<b><p>a</p>b<p>c</p></b>', '<p><b>a</b></p><p><b>b</b></p><p><b>c</b></p>'],
      ['one paragraph', '<p class=MsoNormal>text<o:p></o:p></p>', 'text'],
      ['one paragraph that is not plain', '<p align=center>text</p>', '<p style="text-align: center;">text</p>'],
      ['blank lines of an application in front and after', '\r\n<p>a</p>\r\n<p>b</p>\r\n<br>\r\n', '<p>a</p><p>b</p>'],
      ['the settings of a document', '<xml><w:View>Normal</w:View></xml><p>a</p><p>b</p>', '<p>a</p><p>b</p>'],
      ['paragraphs in a cell', '<table><tr><td><p>a</p><p>b</p></td></tr></table>', '<table><tbody><tr><td><p>a</p><p>b</p></td></tr></tbody></table>'],
      ['preformatted text', '<pre>a\n  b</pre><p>c</p>', '<pre>a\n  b</pre><p>c</p>'],
    ].forEach(([name, body, expected]) => {
      it(`should clean ${name}`, () => {
        expect(cleanOffice(word(body)).innerHTML).toBe(expected);
      });
    });

    it('should write nothing that has to be cleaned again', () => {
      ['wordWindows', 'excel', 'googleDocs'].forEach((name) => {
        const { innerHTML } = cleanOffice(clipboard[name]);
        expect(innerHTML).not.toMatch(/mso|<o:|class=|font-|<!--|id=|data-/i);
        expect(cleanOffice(word(innerHTML)).innerHTML).toBe(innerHTML);
      });
    });
  });

  it('should write the style sheets of a page into its elements', () => {
    const { innerHTML } = cleanPage('<style>p { color: red } .b { font-weight: bold; color: blue }</style><p>a</p><p class="b" style="font-style: italic">b</p>');

    expect(innerHTML).toBe('<p style="color: red;">a</p><p class="b" style="font-style: italic; font-weight: bold; color: blue;">b</p>');
  });

  [
    ['an id', '#x { color: red }', 'color: red;'],
    ['the more specific rule', '.b { color: red } p { color: blue }', 'color: red;'],
    ['the more specific of several selectors', 'p, #x { color: red } .b { color: blue }', 'color: red;'],
    ['nested lists of selectors', ':is(p, :not(.x, .y)) { color: red }', 'color: red;'],
    ['a comma in an attribute', 'p:not([title="),("]), .y { color: red }', 'color: red;'],
    ['nothing for an escaped comma', 'p { color: red } .x\\,p { color: blue }', 'color: red;'],
    ['the later rule', 'p { color: red } p { color: blue }', 'color: blue;'],
    ['an important rule', 'p { color: red !important } .b { color: blue }', 'color: red !important;'],
  ].forEach(([name, rules, style]) => {
    it(`should apply ${name} of a style sheet`, () => {
      expect(cleanPage(`<style>${rules}</style><p id="x" class="b">a</p>`).innerHTML).toBe(`<p class="b" style="${style}">a</p>`);
    });
  });

  it('should clean a page with controls that hide the properties of their form', () => {
    expect(cleanPage('<style>form { color: red }</style><form><input name="style">a</form>').innerHTML).toBe('a');
  });

  [
    ['roman-upper', 'IV.', 'I', 4], ['roman-lower', 'xlii.', 'i', 42], ['alpha-lower', 'c)', 'a', 3], ['alpha-upper', 'BB.', 'A', 28],
  ].forEach(([format, marker, type, start]) => {
    it(`should start a list of Word at ${marker}`, () => {
      const markup = `<html xmlns:o="urn:schemas-microsoft-com:office:office"><style>@list l0:level1 { mso-level-number-format:${format}; }</style>` +
        `<body><p style="mso-list:l0 level1 lfo1"><span style="mso-list:Ignore">${marker} </span>a</p></body></html>`;
      expect(cleanOffice(markup).innerHTML).toBe(`<ol type="${type}" start="${start}"><li>a</li></ol>`);
    });
  });

  [
    ['an office document', cleanOffice, clipboard.hostileWord],
    ['a page', cleanPage, clipboard.hostile],
  ].forEach(([name, clean, markup]) => {
    it(`should keep nothing of ${name} that runs a script or styles the page`, async() => {
      const contents = clean(markup);
      const root = document.createElement('div');
      document.body.append(root);
      root.append(...contents.childNodes);
      const { innerHTML } = root;
      root.innerHTML = innerHTML; // what undo does
      await new Promise((resolve) => setTimeout(resolve, 50));
      root.remove();

      expect(root.textContent).toContain('hostile');
      expect(root.textContent).toContain('end');
      expect(window.executed).toBe(false);
      expect(root.querySelectorAll('style, script, link, meta, base, iframe, svg, math, form, input').length).toBe(0);
      expect(innerHTML).not.toMatch(/\son[a-z]+=|(?:href|src)=.\s*(?:java|data:text)|<style/i);
    });
  });
});
