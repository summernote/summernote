import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import $ from 'jquery';
import '/packages/summernote/src/styles/lite/summernote-lite';

describe('Components with what sites give them', () => {
  let $note, ui;

  beforeEach(() => {
    $note = $('<div><p>hello</p></div>').appendTo('body').summernote();
    ui = $.summernote.ui;
  });

  afterEach(() => {
    $note.summernote('destroy');
    $note.remove();
    $('.mine').remove();
  });

  const htmlOf = ($nodes) => $nodes.toArray().map((node) => node.outerHTML).join('');

  it('should write null, undefined and numbers in data as attributes of jQuery', () => {
    const button = ui.button({ data: { a: null, b: undefined, c: 0, d: '' } }).render()[0];
    expect(button.hasAttribute('data-a')).toBe(false);
    expect(button.hasAttribute('data-b')).toBe(false);
    expect(button.getAttribute('data-c')).toBe('0');
    expect(button.getAttribute('data-d')).toBe('');
  });

  it('should take several class names, in any spacing', () => {
    const $button = ui.button({ className: '  one\n two ' }).render();
    expect($button.attr('class')).toBe('note-btn one two');
    expect(ui.button({ className: ' ' }).render().attr('class')).toBe('note-btn');
  });

  it('should fill all elements of a component with several', () => {
    const $nodes = ui.airEditable({ className: 'x', contents: $('<b>a</b>'), data: { k: 1 } }).render();
    expect($nodes).toHaveLength(2);
    $nodes.each((idx, node) => {
      expect(node.innerHTML).toBe('<b>a</b>');
      expect(node.classList.contains('x')).toBe(true);
      expect(node.getAttribute('data-k')).toBe('1');
    });
  });

  it('should render the children of a plugin into a jQuery object', () => {
    const render = vi.fn(($parent) => $parent.append('<i></i>'));
    expect(ui.buttonGroup([{ render }]).render().html()).toBe('<i></i>');
    expect(render.mock.calls[0][0]).toBeInstanceOf($);
  });

  it('should append to each parent', () => {
    const $parents = $('<p></p><p></p>');
    const $button = ui.button({}).render($parents);
    expect($parents.find('button')).toHaveLength(2);
    expect($parents.eq(1).children()[0]).toBe($button[0]);
    expect(ui.button({}).render($())).toHaveLength(1);
  });

  it('should run scripts in contents once they are in the page', () => {
    window.renderedScripts = 0;
    ui.buttonGroup({ className: 'mine', contents: '<script>window.renderedScripts++</script>' }).render($('body'));
    expect(window.renderedScripts).toBe(1);
    delete window.renderedScripts;
  });

  it('should place a popover by a direction, or by none', () => {
    const classOf = (options) => ui.popover(options).render().attr('class');
    expect(classOf({})).toBe('note-popover bottom');
    expect(classOf({ direction: 'top' })).toBe('note-popover bottom top');
    expect(classOf({ direction: '' })).toBe('note-popover bottom');
    expect(classOf({ direction: null })).toBe('note-popover bottom');
  });

  it('should hide the arrow of a popover, if there is one', () => {
    expect(ui.popover({ hideArrow: true }).render().children()[0].style.display).toBe('none');
    expect(ui.popover({ hideArrow: true, contents: 'text' }).render().html()).toBe('text');
  });

  it('should take nodes and nothing as items of a dropdown', () => {
    const template = (item) => ({ a: $('<b>A</b>'), b: undefined, c: '<i>C</i>' })[item];
    const $menu = ui.dropdown({ items: ['a', 'b', 'c'], template }).render();
    expect($menu.children().toArray().map((node) => node.innerHTML)).toEqual(['<b>A</b>', '', '<i>C</i>']);
    expect(htmlOf(ui.dropdown({ items: $('<b>a</b>') }).render()))
      .toBe('<div class="note-dropdown-menu" role="group"><b>a</b></div>');
  });

  it('should switch the state of a button for what is not a boolean', () => {
    const $button = ui.button({}).render();
    ui.toggleBtnActive($button);
    expect($button.attr('aria-pressed')).toBe('true');
    ui.toggleBtnActive($button, null);
    expect($button.attr('aria-pressed')).toBe('false');
    ui.toggleBtnActive($(), true);
    ui.toggleBtn($(), true);
  });

  it('should run scripts of the editable when the layout is removed', () => {
    window.removedLayouts = 0;
    const $other = $('<div class="mine"></div>').appendTo('body');
    const layoutInfo = ui.createLayout($other);
    layoutInfo.editable[0].innerHTML = '<script>window.removedLayouts++</script>';
    const onRemove = vi.fn();
    layoutInfo.toolbar.data('kept', 1).on('click', onRemove);
    ui.removeLayout($other, layoutInfo);
    expect(window.removedLayouts).toBe(1);
    expect(layoutInfo.toolbar.data('kept')).toBeUndefined();
    delete window.removedLayouts;
  });

  it('should take class names in an array, also several in one entry', () => {
    const $node = $.summernote.ui.buttonGroup({ className: ['a', 'b c', ''] }).render();
    expect($node.attr('class')).toMatch(/ a b c$/);
  });
});
