/**
 * Typing.spec.js
 * (c) 2015~ Summernote Team
 * summernote may be freely distributed under the MIT license./
 */
/* jshint unused: false */
/* jshint -W101 */

import { describe, it, expect, afterEach, beforeEach } from 'vitest';
import { markSelection, selectMarks } from '/test/util';
import $ from 'jquery';
import range from '@summernote/core/range';
import Typing from '@summernote/core/editing/Typing';

describe('base:editing.Style', () => {
  function typing(level) {
    return new Typing({ options: { blockquoteBreakingLevel: level } });
  }

  describe('base:editing.Typing', () => {
    describe('insertParagraph', () => {
      it('should insert a paragraph at the end of an inline element followed by a <br>', () => {
        const $editable = $('<div class="note-editable"><p><span style="font-family: Arial;">test123</span><br></p></div>');
        const text = $editable.find('span')[0].firstChild;

        expect(() => typing(0).insertParagraph($editable, range.create(text, 7))).not.toThrow();
        expect($editable.html()).to.equalsIgnoreCase('<p><span style="font-family: Arial;">test123</span></p><p><span style="font-family: Arial;"><br></span></p>');
      });

      describe('blockquote breaking support', () => {
        var $editable;

        function check(html) {
          expect($editable.html()).to.equalsIgnoreCase(html);
        }

        beforeEach(() => {
          $editable = $(
            '<div class="note-editable"><blockquote id="1">Part1<blockquote id="2">Part2.1<br>Part2.2</blockquote>Part3</blockquote></div>',
          );
        });

        it('should not break blockquote if blockquoteBreakingLevel=0', () => {
          typing(0).insertParagraph($editable, range.create($('#2', $editable)[0].firstChild, 1));

          check(
            '<blockquote id="1">Part1<blockquote id="2"><p>P</p><p>art2.1<br>Part2.2</p></blockquote>Part3</blockquote>',
          );
        });

        it('should break the first blockquote if blockquoteBreakingLevel=1', () => {
          typing(1).insertParagraph($editable, range.create($('#2', $editable)[0].firstChild, 1));

          check(
            '<blockquote id="1">Part1<blockquote id="2"><p>P</p></blockquote><p><br></p><blockquote id="2"><p>art2.1<br>Part2.2</p></blockquote>Part3</blockquote>',
          );
        });

        it('should break all blockquotes if blockquoteBreakingLevel=2', () => {
          typing(2).insertParagraph($editable, range.create($('#2', $editable)[0].firstChild, 1));

          check(
            '<blockquote id="1">Part1<blockquote id="2"><p>P</p></blockquote></blockquote><p><br></p><blockquote id="1"><blockquote id="2"><p>art2.1<br>Part2.2</p></blockquote>Part3</blockquote>',
          );
        });

        it('should remove leading BR from split, when breaking is on the right edge of a line', () => {
          typing(1).insertParagraph($editable, range.create($('#2', $editable)[0].firstChild, 7));

          check(
            '<blockquote id="1">Part1<blockquote id="2"><p>Part2.1</p></blockquote><p><br></p><blockquote id="2"><p>Part2.2</p></blockquote>Part3</blockquote>',
          );
        });

        it('should insert new paragraph after the blockquote, if break happens at the end of the blockquote', () => {
          typing(2).insertParagraph($editable, range.create($('#1', $editable)[0].lastChild, 5));

          check(
            '<blockquote id="1">Part1<blockquote id="2">Part2.1<br>Part2.2</blockquote><p>Part3</p></blockquote><p><br></p>',
          );
        });

        it('should insert new paragraph before the blockquote, if break happens at the beginning of the blockquote', () => {
          typing(2).insertParagraph($editable, range.create($('#1', $editable)[0].firstChild, 0));

          check(
            '<p><br></p><blockquote id="1"><p>Part1</p><blockquote id="2">Part2.1<br>Part2.2</blockquote>Part3</blockquote>',
          );
        });

        it('should replace an empty blockquote', () => {
          $editable.html('<blockquote><p><br></p></blockquote><p>a</p>');
          typing(2).insertParagraph($editable, range.create($editable.find('p')[0], 0));

          check('<p><br></p><p>a</p>');
        });
      });

      describe('in lists', () => {
        let $editable;

        /** Press Enter at the | in the markup, which is where the result has it again. */
        function enter(html) {
          $editable = $('<div class="note-editable"></div>').html(html).appendTo('body');
          selectMarks($editable[0]);
          typing(2).insertParagraph($editable[0]);
          return markSelection($editable[0]);
        }

        afterEach(() => $editable.remove());

        [
          {
            name: 'move an empty nested item one level up',
            html: '<ul><li>a<ul><li>b</li><li>|<br></li></ul></li><li>c</li></ul>',
            expected: '<ul><li>a<ul><li>b</li></ul></li><li>|<br></li><li>c</li></ul>',
          },
          {
            name: 'keep the level of the items behind it',
            html: '<ul><li>a<ul><li>b</li><li>|<br></li><li>c</li></ul></li></ul>',
            expected: '<ul><li>a<ul><li>b</li></ul></li><li>|<br><ul><li>c</li></ul></li></ul>',
          },
          {
            name: 'leave the list on an empty item of the first level',
            html: '<ul><li>a</li><li>|<br></li><li>b</li></ul>',
            expected: '<ul><li>a</li></ul><p>|<br></p><ul><li>b</li></ul>',
          },
          {
            name: 'leave the list on an empty item without a <br>',
            html: '<ul><li>a</li><li>|</li></ul>',
            expected: '<ul><li>a</li></ul><p>|<br></p>',
          },
          {
            name: 'leave the list on an empty paragraph in an item',
            html: '<ul><li><p>a</p></li><li><p>|<br></p></li></ul>',
            expected: '<ul><li><p>a</p></li></ul><p>|<br></p>',
          },
          {
            name: 'make an item of an empty paragraph at the end of one',
            html: '<ul><li><p>a</p><p>|<br></p></li></ul>',
            expected: '<ul><li><p>a</p></li><li><p>|<br></p></li></ul>',
          },
          {
            name: 'not take an item for empty because of its last element',
            html: '<ul><li>a<b>|<br></b></li></ul>',
            expected: '<ul><li>a</li><li><b>|<br></b></li></ul>',
          },
          {
            name: 'take the sublist along at the end of an inline element',
            html: '<ul><li><b>a|</b><ul><li>b</li></ul></li></ul>',
            expected: '<ul><li><b>a</b></li><li><b>|<br></b><ul><li>b</li></ul></li></ul>',
          },
          {
            name: 'split the text in a cell, not the item around the table',
            html: '<ul><li><table><tbody><tr><td>a|</td></tr></tbody></table></li></ul>',
            expected: '<ul><li><table><tbody><tr><td><p>a</p><p>|<br></p></td></tr></tbody></table></li></ul>',
          },
          {
            name: 'leave a list alone that follows text without a paragraph',
            html: 'a|<ul><li>b</li></ul>',
            expected: '<p>a</p><p>|<br></p><ul><li>b</li></ul>',
          },
        ].forEach(({ name, html, expected }) => {
          it(`should ${name}`, () => {
            expect(enter(html)).toBe(expected);
          });
        });
      });
    });
  });
});
