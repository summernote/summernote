import { blockLength, blockText, sameBlock } from '../doc';
import type { Schema } from '../schema';
import type { Block, Inline, Point } from '../types';
import { createElement, offsetIn, positionIn, readText } from './dom';
import type { DomPoint } from './dom';

/** What must not be touched while an input method composes in it. */
export interface Held {
  readonly element: HTMLElement;
  /** The block that the element stands for. Null if that one was removed. */
  readonly index: number | null;
  /** Elements that the browser may have removed, since they were selected. */
  readonly loose: ReadonlySet<HTMLElement>;
}

/**
 * Whether a child of the root that is not ours has nothing to do with the text:
 * comments, and what extensions of the browser add. It stays where it is, since
 * they would put it back.
 */
function isIgnored(node: Node): boolean {
  if (node.nodeType !== Node.ELEMENT_NODE) {
    return node.nodeType !== Node.TEXT_NODE || !(node as Text).data;
  }
  const { localName } = node as Element;
  return localName.includes('-') || (!/^(?:div|p|br|h[1-6]|[uo]l|li|blockquote|pre)$/.test(localName) && !readText(node));
}

/** Draws blocks, and translates between points and positions in the DOM. */
export class Renderer {
  /** One for each block. */
  elements: HTMLElement[] = [];
  private blocks: readonly Block[] = [];
  private drawn = new WeakMap<Node, Block>();
  private dirty = new Set<Node>();

  constructor(private readonly schema: Schema, private readonly root: HTMLElement) {}

  /** Somebody else has changed the DOM here. */
  markDirty(node: Node): void {
    this.dirty.add(node);
  }

  get isDirty(): boolean {
    return this.dirty.size > 0;
  }

  /** Indexes of the blocks with changes. Null if one of the elements is not where it was. */
  dirtyBlocks(): number[] | null {
    const own = new Set<Node>(this.elements);
    const present = Array.from(this.root.childNodes).filter((node) => own.has(node));
    if (present.length !== own.size || this.elements.some((element, idx) => present[idx] !== element)) {
      return null;
    }
    return this.elements.flatMap((element, idx) => this.dirty.has(element) ? [idx] : []);
  }

  /** The children of the root that can hold text of the document, also those that the browser made. */
  lines(): Node[] {
    const own = new Set<Node>(this.elements);
    return Array.from(this.root.childNodes).filter((node) => own.has(node) || !isIgnored(node));
  }

  draw(blocks: readonly Block[], held: Held | null = null): void {
    const reused = this.pair(blocks);
    if (held) {
      const index = reused.indexOf(held.element);
      if (index >= 0) {
        reused[index] = undefined;
      }
      if (held.index !== null) {
        reused[held.index] = held.element;
      }
    }
    this.elements = blocks.map((block, idx) => {
      const element = reused[idx];
      return element && element === held?.element ? element : this.drawBlock(block, element);
    });
    this.blocks = blocks;
    this.arrange(held);
    this.dirty.clear();
    if (held) {
      this.dirty.add(held.element);
    }
  }

  pointAt(node: Node, offset: number): Point | null {
    if (!this.root.contains(node)) {
      return null;
    }
    let child: Node | null = node;
    if (node === this.root) {
      child = node.childNodes[offset] || null;
      while (child && !this.isBlock(child)) {
        child = child.nextSibling;
      }
      return child ? { block: this.indexOf(child), offset: 0 } : this.endOf(this.elements.length - 1);
    }
    while (child && child.parentNode !== this.root) {
      child = child.parentNode;
    }
    if (child && this.isBlock(child)) {
      return { block: this.indexOf(child), offset: offsetIn(child, node, offset) };
    }
    while (child && !this.isBlock(child)) {
      child = child.previousSibling;
    }
    return child ? this.endOf(this.indexOf(child)) : { block: 0, offset: 0 };
  }

  positionAt({ block, offset }: Point): DomPoint {
    return positionIn(this.elements[block], offset);
  }

  private endOf(block: number): Point {
    return { block, offset: blockLength(this.blocks[block]) };
  }

  private indexOf(node: Node): number {
    return this.elements.indexOf(node as HTMLElement);
  }

  private isBlock(node: Node): boolean {
    return this.indexOf(node) >= 0;
  }

  /** The element that each block takes over, in the order that they have already. */
  private pair(blocks: readonly Block[]): (HTMLElement | undefined)[] {
    const { blocks: old, elements } = this;
    const max = Math.min(old.length, blocks.length);
    let start = 0;
    while (start < max && sameBlock(old[start], blocks[start])) {
      start++;
    }
    let end = 0;
    while (end < max - start && sameBlock(old[old.length - 1 - end], blocks[blocks.length - 1 - end])) {
      end++;
    }

    const oldEnd = old.length - end;
    const indexes = new Map(old.slice(start, oldEnd).map((block, idx) => [block, start + idx]));
    const changed: (HTMLElement | undefined)[] = [];
    let next = start;
    let gap = 0;
    const closeGap = (to: number) => {
      changed.push(...Array.from({ length: gap }, (_, idx) => next + idx < to ? elements[next + idx] : undefined));
      gap = 0;
    };
    blocks.slice(start, blocks.length - end).forEach((block) => {
      const index = indexes.get(block);
      if (index === undefined || index < next) {
        gap++;
        return;
      }
      closeGap(index);
      changed.push(elements[index]);
      next = index + 1;
    });
    closeGap(oldEnd);
    return [...elements.slice(0, start), ...changed, ...elements.slice(oldEnd)];
  }

  /** Puts the elements into the root without moving the one that is held. */
  private arrange(held: Held | null): void {
    const { root } = this;
    const wanted = new Set<Node>(this.elements);
    Array.from(root.childNodes).filter((node) => !wanted.has(node) && node !== held?.element && !isIgnored(node))
      .forEach((node) => node.remove());
    let next = root.firstChild;
    this.elements.forEach((element) => {
      const isHeld = element === held?.element;
      if (held?.loose.has(element) && !element.isConnected) {
        return;
      }
      while (next && next !== element && (isHeld || !wanted.has(next))) {
        const node = next;
        next = next.nextSibling;
        if (wanted.has(node)) {
          // comes back at its place
          node.remove();
        }
      }
      if (next === element) {
        next = next.nextSibling;
      } else {
        root.insertBefore(element, next);
      }
    });
  }

  private drawBlock(block: Block, reused?: HTMLElement): HTMLElement {
    const { tag, isListItem } = this.schema.block(block.type) || { tag: 'p' };
    const name = typeof tag === 'function' ? tag(block.attrs) : tag;
    const element = reused?.localName === name ? reused : createElement(this.root.ownerDocument, name);
    const before = this.drawn.get(element);
    if (before && sameBlock(before, block) && !this.dirty.has(element)) {
      return element;
    }
    Object.keys(before?.attrs || {}).filter((attr) => !(attr in block.attrs)).forEach((attr) => element.removeAttribute(`data-${attr}`));
    Object.entries(block.attrs).forEach(([attr, value]) => element.setAttribute(`data-${attr}`, value));
    if (isListItem) {
      element.setAttribute('role', 'listitem');
      element.setAttribute('aria-level', String(Number(block.attrs.level) + 1));
    } else {
      element.removeAttribute('role');
      element.removeAttribute('aria-level');
    }
    // What the browser typed is often what we would draw. It stays, with the caret in it.
    const contents = this.drawContents(block);
    const { childNodes } = element;
    if (childNodes.length !== contents.length || contents.some((node, idx) => !node.isEqualNode(childNodes[idx]))) {
      element.replaceChildren(...contents);
    }
    this.drawn.set(element, block);
    return element;
  }

  private drawContents(block: Block): Node[] {
    const line = this.root.ownerDocument.createDocumentFragment();
    const names = Object.keys(this.schema.spec.marks);
    let open: { name: string; value: string; element: HTMLElement }[] = [];
    block.inlines.forEach(({ text, marks }: Inline) => {
      const own = names.filter((name) => marks[name] !== undefined);
      const differs = own.findIndex((name, idx) => open[idx]?.name !== name || open[idx].value !== marks[name]);
      open = open.slice(0, differs < 0 ? own.length : differs);
      own.slice(open.length).forEach((name) => {
        const element = this.drawMark(name, marks[name]);
        (open[open.length - 1]?.element || line).appendChild(element);
        open.push({ name, value: marks[name], element });
      });
      (open[open.length - 1]?.element || line).appendChild(this.root.ownerDocument.createTextNode(text));
    });
    if (/^$|\n$/.test(blockText(block))) {
      line.appendChild(createElement(this.root.ownerDocument, 'br'));
    }
    return Array.from(line.childNodes);
  }

  private drawMark(name: string, value: string): HTMLElement {
    const { tag, attr } = this.schema.spec.marks[name];
    const element = createElement(this.root.ownerDocument, tag);
    if (attr) {
      element.setAttribute(attr, value);
    }
    if (element.localName === 'a') {
      element.setAttribute('rel', 'noopener noreferrer');
    }
    return element;
  }
}
