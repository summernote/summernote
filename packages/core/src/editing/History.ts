import type { EditingContext } from '../core/types';
import type { Bookmark } from '../core/range';
import range from '../core/range';
import dom from '../core/dom';
import { discard, setContents } from '../core/contents';

interface Snapshot {
  contents: string;
  bookmark: Bookmark;
}

/**
 * A record of the contents, kept as its difference from the record before it.
 * Only the side that is not in `History.contents` is stored: crossing the step
 * replaces `length` characters at `start` with `text`, and stores what was
 * there to come back.
 */
interface Step {
  start: number;
  length: number;
  text: string;
  bookmark: Bookmark;
}

/** Engines keep the whole string alive for a part of it, so copy the part. */
function copy(text: string): string {
  return (' ' + text).slice(1);
}

/** Lengths of the equal start and of the equal end of two strings. */
function compare(a: string, b: string): { start: number; end: number } {
  const max = Math.min(a.length, b.length);
  let start = 0;
  while (start < max && a.charCodeAt(start) === b.charCodeAt(start)) {
    start++;
  }
  let end = 0;
  while (end < max - start && a.charCodeAt(a.length - 1 - end) === b.charCodeAt(b.length - 1 - end)) {
    end++;
  }
  return { start, end };
}

/** Length of the markup of a node. */
function markupLength(node: Node): number {
  if (dom.isElement(node)) {
    return node.outerHTML.length;
  }
  const box = document.createElement('div');
  box.appendChild(node.cloneNode());
  return box.innerHTML.length;
}

/**
 * Turn the markup `from` of the root into `to` by replacing only the nodes that
 * differ, so that images and the nodes a site knows stay the same.
 *
 * @return {Boolean} false if the root still has to be set as a whole
 */
function patch(root: HTMLElement, from: string, to: string): boolean {
  const { start, end } = compare(from, to);
  let parent: Element = root;
  let nodes: Node[];
  let first: number;
  let last: number;
  let left = 0; // length of the markup before nodes[first]
  let right = 0; // length of the markup from nodes[last] on

  for (;;) {
    nodes = Array.from(parent.childNodes);
    first = 0;
    last = nodes.length;
    for (let next; first < last && (next = left + markupLength(nodes[first])) <= start; first++) {
      left = next;
    }
    for (let next; last > first && (next = right + markupLength(nodes[last - 1])) <= end; last--) {
      right = next;
    }

    const node = nodes[first];
    if (last - first !== 1 || !dom.isElement(node) || !node.firstChild) {
      break;
    }
    const close = `</${node.tagName}>`.length;
    const open = node.outerHTML.length - node.innerHTML.length - close;
    if (left + open > start || right + close > end) {
      break;
    }
    parent = node;
    left += open;
    right += close;
  }

  // a new text would not be merged with the one next to it
  while (first > 0 && dom.isText(nodes[first - 1])) {
    left -= markupLength(nodes[--first]);
  }
  while (last < nodes.length && dom.isText(nodes[last])) {
    right -= markupLength(nodes[last++]);
  }

  // In a document of its own nothing runs or loads before the markup is known
  // to be parsed as it is written.
  const markup = to.slice(left, to.length - right);
  // It has no scripts, so what is text in a <noscript> of the page would become
  // elements, which may load something and run handlers.
  if (parent.nodeName === 'NOSCRIPT' || /<noscript/i.test(markup)) {
    return false;
  }
  const holder = document.implementation.createHTMLDocument('').importNode(parent, false);
  holder.innerHTML = markup;
  if (holder.innerHTML !== markup) {
    return false;
  }
  holder.childNodes.forEach((node) => parent.insertBefore(document.importNode(node, true), nodes[last] || null));
  discard(nodes.slice(first, last));
  return true;
}

export default class History {
  stack: Step[];
  stackOffset: number;
  context: EditingContext;
  editable: HTMLElement;
  /** The contents of the record at stackOffset. */
  contents: string;
  /** What the browser made of them, which differs if it normalizes them. */
  recorded: string;
  /** Whether the next record is under way: a command runs or text was typed. */
  isStepOpen: boolean;
  /** Tells whether `current` is still right. Gone once the editor is destroyed. */
  observer: MutationObserver | null;
  /** The current contents, or null after a change. */
  current: string | null;

  constructor(context: EditingContext) {
    this.stack = [];
    this.stackOffset = -1;
    this.context = context;
    this.editable = context.layoutInfo.editable[0];
    this.contents = '';
    this.recorded = '';
    this.isStepOpen = false;
    this.current = null;
    this.observer = new MutationObserver(() => { this.current = null; });
    this.observer.observe(this.editable, { attributes: true, characterData: true, childList: true, subtree: true });
  }

  destroy() {
    this.observer?.disconnect();
    this.observer = null;
  }

  /**
   * The current contents. A long document takes a while to serialize, so it is
   * done again only after a change.
   */
  html(): string {
    // the contents of a <template> cannot be observed from here
    if (!this.observer || this.observer.takeRecords().length || this.editable.querySelector('template')) {
      this.current = null;
    }
    if (this.current === null) {
      this.current = this.editable.innerHTML;
    }
    return this.current;
  }

  makeBookmark(): Bookmark {
    const rng = range.create(this.editable);
    if (rng && this.editable.contains(rng.sc) && this.editable.contains(rng.ec)) {
      return rng.bookmark(this.editable);
    }
    return { s: { path: [], offset: 0 }, e: { path: [], offset: 0 } };
  }

  makeSnapshot(): Snapshot {
    return {
      contents: this.html(),
      bookmark: this.makeBookmark(),
    };
  }

  applySnapshot(snapshot: Snapshot) {
    if (snapshot.contents !== null) {
      const contents = this.html();
      if (contents !== snapshot.contents &&
          !(patch(this.editable, contents, snapshot.contents) && this.html() === snapshot.contents)) {
        setContents(this.editable, snapshot.contents);
      }
      this.editable.normalize(); // as the bookmark counts the nodes
    }
    if (snapshot.bookmark !== null) {
      range.createFromBookmark(this.editable, snapshot.bookmark).select();
    }
  }

  /**
   * Move `contents` to the record before or after the current one.
   */
  private cross(step: Step) {
    const { start, length, text } = step;
    step.text = copy(this.contents.slice(start, start + length));
    step.length = text.length;
    this.contents = this.contents.slice(0, start) + text + this.contents.slice(start + length);
  }

  private apply() {
    this.applySnapshot({ contents: this.contents, bookmark: this.stack[this.stackOffset].bookmark });
    this.recorded = this.html();
    this.isStepOpen = false;
  }

  /**
  * @method rewind
  * Rewinds the history stack back to the first snapshot taken.
  * Leaves the stack intact, so that "Redo" can still be used.
  */
  rewind() {
    // Create snap shot if not yet recorded
    this.recordChanges();

    // Return to the first available snapshot and apply it.
    if (this.stack.length) {
      while (this.stackOffset > 0) {
        this.cross(this.stack[this.stackOffset--]);
      }
      this.apply();
    }
  }

  /**
  *  @method commit
  *  Resets history stack, but keeps current editor's content.
  */
  commit() {
    // Clear the stack.
    this.stack = [];

    // Restore stackOffset to its original value.
    this.stackOffset = -1;

    // Record our first snapshot (of nothing).
    this.recordUndo();
  }

  /**
  * @method reset
  * Resets the history stack completely; reverting to an empty editor.
  */
  reset() {
    // Clear the stack.
    this.stack = [];

    // Restore stackOffset to its original value.
    this.stackOffset = -1;

    // Clear the editable area.
    setContents(this.editable, '');

    // Record our first snapshot (of nothing).
    this.recordUndo();
  }

  /**
   * undo
   */
  undo() {
    this.recordChanges();

    if (this.stackOffset > 0) {
      this.cross(this.stack[this.stackOffset--]);
      this.apply();
    }
  }

  /**
   * redo
   */
  redo() {
    if (this.stack.length - 1 > this.stackOffset) {
      this.cross(this.stack[++this.stackOffset]);
      this.apply();
    }
  }

  /**
   * Create a snapshot if the contents are not yet recorded
   */
  recordChanges() {
    if (this.stack.length && !this.isRecorded()) {
      this.recordUndo();
    }
  }

  /**
   * Start a step, unless one is under way. What changed since the last record
   * was not done by the user, so it gets a record of its own. What changes by
   * other hands during the step cannot be told apart and belongs to it.
   */
  openStep() {
    if (!this.isStepOpen) {
      this.recordChanges();
      this.isStepOpen = true;
    }
  }

  /**
   * Record the result of a command. If it changed nothing, update the last
   * record instead of adding a step that undoes nothing.
   */
  recordCommand() {
    if (this.stack.length && this.isRecorded()) {
      this.stack[this.stackOffset].bookmark = this.makeBookmark();
      this.isStepOpen = false;
    } else {
      this.recordUndo();
    }
  }

  isRecorded(): boolean {
    return this.html() === this.recorded;
  }

  /**
   * recorded undo
   */
  recordUndo() {
    const html = this.html();
    const step: Step = { start: 0, length: 0, text: '', bookmark: this.makeBookmark() };
    if (this.stack.length) {
      const { start, end } = compare(this.contents, html);
      step.start = start;
      step.length = html.length - start - end;
      step.text = copy(this.contents.slice(start, this.contents.length - end));
    }
    this.contents = html;
    this.recorded = html;
    this.isStepOpen = false;

    this.stackOffset++;

    // Wash out stack after stackOffset
    if (this.stack.length > this.stackOffset) {
      this.stack = this.stack.slice(0, this.stackOffset);
    }

    // Push it to the end
    this.stack.push(step);

    // If the stack size reachs to the limit, then slice it
    if (this.stack.length > this.context.options.historyLimit) {
      this.stack.shift();
      this.stackOffset -= 1;
    }
  }
}
