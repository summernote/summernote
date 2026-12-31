/**
 * Editor.spec.js
 * (c) 2015~ Summernote Team
 * summernote may be freely distributed under the MIT license./
 */

import { describe, it, expect, vi } from 'vitest';
import { nextTick, select } from '/test/util';
import $ from 'jquery';
import env from '@summernote/core/env';
import range from '@summernote/core/range';
import Context from '@summernote/editor/Context';
import '/packages/summernote/src/styles/lite/summernote-lite';

describe('Editor', () => {
  var editor, context, $editable;

  function expectContents(context, markup) {
    expect(context.layoutInfo.editable.html()).toEqual(markup);
  }

  async function expectContentsAwait(context, markup) {
    await nextTick();
    expect(context.layoutInfo.editable.html()).toEqual(markup);
  }

  function expectToHaveBeenCalled(context, customEvent, handler) {
    const $note = context.layoutInfo.note;
    const spy = vi.fn();
    $note.on(customEvent, spy);
    handler();
    expect(spy).toHaveBeenCalled();
  }

  beforeEach(function() {
    $('body').empty(); // important !
    var options = $.extend({}, $.summernote.options);
    options.historyLimit = 5;
    context = new Context($('<div><p>hello</p></div>'), options);

    editor = context.modules.editor;
    $editable = context.layoutInfo.editable;

    // [workaround]
    //  - IE8-11 can't create range in headless mode
    if (env.isMSIE) {
      this.skip();
    }
  });

  describe('initialize', () => {
    it('should bind custom events', () => {
      ['keydown', 'keyup', 'blur', 'mousedown', 'mouseup', 'scroll', 'focusin', 'focusout'].forEach((eventName) => {
        expectToHaveBeenCalled(context, 'summernote.' + eventName, () => {
          $editable.trigger(eventName);
        });
      });

      expectToHaveBeenCalled(context, 'summernote.change', () => {
        editor.insertText('hello');
      });
    });
  });

  describe('editable attributes', () => {
    function createEditable(extraOptions) {
      const options = $.extend({}, $.summernote.options, extraOptions);
      return new Context($('<div><p>hello</p></div>'), options).layoutInfo.editable;
    }

    it('should set spellcheck and autocorrect to "true" by default', () => {
      const $customEditable = createEditable({});
      expect($customEditable.attr('spellcheck')).toEqual('true');
      expect($customEditable.attr('autocorrect')).toEqual('true');
    });

    // jQuery 4 removes an attribute for .attr(name, false)
    it('should set spellcheck and autocorrect to "false" when spellCheck is false', () => {
      const $customEditable = createEditable({ spellCheck: false });
      expect($customEditable.attr('spellcheck')).toEqual('false');
      expect($customEditable.attr('autocorrect')).toEqual('false');
    });

    it('should set data-gramm to "false" when disableGrammar is true', () => {
      const $customEditable = createEditable({ disableGrammar: true });
      expect($customEditable.attr('data-gramm')).toEqual('false');
    });
  });

  describe('undo and redo', () => {
    it('should control history', async() => {
      editor.insertText(' world');
      await expectContentsAwait(context, '<p>hello world</p>');
      editor.undo();
      await expectContentsAwait(context, '<p>hello</p>');
      editor.redo();
      await expectContentsAwait(context, '<p>hello world</p>');
    });

    it('should be limited by option.historyLimit value', async() => {
      editor.insertText(' world');
      editor.insertText(' world');
      editor.insertText(' world');
      editor.insertText(' world');
      editor.insertText(' world');
      await expectContentsAwait(context, '<p>hello world world world world world</p>');
      editor.undo();
      editor.undo();
      editor.undo();
      await expectContentsAwait(context, '<p>hello world world</p>');
      editor.undo();
      editor.undo();
      editor.undo();
      await expectContentsAwait(context, '<p>hello world</p>');
    });
  });

  describe('tab', () => {
    it('should insert tab', async() => {
      editor.tab();
      await expectContentsAwait(context, '<p>hello&nbsp;&nbsp;&nbsp;&nbsp;</p>');
    });
  });

  describe('insertParagraph', () => {
    it('should insert paragraph', async() => {
      editor.insertParagraph();
      await expectContentsAwait(context, '<p>hello</p><p><br></p>');
      editor.insertParagraph();
      await expectContentsAwait(context, '<p>hello</p><p><br></p><p><br></p>');
    });
  });

  describe('insertImage', () => {
    it('should insert image', () => {
      var source =
        'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAYAAAAGCAYAAADgzO9IAAAAF0lEQVQYGWP8////fwYsgAmLGFiIHhIAT+oECGHuN2UAAAAASUVORK5CYII=';
      return editor.insertImage(source, 'image').then(() => {
        expect($editable.find('img').attr('src')).toEqual(source);
      });
    });
  });

  describe('insertOrderedList and insertUnorderedList', () => {
    it('should toggle paragraph to list', async() => {
      editor.insertOrderedList();
      await expectContentsAwait(context, '<ol><li>hello</li></ol>');
      editor.insertUnorderedList();
      await expectContentsAwait(context, '<ul><li>hello</li></ul>');
      editor.insertUnorderedList();
      await expectContentsAwait(context, '<p>hello</p>');
    });
  });

  describe('indent and outdent', () => {
    // [workaround] style is different by browser
    it('should indent and outdent paragraph', async() => {
      editor.indent();
      await expectContentsAwait(context, '<p style="margin-left: 25px;">hello</p>');
      editor.outdent();
      await nextTick();
      expect($editable.find('p').css('margin-left')).to.be.empty;
    });

    it('should indent and outdent list', async() => {
      context.layoutInfo.editor.appendTo('body');
      context.code('<ol><li>one<ol><li>two</li></ol></li><li>hello</li></ol>');
      select($editable.find('li').last()[0].firstChild, 0);
      editor.indent();
      await expectContentsAwait(context, '<ol><li>one<ol><li>two</li><li>hello</li></ol></li></ol>');
      editor.indent();
      await expectContentsAwait(context, '<ol><li>one<ol><li>two<ol><li>hello</li></ol></li></ol></li></ol>');
      editor.outdent();
      await expectContentsAwait(context, '<ol><li>one<ol><li>two</li><li>hello</li></ol></li></ol>');
      editor.outdent();
      await expectContentsAwait(context, '<ol><li>one<ol><li>two</li></ol></li><li>hello</li></ol>');
    });

    it('should neither change nor record anything for the first item of a list', () => {
      const onChange = vi.fn();
      context.layoutInfo.note.on('summernote.change', onChange);
      context.layoutInfo.editor.appendTo('body');
      context.code('<ul><li>one</li><li>two</li></ul>');
      select($editable.find('li')[0].firstChild, 0);
      editor.recordChanges();
      onChange.mockClear();
      const steps = editor.history.stack.length;

      editor.indent();
      expect($editable.html()).toBe('<ul><li>one</li><li>two</li></ul>');
      expect(editor.history.stack.length).toBe(steps);
      expect(onChange).not.toHaveBeenCalled();

      select($editable.find('li')[1].firstChild, 0);
      editor.indent();
      expect($editable.html()).toBe('<ul><li>one<ul><li>two</li></ul></li></ul>');
      expect(editor.history.stack.length).toBe(steps + 1);
      expect(onChange).toHaveBeenCalledTimes(1);
    });
  });

  describe('setLastRange', () => {
    it('should set last range', async() => {
      document.body.click();
      editor.setLastRange();

      await nextTick();
      expect(editor.lastRange.sc).to.equal(editor.editable.lastChild);
    });

    it('should set last range without content', async() => {
      context.layoutInfo.editable.html('');
      document.body.click();
      editor.setLastRange();

      await nextTick();
      expect(editor.lastRange.sc).to.equal(editor.editable);
    });
  });

  describe('insertNode', () => {
    it('should insert node', async() => {
      editor.insertNode($('<span> world</span>')[0]);
      await expectContentsAwait(context, '<p>hello<span> world</span></p>');
    });

    it('should be limited', async() => {
      var options = $.extend({}, $.summernote.options);
      options.maxTextLength = 5;
      context = new Context($('<div><p>hello</p></div>'), options);
      editor = context.modules.editor;

      editor.insertNode($('<span> world</span>')[0]);
      await expectContentsAwait(context, '<p>hello</p>');
    });

    it('should insert node in last focus', async() => {
      $editable.appendTo('body');
      context.invoke('editor.focus');

      await nextTick();
      var textNode = $editable.find('p')[0].firstChild;
      editor.setLastRange(range.create(textNode, 0, textNode, 0).select());

      await nextTick();
      editor.insertNode($('<span> world</span>')[0]);

      await nextTick();
      $('body').trigger('focus');
      editor.insertNode($('<span> hello</span>')[0]);

      await expectContentsAwait(context, '<p><span> world</span><span> hello</span>hello</p>');
    });
  });

  describe('insertText', () => {
    it('should insert text', async() => {
      editor.insertText(' world');
      await expectContentsAwait(context, '<p>hello world</p>');
    });

    it('should be limited', async() => {
      var options = $.extend({}, $.summernote.options);
      options.maxTextLength = 5;
      context = new Context($('<div><p>hello</p></div>'), options);
      editor = context.modules.editor;

      editor.insertText(' world');
      await expectContentsAwait(context, '<p>hello</p>');
    });

    it('should insert text in last focus', async() => {
      $editable.appendTo('body');
      context.invoke('editor.focus');

      var textNode = $editable.find('p')[0].firstChild;
      editor.setLastRange(range.create(textNode, 0, textNode, 0).select());

      await nextTick();
      editor.insertText(' world');
      await nextTick();
      $('body').trigger('focus');
      await nextTick();
      editor.insertText(' summernote');

      await expectContentsAwait(context, '<p> world summernotehello</p>');
    });
  });

  describe('pasteHTML', () => {
    it('should paste html', async() => {
      editor.pasteHTML('<span> world</span>');
      await expectContentsAwait(context, '<p>hello<span> world</span></p>');
    });

    ['<i class="icon"></i>', '<custom-tag id="tag"></custom-tag>', '<!-- comment -->'].forEach((markup) => {
      it(`should insert text after ${markup}`, () => {
        context.layoutInfo.editor.appendTo('body');
        editor.setLastRange(range.create($editable.find('p')[0].firstChild, 5).select());
        editor.pasteHTML(markup);
        editor.insertText(' one');
        editor.insertNode($(`<div>${markup}</div>`)[0].firstChild);
        editor.insertText(' two');
        expectContents(context, `<p>hello${markup} one${markup} two</p>`);
      });

      it(`should insert next to ${markup} on the side of the caret`, () => {
        context.layoutInfo.editor.appendTo('body');
        $editable.html(`<p>${markup}world</p>`);
        editor.setLastRange(range.create($editable.find('p')[0], 0).select());
        editor.insertText('hello');
        expectContents(context, `<p>hello${markup}world</p>`);

        editor.setLastRange(range.create($editable.find('p')[0].lastChild, 0).select());
        editor.pasteHTML('<b>new</b>');
        expectContents(context, `<p>hello${markup}<b>new</b>world</p>`);
      });
    });

    it('should insert in front of an icon at the start of the next cell', () => {
      context.layoutInfo.editor.appendTo('body');
      $editable.html('<table><tbody><tr>\n<td><i class="icon"></i>text</td></tr></tbody></table>');
      editor.setLastRange(range.create($editable.find('tr')[0], 1).select());
      editor.insertText('new');
      expect($editable.find('td').html()).to.equal('<p>new<i class="icon"></i>text</p>');
    });

    it('should not add empty paragraph when pasting paragraphs', async() => {
      editor.pasteHTML('<p><span>whatever</span><br></p><p><span>it has</span><br></p>');
      await expectContentsAwait(context, '<p>hello</p><p><span>whatever</span><br></p><p><span>it has</span><br></p>');
    });

    it('should not add empty paragraph when pasting a node that is not isInline', async() => {
      editor.pasteHTML(
        '<ul><li>list</li></ul><hr><p>paragraph</p><table><tr><td>table</td></tr></table><p></p><blockquote>blockquote</blockquote><data>data</data>',
      );
      await expectContentsAwait(
        context,
        '<p>hello</p><ul><li>list</li></ul><hr><p>paragraph</p><table><tbody><tr><td>table</td></tr></tbody></table><p></p><blockquote>blockquote</blockquote><data>data</data>',
      );
    });

    [
      ['a part of a paragraph', 1, 3, 'one <b>bravo</b> end', '<p>hone <b>bravo</b> end|lo</p>'],
      ['a whole paragraph', 0, 5, 'one <b>bravo</b>', '<p>one <b>bravo|</b></p>'],
      ['the start of a paragraph', 0, 2, 'x<p>a</p>', '<p>x</p><p>a|</p><p>llo</p>'],
    ].forEach(([name, so, eo, markup, expected]) => {
      it('should replace ' + name + ' and put the caret behind', () => {
        context.layoutInfo.editor.appendTo('body');
        const text = $editable.find('p')[0].firstChild;
        editor.setLastRange(range.create(text, so, text, eo).select());
        editor.pasteHTML(markup);

        const selection = document.getSelection();
        expect(selection.isCollapsed).toBe(true);
        selection.getRangeAt(0).insertNode(document.createTextNode('|'));
        expectContents(context, expected);
      });
    });

    it('should keep the undone steps when it pastes nothing', () => {
      editor.pasteHTML('<p>x</p>');
      const contents = $editable.html();
      editor.undo();
      editor.pasteHTML('');
      editor.redo();
      expect($editable.html()).toBe(contents);
    });

    it('should paste inline nodes into an empty editor', () => {
      context.layoutInfo.editor.appendTo('body');
      $editable.empty();
      editor.setLastRange(range.create($editable[0], 0).select());
      editor.pasteHTML('one <b>bravo</b> end');

      expectContents(context, '<p>one <b>bravo</b> end<br></p>');
    });

    it('should not call change event more than once per paste event', () => {
      var generateLargeHtml = () => {
        var html = '<div>';
        for (var i = 0; i < 1000; i++) {
          html += '<p>HTML element #' + i + '</p>';
        }
        html += '</div>';
        return html;
      };
      var $note = context.layoutInfo.note;
      var spy = vi.fn();
      $note.on('summernote.change', spy);
      var html = generateLargeHtml();
      editor.pasteHTML(html);
      expect(spy).toHaveBeenCalledOnce();
    });

    it('should be limited', async() => {
      var options = $.extend({}, $.summernote.options);
      options.maxTextLength = 5;
      context = new Context($('<div><p>hello</p></div>'), options);
      editor = context.modules.editor;

      editor.pasteHTML('<span> world</span>');
      await expectContentsAwait(context, '<p>hello</p>');
    });

    it('should change nothing for an empty markup', async() => {
      editor.pasteHTML('');
      editor.pasteHTML(' \n');
      await expectContentsAwait(context, '<p>hello</p>');
    });
  });

  describe('insertHorizontalRule', () => {
    it('should insert horizontal rule', async() => {
      editor.insertHorizontalRule();
      await expectContentsAwait(context, '<p>hello</p><hr><p><br></p>');
    });
  });

  describe('insertTable', () => {
    it('should insert table', async() => {
      var markup = [
        '<p>hello</p>',
        '<table class="table table-bordered"><tbody>',
        '<tr><td><br></td><td><br></td></tr>',
        '<tr><td><br></td><td><br></td></tr>',
        '</tbody></table>',
        '<p><br></p>',
      ].join('');
      editor.insertTable('2x2');
      await expectContentsAwait(context, markup);
    });
  });

  describe('empty', () => {
    it('should make contents empty', async() => {
      editor.empty();
      await nextTick();
      expect(editor.isEmpty()).to.be.true;
    });
  });

  describe('styleWithCSS', () => {
    it('should style with tag when it is false (default)', async() => {
      $editable.appendTo('body');
      range.createFromNode($editable.find('p')[0]).normalize().select();
      editor.bold();
      await expectContentsAwait(context, '<p><b>hello</b></p>');
    });

    it('should style with CSS when it is true', async() => {
      var options = $.extend({}, $.summernote.options);
      options.styleWithCSS = true;

      $('body').empty();
      context = new Context($('<div><p>hello</p></div>').appendTo('body'), options);
      editor = context.modules.editor;
      $editable = context.layoutInfo.editable;
      $editable.appendTo('body');

      range.createFromNode($editable.find('p')[0]).normalize().select();
      editor.bold();
      await expectContentsAwait(context, '<p><span style="font-weight: bold;">hello</span></p>');
    });
  });

  describe('formatBlock', () => {
    it('should apply formatBlock', async() => {
      $editable.appendTo('body');

      var textNode = $editable.find('p')[0].firstChild;
      editor.setLastRange(range.create(textNode, 0, textNode, 0).select());

      await nextTick();
      editor.formatBlock('h1');
      await expectContentsAwait(context, '<h1>hello</h1>');
    });

    it('should toggle all paragraph even with empty paragraph', async() => {
      var codes = ['<p><br></p>', '<p>endpoint</p>'];

      context.invoke('code', codes.join(''));
      $editable.appendTo('body');

      var startNode = $editable.find('p').first()[0];
      var endNode = $editable.find('p').last()[0];

      // all p tags is wrapped
      range.create(startNode, 0, endNode, 1).normalize().select();

      editor.insertUnorderedList();
      await expectContentsAwait(context, '<ul><li><br></li><li>endpoint</li></ul>');
    });

    it('should apply multi formatBlock', async() => {
      var codes = [
        '<p><a href="http://summernote.org">hello world</a></p>',
        '<p><a href="http://summernote.org">hello world</a></p>',
        '<p><a href="http://summernote.org">hello world</a></p>',
      ];

      context.invoke('code', codes.join(''));
      $editable.appendTo('body');

      var startNode = $editable.find('p').first()[0];
      var endNode = $editable.find('p').last()[0];

      // all p tags is wrapped
      range.create(startNode, 0, endNode, 1).normalize().select();

      editor.formatBlock('h3');

      var nodeName = $editable.children()[0].nodeName;
      expect(nodeName).equalsIgnoreCase('h3');

      // p -> h3, p is none
      await nextTick();
      expect($editable.find('p').length).to.equals(0);
    });

    it('should apply custom className in formatBlock', async() => {
      var $target = $('<h4 class="customH4Class"></h4>');
      $editable.appendTo('body');
      range.createFromNode($editable.find('p')[0]).normalize().select();
      editor.formatBlock('h4', $target);

      // start <p>hello</p> => <h4 class="h4">hello</h4>
      await expectContentsAwait(context, '<h4 class="customH4Class">hello</h4>');
    });

    it('should find exact target in formatBlock', async() => {
      var $target = $(
        '<a class="dropdown-item" href="#" data-value="h6" role="listitem" aria-label="h6"><h6 class="customH6Class">H6</h6></a>',
      );
      $editable.appendTo('body');
      range.createFromNode($editable.find('p')[0]).normalize().select();
      editor.formatBlock('h6', $target);

      // start <p>hello</p> => <h6 class="h6">hello</h6>
      await expectContentsAwait(context, '<h6 class="customH6Class">hello</h6>');
    });

    it('should replace existing class in formatBlock if target has class', async() => {
      const $target1 = $('<p class="old"></p>');
      $editable.appendTo('body');
      range.createFromNode($editable.find('p')[0]).normalize().select();
      editor.formatBlock('p', $target1);
      const $target2 = $('<p class="new"></p>');
      editor.formatBlock('p', $target2);

      // start <p class="old">hello</p> => <p class="new">hello</p>
      await expectContentsAwait(context, '<p class="new">hello</p>');
    });

    it('should remove existing class in formatBlock if target has no class', async() => {
      const $target1 = $('<p class="customClass" />');
      $editable.appendTo('body');
      range.createFromNode($editable.find('p')[0]).normalize().select();
      editor.formatBlock('p', $target1);
      const $target2 = $('<p />');
      editor.formatBlock('p', $target2);

      // start <p class="customClass">hello</p> => <p>hello</p>
      await expectContentsAwait(context, '<p class="">hello</p>');
    });

    it('should add fontSize to block', async() => {
      $editable.appendTo('body');
      context.invoke('editor.focus');

      await nextTick();
      var textNode = $editable.find('p')[0].firstChild;
      editor.setLastRange(range.create(textNode, 0, textNode, 0).select());

      await nextTick();
      editor.fontSize(20);
      expectContents(context, '<p><span style="font-size: 20px;">﻿</span>hello</p>');
    });

    it('should keep the fraction of the font size when only its unit changes', () => {
      $editable.html('<p><span style="font-size: 10.5pt">hello</span></p>').appendTo('body');
      const textNode = $editable.find('span')[0].firstChild;
      editor.setLastRange(range.create(textNode, 0, textNode, 5).select());
      editor.fontSizeUnit('px');
      expectContents(context, '<p><span style="font-size: 10.5px;">hello</span></p>');
    });
  });

  describe('createLink', () => {
    it('should create normal link', async() => {
      var text = 'hello';
      var pNode = $editable.find('p')[0];
      var textNode = pNode.childNodes[0];
      var startIndex = textNode.wholeText.indexOf(text);
      var endIndex = startIndex + text.length;

      range.create(textNode, startIndex, textNode, endIndex).normalize().select();

      // check creation normal link
      editor.createLink({
        url: 'http://summernote.org',
        text: 'summernote',
      });

      await expectContentsAwait(context, '<p>hello<a href="http://summernote.org">summernote</a></p>');
    });

    it('should create a link with range', async() => {
      var text = 'hello';
      var pNode = $editable.find('p')[0];
      var textNode = pNode.childNodes[0];
      var startIndex = textNode.wholeText.indexOf(text);
      var endIndex = startIndex + text.length;

      var rng = range.create(textNode, startIndex, textNode, endIndex);

      editor.createLink({
        url: 'http://summernote.org',
        text: 'summernote',
        range: rng,
      });

      await expectContentsAwait(context, '<p><a href="http://summernote.org">summernote</a></p>');
    });

    it('should create a link with isNewWindow', async() => {
      var text = 'hello';
      var pNode = $editable.find('p')[0];
      var textNode = pNode.childNodes[0];
      var startIndex = textNode.wholeText.indexOf(text);
      var endIndex = startIndex + text.length;

      var rng = range.create(textNode, startIndex, textNode, endIndex);

      editor.createLink({
        url: 'http://summernote.org',
        text: 'summernote',
        range: rng,
        isNewWindow: true,
      });

      await expectContentsAwait(context, '<p><a href="http://summernote.org" target="_blank">summernote</a></p>');
    });

    it('should add noopener by the option in the settings', async() => {
      expect($.summernote.options).toHaveProperty('linkAddNoOpener', false);
      context.options.linkAddNoOpener = true;
      range.createFromNode($editable.find('p')[0].childNodes[0]).select();

      editor.createLink({
        url: 'http://summernote.org',
        text: 'summernote',
        range: range.createFromNode($editable.find('p')[0].childNodes[0]),
        isNewWindow: true,
      });

      await expectContentsAwait(context, '<p><a href="http://summernote.org" target="_blank" rel="noopener">summernote</a></p>');
    });

    it('should create a relative link without scheme', async() => {
      var text = 'hello';
      var pNode = $editable.find('p')[0];
      var textNode = pNode.childNodes[0];
      var startIndex = textNode.wholeText.indexOf(text);
      var endIndex = startIndex + text.length;

      var rng = range.create(textNode, startIndex, textNode, endIndex);

      editor.createLink({
        url: '/relative/url',
        text: 'summernote',
        range: rng,
        isNewWindow: true,
      });

      await expectContentsAwait(context, '<p><a href="/relative/url" target="_blank">summernote</a></p>');
    });

    it('should insert safe html', async() => {
      var text = 'hello';
      var pNode = $editable.find('p')[0];
      var textNode = pNode.childNodes[0];
      var startIndex = textNode.wholeText.indexOf(text);
      var endIndex = startIndex + text.length;

      var rng = range.create(textNode, startIndex, textNode, endIndex);

      editor.createLink({
        url: '/relative/url',
        text: '<iframe src="hackme.com"></iframe>',
        range: rng,
        isNewWindow: true,
      });

      await expectContentsAwait(
        context,
        '<p><a href="/relative/url" target="_blank">&lt;iframe src="hackme.com"&gt;&lt;/iframe&gt;</a></p>',
      );
    });

    it('should modify a link', async() => {
      context.invoke('code', '<p><a href="http://summernote.org">hello world</a></p>');

      var anchorNode = $editable.find('a')[0];
      var rng = range.createFromNode(anchorNode);

      editor.createLink({
        url: 'http://wow.summernote.org',
        text: 'summernote wow',
        range: rng,
      });

      await expectContentsAwait(context, '<p><a href="http://wow.summernote.org">summernote wow</a></p>');
    });

    it('should be limited when creating a link', async() => {
      var options = $.extend({}, $.summernote.options);
      options.maxTextLength = 5;
      context = new Context($('<div><p>hello</p></div>'), options);
      editor = context.modules.editor;

      editor.createLink({
        url: 'http://summernote.org',
        text: 'summernote',
      });
      await expectContentsAwait(context, '<p>hello</p>');
    });

    it('should be limited when modifying a link', async() => {
      var options = $.extend({}, $.summernote.options);
      options.maxTextLength = 5;
      context = new Context($('<p><a href="http://summernote.org">hello</a></p>'), options);

      var editable = context.layoutInfo.editable;
      var anchorNode = editable.find('a')[0];
      var rng = range.createFromNode(anchorNode);
      editor = context.modules.editor;

      editor.createLink({
        url: 'http://summernote.org',
        text: 'hello world',
        range: rng,
      });

      await expectContentsAwait(context, '<a href="http://summernote.org">hello</a>');
    });
  });

  describe('createLink with a script', () => {
    const RUN = 'window.executed=true';

    /** Link the first link or the only text, and tell what that changed. */
    function link(url, { text, options, html = '<p>hello</p>' } = {}) {
      $('body').empty();
      const onChange = vi.fn();
      const callbacks = { onChange };
      const $note = $('<div></div>').html(html).appendTo('body');
      context = new Context($note, $.extend({}, $.summernote.options, options, { callbacks }));
      editor = context.modules.editor;
      $editable = context.layoutInfo.editable;
      const target = $editable.find('a')[0] || $editable.find('p')[0];
      const rng = range.createFromNode(target.firstChild);
      const steps = editor.history.stack.length;
      onChange.mockClear();

      editor.createLink({ url, text: text ?? rng.toString(), range: rng });
      return { html: $editable.html(), changes: onChange.mock.calls.length, steps: editor.history.stack.length - steps };
    }

    const SCRIPTS = {
      'javascript': `javascript:${RUN}`,
      'capitals': `JaVaScRiPt:${RUN}`,
      'vbscript': `vbscript:${RUN}`,
      'a comment': `javascript://%0a${RUN}`,
      'spaces before it': ` \n\t javascript:${RUN}`,
      'void with more': `javascript:void(0);${RUN}`,
    };
    // checkLinkUrl() puts "http://" before these, but a callback may not.
    const HIDDEN = {
      'a control character before it': `\x01\x1fjavascript:${RUN}`,
      'a tab in it': `java\tscript:${RUN}`,
      'a line break before the colon': `javascript\n:${RUN}`,
    };

    Object.keys(SCRIPTS).forEach((name) => {
      it(`should not link ${name}`, () => {
        const unchanged = { html: '<p>hello</p>', changes: 0, steps: 0 };
        expect(link(SCRIPTS[name])).toEqual(unchanged);
        expect(link(SCRIPTS[name], { text: 'other' })).toEqual(unchanged);
      });
    });

    it('should not link what onCreateLink returns', () => {
      Object.values({ ...SCRIPTS, ...HIDDEN }).forEach((url) => {
        expect(link(url, { options: { onCreateLink: (url) => url } }).html, url).toBe('<p>hello</p>');
        expect(link('a', { options: { onCreateLink: () => url } }).html, url).toBe('<p>hello</p>');
      });
    });

    it('should make a hidden script harmless without a callback', () => {
      Object.values(HIDDEN).forEach((url) => {
        link(url);
        expect($editable.find('a').prop('protocol') ?? '', url).not.toBe('javascript:');
      });
    });

    it('should keep the link that it does not change', () => {
      const html = '<p><a href="https://example.com/" target="_blank">hello</a></p>';
      expect(link(`javascript:${RUN}`, { html })).toEqual({ html, changes: 0, steps: 0 });
      expect(link(`javascript:${RUN}`, { html, text: 'other' })).toEqual({ html, changes: 0, steps: 0 });
    });

    it('should link other urls as they are', () => {
      [
        'https://example.com/?a=javascript:b', '/path', '#anchor', '#javascript:a', 'mailto:a@example.com', 'tel:123', 'myapp:open',
        'javascripts:a', 'data:text/plain,a', 'javascript:;', 'javascript:void(0)', 'javascript:void(0);',
      ].forEach((url) => {
        expect(link(url), url).toEqual({ html: `<p><a href="${url}">hello</a></p>`, changes: 1, steps: 1 });
      });
    });

    it('should decide like the filter of the code view', () => {
      const url = `javascript:${RUN}`;
      const html = `<p><a href="${url}">hello</a></p>`;
      [
        [{ codeviewFilter: false }, html],
        [{ codeviewFilterRegex: /<\/?object[^>]*>/gi }, html],
        [{ codeviewFilterRegex: /<script[\s\S]*?<\/script[^>]*>/gi }, '<p>hello</p>'],
      ].forEach(([options, expected]) => {
        expect(link(url, { options }).html).toBe(expected);
        expect(context.invoke('codeview.purify', html).includes('javascript:')).toBe(expected === html);
      });
    });

    it('should not call onCreateLink more than once', () => {
      const onCreateLink = vi.fn((url) => url);
      link(' path ', { options: { onCreateLink } });
      expect(onCreateLink.mock.calls).toEqual([['path']]);
    });
  });

  describe('createLink over several paragraphs', () => {
    it('should give each link the same rel', () => {
      context.options.linkAddNoReferrer = true;
      context.options.linkAddNoOpener = true;
      context.invoke('code', '<p>one</p><p>two</p>');
      const $paras = $editable.find('p');
      const rng = range.create($paras[0].firstChild, 0, $paras[1].firstChild, 3);

      editor.createLink({ url: 'http://summernote.org', text: rng.toString(), range: rng, isNewWindow: true });

      expect($editable.find('a').get().map((a) => a.rel)).toEqual(['noreferrer noopener', 'noreferrer noopener']);
    });
  });

  describe('onApplyCustomStyle', () => {
    function selectAll() {
      $editable.appendTo('body');
      range.createFromNode($editable.find('p')[0]).normalize().select();
    }

    it('should get an onFormatBlock that applies the class of the target', () => {
      context.options.callbacks = {
        onApplyCustomStyle: ($target, context, onFormatBlock) => onFormatBlock('h4', $target),
      };
      selectAll();
      editor.formatBlock('h4', $('<h4 class="custom"></h4>'));
      expectContents(context, '<h4 class="custom">hello</h4>');
    });

    it('should get the tag name last, as a shortcut has no target', () => {
      context.options.callbacks = {
        onApplyCustomStyle: ($target, context, onFormatBlock, tagName) => onFormatBlock(tagName, $target),
      };
      selectAll();
      editor.formatH2();
      expectContents(context, '<h2>hello</h2>');
    });
  });

  describe('insertImagesAsDataURL', () => {
    it('should report a file that is not an image once, with the image', async() => {
      const onImageUploadError = vi.fn();
      context.options.callbacks = { onImageUploadError };

      editor.insertImagesAsDataURL([new File(['text'], 'fake.png', { type: 'image/png' })]);

      await vi.waitFor(() => expect(onImageUploadError).toHaveBeenCalled());
      await new Promise((resolve) => setTimeout(resolve, 50));
      expect(onImageUploadError).toHaveBeenCalledOnce();
      expect(onImageUploadError.mock.calls[0][0].is('img')).toBe(true);
    });

    it('should report a file that cannot be read once', async() => {
      const onImageUploadError = vi.fn();
      context.options.callbacks = { onImageUploadError };
      const read = vi.spyOn(FileReader.prototype, 'readAsDataURL').mockImplementation(function() {
        this.onerror(new ProgressEvent('error'));
      });

      editor.insertImagesAsDataURL([new File(['text'], 'gone.png')]);
      read.mockRestore();

      await vi.waitFor(() => expect(onImageUploadError).toHaveBeenCalled());
      await new Promise((resolve) => setTimeout(resolve, 50));
      expect(onImageUploadError).toHaveBeenCalledOnce();
    });
  });

  describe('without a selection', () => {
    beforeEach(() => {
      window.getSelection().removeAllRanges();
    });

    it('should ignore removed', () => {
      expect(() => editor.removed()).not.toThrow();
    });

    it('should remove media and report it', () => {
      const onMediaDelete = vi.fn();
      context.options.callbacks = { onMediaDelete };
      context.invoke('code', '<p>hello<img></p>');
      editor.saveTarget($editable.find('img')[0]);

      editor.removeMedia();

      expectContents(context, '<p>hello</p>');
      expect(onMediaDelete).toHaveBeenCalledOnce();
      expect($editable[0].contains(editor.getLastRange().sc)).toBe(true);
    });

    it('should keep the last range when the texts around an image are merged', () => {
      $editable.appendTo('body');
      context.invoke('code', '<p>hello<img>world</p>');
      const $img = $editable.find('img');
      range.create($img[0].nextSibling, 2).select();
      editor.setLastRange();
      editor.saveTarget($img[0]);

      editor.removeMedia();
      editor.insertText('X');

      expectContents(context, '<p>hellowoXrld</p>');
    });
  });

  describe('media commands', () => {
    const image = '<img style="width: 40px; height: 30px;">';

    function save(markup) {
      $editable.html(markup).appendTo('body');
      const $image = $editable.find('img');
      editor.saveTarget($image[0]);
      return $image;
    }

    it('should do nothing without a target, and report an empty jQuery object', () => {
      const onMediaDelete = vi.fn();
      context.options.callbacks = { onMediaDelete };
      editor.clearTarget();

      editor.resize('0.5');
      editor.floatMe('left');
      editor.removeMedia();

      expectContents(context, '<p>hello</p>');
      expect(onMediaDelete).toHaveBeenCalledOnce();
      expect(onMediaDelete.mock.calls[0][0]).toBeInstanceOf($);
      expect(onMediaDelete.mock.calls[0][0].length).toBe(0);
      expect(onMediaDelete.mock.calls[0][1]).toBe($editable);
      expect(() => editor.resizeTo({ x: 1, y: 2 }, $(), true)).not.toThrow();
    });

    it('should take a jQuery object as the target', () => {
      const $image = save(`<p>${image}</p>`);
      editor.saveTarget($image);
      editor.resize('0.5');
      expect($image.attr('style')).toBe('width: 50%;');
    });

    it('should resize the target', () => {
      const $image = save(`<p>${image}</p>`);
      [['0.25', 'width: 25%;'], ['x', 'width: 25%;'], ['-1', 'width: 0%;'], ['0', '']].forEach(([value, style]) => {
        editor.saveTarget($image[0]); // the image popover drops it after a change
        editor.resize(value);
        expect($image.attr('style'), value).toBe(style);
      });
    });

    it('should float the target', () => {
      const $image = save('<p><img class="a"></p>');
      editor.floatMe('left');
      expect($image[0].outerHTML).toBe('<img class="a note-float-left" style="float: left;">');
      editor.saveTarget($image[0]);
      editor.floatMe('right');
      expect($image[0].outerHTML).toBe('<img class="a note-float-right" style="float: right;">');
      editor.saveTarget($image[0]);
      editor.floatMe('none');
      expect($image[0].outerHTML).toBe('<img class="a" style="">');
    });

    it('should report the image that it removed, with its data', () => {
      const onMediaDelete = vi.fn();
      context.options.callbacks = { onMediaDelete };
      const $image = save(`<p>a${image}</p>`);
      $image.data('id', 7);

      editor.removeMedia();

      expect(onMediaDelete.mock.calls[0][0][0]).toBe($image[0]);
      expect(onMediaDelete.mock.calls[0][0].data('id')).toBe(7);
    });

    it('should remove the figure around an image, and report what held the image', () => {
      const onMediaDelete = vi.fn();
      context.options.callbacks = { onMediaDelete };
      save(`<p>a</p><figure><a>${image}</a></figure>`);
      const link = $editable.find('a')[0];

      editor.removeMedia();

      expectContents(context, '<p>a</p>');
      expect(onMediaDelete.mock.calls[0][0][0]).toBe(link);
    });

    it('should resize to a position, not below zero', () => {
      const $image = save(`<p>${image}</p>`).data('ratio', 0.5);
      [
        [{ x: 100, y: 80 }, true, 'width: 160px; height: 80px;'],
        [{ x: 100, y: 20 }, true, 'width: 100px; height: 50px;'],
        [{ x: '30', y: 20 }, false, 'width: 30px; height: 20px;'],
        [{ x: NaN, y: 10 }, false, 'width: 30px; height: 10px;'],
        [{ x: -5, y: 10 }, false, 'width: 0px; height: 10px;'],
      ].forEach(([pos, keepsRatio, style]) => {
        editor.resizeTo(pos, $image, keepsRatio);
        expect($image.attr('style')).toBe(style);
      });
    });
  });

  describe('the address of a link', () => {
    [[undefined, 'old'], [null, undefined]].forEach(([url, href]) => {
      it(`should be ${href} if onCreateLink returns ${url}`, () => {
        context.options.onCreateLink = () => url;
        $editable.html('<p><a href="old">hello</a></p>').appendTo('body');
        range.createFromNode($editable.find('a')[0].firstChild).select();
        editor.setLastRange();

        editor.createLink({ url: 'new', text: 'hello' });

        expect($editable.find('a').attr('href')).toBe(href);
      });
    });
  });

  it('should count the text of a node, but not of a comment, for the limit', () => {
    context.options.maxTextLength = 7;
    $editable.appendTo('body');
    editor.focus();
    editor.insertNode(document.createComment('a long comment'));
    expect($editable.html()).toContain('<!--a long comment-->');
    editor.insertNode($('<b>long</b>')[0]);
    expect($editable.find('b').length).toBe(0);
  });

  it('should tell whether the editable has the focus', () => {
    $editable.appendTo('body');
    editor.focus();
    expect(editor.hasFocus()).toBe(true);
    $editable[0].blur();
    expect(editor.hasFocus()).toBe(false);
  });

  it('should take the listeners of sites off the editable when it is destroyed', () => {
    const onInput = vi.fn();
    $editable.on('input', onInput);
    context.destroy();
    $editable.trigger('input');
    expect(onInput).not.toHaveBeenCalled();
  });

  it('should not link a selection without text', () => {
    $editable.appendTo('body');
    context.invoke('code', '<p>ab</p><hr><p>cd</p>');
    range.create($editable[0], 1, $editable[0], 2).select();
    editor.setLastRange();

    editor.createLink({ url: 'https://summernote.org', text: '' });

    expectContents(context, '<p>ab</p><hr><p>cd</p>');
  });

  describe('fontSize', () => {
    it('should use px if the current size has no unit', () => {
      $editable.appendTo('body');
      context.invoke('code', '<p style="font-size: calc(10px + 1vw)">hello</p>');
      range.createFromNode($editable.find('p')[0].firstChild).select();
      editor.setLastRange();

      editor.fontSize('18');

      expect($editable.find('span')[0].style.fontSize).toBe('18px');
    });
  });

  describe('a command after a native one', () => {
    it('should replace the selection with pasteHTML right after bold', () => {
      $editable.html('abc<br>def').appendTo('body');
      editor.focus();
      range.create($editable[0], 1, $editable[0], 3).select();
      editor.setLastRange();
      editor.bold();
      editor.pasteHTML('X');
      expect($editable.text()).toBe('abcX');
    });

    it('should not take over a selection that moved to another editor', () => {
      const cell = '<table><tbody><tr><td>cell</td></tr></tbody></table>';
      const options = $.extend({}, $.summernote.options);
      const $other = new Context($('<div></div>'), options).layoutInfo.editable;
      $other.html(cell).appendTo('body');
      $editable.html(cell).appendTo('body');
      range.createFromNode($editable.find('td')[0].firstChild).select();
      editor.setLastRange();
      $editable.one('input', () => {
        range.createFromNode($other.find('td')[0].firstChild).select();
      });

      editor.bold();
      expect(document.getSelection().anchorNode).toBe($other.find('td')[0].firstChild);
      expect($editable[0].contains(editor.getLastRange().sc)).toBe(true);
      editor.addRow('bottom');

      expect($other.find('tr').length).toBe(1);
    });
  });
});
