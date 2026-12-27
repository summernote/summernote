import { parseMarkup } from './markup';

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
    release(elements.concat(...elements.map((element) => Array.from(element.querySelectorAll('*')))));
  }
  nodes.forEach((node) => node.parentNode?.removeChild(node));
}

/** Replace all that is in the element. Scripts in the markup do not run. */
export function setContents(element: Element, markup: string): void {
  release?.(Array.from(element.querySelectorAll('*')));
  element.textContent = '';
  element.appendChild(parseMarkup(markup));
}
