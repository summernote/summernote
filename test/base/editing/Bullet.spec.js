import { describe, it, expect, afterEach } from 'vitest';
import { select } from '/test/util';
import $ from 'jquery';
import Bullet from '@/js/editing/Bullet';

describe('Bullet', () => {
  let $editable;

  /** Indent from the first to the last of the items with the texts. */
  function indent(html, first, last = first) {
    $editable = $('<div class="note-editable"></div>').html(html).appendTo('body');
    const textOf = (text) => $editable.find('li').contents().get().find((node) => node.data === text);
    select(textOf(first), 0, textOf(last), last.length);
    new Bullet().indent($editable[0]);
    return $editable.html();
  }

  afterEach(() => {
    $editable.remove();
  });

  describe('indent', () => {
    it('should move an item into the previous one', () => {
      expect(indent('<ul><li>one</li><li>two</li></ul>', 'two')).toBe('<ul><li>one<ul><li>two</li></ul></li></ul>');
    });

    it('should ignore whitespace between the items', () => {
      expect(indent('<ul>\n<li>one</li>\n<li>two</li>\n</ul>', 'two')).toBe('<ul>\n<li>one</li>\n<li>two</li>\n</ul>'
        .replace('one</li>\n<li>two</li>', 'one<ul><li>two</li></ul></li>\n'));
    });

    it('should ignore whitespace before the first item', () => {
      expect(indent('<ul>\n<li>one</li>\n</ul>', 'one')).toBe('<ul>\n<li><ul><li>one</li></ul></li>\n</ul>');
    });

    it('should append to the list of the previous item despite whitespace', () => {
      expect(indent('<ul>\n<li>one<ul><li>sub</li></ul></li>\n<li>two</li>\n</ul>', 'two'))
        .toBe('<ul>\n<li>one<ul><li>sub</li><li>two</li></ul></li>\n\n</ul>');
    });

    it('should move several items', () => {
      expect(indent('<ul><li>one</li><li>two</li><li>three</li></ul>', 'two', 'three'))
        .toBe('<ul><li>one<ul><li>two</li><li>three</li></ul></li></ul>');
    });

    it('should move several items with whitespace between them', () => {
      expect(indent('<ul>\n<li>one</li>\n<li>two</li>\n<li>three</li>\n</ul>', 'two', 'three'))
        .toBe('<ul>\n<li>one<ul><li>two</li><li>three</li></ul></li>\n\n\n</ul>');
    });
  });
});
