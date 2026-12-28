/**
 * HelpDialog.spec.js
 * (c) 2015~ Summernote Team
 * summernote may be freely distributed under the MIT license./
 */

import { describe, it, expect } from 'vitest';
import $ from 'jquery';
import Context from '@summernote/editor/Context';
import { version } from '/packages/summernote/package.json';
import '/packages/summernote/src/styles/lite/summernote-lite';

describe('HelpDialog', () => {
  it('should show the package version', () => {
    expect($.summernote.version).to.equal(version);

    var $note = $('<div></div>').appendTo('body');
    var context = new Context($note, $.extend({}, $.summernote.options));
    context.initialize();

    var footer = context.modules.helpDialog.$dialog.text();
    expect(footer).to.have.string('Summernote ' + version);
    context.destroy();
  });

  it('should list the keys for Tab only if the editor handles them', () => {
    const keys = (options) => {
      const context = new Context($('<div></div>').appendTo('body'), $.extend({}, $.summernote.options, options));
      const names = context.modules.helpDialog.$dialog.find('kbd').get().map((node) => node.textContent);
      context.destroy();
      return names;
    };

    expect(keys({ tabDisable: false })).toEqual(expect.arrayContaining(['ESC', 'TAB', 'SHIFT+TAB']));
    expect(keys({ tabDisable: true })).toContain('ESC');
    expect(keys({ tabDisable: true }).filter((name) => name.includes('TAB'))).toEqual([]);
  });
});
