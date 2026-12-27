import { afterEach, describe, it, expect } from 'vitest';
import $ from 'jquery';
import '@/styles/lite/summernote-lite';

describe('A browser without newer methods', () => {
  const missing = [
    [Array.prototype, ['flatMap']],
    [Element.prototype, ['after', 'append', 'before', 'prepend', 'replaceWith']],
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

  it('should still get an editor', () => {
    const $note = $('<div><p>hello</p></div>').appendTo('body');
    missing.forEach(([prototype, names]) => names.forEach((name) => delete prototype[name]));

    $note.summernote({ placeholder: 'Type here' });
    $note.summernote('fullscreen.toggle');
    $note.summernote('fullscreen.toggle');
    $note.summernote('insertText', 'x');
    expect($note.summernote('code')).toContain('x');
    expect($note.next().find('.note-toolbar button').length).toBeGreaterThan(10);
  });
});
