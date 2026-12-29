export interface DomPoint {
  node: Node;
  offset: number;
}

interface Leaf {
  node: Text | HTMLBRElement;
  text: string;
}

export function createElement(document: Document, tag: string, className = ''): HTMLElement {
  const element = document.createElement(tag);
  if (className) {
    element.className = className;
  }
  return element;
}

const documentOf = (node: Node) => node.ownerDocument as Document;

export function isFiller({ node, text }: Leaf): boolean {
  return node.nodeType === Node.ELEMENT_NODE && !text;
}

/**
 * The text nodes and line breaks of a block. A <br> with nothing behind it only
 * gives an empty line its height, so it has no text.
 */
export function leavesOf(root: Node): Leaf[] {
  if (root.nodeType === Node.TEXT_NODE) {
    return [{ node: root as Text, text: (root as Text).data }];
  }
  const leaves: Leaf[] = [];
  const walker = documentOf(root).createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const node = walker.currentNode;
    if (node.nodeType === Node.TEXT_NODE) {
      leaves.push({ node: node as Text, text: (node as Text).data });
    } else if (node.nodeName === 'BR') {
      leaves.push({ node: node as HTMLBRElement, text: '\n' });
    }
  }
  const last = leaves.map(({ text }) => text !== '').lastIndexOf(true);
  if (last >= 0 && leaves[last].node.nodeName === 'BR') {
    leaves[last].text = '';
  }
  return leaves;
}

export function readText(root: Node): string {
  return leavesOf(root).map(({ text }) => text).join('');
}

/** The offset in the text of `root` of a position inside of it. */
export function offsetIn(root: Node, node: Node, offset: number): number {
  const range = documentOf(root).createRange();
  range.setStart(node, offset);
  let length = 0;
  for (const leaf of leavesOf(root)) {
    if (leaf.node === node) {
      return length + (leaf.node.nodeType === Node.TEXT_NODE ? offset : 0);
    }
    if (range.comparePoint(leaf.node, 0) >= 0) {
      break;
    }
    length += leaf.text.length;
  }
  return length;
}

const before = (node: Node): DomPoint => ({
  node: node.parentNode as Node,
  offset: Array.from((node.parentNode as Node).childNodes).indexOf(node as ChildNode),
});

/** The position of an offset in the text of `root`. Between two texts, the end of the first one. */
export function positionIn(root: Node, offset: number): DomPoint {
  const leaves = leavesOf(root);
  const filler = leaves.find(isFiller);
  if (filler && offset >= leaves.reduce((length, { text }) => length + text.length, 0)) {
    return before(filler.node);
  }
  let rest = offset;
  for (const { node, text } of leaves) {
    if (node.nodeType === Node.TEXT_NODE && text && rest <= text.length) {
      return { node, offset: rest };
    }
    if (node.nodeType === Node.ELEMENT_NODE && rest === 0) {
      return before(node);
    }
    rest -= text.length;
  }
  return { node: root, offset: root.childNodes.length };
}

/** The part of the text of `root` as ranges, one for each text node or empty line. */
export function rangesIn(root: Node, from: number, to: number): Range[] {
  let start = 0;
  return leavesOf(root).flatMap((leaf) => {
    const { node, text } = leaf;
    const left = Math.max(0, from - start);
    const right = Math.min(text.length, to - start);
    start += text.length;
    const range = documentOf(root).createRange();
    if (isFiller(leaf)) {
      range.selectNode(node);
      return from <= start && start <= to ? [range] : [];
    }
    if (node.nodeType !== Node.TEXT_NODE || left >= right) {
      return [];
    }
    range.setStart(node, left);
    range.setEnd(node, right);
    return [range];
  });
}

/** Where a caret is drawn at a position. */
export function caretRect({ node, offset }: DomPoint): DOMRect {
  const range = documentOf(node).createRange();
  range.setStart(node, offset);
  const rects = range.getClientRects();
  if (rects.length) {
    return rects[rects.length - 1];
  }
  if (node.nodeType === Node.TEXT_NODE && (node as Text).length) {
    range.setStart(node, Math.max(0, offset - 1));
    range.setEnd(node, Math.max(1, offset));
    const { left, right, top, height } = range.getBoundingClientRect();
    return new DOMRect(offset ? right : left, top, 0, height);
  }
  // next to a <br>, or in an empty block
  const next = node.childNodes[offset];
  return (next && next.nodeName === 'BR' ? next as Element : node.nodeType === Node.ELEMENT_NODE ? node as Element : node.parentElement as Element)
    .getBoundingClientRect();
}

export function pointFromCoords(document: Document, x: number, y: number): DomPoint | null {
  if (document.caretPositionFromPoint) {
    const position = document.caretPositionFromPoint(x, y);
    return position && { node: position.offsetNode, offset: position.offset };
  }
  const range = document.caretRangeFromPoint(x, y);
  return range && { node: range.startContainer, offset: range.startOffset };
}

/** Scrolls everything around `element` as little as needed. */
export function scrollIntoView(element: HTMLElement, rect: DOMRect): void {
  const { scrollingElement, documentElement } = element.ownerDocument;
  const margin = 5;
  let { top, bottom } = rect;
  for (let node: HTMLElement | null = element; node; node = node.parentElement) {
    const isPage = node === scrollingElement;
    if (!isPage && (node.scrollHeight <= node.clientHeight || getComputedStyle(node).overflowY === 'visible')) {
      continue;
    }
    const box = isPage ? { top: 0, bottom: documentElement.clientHeight } : node.getBoundingClientRect();
    const by = top < box.top + margin ? top - box.top - margin : Math.max(0, bottom - box.bottom + margin);
    if (by) {
      const old = node.scrollTop;
      node.scrollTop += by;
      top -= node.scrollTop - old;
      bottom -= node.scrollTop - old;
    }
  }
}
