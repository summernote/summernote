/**
 * matchers.spec.js
 * (c) 2015~ Summernote Team
 * summernote may be freely distributed under the MIT license./
 */

import { describe, it, expect } from 'vitest';
import $ from 'jquery';

describe('Custom matchers', () => {
  function failureOf(assertion) {
    try {
      assertion();
    } catch (error) {
      return error;
    }
    throw new Error('the assertion should have failed');
  }

  describe('equalsIgnoreCase', () => {
    it('should ignore case only', () => {
      expect('<P>hello</P>').equalsIgnoreCase('<p>hello</p>');
      expect('<p>hello</p>').not.equalsIgnoreCase('<p>world</p>');
    });

    it('should explain its failure', () => {
      const error = failureOf(() => expect('<p>a</p>').equalsIgnoreCase('<p>b</p>'));
      expect(error.message).toBe('expected "<p>a</p>" to equal "<p>b</p>" (ignoring case)');
      expect(error.actual).toBe('<P>A</P>');
      expect(error.expected).toBe('<P>B</P>');

      expect(failureOf(() => expect('a').not.equalsIgnoreCase('A')).message)
        .toBe('expected "a" not to equal "A" (ignoring case)');
      expect(failureOf(() => expect(undefined).equalsIgnoreCase('a')).message)
        .toBe('expected undefined to equal "a" (ignoring case)');
    });
  });

  describe('equalsStyle', () => {
    it('should compare computed values', () => {
      const $node = $('<b style="color: #ff0000">a</b>').appendTo('body');
      expect($node).equalsStyle('red', 'color');
      expect($node).not.equalsStyle('blue', 'color');
    });

    it('should explain its failure', () => {
      const $node = $('<b style="color: red">a</b>').appendTo('body');
      const error = failureOf(() => expect($node).equalsStyle('blue', 'color'));
      expect(error.message).toContain('to be "rgb(0, 0, 255)", but got "rgb(255, 0, 0)"');
      expect(error.actual).toBe('rgb(255, 0, 0)');
      expect(error.expected).toBe('rgb(0, 0, 255)');

      expect(failureOf(() => expect($node).not.equalsStyle('red', 'color')).message)
        .toContain('not to be "rgb(255, 0, 0)"');
    });

    it('should fail when there is nothing to compare', () => {
      const $detached = $('<b>a</b>');
      expect(failureOf(() => expect($detached).equalsStyle('red', 'color')).message).toContain('detached');
      expect(failureOf(() => expect($detached).not.equalsStyle('red', 'color')).message).toContain('detached');
      expect(failureOf(() => expect($()).equalsStyle('red', 'color')).message).toContain('empty jQuery object');
      expect(failureOf(() => expect($('body')).equalsStyle('no-color', 'color')).message)
        .toContain('"no-color" is not a valid value of color');
    });
  });
});
