/**
 * Works on the elements of a jQuery object without its methods. Sites can give a
 * container that matches several elements, or none, so there can be several
 * popovers and dialogs of an editor, or none.
 */
import { setValue } from './core/contents';
import { setStyles } from './core/css';
import { offsetOf, type Offset } from './core/geometry';
import { getHost } from './host';
import type { Settings } from './types';

/** The descendants of all elements that match. */
export function findAll(roots: ArrayLike<Element>, selector: string): HTMLElement[] {
  // no flatMap() here: without it, old browsers would get no editor at all
  const found = new Set<HTMLElement>();
  Array.from(roots).forEach((root) => {
    Array.from(root.querySelectorAll<HTMLElement>(selector)).forEach((element) => found.add(element));
  });
  return Array.from(found);
}

/** The same as sites get them, also if there are none. */
export const find = (roots: ArrayLike<Element>, selector: string): JQuery => getHost().wrap(findAll(roots, selector));

/** Appends to every target, with copies for all but the last. Returns what is there now. */
export function appendTo($node: JQuery, target: Settings['container'] | undefined): JQuery {
  const host = getHost();
  const $targets = host.wrap(target);
  host.append($targets, $node);
  return $targets.length === 1 ? $node : host.wrap(Array.from($targets, (element) => element.lastElementChild!));
}

export function setAllStyles(elements: ArrayLike<HTMLElement>, styles: Record<string, string | number>): void {
  Array.from(elements).forEach((element) => setStyles(element, styles));
}

export function offsetOfContainer(container: Settings['container']): Offset {
  const element = getHost().wrap(container)[0];
  return element ? offsetOf(element) : { top: 0, left: 0 };
}

/** The value of the first field. */
export function getValue(fields: ArrayLike<Element>): string | undefined {
  return (fields[0] as HTMLInputElement | undefined)?.value;
}

export function setValues(fields: ArrayLike<Element>, value: unknown): void {
  Array.from(fields).forEach((field) => setValue(field, value));
}
