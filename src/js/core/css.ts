/** The computed value, or the one in the style attribute if the element is not in the page. */
export function getStyle(element: HTMLElement, name: string): string {
  const value = getComputedStyle(element).getPropertyValue(name);
  return value || element.isConnected ? value : element.style.getPropertyValue(name);
}

// their numbers have no unit
const UNITLESS = new RegExp('^(?:line-?height|font-?weight|opacity|orphans|widows|z-?index|zoom|order|column-?count|animation-?iteration-?count|' +
  'aspect-?ratio|scale|flex-?(?:grow|shrink)|grid-?(?:area|column|column-?end|column-?start|row|row-?end|row-?start))$', 'i');

/** Reads `+=5px` like jQuery: what to add, and the unit. */
export function relativeOf(value: string | number): [string, number, string] | undefined {
  const match = /^([+-])=([+-]?(?:\d*\.)?\d+(?:e[+-]?\d+)?)([a-z%]*)$/i.exec(String(value));
  return match ? [match[0], Number(match[1] + 1) * Number(match[2]), match[3]] : undefined;
}

/**
 * Set a property, or remove it with ''. A number is in pixels if the property has
 * units. '+=5' and '-=5' change the computed value, in its unit or the given one.
 * Browsers ignore a width or height below zero, so it becomes zero.
 */
export function setStyle(element: HTMLElement, name: string, value: string | number): void {
  if (name.startsWith('--')) {
    element.style.setProperty(name, String(value));
    return;
  }
  const change = relativeOf(value);
  if (change) {
    const cssName = name.replace(/[A-Z]/g, '-$&').toLowerCase();
    const read = () => /^(-?[\d.]+)(.*)$/.exec(getStyle(element, cssName)) || ['', '0', ''];
    const [, number, unit] = read();
    const newUnit = change[2] || unit;
    let current = Number(number);
    if (current && newUnit !== unit) {
      // how much the unit is in the one that the browser computes
      const before = element.style.getPropertyValue(cssName);
      element.style.setProperty(cssName, `100${newUnit}`);
      const size = Number(read()[1]) / 100;
      current = size ? current / size : 0;
      element.style.setProperty(cssName, before);
    }
    // browsers round what they compute
    const sum = Math.round((current + change[1]) * 1000) / 1000;
    value = newUnit ? sum + newUnit : sum;
  }
  const size = /^(?:width|height)$/.test(name) && /^([+-]?(?:\d*\.)?\d+(?:e[+-]?\d+)?)([a-z%]*)$/i.exec(String(value));
  if (size) {
    value = Math.max(0, Number(size[1])) + (size[2] || 'px');
  }
  const text = typeof value === 'number' && !UNITLESS.test(name) ? `${value}px` : String(value);
  (element.style as unknown as Record<string, string>)[name] = text;
}

/** Set several properties, see setStyle(). */
export function setStyles(element: HTMLElement, styles: Record<string, string | number>): void {
  Object.keys(styles).forEach((name) => setStyle(element, name, styles[name]));
}

const displays = new WeakMap<HTMLElement, string>();

/** Hide an element. show() brings its display back. */
export function hide(element: HTMLElement): void {
  if (element.style.display !== 'none') {
    displays.set(element, element.style.display);
    element.style.display = 'none';
  }
}

/** Show an element, also if a style sheet hides it. */
export function show(element: HTMLElement): void {
  if (element.style.display === 'none') {
    element.style.display = displays.get(element) || '';
  }
  if (element.style.display === '' && element.isConnected && getComputedStyle(element).display === 'none') {
    const tester = element.ownerDocument.body.appendChild(element.ownerDocument.createElement(element.nodeName));
    const { display } = getComputedStyle(tester);
    tester.remove();
    element.style.display = display === 'none' ? 'block' : display;
  }
}
