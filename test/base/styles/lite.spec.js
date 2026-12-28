/**
 * lite.spec.js
 * (c) 2015~ Summernote Team
 * summernote may be freely distributed under the MIT license./
 */

import { describe, it, expect, vi } from 'vitest';
import $ from 'jquery';
import describeStyle from './smoke';
import describeMarkup from './markup';
import '/packages/summernote/src/styles/lite/summernote-lite';

describeStyle('lite', { editor: 'note-frame', toolbar: 'note-toolbar', button: 'note-btn', dialog: '.note-modal-content' });
describeMarkup('lite');

describe('Lite helpers for plugins', () => {
  let ui, lang;

  beforeEach(() => {
    $('body').empty(); // important !
    $('<div></div>').appendTo('body').summernote();
    ui = $.summernote.ui;
    lang = ui.options.langInfo;
    vi.spyOn(console, 'warn');
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('should find the content of a popover', () => {
    expect(ui.getPopoverContent(ui.popover({}).render())).toHaveLength(1);
  });

  it('should give the buttons of the dropdown helpers a tooltip', () => {
    const option = { title: 'title', tooltip: 'tooltip', items: ['a'], colors: [['#000000']], lang };
    const $groups = [
      ui.dropdownButton(option),
      ui.dropdownCheckButton({ ...option, checkClassName: 'check' }),
      ui.paragraphDropdownButton({ ...option, items: [[], []] }),
      ui.tableDropdownButton({ ...option, col: 10, row: 10 }),
      ui.colorDropdownButton(option),
    ];
    $groups.forEach(($group) => {
      expect($group.find('.dropdown-toggle').data('_lite_tooltip')).toBeDefined();
    });
    expect(console.warn).not.toHaveBeenCalled();
  });

  it('should name the color pickers of colorDropdownButton', () => {
    const $group = ui.colorDropdownButton({ title: 'title', lang, colors: [['#112233']] });
    expect($group.find('#html5bcp').attr('aria-label')).toBe('Background Color');
    expect($group.find('#html5fcp').attr('aria-label')).toBe('Text Color');
  });

  it.each([
    ['fore', 'foreColor', undefined],
    ['back', 'backColor', '#FFFF00'],
  ])('should pick a color by colorDropdownButton of type %s', (type, eventName, initial) => {
    const itemClick = vi.fn();
    const $group = ui.colorDropdownButton({
      title: '<i class="note-recent-color"></i>', lang, colors: [['#112233']], itemClick,
    }, type).appendTo('body');

    expect($group.find('.note-current-color-button').attr('data-backColor')).toBe(initial);
    const $color = $group.find(`.note-color-btn[data-event="${eventName}"]`);
    expect($color.attr('aria-label')).toBe('#112233');
    $color.trigger('click');
    expect(itemClick).toHaveBeenCalledExactlyOnceWith(eventName, '#112233');
  });
});
