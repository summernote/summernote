/**
 * Shortcuts.spec.js
 * (c) 2015~ Summernote Team
 * summernote may be freely distributed under the MIT license./
 */

import { describe, it, expect, vi, afterEach } from 'vitest';
import { dispatchKey, select } from '/test/util';
import $ from 'jquery';
import env from '@summernote/core/env';
import key from '@summernote/core/key';
import Context from '@summernote/editor/Context';
import '/packages/summernote/src/styles/lite/summernote-lite';

describe('Keyboard shortcuts', () => {
  const isMac = env.isMac;
  let context, $editable;

  function createEditor(options) {
    $('body').empty(); // important !
    const $note = $('<div><p>hello</p></div>').appendTo('body');
    context = new Context($note, $.extend(true, {}, $.summernote.options, options));
    $editable = context.layoutInfo.editable;
    context.invoke('editor.focus');
    selectText();
  }

  function selectText() {
    const textNode = $editable.find('p')[0].firstChild;
    select(textNode, 0, textNode, 5);
  }

  function press(keyName, modifiers) {
    return dispatchKey($editable[0], 'keydown', key.code[keyName], modifiers);
  }

  afterEach(() => {
    env.isMac = isMac;
  });

  [
    { platform: 'pc', mod: { ctrlKey: true }, otherMod: { metaKey: true }, redo: ['Y', { ctrlKey: true }] },
    { platform: 'mac', mod: { metaKey: true }, otherMod: { ctrlKey: true }, redo: ['Z', { metaKey: true, shiftKey: true }] },
  ].forEach(({ platform, mod, otherMod, redo }) => {
    describe(`on ${platform}`, () => {
      beforeEach(() => {
        env.isMac = platform === 'mac';
        createEditor();
      });

      it('should format the selection and undo and redo it', () => {
        expect(press('B', mod).defaultPrevented, 'default action of the key is prevented').toBe(true);
        expect($editable.html()).toBe('<p><b>hello</b></p>');

        press('Z', mod);
        expect($editable.html()).toBe('<p>hello</p>');

        press(...redo);
        expect($editable.html()).toBe('<p><b>hello</b></p>');
      });

      it('should format the block', () => {
        press('NUM2', mod);
        expect($editable.html()).toBe('<h2>hello</h2>');
      });

      it('should distinguish the shortcut with SHIFT', () => {
        press('L', mod);
        expect($editable.html()).toBe('<p>hello</p>');

        press('NUM7', { ...mod, shiftKey: true });
        expect($editable.html()).toBe('<ul><li>hello</li></ul>');
      });

      it('should show the link dialog', () => {
        const $dialog = context.modules.linkDialog.$dialog;
        expect($dialog.is(':visible')).toBe(false);
        press('K', mod);
        expect($dialog.is(':visible'), 'link dialog is visible').toBe(true);
      });

      it('should ignore the modifier of the other platform', () => {
        expect(press('B', otherMod).defaultPrevented).toBe(false);
        expect($editable.html()).toBe('<p>hello</p>');
      });
    });
  });

  it('should insert a paragraph by ENTER', () => {
    createEditor();
    const textNode = $editable.find('p')[0].firstChild;
    select(textNode, 2);

    expect(press('ENTER').defaultPrevented, 'default action of the key is prevented').toBe(true);
    expect($editable.html()).toBe('<p>he</p><p>llo</p>');
  });

  describe('TAB', () => {
    const table = '<table><tbody><tr><td>a</td><td>b</td></tr></tbody></table>';

    function putCaret(selector, offset) {
      select($editable.find(selector)[0].firstChild, offset);
      context.invoke('editor.setLastRange');
    }

    it('should be left to the browser by default', () => {
      createEditor();
      putCaret('p', 5);

      expect(press('TAB').defaultPrevented, 'default action of TAB is prevented').toBe(false);
      expect(press('TAB', { shiftKey: true }).defaultPrevented, 'default action of SHIFT+TAB is prevented').toBe(false);
      expect($editable.html()).toBe('<p>hello</p>');
    });

    it('should be left to the browser with tabDisable, even with a keymap entry of the site', () => {
      const keyMap = { 'TAB': 'indent', 'SHIFT+TAB': 'outdent' };
      createEditor({ tabDisable: true, keyMap: { pc: keyMap, mac: keyMap } });
      putCaret('p', 5);

      expect(press('TAB').defaultPrevented, 'default action of TAB is prevented').toBe(false);
      expect(press('TAB', { shiftKey: true }).defaultPrevented, 'default action of SHIFT+TAB is prevented').toBe(false);
      expect($editable.html()).toBe('<p>hello</p>');
    });

    it('should be left to the browser at maxTextLength', () => {
      createEditor({ tabDisable: true, maxTextLength: 5 });
      putCaret('p', 5);

      expect(press('TAB').defaultPrevented, 'default action of TAB is prevented').toBe(false);
      expect(press('TAB', { shiftKey: true }).defaultPrevented, 'default action of SHIFT+TAB is prevented').toBe(false);
    });

    it('should insert spaces without tabDisable', () => {
      createEditor({ tabDisable: false });
      putCaret('p', 5);

      expect(press('TAB').defaultPrevented, 'default action of TAB is prevented').toBe(true);
      expect($editable.html()).toBe('<p>hello&nbsp;&nbsp;&nbsp;&nbsp;</p>');
    });

    it('should move between the cells of a table without tabDisable', () => {
      createEditor({ tabDisable: false });
      $editable.html(table);
      putCaret('td', 0);
      const cell = () => $(window.getSelection().anchorNode).closest('td').text();

      expect(press('TAB').defaultPrevented, 'default action of TAB is prevented').toBe(true);
      expect(cell()).toBe('b');
      expect(press('TAB', { shiftKey: true }).defaultPrevented, 'default action of SHIFT+TAB is prevented').toBe(true);
      expect(cell()).toBe('a');
      expect($editable.html()).toBe(table);
    });
  });

  it('should not run a shortcut prevented by the keydown callback', () => {
    const onKeydown = vi.fn((event) => event.preventDefault());
    createEditor({ callbacks: { onKeydown } });

    press('ENTER');
    expect(onKeydown).toHaveBeenCalledTimes(1);
    expect($editable.html()).toBe('<p>hello</p>');
  });

  it('should block native formatting if shortcuts is off', () => {
    createEditor({ shortcuts: false });

    ['B', 'I', 'U'].forEach((keyName) => {
      expect(press(keyName, { ctrlKey: true }).defaultPrevented, `default action of ${keyName} is prevented`).toBe(true);
    });
    expect(press('K', { ctrlKey: true }).defaultPrevented, 'default action of K is prevented').toBe(false);
    expect($editable.html()).toBe('<p>hello</p>');
  });

  it('should block typing at maxTextLength except removing, moving and replacing', () => {
    createEditor({ maxTextLength: 5 });
    const textNode = $editable.find('p')[0].firstChild;

    // a character replaces the selection
    context.invoke('editor.setLastRange');
    expect(press('E').defaultPrevented, 'replacing is prevented').toBe(false);

    select(textNode, 5);
    context.invoke('editor.setLastRange');
    expect(press('E').defaultPrevented, 'typing is prevented').toBe(true);
    expect(press('BACKSPACE').defaultPrevented, 'BACKSPACE is prevented').toBe(false);
    expect(press('LEFT').defaultPrevented, 'LEFT is prevented').toBe(false);
  });
});
