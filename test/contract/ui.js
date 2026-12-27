import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import $ from 'jquery';
import { expectJQuery, expectJQueryEvent } from './util';

/**
 * What plugins get from `$.summernote.ui` and give to it: jQuery objects.
 *
 * @param {String} style - $.summernote.interface
 */
export default function describeUi(style) {
  describe(`$.summernote.ui of ${style}`, () => {
    let $note, ui;

    beforeEach(() => {
      $('body').empty();
      $note = $('<div><p>hello</p></div>').appendTo('body').summernote();
      ui = $.summernote.ui;
    });

    afterEach(() => {
      $note.summernote('destroy');
    });

    it('should be the ui of the last editor', () => {
      expect(ui).toBe($note.data('summernote').ui);
      expect(ui.options).toBe($note.data('summernote').options);
      expect($.summernote.ui_template(ui.options).button).toBeTypeOf('function');
    });

    it.each([
      ['editor'], ['toolbar'], ['editingArea'], ['codable'], ['editable'], ['statusbar'], ['airEditor'], ['airEditable'],
      ['buttonGroup'], ['button'], ['dialog', { title: 'title', body: 'body', footer: 'footer' }], ['popover'], ['checkbox'],
      ['dropdown', { items: ['a'] }], ['dropdownCheck', { items: ['a'], checkClassName: 'check' }],
      ['palette', { colors: [['#000000']], colorsName: [['Black']], eventName: 'foreColor' }],
    ])('should render %s as a jQuery object', (name, options = {}) => {
      const callback = vi.fn();
      const $node = ui[name]({ className: 'mine', callback, ...options }).render();
      expectJQuery($node);
      expect($node.length).toBeGreaterThan(0);
      expect($node[0].isConnected).toBe(false);
      expect($node.hasClass('mine')).toBe(true);
      expect(callback).toHaveBeenCalledTimes(1);
      expectJQuery(callback.mock.calls[0][0], $node.toArray());

      const $parent = $('<div></div>');
      const $child = ui[name](options).render($parent);
      expectJQuery($child, $parent.contents().toArray());
    });

    it.each([
      ['markup', () => '<b>a</b>'],
      ['an element', () => $('<b>a</b>')[0]],
      ['a jQuery object', () => $('<b>a</b>')],
      ['elements', () => $('<b>a</b>').toArray()],
    ])('should take %s as contents', (name, contents) => {
      expect(ui.button({ contents: contents() }).render().html()).toBe('<b>a</b>');
    });

    it('should call click with a jQuery event and the element as this', () => {
      const click = vi.fn();
      const $button = ui.button({ click, data: { value: 'x' } }).render().appendTo('body');
      $button[0].click();
      expect(click).toHaveBeenCalledTimes(1);
      expectJQueryEvent(click.mock.calls[0][0]);
      expect(click.mock.calls[0][0].originalEvent.type).toBe('click');
      expect(click.mock.contexts[0]).toBe($button[0]);
      expect($button.data('value')).toBe('x');
      expect($button.attr('data-value')).toBe('x');
    });

    it('should render the children into their parent', () => {
      const $child = vi.fn();
      const $group = ui.buttonGroup([ui.button({ callback: $child }), ui.button({})]).render();
      expect($group.children('button')).toHaveLength(2);
      expectJQuery($child.mock.calls[0][0], [$group.children()[0]]);
      expect(ui.popover([ui.button({})]).render().find('.note-children-container > button')).toHaveLength(1);
    });

    it('should return markup for icons', () => {
      expect(ui.icon('note-icon-bold')).toBe('<i class="note-icon-bold"></i>');
      expect(ui.icon('note-icon-bold', 'span')).toBe('<span class="note-icon-bold"></span>');
      expect(ui.icon('<b></b>')).toBe('<b></b>');
    });

    it('should toggle buttons given as jQuery objects', () => {
      const $buttons = $('<div></div>').append(ui.button({}).render(), ui.button({}).render()).children();
      ui.toggleBtn($buttons, '');
      $buttons.each((idx, node) => expect(node.disabled).toBe(true));
      ui.toggleBtn($buttons, 'text');
      $buttons.each((idx, node) => expect(node.disabled).toBe(false));

      ui.toggleBtnActive($buttons, true);
      $buttons.each((idx, node) => expect(node.classList.contains('active')).toBe(true));
      ui.toggleBtnActive($buttons, false);
      expect($buttons.filter('.active')).toHaveLength(0);
    });

    it('should show and hide a dialog given as a jQuery object, and tell once', async() => {
      const $dialog = ui.dialog({ title: 'title', body: '<input class="mine">' }).render().appendTo('body');
      const onShown = vi.fn();
      const onHidden = vi.fn();
      ui.onDialogShown($dialog, onShown);
      ui.onDialogHidden($dialog, onHidden);

      for (let i = 0; i < 2; i++) {
        ui.showDialog($dialog);
        await vi.waitFor(() => expect($dialog.is(':visible')).toBe(true));
        await vi.waitFor(() => expect(onShown).toHaveBeenCalledTimes(1));
        ui.hideDialog($dialog);
        await vi.waitFor(() => expect($dialog.is(':visible')).toBe(false));
        await vi.waitFor(() => expect(onHidden).toHaveBeenCalledTimes(1));
      }
      expectJQueryEvent(onShown.mock.calls[0][0]);
      expectJQueryEvent(onHidden.mock.calls[0][0]);
      $dialog.remove();
    });

    it('should create and remove a layout of jQuery objects', () => {
      const $other = $('<div><p>other</p></div>').appendTo('body');
      const layoutInfo = ui.createLayout($other);
      expect(Object.keys(layoutInfo).sort()).toEqual([
        'codable', 'editable', 'editingArea', 'editor', 'note', 'statusbar', 'toolbar',
      ]);
      Object.values(layoutInfo).forEach(($part) => expectJQuery($part));
      expect(layoutInfo.note).toBe($other);
      expect($other.next()[0]).toBe(layoutInfo.editor[0]);

      $other.hide();
      layoutInfo.editable.html('<p>changed</p>');
      ui.removeLayout($other, layoutInfo);
      expect(layoutInfo.editor[0].isConnected).toBe(false);
      expect($other.html()).toBe('<p>changed</p>');
      expect($other.is(':visible')).toBe(true);
    });
  });
}
