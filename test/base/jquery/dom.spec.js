import { afterEach, beforeEach, describe, it, expect } from 'vitest';
import $ from 'jquery';
import '@/styles/lite/summernote-lite';
import Context from '@/js/Context';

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

  it('should return the position below an element with its margin', () => {
    const $box = $('<div style="position: absolute; left: 7px; top: 9px; height: 20px; margin: 3px"></div>').appendTo('body');
    expect(dom.posFromPlaceholder($box[0])).toEqual({ left: 10, top: 12 + 26 });
    expect(dom.posFromPlaceholder($box)).toEqual({ left: 10, top: 12 + 26 });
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
