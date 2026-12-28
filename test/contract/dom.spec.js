import { describe, it, expect, vi } from 'vitest';
import { select } from '/test/util';
import $ from 'jquery';
import '/packages/summernote/src/styles/lite/summernote-lite';
import { expectJQueryEvent } from './util';

const { dom, range, lists } = $.summernote;

describe('$.summernote.dom', () => {
  it('should tell the class of an element and of a jQuery object', () => {
    const $editable = $('<div class="note-editable"></div>');
    const $sizing = $('<div class="note-control-sizing"></div>');
    expect(dom.isEditable($editable)).toBe(true);
    expect(dom.isEditable($editable[0])).toBe(true);
    expect(dom.isEditable($sizing)).toBe(false);
    expect(dom.isControlSizing($sizing)).toBe(true);
    expect(dom.isControlSizing($sizing[0])).toBe(true);
    expect(dom.isControlSizing($editable)).toBe(false);

    [document, document.createTextNode('a'), document.createDocumentFragment(), $()].forEach((node) => {
      expect(dom.isEditable(node)).toBe(false);
      expect(dom.isControlSizing(node)).toBe(false);
    });
    [null, undefined].forEach((node) => {
      expect(dom.isEditable(node)).toBeFalsy();
      expect(dom.isControlSizing(node)).toBeFalsy();
    });
  });

  it('should read the value of a jQuery object', () => {
    const $textarea = $('<textarea></textarea>').val('<p>a\nb</p>');
    const $div = $('<div><p>a\nb</p></div>');
    [$textarea, $div].forEach(($node) => {
      expect(dom.value($node)).toBe('<p>a\nb</p>');
      expect(dom.value($node, true)).toBe('<p>ab</p>');
      expect(dom.html($node)).toBe('<p>a\nb</p>');
      expect(dom.html($node, true)).toBe('<p>a\nb</p>');
    });
    expect(dom.html($('<div><ul><li>a</li></ul><p>b</p></div>'), true)).toBe('<ul>\n<li>a</li>\n</ul>\n<p>b</p>');
  });

  it('should attach and detach jQuery events', () => {
    const $node = $('<div><b></b></div>');
    const click = vi.fn();
    const custom = vi.fn();
    const events = { 'click focusin': click, 'summernote.change': custom };
    dom.attachEvents($node, events);
    $node.find('b')[0].dispatchEvent(new MouseEvent('click', { bubbles: true }));
    $node.trigger('focusin');
    $node.trigger('summernote.change', ['html', 'more']);
    expect(click).toHaveBeenCalledTimes(2);
    expectJQueryEvent(click.mock.calls[0][0]);
    expect(click.mock.calls[0][0].target).toBe($node.find('b')[0]);
    expect(click.mock.contexts[0]).toBe($node[0]);
    expect(custom.mock.lastCall.slice(1)).toEqual(['html', 'more']);

    const other = vi.fn();
    $node.on('click', other);
    dom.detachEvents($node, events);
    $node.trigger('click').trigger('summernote.change');
    expect(click).toHaveBeenCalledTimes(2);
    expect(custom).toHaveBeenCalledTimes(1);
    expect(other).toHaveBeenCalledTimes(1);
  });

  it('should find the position below a placeholder', () => {
    const $box = $('<div></div>').css({ position: 'absolute', left: 30, top: 40, width: 10, height: 20, margin: 5 }).appendTo('body');
    [$box, $box[0]].forEach((placeholder) => {
      expect(dom.posFromPlaceholder(placeholder)).toEqual({ left: 35, top: 75 });
    });
    $box.remove();
  });

  it('should append the elements of a jQuery object, an array or a node list', () => {
    const html = '<b>1</b><i>2</i>';
    [$(html), $(html).toArray(), document.createRange().createContextualFragment(html).querySelectorAll('*')].forEach((children) => {
      const parent = document.createElement('p');
      expect(dom.appendChildNodes(parent, children)).toBe(parent);
      expect(parent.innerHTML).toBe(html);
    });
  });

  it('should return elements, not jQuery objects', () => {
    const $p = $('<p><b>a</b></p>');
    const wrapper = dom.wrap($p.find('b')[0], 'span');
    expect(wrapper).toBeInstanceOf(HTMLSpanElement);
    expect($p.html()).toBe('<span><b>a</b></span>');
    expect(dom.create('div')).toBeInstanceOf(HTMLDivElement);
    expect(dom.createText('a')).toBeInstanceOf(Text);
    expect(dom.ancestor($p.find('b')[0], dom.isPara)).toBe($p[0]);
    expect(dom.replace(wrapper, 'u')).toBe($p.children('u')[0]);
    expect(dom.listDescendant($p[0])).toEqual($p.find('*').addBack().contents().toArray());
  });
});

describe('$.summernote.lists', () => {
  it('should take jQuery objects like arrays', () => {
    const $items = $('<i>1</i><i>2</i><i>3</i>');
    const [first, second, third] = $items.toArray();
    expect(lists.head($items)).toBe(first);
    expect(lists.last($items)).toBe(third);
    expect(lists.from($items)).toEqual([first, second, third]);
    expect(lists.from($items)).toBeInstanceOf(Array);
    expect(lists.contains(lists.from($items), second)).toBe(true);
    expect(lists.all($items, (node) => node.nodeName === 'I')).toBe(true);
    expect(lists.unique($items.add($items))).toEqual([first, second, third]);
    expect(lists.isEmpty($())).toBe(true);
    expect(lists.isEmpty($items)).toBe(false);
  });
});

describe('$.summernote.range', () => {
  it('should be chainable and work on elements', () => {
    const $editable = $('<div class="note-editable" contenteditable="true"><p>hello</p></div>').appendTo('body');
    const text = $editable.find('p')[0].firstChild;
    $editable.trigger('focus');
    select(text, 1, text, 3);

    const rng = range.create();
    expect([rng.sc, rng.so, rng.ec, rng.eo]).toEqual([text, 1, text, 3]);
    expect(rng.toString()).toBe('el');
    expect(rng.isCollapsed()).toBe(false);
    expect(rng.isOnEditable()).toBeTruthy();
    expect(rng.nativeRange()).toBeInstanceOf(Range);
    expect(rng.select()).toBe(rng);
    expect(range.createFromNode($editable.find('p')[0]).toString()).toBe('hello');

    const pasted = rng.pasteHTML('<b>x</b><i>y</i>');
    expect(pasted).toBeInstanceOf(Array);
    expect(pasted.map(({ nodeName }) => nodeName)).toEqual(['B', 'I']);
    expect($editable.html()).toBe('<p>h<b>x</b><i>y</i>lo</p>');

    const node = document.createElement('u');
    expect(range.create($editable.find('p')[0], 0).insertNode(node)).toBe(node);
    expect(range.create()).toBeTruthy();
    $editable.remove();
  });

  it('should scroll a container that is a jQuery object or an element', () => {
    const $box = $('<div style="height: 50px; overflow: auto"><p style="height: 500px">a</p><p>b</p></div>').appendTo('body');
    const rng = range.createFromNode($box.find('p')[1].firstChild);
    [$box, $box[0]].forEach((container) => {
      $box.scrollTop(0);
      expect(rng.scrollIntoView(container)).toBe(rng);
      expect($box.scrollTop()).toBeGreaterThan(400);
    });
    $box.remove();
  });
});
