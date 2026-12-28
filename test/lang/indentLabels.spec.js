import $ from 'jquery';
import { describe, expect, it } from 'vitest';

window.jQuery = $;
$.summernote = $.summernote || { lang: {} };
await import('/packages/lang/src/summernote-az-AZ.js');
await import('/packages/lang/src/summernote-tr-TR.js');

describe('indent and outdent labels', () => {
  it('az-AZ does not swap them', () => {
    const { paragraph } = $.summernote.lang['az-AZ'];
    expect(paragraph.indent).to.equal('Girintini artır');
    expect(paragraph.outdent).to.equal('Girintini azalt');
  });

  it('tr-TR does not swap them', () => {
    const { paragraph } = $.summernote.lang['tr-TR'];
    expect(paragraph.indent).to.equal('Girintiyi artır');
    expect(paragraph.outdent).to.equal('Girintiyi azalt');
  });
});
