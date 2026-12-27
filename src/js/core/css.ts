/** The computed value, or the one in the style attribute if the element is not in the page. */
export function getStyle(element: HTMLElement, name: string): string {
  const value = getComputedStyle(element).getPropertyValue(name);
  return value || element.isConnected ? value : element.style.getPropertyValue(name);
}

// their numbers have no unit
const UNITLESS = new RegExp('^(?:line-?height|font-?weight|opacity|orphans|widows|z-?index|zoom|order|column-?count|animation-?iteration-?count|' +
  'aspect-?ratio|scale|flex-?(?:grow|shrink)|grid-?(?:area|column|column-?end|column-?start|row|row-?end|row-?start))$', 'i');

/**
 * Set a property, or remove it with ''. A number is in pixels if the property has
 * units. '+=5' and '-=5' change the computed value, in the unit that it has.
 */
export function setStyle(element: HTMLElement, name: string, value: string | number): void {
  if (name.startsWith('--')) {
    element.style.setProperty(name, String(value));
    return;
  }
  const change = /^([+-])=([\d.]+)([a-z%]*)$/i.exec(String(value));
  if (change) {
    const [, number = '0', unit = ''] = /^(-?[\d.]+)(.*)$/.exec(getStyle(element, name.replace(/[A-Z]/g, '-$&').toLowerCase())) || [];
    const sum = Number(number) + Number(change[1] + change[2]);
    value = change[3] || unit ? sum + (change[3] || unit) : sum;
  }
  const text = typeof value === 'number' && !UNITLESS.test(name) ? `${value}px` : String(value);
  (element.style as unknown as Record<string, string>)[name] = text;
}
