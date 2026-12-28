import { afterEach, describe, it, expect } from 'vitest';
import $ from 'jquery';
import '/packages/summernote/src/styles/lite/summernote-lite';

describe('A browser without newer methods', () => {
  const missing = [
    [Array.prototype, ['flatMap']],
    [Element.prototype, ['after', 'append', 'before', 'prepend', 'replaceWith']],
    [DocumentFragment.prototype, ['append', 'prepend']],
  ];
  const saved = missing.map(([prototype, names]) => (
    [prototype, names.map((name) => [name, Object.getOwnPropertyDescriptor(prototype, name)])]
  ));

  afterEach(() => {
    saved.forEach(([prototype, methods]) => {
      methods.forEach(([name, descriptor]) => Object.defineProperty(prototype, name, descriptor));
    });
    $('body').empty();
  });

  it('should still get an editor, and get rid of it', () => {
    const $note = $('<div><p>hello</p></div>').appendTo('body');
    missing.forEach(([prototype, names]) => names.forEach((name) => delete prototype[name]));

    $note.summernote({ placeholder: 'Type here' });
    $note.summernote('fullscreen.toggle');
    $note.summernote('fullscreen.toggle');
    $note.summernote('insertText', 'x');
    expect($note.summernote('code')).toContain('x');
    expect($note.next().find('.note-toolbar button').length).toBeGreaterThan(10);

    $note.summernote('imageDialog.show');
    const $dialog = $('.note-modal').has('.note-image-url');
    $dialog.find('.note-image-url').val('image.png').trigger('input');
    expect($dialog.find('.note-image-btn').is(':disabled')).toBe(false);
    $note.summernote('imageDialog.hide');

    $note.summernote('reset');
    $note.summernote('destroy');
    expect($('.note-editor').length).toBe(0);
  });
});
