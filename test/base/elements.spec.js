import { afterEach, describe, it, expect } from 'vitest';
import $ from 'jquery';
import '/packages/summernote/src/styles/lite/summernote-lite';

describe('An editor with several containers', () => {
  afterEach(() => $('body').empty());

  it.each([
    ['two elements', () => $('<div class="holder"></div><div class="holder"></div>').appendTo('body'), 2],
    ['the same element twice', () => $($('<div class="holder"></div>').appendTo('body').get().concat($('.holder').get())), 2],
  ])('should take down all that it added to %s', (name, create, count) => {
    const $container = create();
    const $note = $('<div><p>hello</p></div>').appendTo('body').summernote({ container: $container });
    const { modules } = $note.data('summernote');
    [modules.linkPopover.$popover, modules.imageDialog.$dialog].forEach(($node) => {
      expect($node.length).toBe(count);
      expect($node.toArray().every((node) => $.contains(document.body, node))).toBe(true);
    });
    $note.summernote('destroy');
    expect($('.holder').children().length).toBe(0);
  });
});
