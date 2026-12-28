import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import $ from 'jquery';
import '/packages/summernote/src/styles/lite/summernote-lite';

describe('Widgets of lite', () => {
  let $note, $box, ui, lang;

  beforeEach(() => {
    $('body').empty();
    $note = $('<div><p>hello</p></div>').appendTo('body').summernote();
    $box = $('<div class="box" style="position: relative; margin: 10px; height: 200px"></div>').appendTo('body');
    ui = $.summernote.ui;
    lang = ui.options.langInfo;
  });

  afterEach(() => {
    $note.summernote('destroy');
    vi.useRealTimers();
  });

  const render = (options) => ui.button({ contents: 'text', container: '.box', ...options }).render($box);

  describe('Tooltip', () => {
    it('should show by jQuery events in its container, below the button', () => {
      const $button = render({ tooltip: 'Name' });
      $button.trigger('mouseenter');
      const $tooltip = $box.children('.note-tooltip');
      expect($tooltip.text()).toBe('Name');
      expect($tooltip.attr('class')).toBe('note-tooltip bottom in');
      const button = $button[0].getBoundingClientRect();
      const box = $box[0].getBoundingClientRect();
      expect(parseFloat($tooltip[0].style.top)).toBeCloseTo(button.bottom - box.top, 0);
      expect(parseFloat($tooltip[0].style.left))
        .toBeCloseTo(button.left - box.left + button.width / 2 - $tooltip.outerWidth() / 2, 0);
    });

    it('should hide by a click and leave the page', () => {
      vi.useFakeTimers();
      const $button = render({ tooltip: 'Name' }).trigger('mouseenter');
      $button.trigger('click');
      expect($('.note-tooltip.in')).toHaveLength(0);
      vi.advanceTimersByTime(200);
      expect($('.note-tooltip')).toHaveLength(0);
    });

    it('should keep its fields as jQuery objects, and the defaults of its options', () => {
      const $button = render({ tooltip: 'Name' });
      const tooltip = $button.data('_lite_tooltip');
      expect(tooltip.$node).toBeInstanceOf($);
      expect(tooltip.$node[0]).toBe($button[0]);
      expect(tooltip.$tooltip).toBeInstanceOf($);
      expect(tooltip.options).toEqual({ title: 'Name', container: '.box', target: '.box', trigger: 'hover focus', placement: 'bottom' });
    });

    it('should take the title of a color from its attributes or data', () => {
      const $color = ui.palette({
        colors: [['#000000']], colorsName: [['Black']], eventName: 'foreColor', container: '.box',
      }).render($box).find('.note-color-btn');
      const textOf = () => {
        $color.trigger('mouseenter');
        return $box.children('.note-tooltip').text();
      };
      expect(textOf()).toBe('Black');
      $color.attr('title', 'Title');
      expect(textOf()).toBe('Title');
      $color.removeAttr('title data-title').data('title', 5);
      expect(textOf()).toBe('5');
    });
  });

  describe('Dropdown', () => {
    const renderDropdown = (options) => ui.buttonGroup([
      ui.button({ data: { toggle: 'dropdown' }, container: '.box' }),
      ui.dropdown(options),
    ]).render($box);

    it('should keep its fields, and open by its method', () => {
      const $group = renderDropdown({ items: ['a'] });
      const dropdown = $group.children('button').data('_lite_dropdown');
      expect(dropdown.$button).toBeInstanceOf($);
      expect(dropdown.options).toEqual({ container: '.box', target: '.box' });
      dropdown.show();
      expect($group.hasClass('open')).toBe(true);
      expect(dropdown.$button.attr('aria-expanded')).toBe('true');
      dropdown.hide();
      expect($group.hasClass('open')).toBe(false);
      expect(dropdown.$button.attr('aria-expanded')).toBe('false');
    });

    it('should move left if it does not fit into the window', () => {
      const $group = renderDropdown({ items: ['a'] }).css({ position: 'absolute', right: 0 });
      $group.children('button').trigger('click');
      const menu = $group.children('.note-dropdown-menu')[0];
      expect(parseFloat(menu.style.marginLeft)).toBeLessThan(0);
      expect(menu.getBoundingClientRect().right).toBeCloseTo(document.documentElement.clientWidth - 10, 0);
    });

    it('should close by a click that a site triggers on the document', () => {
      const $group = renderDropdown({ items: ['a'] });
      $group.children('button').trigger('click');
      $(document).trigger('click');
      expect($group.hasClass('open')).toBe(false);

      $group.children('button').trigger('click');
      $(document).off('click.note-dropdown-menu', () => {}).trigger('click.note-dropdown-menu');
      expect($group.hasClass('open')).toBe(false);
    });

    it('should give the item and the value to itemClick, or the link to click', () => {
      const itemClick = vi.fn();
      const click = vi.fn();
      const items = [{ value: '5' }, { value: 'b', click }];
      const $links = renderDropdown({ items, itemClick, template: (item) => `<b>${item.value}</b>` }).find('a');
      $links.eq(0).children().trigger('click');
      expect(itemClick).toHaveBeenCalledExactlyOnceWith(expect.any($.Event), items[0], 5);
      $links.eq(1).trigger('click');
      expect(itemClick).toHaveBeenCalledTimes(1);
      expect(click.mock.calls[0][0]).toBeInstanceOf($);
      expect(click.mock.calls[0][0][0]).toBe($links[1]);
      expect($links.eq(0).data('item')).toBe(items[0]);
    });
  });

  it('should open and close a dialog with its events, by Escape and by its button', () => {
    const $dialog = ui.dialog({ title: 'title', body: 'body' }).render($box);
    const calls = [];
    $dialog.on('note.modal.show', () => calls.push('show')).on('note.modal.hide', () => calls.push('hide'));
    const modal = $dialog.data('modal');
    expect(modal.$modal[0]).toBe($dialog[0]);

    ui.showDialog($dialog);
    expect($dialog.is('.open:visible')).toBe(true);
    expect(modal.$backdrop.is(':visible')).toBe(true);
    $dialog.trigger($.Event('keydown', { which: 27 }));
    expect($dialog.is(':visible')).toBe(false);
    expect(modal.$backdrop.is(':visible')).toBe(false);

    ui.showDialog($dialog);
    ui.hideDialog($dialog);
    ui.showDialog($dialog);
    $dialog.find('.close i').trigger('click');
    expect(calls).toEqual(['show', 'hide', 'show', 'hide', 'show', 'hide']);
  });

  it('should pick the size of a table', () => {
    const itemClick = vi.fn();
    const $group = ui.tableDropdownButton({ title: 'table', col: 10, row: 10, itemClick }).appendTo($box);
    const $catcher = $group.find('.note-dimension-picker-mousecatcher');
    expect($catcher[0].style.width).toBe('10em');
    $catcher.trigger($.Event('mousemove', { offsetX: 80, offsetY: 60 }));
    expect($catcher.data('value')).toBe('5x4');
    expect($group.find('.note-dimension-display').html()).toBe('5 x 4');
    expect($group.find('.note-dimension-picker-highlighted')[0].style.cssText).toBe('width: 5em; height: 4em;');
    expect($group.find('.note-dimension-picker-unhighlighted')[0].style.cssText).toBe('width: 6em; height: 5em;');
    $catcher.trigger('mouseup');
    expect(itemClick).toHaveBeenCalledTimes(1);
  });

  it('should keep the picked color on the button of colorDropdownButton', () => {
    const itemClick = vi.fn();
    const $group = ui.colorDropdownButton({
      title: '<i class="note-recent-color"></i>', lang, colors: [['#112233']], itemClick,
    }).appendTo($box);
    expect($group.find('.note-recent-color')[0].style.backgroundColor).toBe('rgb(255, 255, 0)');
    $group.find('.note-color-btn[data-event="foreColor"]').trigger('click');
    expect($group.find('.note-recent-color')[0].style.color).toBe('rgb(17, 34, 51)');
    expect($group.find('.note-current-color-button').attr('data-foreColor')).toBe('#112233');
    $group.find('[data-value="cpbackColor"]').trigger('click');
    expect(itemClick.mock.calls).toEqual([['foreColor', '#112233'], ['backColor', '#21104a']]);
  });

  it('should check the item with the value', () => {
    const $menu = ui.dropdownCheck({ items: ['a', 'b c'], checkClassName: 'check' }).render();
    ui.check($menu, 'a');
    ui.check($menu, 'b c');
    expect($menu.find('.checked').attr('data-value')).toBe('b c');
    expect($menu.children().toArray().map((node) => node.getAttribute('aria-checked'))).toEqual(['false', 'true']);
    expect(ui.getDialogBody(ui.dialog({ body: 'x' }).render()).html()).toBe('x');
  });
});
