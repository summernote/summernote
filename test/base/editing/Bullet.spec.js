import { describe, it, expect, afterEach } from 'vitest';
import { markSelection, select, selectMarks } from '/test/util';
import $ from 'jquery';
import range from '@summernote/core/range';
import Bullet from '@summernote/core/editing/Bullet';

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

    it('should leave the first item despite whitespace before it', () => {
      expect(indent('<ul>\n<li>one</li>\n</ul>', 'one')).toBe('<ul>\n<li>one</li>\n</ul>');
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

  /** Run the command on the selection between the | in the markup, which the result has as well. */
  function run(command, html) {
    $editable = $('<div class="note-editable" contenteditable="true"></div>').html(html).appendTo('body');
    selectMarks($editable[0]);
    new Bullet()[command]($editable[0]);
    return markSelection($editable[0]);
  }

  const ul = 'insertUnorderedList';
  const ol = 'insertOrderedList';

  [
    // off
    [ul, 'turn off the first item', '<ul><li>|a</li><li>b</li></ul>', '<p>|a</p><ul><li>b</li></ul>'],
    [ul, 'turn off an item in the middle', '<ul><li>a</li><li>|b</li><li>c</li></ul>', '<ul><li>a</li></ul><p>|b</p><ul><li>c</li></ul>'],
    [
      ul, 'turn off a nested item',
      '<ul><li>a<ul><li>b|</li></ul></li></ul><p>c</p>',
      '<ul><li>a</li></ul><p>b|</p><p>c</p>',
    ],
    [
      ul, 'turn off a nested item between others',
      '<ul><li>a<ul><li>b</li><li>c|</li><li>d</li></ul></li><li>e</li></ul>',
      '<ul><li>a<ul><li>b</li></ul></li></ul><p>c|</p><ul><li>d</li><li>e</li></ul>',
    ],
    [
      ul, 'turn off an item, but not its sublist',
      '<ul><li>a|<ul><li>b</li></ul></li><li>c</li></ul>',
      '<p>a|</p><ul><li>b</li><li>c</li></ul>',
    ],
    [
      ul, 'turn off a whole nested list',
      '<ul><li>|a<ul><li>b</li><li>c</li></ul></li><li>d|</li></ul>',
      '<p>|a</p><p>b</p><p>c</p><p>d|</p>',
    ],
    [
      ul, 'turn off the selected items on several levels only',
      '<ul><li>a<ul><li>b</li><li>|c</li></ul></li><li>d|</li><li>e</li></ul>',
      '<ul><li>a<ul><li>b</li></ul></li></ul><p>|c</p><p>d|</p><ul><li>e</li></ul>',
    ],
    [ul, 'turn off an empty item', '<ul><li>a</li><li>|<br></li></ul>', '<ul><li>a</li></ul><p>|<br></p>'],
    [ul, 'turn off an item with only whitespace', '<ul><li>a</li><li>|\n</li></ul>', '<ul><li>a</li></ul><p>|<br></p>'],
    [
      ul, 'keep a nested item with only whitespace as a paragraph',
      '<ul><li>a<ul><li>b</li><li>|\n</li><li>c</li></ul></li></ul>',
      '<ul><li>a<ul><li>b</li></ul></li></ul><p>|<br></p><ul><li>c</li></ul>',
    ],
    [ul, 'keep the caret in formatted markup', '<ul><li>a</li><li>|\n<b>b</b>\n</li></ul>', '<ul><li>a</li></ul><p><b>|b</b></p>'],
    [ul, 'keep the selection in formatted markup', '<ul><li>|\n<b>a</b>\n</li><li>\n<b>b</b>\n|</li></ul>', '<p><b>|a</b></p><p><b>b|</b></p>'],
    [ul, 'keep the paragraphs of an item', '<ul><li><p>|a</p><p>b|</p></li></ul>', '<p>|a</p><p>b|</p>'],
    [ul, 'keep the attributes of an item', '<ul><li class="x" style="color: red;">|a</li></ul>', '<p class="x" style="color: red;">|a</p>'],
    [ul, 'turn off a list in a cell', '<table><tbody><tr><td><ul><li>|a</li></ul></td></tr></tbody></table>', '<table><tbody><tr><td><p>|a</p></td></tr></tbody></table>'],
    [ul, 'turn off a list right in a list', '<ul><li>|a</li><ul><li>b|</li></ul></ul>', '<p>|a</p><p>b|</p>'],
    [ul, 'leave no list without items', '<ul>\n<li>|a</li>\n</ul>', '<p>|a</p>'],
    [ul, 'turn off an item without a list', '<li>|a</li>', '<p>|a</p>'],
    [
      ul, 'keep the text after a sublist in its place',
      '<ul><li>a<ul><li>|b</li></ul>c</li></ul>',
      '<ul><li>a</li></ul><p>|b<br>c</p>',
    ],
    [ul, 'keep the text after a sublist below an empty item', '<ul><li>a<ul><li>|\n</li></ul>b</li></ul>', '<ul><li>a</li></ul><p>|<br>b</p>'],

    // other kind
    [ol, 'change the kind of a list', '<ul><li>|a</li><li>b</li></ul>', '<ol><li>|a</li><li>b</li></ol>'],
    [ol, 'change the kind of a nested list only', '<ul><li>a<ul><li>|b</li></ul></li></ul>', '<ul><li>a<ol><li>|b</li></ol></li></ul>'],
    [
      ol, 'change the kind of the lists on several levels',
      '<ul><li>|a<ul><li>b|</li></ul></li></ul>',
      '<ol><li>|a<ol><li>b|</li></ol></li></ol>',
    ],
    [ol, 'keep the caret behind a space', '<ul><li><b>a</b> |</li></ul>', '<ol><li><b>a</b> |</li></ol>'],
    [ol, 'change the kind of a list with paragraphs in it', '<ul><li><p>|a</p></li><li><p>b|</p></li></ul>', '<ol><li><p>|a</p></li><li><p>b|</p></li></ol>'],
    [
      ol, 'keep the attributes of a list, but not its marker',
      '<ul class="x" type="disc" style="color: red; list-style-type: disc;"><li style="list-style-type: disc;">|a</li></ul>',
      '<ol class="x" style="color: red;"><li>|a</li></ol>',
    ],

    // on
    [ul, 'make an item of a paragraph', '<p>|a</p><p>b</p>', '<ul><li>|a</li></ul><p>b</p>'],
    [ul, 'keep the attributes of a paragraph', '<p id="i" class="x" style="text-align: center;">|a</p>', '<ul><li id="i" class="x" style="text-align: center;">|a</li></ul>'],
    [ul, 'make a list of paragraphs in a <div>', '<div><p>|a</p><p>b|</p></div>', '<div><ul><li>|a</li><li>b|</li></ul></div>'],
    [ul, 'make a list of text next to a paragraph in a <div>', '<div>|a<p>b|</p></div>', '<div><ul><li>|a</li><li>b|</li></ul></div>'],
    [ul, 'add a paragraph to the lists around it', '<ul><li>a</li></ul><p>|b</p><ul><li>c</li></ul>', '<ul><li>a</li><li>|b</li><li>c</li></ul>'],
    [ul, 'not add a paragraph to a list of the other kind', '<ol><li>a</li></ol><p>|b</p>', '<ol><li>a</li></ol><ul><li>|b</li></ul>'],
    [ul, 'make one list of a paragraph and an item', '<p>|a</p><ul><li>b|</li></ul>', '<ul><li>|a</li><li>b|</li></ul>'],
    [ul, 'make one list of a paragraph and an item of the other kind', '<ol><li>|a</li></ol><p>b|</p>', '<ul><li>|a</li><li>b|</li></ul>'],
    [ul, 'keep the order around a line', '<p>|a</p><hr><p>b|</p>', '<ul><li>|a</li></ul><hr><ul><li>b|</li></ul>'],
    [
      ul, 'make a list in each cell',
      '<table><tbody><tr><td>|a</td><td>b|</td></tr></tbody></table>',
      '<table><tbody><tr><td><ul><li>|a</li></ul></td><td><ul><li>b|</li></ul></td></tr></tbody></table>',
    ],
    [ul, 'leave out the next line, at the start of which a triple click ends', '<p>|a</p><p>|b</p>', '<ul><li>|a</li></ul><p>|b</p>'],
    [ul, 'make a list of text without a paragraph next to a list', 'a|<ul><li>b</li></ul>', '<ul><li>a|</li><li>b</li></ul>'],
    [ul, 'make an item in an empty editor', '|', '<ul><li>|<br></li></ul>'],

    // indent
    ['indent', 'move an item with its sublist once', '<ul><li>a</li><li>|b<ul><li>c|</li></ul></li></ul>', '<ul><li>a<ul><li>|b<ul><li>c|</li></ul></li></ul></li></ul>'],
    [
      'indent', 'not move the parent of the selected items',
      '<ul><li>a<ul><li>b</li><li>|c</li></ul></li><li>d|</li></ul>',
      '<ul><li>a<ul><li>b<ul><li>|c</li></ul></li><li>d|</li></ul></li></ul>',
    ],
    ['indent', 'move an item with paragraphs in it', '<ul><li><p>a</p></li><li><p>|b</p></li></ul>', '<ul><li><p>a</p><ul><li><p>|b</p></li></ul></li></ul>'],
    ['indent', 'move an item behind a list right in the list', '<ul><li>a</li><ul><li>b</li></ul><li>|c</li></ul>', '<ul><li>a<ul><li>b</li><li>|c</li></ul></li></ul>'],
    ['indent', 'indent paragraphs and items', '<ul><li>a</li><li>|b</li></ul><p>c|</p>', '<ul><li>a<ul><li>|b</li></ul></li></ul><p style="margin-left: 25px;">c|</p>'],
    ['indent', 'add an item to a list right in the list before it', '<ul><ul><li>a</li></ul><li>|b</li></ul>', '<ul><ul><li>a</li><li>|b</li></ul></ul>'],

    // indent without an item to nest into
    ...[
      ['the only item', '<ul><li>|a</li></ul>'],
      ['the first item of an ordered list', '<ol><li>|a</li><li>b</li></ol>'],
      ['the first item with its sublist', '<ul><li>|a<ul><li>b|</li></ul></li><li>c</li></ul>'],
      ['the first nested item', '<ul><li>a<ol><li>|b</li><li>c</li></ol></li></ul>'],
      ['the first item with paragraphs in it', '<ul><li><p>|a</p><p>b|</p></li><li><p>c</p></li></ul>'],
      ['the first item in a list right in a list', '<ul><li>a</li><ul><li>|b</li></ul></ul>'],
      ['the first item in a cell', '<table><tbody><tr><td><ul><li>|a</li></ul></td></tr></tbody></table>'],
      ['the first item and the ones selected with it', '<ul><li>|a</li><li>b</li><li>c|</li><li>d</li></ul>'],
      ['the first nested item and the next one of its parent', '<ul><li>a<ul><li>|b</li></ul></li><li>c|</li></ul>'],
      ['the item in an empty one', '<ul><li>a</li><li><ul><li>|b</li></ul></li></ul>'],
      ['the first item with only whitespace', '<ul><li>|\n</li><li>a</li></ul>'],
      ['two lists', '<ul><li>|a</li></ul><ol><li>b|</li></ol>'],
    ].map(([name, html]) => ['indent', `leave ${name}`, html, html]),
    [
      'indent', 'treat each of two lists on its own',
      '<ul><li>a</li><li>|b</li></ul><ol><li>c</li><li>d|</li></ol>',
      '<ul><li>a<ul><li>|b</li></ul></li></ul><ol><li>c</li><li>d|</li></ol>',
    ],
    ['indent', 'indent a paragraph next to a list that stays', '<p>|a</p><ul><li>b|</li></ul>', '<p style="margin-left: 25px;">|a</p><ul><li>b|</li></ul>'],

    // outdent
    ['outdent', 'keep the order of nested items', '<ul><li>a<ul><li>|b</li><li>c|</li><li>d</li></ul></li></ul>', '<ul><li>a</li><li>|b</li><li>c|<ul><li>d</li></ul></li></ul>'],
    ['outdent', 'take an item with a sublist out of the list', '<ul><li>|a<ul><li>b</li></ul></li></ul>', '<p>|a</p><ul><li>b</li></ul>'],
    ['outdent', 'move the selected items on several levels', '<ul><li>a<ul><li>|b</li></ul></li><li>c|</li></ul>', '<ul><li>a</li><li>|b</li></ul><p>c|</p>'],
    [
      'outdent', 'add the items behind it to its own sublist',
      '<ol><li>a<ol><li>|b<ol><li>c</li></ol></li><li>d</li></ol></li></ol>',
      '<ol><li>a</li><li>|b<ol><li>c</li><li>d</li></ol></li></ol>',
    ],
    ['outdent', 'keep the text after a sublist in its place', '<ul><li>a<ul><li>|b</li></ul>c</li></ul>', '<ul><li>a</li><li>|b<br>c</li></ul>'],
    ['outdent', 'remove an empty item around the first one', '<ul><li><ul><li>|a</li></ul></li></ul>', '<ul><li>|a</li></ul>'],
    [
      'outdent', 'remove an empty item around several',
      '<ol><li><ol><li>|a</li><li>b</li></ol></li><li>c</li></ol>',
      '<ol><li>|a<ol><li>b</li></ol></li><li>c</li></ol>',
    ],
    ['outdent', 'leave a paragraph with only whitespace', '<p>|a</p><p>\n</p><p>b|</p>', '<p>|a</p><p>\n</p><p>b|</p>'],
    ['outdent', 'take an item with only whitespace out of the list', '<ul>\n<li>|\n</li>\n</ul>', '<p>|<br></p>'],
  ].forEach(([command, name, html, expected]) => {
    it(`${command} should ${name}`, () => {
      expect(run(command, html)).toBe(expected);
      // what a parser changes was not valid
      expect($('<div></div>').html($editable.html()).html()).toBe($editable.html());
    });
  });

  describe('getJoin', () => {
    function join(html) {
      $editable = $('<div class="note-editable" contenteditable="true"></div>').html(html).appendTo('body');
      selectMarks($editable[0]);
      const action = new Bullet().getJoin(range.create($editable[0]));
      if (action) {
        action();
      }
      return action && markSelection($editable[0]);
    }

    [
      ['the previous item', '<ul><li>a</li><li>|b</li></ul>', '<ul><li>a|b</li></ul>'],
      ['an inline element', '<ul><li><b>a</b></li><li><i>|b</i></li></ul>', '<ul><li><b>a|</b><i>b</i></li></ul>'],
      ['the parent', '<ul><li>a<ul><li>|b</li><li>c</li></ul></li></ul>', '<ul><li>a|b<ul><li>c</li></ul></li></ul>'],
      ['the end of a sublist', '<ul><li>a<ul><li>b</li></ul></li><li>|c</li></ul>', '<ul><li>a<ul><li>b|c</li></ul></li></ul>'],
      ['the previous item, with a space between elements', '<ul><li>a</li><li><b>|b</b> <i>c</i></li></ul>', '<ul><li>a|<b>b</b> <i>c</i></li></ul>'],
      ['the previous item, with a space in a paragraph', '<ul><li>a</li><li>\n<p><b>|b</b> <i>c</i></p>\n</li></ul>', '<ul><li>a|<b>b</b> <i>c</i></li></ul>'],
      ['the previous item, with the style of its text', '<ul><li>a</li><li style="color: red; margin-left: 5px;">|b</li></ul>', '<ul><li>a|<span style="color: red;">b</span></li></ul>'],
      ['the previous item, with the same style', '<ul><li style="color: red;">a</li><li style="color: red;">|b</li></ul>', '<ul><li style="color: red;">a|b</li></ul>'],
      ['the previous item, with a sublist', '<ul><li>a</li><li>|b<ul><li>c</li></ul></li></ul>', '<ul><li>a|b<ul><li>c</li></ul></li></ul>'],
      ['the parent, with a sublist', '<ul><li>a<ul><li>|b<ul><li>c</li></ul></li><li>d</li></ul></li></ul>', '<ul><li>a|b<ul><li>c</li><li>d</li></ul></li></ul>'],
      ['the end of a sublist, with a sublist', '<ul><li>a<ul><li>b</li></ul></li><li>|c<ul><li>d</li></ul></li></ul>', '<ul><li>a<ul><li>b|c</li><li>d</li></ul></li></ul>'],
      ['the previous item when it is empty', '<ul><li>a</li><li>|<br></li></ul>', '<ul><li>a|</li></ul>'],
      ['an empty item', '<ul><li><br></li><li>|b</li></ul>', '<ul><li>|b</li></ul>'],
      ['an empty item when both are empty', '<ul><li><br></li><li>|<br></li></ul>', '<ul><li>|<br></li></ul>'],
      ['a paragraph in the previous item', '<ul><li><p>a</p></li><li><p>|b</p></li></ul>', '<ul><li><p>a|b</p></li></ul>'],
      ['the previous item in formatted markup', '<ul>\n<li>a\n</li>\n<li>|b</li>\n</ul>', '<ul>\n<li>a|b</li>\n\n</ul>'],
      ['nothing when it is the first and empty', '<ul><li>|<br></li><li>b</li></ul>', '<p>|<br></p><ul><li>b</li></ul>'],
    ].forEach(([name, html, expected]) => {
      it(`should join an item with ${name}`, () => {
        expect(join(html)).toBe(expected);
      });
    });

    [
      ['in an item', '<ul><li>a</li><li>b|</li></ul>'],
      ['behind an image', '<ul><li>a</li><li><img>|b</li></ul>'],
      ['with a selection', '<ul><li>a</li><li>|b|</li></ul>'],
      ['at the start of a list', '<p>a</p><ul><li>|b</li></ul>'],
      ['behind a table', '<ul><li><table><tbody><tr><td>a</td></tr></tbody></table></li><li>|b</li></ul>'],
      ['in a cell in an item', '<ul><li>a</li><li><table><tbody><tr><td>|b</td></tr></tbody></table></li></ul>'],
      ['in a paragraph', '<p>a</p><p>|b</p>'],
    ].forEach(([name, html]) => {
      it(`should leave Backspace to the browser ${name}`, () => {
        expect(join(html)).toBe(null);
      });
    });
  });
});
