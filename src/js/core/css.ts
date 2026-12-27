/** The computed value, or the one in the style attribute if the element is not in the page. */
export function getStyle(element: HTMLElement, name: string): string {
  const value = getComputedStyle(element).getPropertyValue(name);
  return value || element.isConnected ? value : element.style.getPropertyValue(name);
}

// their numbers have no unit
const UNITLESS = /^(?:line-?height|font-?weight|opacity|orphans|widows|z-?index|zoom)$/i;

/** Set a property, or remove it with ''. A number is in pixels if the property has units. */
export function setStyle(element: HTMLElement, name: string, value: string | number): void {
  const text = typeof value === 'number' && !UNITLESS.test(name) ? `${value}px` : String(value);
  (element.style as unknown as Record<string, string>)[name] = text;
}
