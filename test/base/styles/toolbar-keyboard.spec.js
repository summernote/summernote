import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import $ from 'jquery';
import '/packages/summernote/src/styles/lite/summernote-lite';

describe('Keyboard in the toolbar', () => {
  let $note, $toolbar;

  beforeEach(() => {
    $('body').empty();
    $note = $('<div><p>hello</p></div>').appendTo('body').summernote({
      toolbar: [['a', ['bold', 'style', 'italic']], ['b', ['color', 'codeview']]],
    });
    $toolbar = $note.next().find('.note-toolbar');
  });

  afterEach(() => {
    $note.summernote('destroy');
  });

  const press = (key, options) => {
    const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...options });
    document.activeElement.dispatchEvent(event);
    return event.defaultPrevented;
  };
  const button = (name) => $toolbar.find(name)[0];
  const stops = () => $toolbar.find('[tabindex="0"]').toArray();

  it('should move among the buttons, around the ends and past disabled ones', () => {
    const bold = button('.note-btn-bold');
    bold.focus();
    expect(press('ArrowLeft')).toBe(true);
    expect(document.activeElement).toBe(button('.btn-codeview'));
    expect(stops()).toEqual([button('.btn-codeview')]);
    press('ArrowRight');
    expect(document.activeElement).toBe(bold);
    press('End');
    expect(document.activeElement).toBe(button('.btn-codeview'));
    press('Home');
    expect(document.activeElement).toBe(bold);

    $.summernote.ui.toggleBtn($toolbar.find('.note-style .dropdown-toggle, .note-a .dropdown-toggle'), false);
    press('ArrowRight');
    expect(document.activeElement).toBe(button('.note-btn-italic'));
  });

  it('should leave other keys and shortcuts alone', () => {
    button('.note-btn-bold').focus();
    expect(press('ArrowDown')).toBe(false);
    expect(press('a')).toBe(false);
    expect(press('ArrowRight', { ctrlKey: true })).toBe(false);
    expect(document.activeElement).toBe(button('.note-btn-bold'));
  });

  it('should turn the arrows around from right to left', () => {
    $toolbar.css('direction', 'rtl');
    button('.note-btn-bold').focus();
    press('ArrowRight');
    expect(document.activeElement).toBe(button('.btn-codeview'));
  });

  it('should open a menu, move in it and come back', () => {
    const toggle = button('.note-a .dropdown-toggle');
    const items = $(toggle).next().find('a').toArray();
    const isOpen = () => toggle.getAttribute('aria-expanded') === 'true';

    toggle.focus();
    expect(press('ArrowDown')).toBe(true);
    expect(isOpen()).toBe(true);
    expect(document.activeElement).toBe(items[0]);
    press('ArrowUp');
    expect(document.activeElement).toBe(items[items.length - 1]);
    expect(press('Escape')).toBe(true);
    expect(isOpen()).toBe(false);
    expect(document.activeElement).toBe(toggle);

    press('Enter');
    expect(document.activeElement).toBe(items[0]);
    expect(press('Tab')).toBe(false);
    expect(isOpen()).toBe(false);
    expect(document.activeElement).toBe(toggle);
  });

  it('should move the stop when its button is disabled', () => {
    expect(stops()).toEqual([button('.note-btn-bold')]);
    $.summernote.ui.toggleBtn($toolbar.find('.note-btn-bold'), false);
    expect(stops()).toHaveLength(1);
    expect(stops()[0]).toBe(button('.note-a .dropdown-toggle'));
  });
});
