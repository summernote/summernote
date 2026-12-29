import { blockText, mapPointByDiff, sameBlock, selectionRange } from '../doc';
import type { Doc, EditorState, Point } from '../types';
import type { Held, Renderer } from './Renderer';
import { offsetIn, readText } from './dom';
import { textChange } from './textChange';

/**
 * Text of an input method that is in the DOM only. The document gets it at the
 * end. Until then this follows the place where it belongs.
 */
export class Composition implements Held {
  readonly element: HTMLElement;
  readonly loose: ReadonlySet<HTMLElement>;
  index: number | null;
  /** The browser has ended it, but the DOM was not read yet. */
  isEnding = false;
  /** What the browser says was composed. */
  data = '';

  /** What the composed text replaces, in the current document. */
  private from: Point;
  private to: Point;
  private readonly prefix: string;
  private readonly suffix: string;
  private readonly isInOneBlock: boolean;
  private readonly start: Point;
  /** The document as it was drawn, and after each change since. */
  private readonly versions: Doc[];

  constructor({ doc, selection }: EditorState, renderer: Renderer) {
    const { from, to } = selectionRange(selection);
    this.from = from;
    this.to = to;
    this.start = from;
    this.index = from.block;
    this.isInOneBlock = from.block === to.block;
    this.element = renderer.elements[from.block];
    this.loose = new Set(renderer.elements.slice(from.block + 1, to.block + 1));
    this.prefix = blockText(doc.blocks[from.block]).slice(0, from.offset);
    this.suffix = blockText(doc.blocks[to.block]).slice(to.offset);
    this.versions = [doc];
  }

  get hasFollowed(): boolean {
    return this.versions.length > 1;
  }

  /** The document has changed. */
  follow(doc: Doc): void {
    const before = this.versions[this.versions.length - 1];
    if (doc === before) {
      return;
    }
    const old = before.blocks[this.from.block];
    this.from = mapPointByDiff(before, doc, this.from);
    this.to = mapPointByDiff(before, doc, this.to);
    this.versions.push(doc);
    if (this.index !== null) {
      const now = doc.blocks[this.from.block];
      const isNeighbour = doc.blocks.length < before.blocks.length && !sameBlock(now, old) &&
        before.blocks.some((block) => block !== old && sameBlock(block, now));
      this.index = isNeighbour ? null : this.from.block;
    }
  }

  /** The change of the document that gives it what the DOM shows. */
  read(caret: { node: Node; offset: number } | null): { from: Point; to: Point; text: string } | null {
    const { element, prefix, suffix, from, to } = this;
    const text = readText(element);
    if (element.isConnected && text.length >= prefix.length + suffix.length && text.startsWith(prefix) && text.endsWith(suffix)) {
      return { from, to, text: text.slice(prefix.length, text.length - suffix.length) };
    }
    if (!this.isInOneBlock || !element.isConnected) {
      return { from, to, text: this.data };
    }
    // the input method has changed the text around as well, as on Android
    const { block } = this.start;
    const before = blockText(this.versions[0].blocks[block]);
    const offset = caret && element.contains(caret.node) ? offsetIn(element, caret.node, caret.offset) : text.length;
    const change = textChange(before, text, offset);
    return change && {
      from: this.map({ block, offset: change.from }),
      to: this.map({ block, offset: change.to }),
      text: change.text,
    };
  }

  private map(point: Point): Point {
    return this.versions.slice(1).reduce((mapped, doc, idx) => mapPointByDiff(this.versions[idx], doc, mapped), point);
  }
}
