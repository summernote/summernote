import $ from 'jquery';
import { expect } from 'vitest';

// Most specs pass with either version, so they would not notice the wrong one.
if (!$.fn.jquery.startsWith(`${import.meta.env.JQUERY}.`)) {
  throw new Error(`The tests should run with jQuery ${import.meta.env.JQUERY}, but got ${$.fn.jquery}`);
}

expect.extend({
  /**
   * compare two markup strings regardless of their case
   */
  equalsIgnoreCase(received, expected) {
    const { isNot, utils } = this;
    const isComparable = typeof received === 'string' && typeof expected === 'string';
    const actual = isComparable ? received.toUpperCase() : received;
    const wanted = isComparable ? expected.toUpperCase() : expected;

    return {
      pass: isComparable && actual === wanted,
      message: () => [
        `expected ${utils.stringify(received)}`,
        `${isNot ? 'not ' : ''}to equal ${utils.stringify(expected)} (ignoring case)`,
      ].join(' '),
      actual,
      expected: wanted,
    };
  },

  /**
   * compare the computed style of the node with the given value
   */
  equalsStyle($node, expected, style) {
    const { isNot, utils } = this;
    const node = $node[0];

    // Nothing is computed for a detached node: every comparison would be done with ''.
    if (!node || !node.isConnected) {
      return {
        pass: !!isNot, // fail in either case
        message: () => `expected a node in the document to check its ${style}, but got ` +
          (node ? `detached ${utils.stringify(node.outerHTML)}` : 'an empty jQuery object'),
      };
    }

    // The browser normalizes values (e.g. #FFFF00 to rgb(255, 255, 0)), so let it compute the
    // expected one as well, at the same place to resolve relative values equally.
    const $tester = $('<div></div>').css(style, expected);
    const isApplied = $tester[0].style.getPropertyValue(style) !== '';
    $tester.insertAfter(node);
    const wanted = window.getComputedStyle($tester[0]).getPropertyValue(style);
    $tester.remove();
    const actual = window.getComputedStyle(node).getPropertyValue(style);

    if (!isApplied) {
      return {
        pass: !!isNot, // fail in either case
        message: () => `${utils.stringify(expected)} is not a valid value of ${style}`,
      };
    }

    return {
      pass: actual === wanted,
      message: () => [
        `expected ${style} of ${utils.stringify(node.outerHTML)}`,
        `${isNot ? 'not ' : ''}to be ${utils.stringify(wanted)}, but got ${utils.stringify(actual)}`,
      ].join(' '),
      actual,
      expected: wanted,
    };
  },
});
