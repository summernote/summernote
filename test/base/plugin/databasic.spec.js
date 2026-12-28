import '../styles/global-jquery';
import { describe, it, expect, beforeAll } from 'vitest';
import $ from 'jquery';
import '/packages/summernote/src/styles/lite/summernote-lite';

describe('plugin:databasic', () => {
  // Plugins are plain scripts that use the global jQuery. A page loads them
  // before it creates an editor.
  beforeAll(() => $.getScript('/plugin/databasic/summernote-ext-databasic.js'));

  it('should show data-test as text', () => {
    const value = '<img src="data:image/png," onerror="alert(1)"> &amp; b';
    const $data = $('<data class="ext-databasic"></data>').attr('data-test', value);
    const $note = $('<div></div>').append($('<p></p>').append($data)).appendTo('body');
    $note.summernote();

    const $content = $note.next('.note-editor').find('data.ext-databasic > p');
    expect($content.attr('contenteditable')).toBe('false');
    expect($content.text()).toBe(' Basic Data Container: ' + value);
    expect($content.find('i.fa-object-group')).toHaveLength(1);
    expect($content.find('img')).toHaveLength(0);
    $note.summernote('destroy');
  });
});
