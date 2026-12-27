import { setStyle } from './css';

/** Sizes and positions as sites know them from jQuery, in pixels. */
export interface Offset {
  top: number;
  left: number;
}

type Side = 'width' | 'height';

const SIDES = { width: ['left', 'right'], height: ['top', 'bottom'] } as const;

const sum = (style: CSSStyleDeclaration, names: string[]) => (
  names.reduce((total, name) => total + (parseFloat(style.getPropertyValue(name)) || 0), 0)
);
const paddingOf = (style: CSSStyleDeclaration, side: Side) => sum(style, SIDES[side].map((edge) => `padding-${edge}`));
const borderOf = (style: CSSStyleDeclaration, side: Side) => sum(style, SIDES[side].map((edge) => `border-${edge}-width`));
const marginOf = (style: CSSStyleDeclaration, side: Side) => sum(style, SIDES[side].map((edge) => `margin-${edge}`));

/** Whether the element has a box, so that a user can see it. */
export function isVisible(element: Element): boolean {
  const { offsetWidth, offsetHeight } = element as HTMLElement;
  return !!(offsetWidth || offsetHeight || element.getClientRects().length);
}

/** The position in the page. An element without a box is at 0, 0. */
export function offsetOf(element: Element): Offset {
  if (!element.getClientRects().length) {
    return { top: 0, left: 0 };
  }
  const { top, left } = element.getBoundingClientRect();
  return { top: top + window.scrollY, left: left + window.scrollX };
}

/** Measures an element with `display: none` as if it was shown. */
function measure<T>(element: HTMLElement, read: () => T): T {
  if (element.getClientRects().length || getComputedStyle(element).display !== 'none') {
    return read();
  }
  const { position, visibility, display } = element.style;
  Object.assign(element.style, { position: 'absolute', visibility: 'hidden', display: 'block' });
  try {
    return read();
  } finally {
    Object.assign(element.style, { position, visibility, display });
  }
}

type Box = 'content' | 'padding' | 'border';

/** Transforms do not count. A scrollbar takes its space from the content. */
function sizeOf(element: HTMLElement, side: Side, box: Box): number {
  const offsetSize = () => side === 'width' ? element.offsetWidth : element.offsetHeight;

  return measure(element, () => {
    const style = getComputedStyle(element);
    // Nothing is computed out of the page. Without a box, it is `auto` or in percent.
    const computed = /^([\d.]+)px$/.exec(style[side] || element.style[side]);
    const hasOnlyBorderBox = !computed && element.getClientRects().length > 0;
    const isBorderBox = style.boxSizing === 'border-box' || hasOnlyBorderBox;
    const value = computed ? Number(computed[1]) : hasOnlyBorderBox ? offsetSize() : 0;
    const padding = paddingOf(style, side);
    const border = borderOf(style, side);

    if (isBorderBox) {
      return Math.max(0, value - (box === 'border' ? 0 : border) - (box === 'content' ? padding : 0));
    }
    if (box === 'content') {
      return value;
    }
    const scrollbar = Math.max(0, Math.ceil(offsetSize() - value - padding - border - 0.5)) || 0;
    return value + padding + scrollbar + (box === 'border' ? border : 0);
  });
}

/** The size without padding and border. */
export const widthOf = (element: HTMLElement): number => sizeOf(element, 'width', 'content');
export const heightOf = (element: HTMLElement): number => sizeOf(element, 'height', 'content');

/** The size with padding, but without border. */
export const innerHeightOf = (element: HTMLElement): number => sizeOf(element, 'height', 'padding');

/** The size with padding and border. */
export const outerWidthOf = (element: HTMLElement): number => sizeOf(element, 'width', 'border');
export function outerHeightOf(element: HTMLElement, withMargin = false): number {
  return sizeOf(element, 'height', 'border') + (withMargin ? marginOf(getComputedStyle(element), 'height') : 0);
}

/** The position in the page right below the element and its margin. */
export function belowOf(element: HTMLElement): Offset {
  const { top, left } = offsetOf(element);
  return { top: top + outerHeightOf(element, true), left };
}

function setSize(element: HTMLElement, side: Side, value: number | string, isOuter: boolean): void {
  const style = getComputedStyle(element);
  const isBorderBox = style.boxSizing === 'border-box';
  const extra = isBorderBox === isOuter ? 0 : (paddingOf(style, side) + borderOf(style, side)) * (isBorderBox ? 1 : -1);

  const change = /^([+-])=([\d.]+)(?:px)?$/.exec(String(value));
  if (change) {
    value = sizeOf(element, side, isBorderBox ? 'border' : 'content') + Number(change[1] + change[2]);
  } else if (/^[+-]=/.test(String(value))) {
    setStyle(element, side, value); // it knows other units
    value = element.style[side];
  }
  let match = /^([+-]?(?:\d*\.)?\d+(?:e[+-]?\d+)?)([a-z%]*)$/i.exec(String(value));
  if (match && extra && (match[2] || 'px') !== 'px') {
    // let the browser turn it into pixels
    element.style[side] = String(value);
    match = /^([\d.]+)(px)$/.exec(measure(element, () => style[side]));
  }
  element.style[side] = match ? Math.max(0, Number(match[1]) + extra) + (match[2] || 'px') : String(value);
}

/** Set the size without padding and border. */
export const setWidth = (element: HTMLElement, value: number | string): void => setSize(element, 'width', value, false);
export const setHeight = (element: HTMLElement, value: number | string): void => setSize(element, 'height', value, false);

/** Set the size with padding and border. */
export const setOuterWidth = (element: HTMLElement, value: number | string): void => setSize(element, 'width', value, true);
export const setOuterHeight = (element: HTMLElement, value: number | string): void => setSize(element, 'height', value, true);
