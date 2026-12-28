/**
 * Style.spec.js
 * (c) 2015~ Summernote Team
 * summernote may be freely distributed under the MIT license./
 */

import { describe, it, expect } from 'vitest';
import $ from 'jquery';
import range from '@summernote/core/range';
import Style from '@summernote/core/editing/Style';

describe('base:editing.Style', () => {
  var style = new Style();

  describe('fromNode', () => {
    [
      ['a number with a unit', '20px', '20', 'px'],
      ['a fraction', '10.5pt', '10.5', 'pt'],
      ['a fraction below one', '0.875rem', '0.875', 'rem'],
      ['a long fraction', '14.6667px', '14.667', 'px'],
      ['a keyword', 'large', '18', 'px'],
      ['a function', 'calc(10px + 10px)', '20', 'px'],
    ].forEach(([name, fontSize, size, unit]) => {
      it('should return the font size and its unit when the inline style is ' + name, () => {
        const $node = $('<span>text</span>').css('font-size', fontSize).appendTo('body');
        const styleInfo = style.fromNode($node[0]);
        $node.remove();

        expect(String(styleInfo['font-size'])).toBe(size);
        expect(String(styleInfo['font-size-unit'])).toBe(unit);
      });
    });
  });

  describe('current', () => {
    function lineHeightOf(fontSize, lineHeight) {
      const $cont = $('<div class="note-editable"><p><span>text</span></p></div>').css('line-height', lineHeight).appendTo('body');
      const text = $cont.find('span').css('font-size', fontSize)[0].firstChild;
      const styleInfo = style.current(range.create(text, 1, text, 1));
      $cont.remove();
      return styleInfo['line-height'];
    }

    [
      ['14px', '1.4'], ['20px', '1.5'], ['16px', '2'],
      ['10.5px', '1.5'], ['13.3333px', '1.2'], ['12pt', '1.4'], ['10.5pt', '1.5'], ['1.2rem', '1.6'], ['80%', '1.8'],
    ].forEach(([fontSize, lineHeight]) => {
      it(`should return a line height of ${lineHeight} with a font size of ${fontSize}`, () => {
        expect(lineHeightOf(fontSize, lineHeight)).toBe(Number(lineHeight).toFixed(1));
      });
    });
  });

  describe('styleNodes', () => {
    it('should wrap selected text with span', () => {
      var $cont = $('<div class="note-editable"><p>text</p></div>');
      var $p = $cont.find('p');
      var rng = range.create($p[0].firstChild, 0, $p[0].firstChild, 4);
      style.styleNodes(rng);

      expect($cont.html()).to.deep.equal('<p><span>text</span></p>');
    });

    it('should split text and wrap selected text with span', () => {
      var $cont = $('<div class="note-editable"><p>text</p></div>');
      var $p = $cont.find('p');
      var rng = range.create($p[0].firstChild, 1, $p[0].firstChild, 3);
      style.styleNodes(rng);

      expect($cont.html()).to.deep.equal('<p>t<span>ex</span>t</p>');
    });

    it('should split text and insert span', () => {
      var $cont = $('<div class="note-editable"><p>text</p></div>');
      var $p = $cont.find('p');
      var rng = range.create($p[0].firstChild, 2, $p[0].firstChild, 2);
      style.styleNodes(rng);

      expect($cont.html()).to.deep.equal('<p>te<span></span>xt</p>');
    });

    it('should just return a parent span', () => {
      var $cont = $('<div class="note-editable"><p><span>text</span></p></div>');
      var $span = $cont.find('span');
      var rng = range.create($span[0].firstChild, 0, $span[0].firstChild, 4);
      style.styleNodes(rng);

      expect($cont.html()).to.deep.equal('<p><span>text</span></p>');
    });

    it('should wrap each texts with span', () => {
      var $cont = $('<div class="note-editable"><p><b>bold</b><span>span</span></p></div>');
      var $b = $cont.find('b');
      var $span = $cont.find('span');
      var rng = range.create($b[0].firstChild, 2, $span[0].firstChild, 2);
      style.styleNodes(rng);

      expect($cont.html()).to.deep.equal('<p><b>bo<span>ld</span></b><span><span>sp</span>an</span></p>');
    });

    it('should wrap each texts with span except not a single blood line', () => {
      var $cont = $('<div class="note-editable"><p><b>bold</b><span>span</span></p></div>');
      var $b = $cont.find('b');
      var $span = $cont.find('span');
      var rng = range.create($b[0].firstChild, 2, $span[0].firstChild, 4);
      style.styleNodes(rng);

      expect($cont.html()).to.deep.equal('<p><b>bo<span>ld</span></b><span>span</span></p>');
    });

    it('should expand b tag when providing the expandClosestSibling option', () => {
      var $cont = $('<div class="note-editable"><p>text<b>bold</b></p></div>');
      var $p = $cont.find('p');
      var rng = range.create($p[0].firstChild, 0, $p[0].firstChild, 4);
      style.styleNodes(rng, { nodeName: 'B', expandClosestSibling: true });

      expect($cont.html()).to.deep.equal('<p><b>textbold</b></p>');
    });

    it('should move every child of the sibling when providing the expandClosestSibling option', () => {
      var $cont = $('<div class="note-editable"><p>text<b>bold <i>italic</i> end</b></p></div>');
      var text = $cont.find('p')[0].firstChild;
      style.styleNodes(range.create(text, 0, text, 4), { nodeName: 'B', expandClosestSibling: true });

      expect($cont.html()).to.deep.equal('<p><b>textbold <i>italic</i> end</b></p>');
    });

    it('should not expand b tag when providing the onlyPartialContains option', () => {
      var $cont = $('<div class="note-editable"><p>text<b>bold</b></p></div>');
      var $p = $cont.find('p');
      var rng = range.create($p[0].firstChild, 0, $p[0].firstChild, 4);
      style.styleNodes(rng, {
        nodeName: 'B',
        expandClosestSibling: true,
        onlyPartialContains: true,
      });

      expect($cont.html()).to.deep.equal('<p><b>text</b><b>bold</b></p>');
    });
  });
});
