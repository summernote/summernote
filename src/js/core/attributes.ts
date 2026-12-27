/** Adds class names as sites give them: separated by spaces, in an array, or none. */
export function addClass(element: Element, className: string | string[] | null | undefined): void {
  const names = typeof className === 'string' ? className.split(/[ \t\n\r\f]+/) : className;
  if (Array.isArray(names)) {
    element.classList.add(...names.filter(Boolean));
  }
}

/** Sets an attribute to what a site gave. Null removes it, and undefined leaves it alone. */
export function setAttribute(element: Element, name: string, value: unknown): void {
  if (value === null) {
    element.removeAttribute(name);
  } else if (value !== undefined) {
    element.setAttribute(name, String(value));
  }
}
