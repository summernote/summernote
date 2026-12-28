type Release = (elements: Element[]) => void;

let release: Release | null = null;

/**
 * Set what to do with elements before they are removed for good, such as
 * dropping the data that a library keeps for them.
 */
export function onRelease(callback: Release): void {
  release = callback;
}

/** Remove nodes that nobody needs again, unlike those that only move. */
export function discard(nodes: Node[]): void {
  if (release) {
    const elements = nodes.filter((node): node is Element => node.nodeType === Node.ELEMENT_NODE);
    const all = elements.slice(); // no flatMap(), which old browsers do not have
    elements.forEach((element) => Array.from(element.querySelectorAll('*')).forEach((node) => all.push(node)));
    release(all);
  }
  nodes.forEach((node) => node.parentNode?.removeChild(node));
}

/** Replace all that is in the element. Scripts in the markup do not run. */
export function setContents(element: Element, markup: string): void {
  release?.(Array.from(element.querySelectorAll('*')));
  element.innerHTML = markup;
}

/** The value of a field. Sites may read it from any element that has an editor. */
export function setValue(element: Element, value: unknown): void {
  (element as HTMLInputElement).value = value === null || value === undefined ? '' : String(value);
}
