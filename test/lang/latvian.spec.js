import $ from 'jquery';
import { expect, it } from 'vitest';

window.jQuery = $;
$.summernote = $.summernote || { lang: {} };

it('Latvian is in the file of its code and in the former one', async() => {
  await import('/packages/lang/src/summernote-lv-LV.js');
  const latvian = $.summernote.lang['lv-LV'];
  expect(latvian.font.bold).toBe('Treknraksts');

  $.summernote.lang = {};
  await import('/packages/lang/src/summernote-lt-LV.js');
  expect($.summernote.lang['lv-LV']).toEqual(latvian);
});
