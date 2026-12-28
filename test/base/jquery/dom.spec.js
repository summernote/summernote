import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import $ from 'jquery';
import '/packages/summernote/src/styles/lite/summernote-lite';
import Context from '@summernote/editor/Context';
import { stripBlockLinebreaks } from '@summernote/core/serialize';

// What plugins and sites call on `$.summernote`, with jQuery objects.
describe('$.summernote.dom', () => {
  const { dom, range } = $.summernote;

  afterEach(() => {
    $('body').empty();
  });

  it('should have the same members as before', () => {
    expect(Object.keys(dom).sort()).toEqual([
      'NBSP_CHAR', 'ZERO_WIDTH_NBSP_CHAR', 'ancestor', 'appendChildNodes', 'attachEvents', 'blank', 'commonAncestor',
      'create', 'createText', 'deepestChildIsEmpty', 'detachEvents', 'emptyPara', 'fromOffsetPath', 'hasChildren',
      'html', 'insertAfter', 'isAnchor', 'isB', 'isBR', 'isBlock', 'isBlockquote', 'isBody', 'isBodyContainer',
      'isBodyInline', 'isCell', 'isCharPoint', 'isClosestSibling', 'isControlSizing', 'isCustomStyleTag', 'isData',
      'isDiv', 'isEdgePoint', 'isEditable', 'isElement', 'isEmpty', 'isEmptyAnchor', 'isHeading', 'isI', 'isImg',
      'isInline', 'isLeftEdgeOf', 'isLeftEdgePoint', 'isLeftEdgePointOf', 'isLi', 'isList', 'isPara', 'isParaInline',
      'isPre', 'isPurePara', 'isRightEdgeOf', 'isRightEdgePoint', 'isRightEdgePointOf', 'isS', 'isSamePoint',
      'isSpacePoint', 'isSpan', 'isTable', 'isText', 'isTextarea', 'isU', 'isVisiblePoint', 'isVoid', 'lastAncestor',
      'listAncestor', 'listDescendant', 'listNext', 'listPrev', 'makeOffsetPath', 'makePredByNodeName', 'nextPoint',
      'nextPointUntil', 'nextPointWithEmptyNode', 'nodeLength', 'posFromPlaceholder', 'position', 'prevPoint',
      'prevPointUntil', 'remove', 'removeWhile', 'replace', 'singleChildAncestor', 'splitPoint', 'splitTree', 'value',
      'walkPoint', 'withClosestSiblings', 'wrap',
    ]);
  });

  it('should tell its own elements in jQuery objects', () => {
    expect(dom.isEditable($('<p class="a note-editable"></p>'))).toBe(true);
    expect(dom.isEditable($('<p></p><p class="note-editable"></p>'))).toBe(true);
    expect(dom.isEditable($('<p></p>'))).toBe(false);
    expect(dom.isEditable($())).toBe(false);
    expect(dom.isEditable(document.createTextNode('a'))).toBe(false);
    expect(dom.isEditable(document)).toBe(false);
    expect(dom.isEditable(null)).toBe(null);
    expect(dom.isControlSizing($('<i class="note-control-sizing"></i>'))).toBe(true);
    expect(dom.isControlSizing($('<i class="note-control-sizing-x"></i>'))).toBe(false);
  });

  it('should append the nodes of a jQuery object, or of none', () => {
    const p = document.createElement('p');
    dom.appendChildNodes(p, $('<b>a</b><i>b</i>'));
    dom.appendChildNodes(p, null);
    expect(p.innerHTML).toBe('<b>a</b><i>b</i>');
  });

  it('should scroll a jQuery object', () => {
    const $box = $('<div style="height: 50px; overflow: auto"><p style="height: 500px">a</p><p>b</p></div>').appendTo('body');
    range.create($box.find('p')[1].firstChild, 0).scrollIntoView($box);
    expect($box.scrollTop()).toBeGreaterThan(400);
  });

  it('should return the contents of a textarea and of an element', () => {
    expect(dom.value($('<textarea></textarea>').val('<p>a</p>\n<p>b</p>'))).toBe('<p>a</p>\n<p>b</p>');
    expect(dom.value($('<div><p>a</p>\n<p>b</p></div>'), true)).toBe('<p>a</p><p>b</p>');
    expect(dom.html($('<div><p>a</p><ul><li>b</li></ul></div>'), true)).toBe('<p>a</p>\n<ul>\n<li>b</li>\n</ul>');
    expect(dom.html($('<div><p>a</p></div>'))).toBe('<p>a</p>');
  });

  describe('with the line breaks of the code view', () => {
    const contents = (markup) => $('<div></div>').html(markup);
    const added = (markup) => dom.html(contents(markup), true);

    // They have no line break that the code view may remove.
    const documents = {
      'a pre': '<p>a</p><pre>l1\nl2\n\n  l3\n</pre><p>b</p>',
      'a pre with elements': '<pre><code class="x">l1\n<b>l2</b>\n</code>\nl3</pre>',
      'a pre with blocks': '<pre>a\n<ul><li>b\nc</li></ul>\n<table><tbody><tr><td>d</td></tr></tbody></table></pre>',
      'a pre in a pre': '<pre>a\n<pre>b\nc</pre>d\ne</pre><p>f</p>',
      'a pre in a list': '<ul><li>a<pre>b\nc</pre></li></ul>',
      'a pre with its end tag in a comment': '<pre><!-- </pre> -->a\nb</pre>',
      'a textarea': '<p>a<textarea>b\nc &lt;p&gt;\n</textarea></p>',
      'attributes': '<p title="a\nb">c</p><img alt="d\ne"><table title="f>g"><tbody><tr title="h\ni"><td>j</td></tr></tbody></table>',
      'comments': '<p>a</p><!-- b\nc <table> <pre> --><p>d</p>',
      'a style': '<style>a {}\n/* <ul> */\nb {}</style><p>a</p>',
      'words': '<p>one\ntwo <b>three</b>\n<i>four</i></p>',
      'words without a paragraph': 'one\ntwo',
      'blocks': '<h1>a</h1><blockquote><p>b</p></blockquote><hr><ol><li>c</li></ol><div><section>d</section></div>',
      'custom elements': '<product-card>a</product-card><p-x>b</p-x><th-x>c</th-x>',
      'a video': '<video><source src="a.mp4"><track src="a.vtt"></video>',
    };

    Object.keys(documents).forEach((name) => {
      it(`should add and strip them without a change: ${name}`, () => {
        const $contents = contents(documents[name]);
        expect(stripBlockLinebreaks(dom.html($contents, true))).toBe($contents.html());
      });
    });

    it('should add none where it is content', () => {
      expect(added('<pre>a<ul><li>b</li></ul></pre><p>c</p>')).toBe('<pre>a<ul><li>b</li></ul></pre>\n<p>c</p>');
      expect(added('<!-- <hr> --><textarea><hr></textarea><p title="<hr>">a</p>'))
        .toBe(`<!-- <hr> --><textarea>${contents('<textarea><hr></textarea>').children().html()}</textarea>` +
          `${contents('<p title="<hr>">a</p>').html()}`);
    });

    it('should strip those around blocks and at the ends', () => {
      expect(stripBlockLinebreaks('\n<ul>\n  <li>\na\n  </li>\n\n</ul>\n \n<p>b<br>\nc</p>\n')).toBe('<ul>  <li>a  </li></ul> <p>b<br>c</p>');
    });

    it('should strip none of a pre or a comment without an end', () => {
      expect(stripBlockLinebreaks('<p>a</p>\n<pre>b\nc')).toBe('<p>a</p><pre>b\nc');
      expect(stripBlockLinebreaks('<p>a</p>\n<!-- b\nc')).toBe('<p>a</p><!-- b\nc');
    });

    it('should read long markup at once, also if it is broken', () => {
      const tags = '<a'.repeat(100000);
      const start = performance.now();
      expect(stripBlockLinebreaks(tags) === tags).toBe(true);
      expect(performance.now() - start).toBeLessThan(1000); // was over 8 s

      const image = `<p><img src=data:image/png;base64,${'A'.repeat(1e7)}></p>`;
      expect(stripBlockLinebreaks(image) === image).toBe(true);
    });

    it('should work without matchAll, as in Safari 12', () => {
      const matchAll = vi.spyOn(String.prototype, 'matchAll').mockImplementation(() => {
        throw new TypeError('matchAll is not a function');
      });
      try {
        expect(added('<p>a</p>')).toBe('<p>a</p>');
      } finally {
        matchAll.mockRestore();
      }
    });
  });

  it('should return the position below an element with its margin', () => {
    const $box = $('<div style="position: absolute; left: 7px; top: 9px; height: 20px; margin: 3px"></div>').appendTo('body');
    expect(dom.posFromPlaceholder($box[0])).toEqual({ left: 10, top: 12 + 26 });
    expect(dom.posFromPlaceholder($box)).toEqual({ left: 10, top: 12 + 26 });
  });

  it('should take a selector as a placeholder, and an empty set', () => {
    expect($.summernote.dom.posFromPlaceholder('body')).toEqual($.summernote.dom.posFromPlaceholder(document.body));
    expect($.summernote.dom.value($('#none'))).toBeUndefined();
    expect($.summernote.dom.html($('#none'))).toBeUndefined();
  });

  it('should attach and detach handlers', () => {
    const calls = [];
    const events = { 'summernote.change': () => calls.push('change'), 'click keyup': () => calls.push('other') };
    const $node = $('<div></div>');
    dom.attachEvents($node, events);
    $node.trigger('summernote.change').trigger('click').trigger('keyup');
    dom.detachEvents($node, events);
    $node.trigger('summernote.change').trigger('click');
    expect(calls).toEqual(['change', 'other', 'other']);
  });

  describe('when a site changes it', () => {
    const { emptyPara } = dom;
    let context;

    beforeEach(() => {
      dom.emptyPara = '<div class="line"><br></div>';
      context = new Context($('<div></div>').appendTo('body'), $.summernote.options);
    });

    afterEach(() => {
      dom.emptyPara = emptyPara;
    });

    it('should use another empty paragraph', () => {
      const { editable } = context.layoutInfo;
      expect(editable.html()).toBe('<div class="line"><br></div>');

      editable.html('<blockquote><p>a</p></blockquote>');
      range.create(editable.find('p')[0].firstChild, 1).select();
      context.invoke('editor.insertParagraph');
      expect(editable.html()).toBe('<blockquote><p>a</p></blockquote><div class="line"><br></div>');

      editable.html('<hr>');
      range.create(editable[0], 1).pasteHTML('b');
      expect(editable.html()).toBe('<hr><div class="line">b<br></div>');
    });
  });
});

describe('editor.styleFromNode', () => {
  it('should take a jQuery object, also a detached one', () => {
    const context = new Context($('<div></div>').appendTo('body'), $.summernote.options);
    const $node = $('<p style="font-size: 20px; text-align: right">a</p>');
    expect(context.invoke('editor.styleFromNode', $node)).toMatchObject({ 'font-size': 20, 'text-align': 'right' });
    expect(context.invoke('editor.styleFromNode', $node.appendTo('body'))).toMatchObject({ 'font-size': 20, 'text-align': 'right' });
    $('body').empty();
  });
});
