import { describe, it, expect, beforeAll, vi } from 'vitest';
import $ from 'jquery';
import dom from '@summernote/core/dom';
import range from '@summernote/core/range';

describe('base:core.range', () => {
  it('should keep the caret in the pasted text when WebKit returns a range on the document', () => {
    const text = $('<p>ab<font face="Impact">cd</font></p>').find('font')[0].firstChild;
    const selection = vi.spyOn(document, 'getSelection').mockReturnValue({
      rangeCount: 1,
      isCollapsed: true,
      anchorNode: text,
      anchorOffset: 4,
      getRangeAt: () => document.createRange(),
    });
    try {
      const rng = range.create();
      expect(rng.sc).toBe(text);
      expect(rng.so).toBe(2);
      expect(rng.isCollapsed()).toBe(true);
    } finally {
      selection.mockRestore();
    }
  });

  describe('nodes', () => {
    describe('1 depth', () => {
      var $para;
      beforeAll(() => {
        var $cont = $('<div class="note-editable"><p>para1</p><p>para2</p></div>');
        $para = $cont.find('p');
      });

      it('should return array of two paragraphs', () => {
        var rng = range.create($para[0].firstChild, 0, $para[1].firstChild, 1);
        expect(rng.nodes(dom.isPara, { includeAncestor: true })).to.have.length(2);
      });

      it('should return array of a paragraph', () => {
        var rng = range.create($para[0].firstChild, 0, $para[0].firstChild, 0);
        expect(rng.nodes(dom.isPara, { includeAncestor: true })).to.have.length(1);
      });
    });

    describe('multi depth', () => {
      it('should return array of a paragraph', () => {
        var $cont = $('<div class="note-editable"><p>p<b>ar</b>a1</p><p>para2</p></div>');
        var $b = $cont.find('b');
        var rng = range.create($b[0].firstChild, 0, $b[0].firstChild, 0);

        expect(rng.nodes(dom.isPara, { includeAncestor: true })).to.have.length(1);
      });
    });

    describe('on list, on heading', () => {
      it('should return array of list paragraphs', () => {
        var $cont = $('<div class="note-editable"><ul><li>para1</li><li>para2</li></ul></div>');
        var $li = $cont.find('li');
        var rng = range.create($li[0].firstChild, 0, $li[1].firstChild, 1);

        expect(rng.nodes(dom.isPara, { includeAncestor: true })).to.have.length(2);
      });

      it('should return array of list paragraphs', () => {
        var $cont = $('<div class="note-editable"><h1>heading1</h1><h2>heading2</h2></div>');
        var $h1 = $cont.find('h1');
        var $h2 = $cont.find('h2');
        var rng = range.create($h1[0].firstChild, 0, $h2[0].firstChild, 1);

        expect(rng.nodes(dom.isPara, { includeAncestor: true })).to.have.length(2);
      });
    });
  });

  describe('commonAncestor', () => {
    var $cont;
    beforeAll(() => {
      $cont = $('<div><span><b>b</b><u>u</u></span></div>');
    });

    it('should return <span> for <b>|b</b> and <u>u|</u>', () => {
      var $span = $cont.find('span');
      var $b = $cont.find('b');
      var $u = $cont.find('u');

      var rng = range.create($b[0].firstChild, 0, $u[0].firstChild, 1);
      expect(rng.commonAncestor()).to.deep.equal($span[0]);
    });

    it('should return b(#textNode) for <b>|b|</b>', () => {
      var $b = $cont.find('b');

      var rng = range.create($b[0].firstChild, 0, $b[0].firstChild, 1);
      expect(rng.commonAncestor()).to.deep.equal($b[0].firstChild);
    });
  });

  describe('expand', () => {
    it('should return <b>|b</b> ~ <u>u|</u> for <b>|b</b> with isAnchor', () => {
      var $cont = $('<div><a><b>b</b><u>u</u></a></div>');
      var $anchor = $cont.find('a');
      var $b = $cont.find('b');

      var rng = range.create($b[0].firstChild, 0, $b[0].firstChild, 0).expand(dom.isAnchor);
      expect(rng.sc).to.deep.equal($anchor[0]);
      expect(rng.so).to.equal(0);
      expect(rng.ec).to.deep.equal($anchor[0]);
      expect(rng.eo).to.equal(2);
    });
  });

  describe('collapse', () => {
    it('should return <u>u|</u> for <b>|b</b> ~ <u>u|</u>', () => {
      var $cont = $('<div><b>b</b><u>u</u></div>');
      var $b = $cont.find('b');
      var $u = $cont.find('u');

      var rng = range.create($b[0].firstChild, 0, $u[0].firstChild, 1).collapse();
      expect(rng.sc).to.deep.equal($u[0].firstChild);
      expect(rng.so).to.equal(1);
      expect(rng.ec).to.deep.equal($u[0].firstChild);
      expect(rng.eo).to.equal(1);
    });
  });

  describe('normalize', () => {
    var $cont;
    beforeAll(() => {
      $cont = $('<div><p><b>b</b><u>u</u><s>s</s></p></div>');
    });

    it('should return <b>|b</b> ~ <u>u|</u> for |<b>b</b> ~ <u>u</u>|', () => {
      var $p = $cont.find('p');
      var $b = $cont.find('b');
      var $u = $cont.find('u');

      var rng = range.create($p[0], 0, $p[0], 2).normalize();
      expect(rng.sc).to.deep.equal($b[0].firstChild);
      expect(rng.so).to.equal(0);
      expect(rng.ec).to.deep.equal($u[0].firstChild);
      expect(rng.eo).to.equal(1);
    });

    it('should return <b>b|</b><u>u</u> for <b>b</b>|<u>u</u>', () => {
      var $p = $cont.find('p');
      var $b = $cont.find('b');

      var rng = range.create($p[0], 1, $p[0], 1).normalize();
      expect(rng.sc).to.deep.equal($b[0].firstChild);
      expect(rng.so).to.equal(1);
      expect(rng.ec).to.deep.equal($b[0].firstChild);
      expect(rng.eo).to.equal(1);
    });

    it('should return <b>b</b><u>|u|</u><s>s</s> for <b>b|</b><u>u</u><s>|s</s>', () => {
      var $b = $cont.find('b');
      var $u = $cont.find('u');
      var $s = $cont.find('s');

      var rng = range.create($b[0].firstChild, 1, $s[0].firstChild, 0).normalize();
      expect(rng.sc).to.deep.equal($u[0].firstChild);
      expect(rng.so).to.equal(0);
      expect(rng.ec).to.deep.equal($u[0].firstChild);
      expect(rng.eo).to.equal(1);
    });

    it('should return <b>b|</b><u>u</u><s>s</s> for <b>b|</b><u>u</u><s>s</s>', () => {
      var $b = $cont.find('b');

      var rng = range.create($b[0].firstChild, 1, $b[0].firstChild, 1).normalize();
      expect(rng.sc).to.deep.equal($b[0].firstChild);
      expect(rng.so).to.equal(1);
      expect(rng.ec).to.deep.equal($b[0].firstChild);
      expect(rng.eo).to.equal(1);
    });
  });

  describe('normalize (block mode)', () => {
    it('should return <p>text</p><p>|<br></p> for <p>text</p><p>|<br></p>', () => {
      var $cont = $('<div><p>text</p><p><br></p></div>');
      var $p = $cont.find('p');

      var rng = range.create($p[1], 0, $p[1], 0).normalize();
      expect(rng.sc).to.deep.equal($p[1]);
      expect(rng.so).to.equal(0);
      expect(rng.ec).to.deep.equal($p[1]);
      expect(rng.eo).to.equal(0);
    });

    it('should return <p>text</p><p>|text</p> for <p>text</p><p>|text</p>', () => {
      var $cont = $('<div><p>text</p><p>text</p></div>');
      var $p = $cont.find('p');

      var rng = range.create($p[1], 0, $p[1], 0).normalize();
      expect(rng.sc).to.deep.equal($p[1].firstChild);
      expect(rng.so).to.equal(0);
      expect(rng.ec).to.deep.equal($p[1].firstChild);
      expect(rng.eo).to.equal(0);
    });

    it('should return <p>|text</p><p>text|</p> for |<p>text</p><p>text</p>|', () => {
      var $cont = $('<div class="note-editable"><p>text</p><p>text</p></div>');
      var $p = $cont.find('p');

      var rng = range.create($cont[0], 0, $cont[0], 2).normalize();
      expect(rng.sc).to.deep.equal($p[0].firstChild);
      expect(rng.so).to.equal(0);
      expect(rng.ec).to.deep.equal($p[1].firstChild);
      expect(rng.eo).to.equal(4);
    });
  });

  describe('normalize (void element)', () => {
    it('should return <p><img>|<b>bold</b></p> for <p><img>|<b>bold</b></p>', () => {
      var $cont = $('<div><p><img><b>bold</b></p></div>');
      var $p = $cont.find('p');
      var $b = $cont.find('b');

      var rng = range.create($p[0], 1, $p[0], 1).normalize();
      expect(rng.sc).to.deep.equal($b[0].firstChild);
      expect(rng.so).to.equal(0);
      expect(rng.ec).to.deep.equal($b[0].firstChild);
      expect(rng.eo).to.equal(0);
    });

    it('should return <p><img>|text></p> for <p><img>|text></p>', () => {
      var $cont = $('<div><p><img>bold</p></div>');
      var $img = $cont.find('img');
      var text = $img[0].nextSibling;

      var rng = range.create(text, 0, text, 0).normalize();
      expect(rng.sc).to.equal(text);
      expect(rng.so).to.equal(0);
      expect(rng.isCollapsed()).to.true;
    });

    it('should stay at the start of a line that starts in an inline element', () => {
      const $cont = $('<div class="note-editable"><p>one<br><b>two</b></p></div>');
      const text = $cont.find('b')[0].firstChild;

      const rng = range.create(text, 0).normalize();
      expect([rng.sc, rng.so]).to.deep.equal([text, 0]);
    });
  });

  describe('create', () => {
    it('should return a point in an editable without children when there is no selection', () => {
      const $cont = $('<div class="note-editable"></div>').appendTo('body');
      document.getSelection().removeAllRanges();

      const rng = range.create($cont[0]);
      expect(rng.sc).toBe($cont[0]);
      rng.select();
      rng.insertNode($('<b>bold</b>')[0]);
      expect($cont.html()).toBe('<p><b>bold</b><br></p>');

      $cont.remove();
    });
  });

  describe('nativeRange', () => {
    it('should end at the end of nodes that became shorter', () => {
      const text = $('<p>text</p>')[0].firstChild;
      const rng = range.create(text, 4, text, 4);
      text.data = 'a';
      expect([rng.nativeRange().startOffset, rng.nativeRange().endOffset]).toEqual([1, 1]);
    });
  });

  describe('insertNode', () => {
    it('should split paragraph when inserting a block element', () => {
      var $cont = $('<div class="note-editable"><p><b>bold</b></p></div>');
      var $b = $cont.find('b');
      var $p2 = $('<p>p</p>');

      var rng = range.create($b[0].firstChild, 2, $b[0].firstChild, 2);
      rng.insertNode($p2[0]);

      expect($cont.html()).to.equalsIgnoreCase('<p><b>bo</b></p><p>p</p><p><b>ld</b></p>');
    });

    it('should not split paragraph when inserting an inline element', () => {
      var $cont = $('<div class="note-editable"><p>text</p></div>');
      var $p = $cont.find('p');
      var $u = $('<u>u</u>');

      var rng = range.create($p[0].firstChild, 2, $p[0].firstChild, 2);
      rng.insertNode($u[0]);
      expect($cont.html()).to.equalsIgnoreCase('<p>te<u>u</u>xt</p>');
    });

    it('should not split paragraph when inserting an inline element case 2', () => {
      var $cont = $('<div class="note-editable"><p><b>bold</b></p></div>');
      var $b = $cont.find('b');
      var $u = $('<u>u</u>');

      var rng = range.create($b[0].firstChild, 2, $b[0].firstChild, 2);
      rng.insertNode($u[0]);
      expect($cont.html()).to.equalsIgnoreCase('<p><b>bo</b><u>u</u><b>ld</b></p>');
    });

    it('should keep the side of an icon when it wraps the line in a paragraph', () => {
      const $cont = $('<div class="note-editable"><b><i class="icon"></i>bold</b></div>');
      range.create($cont.find('b')[0], 0).insertNode(document.createTextNode('text'));
      expect($cont.html()).toBe('<p>text<b><i class="icon"></i>bold</b></p>');
    });
  });

  describe('pasteHTML', () => {
    it('should not split a block element when inserting inline elements into it', () => {
      var $cont = $('<div class="note-editable"><p>text</p></div>');
      var $p = $cont.find('p');
      var markup = '<span>span</span><i>italic</i>';

      var rng = range.create($p[0].firstChild, 2);
      rng.pasteHTML(markup);

      expect($cont.html()).to.equalsIgnoreCase('<p>te<span>span</span><i>italic</i>xt</p>');
    });

    it('should split an inline element when pasting inline elements into it', () => {
      var $cont = $('<div class="note-editable"><p><b>bold</b></p></div>');
      var $b = $cont.find('b');
      var markup = '<span>span</span><i>italic</i>';

      var rng = range.create($b[0].firstChild, 2);
      rng.pasteHTML(markup);

      expect($cont.html()).to.equalsIgnoreCase('<p><b>bo</b><span>span</span><i>italic</i><b>ld</b></p>');
    });

    it('should split inline node when pasting an inline node and a block node into it', () => {
      var $cont = $('<div class="note-editable"><p><b>bold</b></p></div>');
      var $b = $cont.find('b');
      var markup = '<span>span</span><p><i>italic</i></p>';

      var rng = range.create($b[0].firstChild, 2);
      rng.pasteHTML(markup);

      expect($cont.html()).to.equalsIgnoreCase('<p><b>bo</b><span>span</span></p><p><i>italic</i></p><p><b>ld</b></p>');
    });

    const inline = 'one <b>bravo</b> end';
    const text = (node) => node.nodeType === 3 ? node : node.firstChild;

    // the range starts in the first and ends in the last of `nodes`
    [
      ['inside a paragraph', '<p>hello</p>', 'p', 2, 4, inline, '<p>heone <b>bravo</b> endo</p>'],
      ['at the start of a paragraph', '<p>hello</p>', 'p', 0, 3, inline, '<p>one <b>bravo</b> endlo</p>'],
      ['of a whole paragraph', '<p>hello</p>', 'p', 0, 5, inline, '<p>one <b>bravo</b> end</p>'],
      ['over two paragraphs', '<p>one</p><p>two</p>', 'p', 2, 1, inline, '<p>onone <b>bravo</b> end</p><p>wo</p>'],
      ['of styled text', '<p>he<i>bold</i>lo</p>', 'i', 1, 3, inline, '<p>he<i>b</i>one <b>bravo</b> end<i>d</i>lo</p>'],
      ['of all styled text', '<p>he<i>bold</i></p>', 'i', 0, 4, inline, '<p>heone <b>bravo</b> end<i></i></p>'],
      ['of text without a paragraph', '<blockquote>hello</blockquote>', 'blockquote', 2, 4, inline, '<blockquote><p>heone <b>bravo</b> endo</p></blockquote>'],
      ['with inline and block nodes', '<p>hello</p>', 'p', 2, 4, 'x<p>a</p>y<hr>z', '<p>hex</p><p>a</p><p>y</p><hr><p>zo</p>'],
    ].forEach(([name, html, selector, so, eo, markup, expected]) => {
      it('should replace a selection ' + name, () => {
        const $cont = $('<div class="note-editable"></div>').html(html);
        const $nodes = $cont.find(selector);
        const contents = range.create(text($nodes[0]), so, text($nodes.last()[0]), eo).pasteHTML(markup);

        expect($cont.html()).toBe(expected);
        expect(contents.map((node) => node.outerHTML || node.data).join('')).toBe(markup);
      });
    });

    [
      ['a paragraph', '<p>text</p>', 'p', inline, '<p>one <b>bravo</b> endtext</p>'],
      ['styled text', '<p><i>text</i></p>', 'i', inline, '<p>one <b>bravo</b> end<i>text</i></p>'],
      ['a paragraph with block nodes', '<p>text</p>', 'p', '<p>a</p><p>b</p>', '<p><br></p><p>a</p><p>b</p><p>text</p>'],
      ['a paragraph with inline and block nodes', '<p>text</p>', 'p', 'x<p>a</p>y', '<p>x</p><p>a</p><p>ytext</p>'],
      ['a cell', '<table><tbody><tr><td>text</td></tr></tbody></table>', 'td', '<p>a</p><p>b</p>', '<table><tbody><tr><td><p>a</p><p>b</p>text</td></tr></tbody></table>'],
    ].forEach(([name, html, selector, markup, expected]) => {
      it('should keep the order at the start of ' + name, () => {
        const $cont = $('<div class="note-editable"></div>').html(html);
        range.create(text($cont.find(selector)[0]), 0).pasteHTML(markup);

        expect($cont.html()).toBe(expected);
      });
    });

    it('should not leave an empty list between block nodes', () => {
      const $cont = $('<div class="note-editable"><ul><li>text</li></ul></div>');
      range.create($cont.find('li')[0].firstChild, 2).pasteHTML('<p>a</p><p>b</p>');

      expect($cont.html()).toBe('<ul><li>te</li></ul><p>a</p><p>b</p><ul><li>xt</li></ul>');
    });

    it('should not remove an inserted node that is empty', () => {
      const $cont = $('<div class="note-editable"><hr><p>text</p></div>');
      range.create($cont[0], 0).pasteHTML('<p>a</p><hr>');

      expect($cont.html()).toBe('<p>a</p><hr><hr><p>text</p>');
    });
  });

  describe('deleteContents', () => {
    var $cont, $b;
    beforeEach(() => {
      $cont = $('<div class="note-editable"><p><b>bold</b><u>u</u></p></div>');
      $b = $cont.find('b');
    });

    it('should remove text only for partial text', () => {
      var rng = range.create($b[0].firstChild, 1, $b[0].firstChild, 3);
      rng.deleteContents();

      expect($cont.html()).to.equalsIgnoreCase('<p><b>bd</b><u>u</u></p>');
    });

    it('should remove text for entire text', () => {
      var rng = range.create($b[0].firstChild, 0, $b[0].firstChild, 4);
      rng.deleteContents();

      expect($cont.html()).to.equalsIgnoreCase('<p><b></b><u>u</u></p>');
    });
  });

  describe('wrapBodyInlineWithPara', () => {
    it('should insert an empty paragraph when there is no contents', () => {
      var $cont = $('<div class="note-editable"></div>');

      var rng = range.create($cont[0], 0);
      rng.wrapBodyInlineWithPara();

      expect($cont.html()).to.equalsIgnoreCase('<p><br></p>');
    });

    it('should wrap text with paragraph for text', () => {
      var $cont = $('<div class="note-editable">text</div>');

      var rng = range.create($cont[0].firstChild, 2);
      rng.wrapBodyInlineWithPara();

      expect($cont.html()).to.equalsIgnoreCase('<p>text</p>');
    });

    it('should wrap an inline node with paragraph when selecting text in the inline node', () => {
      var $cont = $('<div class="note-editable"><b>bold</b></div>');
      var $b = $cont.find('b');

      var rng = range.create($b[0].firstChild, 2);
      rng.wrapBodyInlineWithPara();

      expect($cont.html()).to.equalsIgnoreCase('<p><b>bold</b></p>');
    });

    it('should wrap inline nodes with paragraph when selecting text in the inline nodes', () => {
      var $cont = $('<div class="note-editable"><b>b</b><i>i</i></div>');

      var rng = range.create($cont[0], 0);
      rng.wrapBodyInlineWithPara();

      expect($cont.html()).to.equalsIgnoreCase('<p><b>b</b><i>i</i></p>');
    });

    it('should wrap inline nodes with paragraph when selection some of text in the inline nodes #1', () => {
      var $cont = $('<div class="note-editable"><b>b</b><i>i</i></div>');

      var rng = range.create($cont[0], 1);
      rng.wrapBodyInlineWithPara();

      expect($cont.html()).to.equalsIgnoreCase('<p><b>b</b><i>i</i></p>');
    });

    it('should wrap inline nodes with paragraph when selection some of text in the inline nodes #2', () => {
      var $cont = $('<div class="note-editable"><b>b</b><i>i</i></div>');

      var rng = range.create($cont[0], 2);
      rng.wrapBodyInlineWithPara();

      expect($cont.html()).to.equalsIgnoreCase('<p><b>b</b><i>i</i></p>');
    });

    it('should leave the blocks next to the text alone', () => {
      const $cont = $('<div class="note-editable"><p>a</p>text<b>bold</b><ul><li>b</li></ul></div>');

      range.create($cont.find('b')[0].firstChild, 1).wrapBodyInlineWithPara();

      expect($cont.html()).to.equal('<p>a</p><p>text<b>bold</b></p><ul><li>b</li></ul>');
    });

    it('should not wrap the text of a paragraph when the range is on the editable', () => {
      const $cont = $('<div class="note-editable"><p>text</p></div>');

      range.create($cont[0], 0).wrapBodyInlineWithPara();

      expect($cont.html()).to.equal('<p>text</p>');
    });

    it('should wrap the text in a cell of a table that is in a <div>', () => {
      const $cont = $('<div class="note-editable"><div><table><tbody><tr><td>text</td></tr></tbody></table></div></div>');

      range.create($cont.find('td')[0].firstChild, 1).wrapBodyInlineWithPara();

      expect($cont.find('td').html()).to.equal('<p>text</p>');
    });
  });

  describe('getWordRange', () => {
    var $cont;
    beforeAll(() => {
      $cont = $('<div class="note-editable">super simple wysiwyg editor</div>');
    });

    it('should return the range itself when there is no word before cursor', () => {
      var rng = range.create($cont[0].firstChild, 0).getWordRange();

      expect(rng.sc).to.deep.equal($cont[0].firstChild);
      expect(rng.so).to.equal(0);
      expect(rng.ec).to.deep.equal($cont[0].firstChild);
      expect(rng.eo).to.equal(0);
    });

    it('should return expanded range when there is a word before cursor', () => {
      var rng = range.create($cont[0].firstChild, 5).getWordRange();

      expect(rng.sc).to.deep.equal($cont[0].firstChild);
      expect(rng.so).to.equal(0);
      expect(rng.ec).to.deep.equal($cont[0].firstChild);
      expect(rng.eo).to.equal(5);
    });

    it('should return expanded range when there is a half word before cursor', () => {
      var rng = range.create($cont[0].firstChild, 3).getWordRange();

      expect(rng.sc).to.deep.equal($cont[0].firstChild);
      expect(rng.so).to.equal(0);
      expect(rng.ec).to.deep.equal($cont[0].firstChild);
      expect(rng.eo).to.equal(3);
    });

    it('should return expanded range when there are words before cursor', () => {
      var rng = range.create($cont[0].firstChild, 12).getWordRange();

      expect(rng.sc).to.deep.equal($cont[0].firstChild);
      expect(rng.so).to.equal(6);
      expect(rng.ec).to.deep.equal($cont[0].firstChild);
      expect(rng.eo).to.equal(12);
    });
  });

  describe('getWordsRange', () => {
    var $cont;
    beforeAll(() => {
      $cont = $('<div class="note-editable">super &nbsp; simple wysiwyg editor</div>');
    });

    it('should return the range itself when there is no word before cursor', () => {
      var rng = range.create($cont[0].firstChild, 0).getWordsRange();

      expect(rng.sc).to.deep.equal($cont[0].firstChild);
      expect(rng.so).to.equal(0);
      expect(rng.ec).to.deep.equal($cont[0].firstChild);
      expect(rng.eo).to.equal(0);
    });

    it('should return expanded range when there is a word before cursor', () => {
      var rng = range.create($cont[0].firstChild, 5).getWordsRange();

      expect(rng.sc).to.deep.equal($cont[0].firstChild);
      expect(rng.so).to.equal(0);
      expect(rng.ec).to.deep.equal($cont[0].firstChild);
      expect(rng.eo).to.equal(5);
    });

    it('should return expanded range when there is a half word before cursor', () => {
      var rng = range.create($cont[0].firstChild, 3).getWordsRange();

      expect(rng.sc).to.deep.equal($cont[0].firstChild);
      expect(rng.so).to.equal(0);
      expect(rng.ec).to.deep.equal($cont[0].firstChild);
      expect(rng.eo).to.equal(3);
    });

    it('should return expanded range when there are words before cursor', () => {
      var rng = range.create($cont[0].firstChild, 14).getWordsRange();

      expect(rng.sc).to.deep.equal($cont[0].firstChild);
      expect(rng.so).to.equal(0);
      expect(rng.ec).to.deep.equal($cont[0].firstChild);
      expect(rng.eo).to.equal(14);
    });
  });

  describe('getWordsMatchRange', () => {
    var $cont, regex;
    beforeAll(() => {
      $cont = $('<div class="note-editable">hi @Peter Pan. How are you?</div>');
      regex = /@[a-z ]+/i;
    });

    it('should return null when there is no word before cursor', () => {
      var rng = range.create($cont[0].firstChild, 0).getWordsMatchRange(regex);
      expect(rng).to.be.a('null');
    });

    it('should return expanded range when there are words before cursor', () => {
      var rng = range.create($cont[0].firstChild, 13).getWordsMatchRange(regex);

      // range: 'hi @Peter Pan'
      // matched range: '@Peter Pan'
      expect(rng.sc).to.deep.equal($cont[0].firstChild);
      expect(rng.so).to.equal(3);
      expect(rng.ec).to.deep.equal($cont[0].firstChild);
      expect(rng.eo).to.equal(13);
    });

    it('should return null when can not match', () => {
      var rng = range.create($cont[0].firstChild, 14).getWordsMatchRange(regex);

      // range: 'hi @Peter Pan.'
      expect(rng).to.be.a('null');
    });
  });

  describe('with an end on the editable', () => {
    const editable = (html) => $('<div class="note-editable"></div>').html(html).appendTo('body')[0];

    it.each(['ab<br>cd', 'ab<b>cd</b>ef', 'ab<img>cd'])('should replace all of %s', (html) => {
      const node = editable(html);
      range.create(node, 0, node, node.childNodes.length).insertNode(document.createTextNode('TT'));
      expect(node.innerHTML).toBe('<p>TT</p>');
    });

    it.each([
      ['<td><br></td><td><br></td>', '<p>X</p>\n<p>Y</p>'],
      ['<td>a</td><td>b</td>', 'T<p>X</p>'],
      ['<td>a</td><td><b>b</b></td>', 'T'],
    ])('should keep the cells of %s when pasting %s over them', (cells, markup) => {
      const node = editable(`<table><tbody><tr>${cells}</tr></tbody></table>`);
      const [first, last] = $(node).find('td');
      range.create(first, 0, last, last.childNodes.length).pasteHTML(markup);
      expect($(node).find('tr > td').length).toBe(2);
      expect($(first).text().replace(/\s/g, '')).toBe($('<div>').html(markup).text().replace(/\s/g, ''));
      expect($(last).text()).toBe('');
    });

    it('should keep the blank lines behind a caret', () => {
      const node = editable('<p>ab<br><br></p>');
      range.create(node.firstChild.firstChild, 2).pasteHTML('<p>X</p>');
      expect(node.innerHTML).toBe('<p>ab</p><p>X</p><p><br><br></p>');
    });

    it('should delete a table that is selected as a whole', () => {
      const node = editable('<p>ab</p><table><tbody><tr><td>x</td></tr></tbody></table><p>cd</p>');
      range.create(node.firstChild.firstChild, 1, node.lastChild.firstChild, 1).deleteContents();
      expect($(node).find('table, td').length).toBe(0);
      expect($(node).text()).toBe('ad');
    });

    it('should find nothing at a caret between blocks', () => {
      const node = editable('<p>ab</p><hr><p>cd</p><p>ef</p>');
      expect(range.create(node, 1, node, 1).nodes(dom.isPara, { includeAncestor: true })).toEqual([]);
    });

    it('should still reach the end after the start was split', () => {
      const node = editable('ab<br>cd');
      const rng = range.create(node.firstChild, 1, node, 3).splitText();
      expect(rng.nodes(dom.isText).map((text) => text.data)).toEqual(['b', 'cd']);
    });
  });
});
