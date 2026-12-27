import { expect } from 'vitest';
import $ from 'jquery';

/** Fails unless the value is a jQuery object of the page, with these nodes if given. */
export function expectJQuery(value, nodes) {
  expect(value instanceof $, `a jQuery object, but got ${Object.prototype.toString.call(value)}`).toBe(true);
  if (nodes) {
    expect(value.toArray()).toEqual(nodes);
  }
}

/** Fails unless the value is a jQuery event, of the native event if given. */
export function expectJQueryEvent(value, native) {
  expect(value instanceof $.Event, `a jQuery event, but got ${Object.prototype.toString.call(value)}`).toBe(true);
  if (native) {
    expect(value.originalEvent).toBe(native);
    expect(value.type).toBe(native.type);
    expect(value.target).toBe(native.target);
  }
}

/** Fails unless the value has the methods of a jQuery promise that native ones lack. */
export function expectJQueryPromise(value) {
  ['then', 'done', 'fail', 'always', 'state'].forEach((name) => {
    expect(value[name], `${name}() of the promise`).toBeTypeOf('function');
  });
}

/** The smallest image that loads. */
export const IMAGE = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
export const BROKEN_IMAGE = 'data:image/png,';
