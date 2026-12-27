import dom from './dom';
import range from './range';

/** The node that is drawn last in the root, without the whitespace of the markup. */
function lastLeaf(root: Node): Node | null {
  for (let node = root.lastChild; node; node = node.previousSibling) {
    if (dom.isElement(node)) {
      return dom.isVoid(node) ? node : lastLeaf(node) || node;
    }
    if (dom.isText(node) && node.data.trim()) {
      return node;
    }
  }
  return null;
}

const isBlock = (node: Node | null) => dom.isPara(node) || dom.isCell(node);
const isBlank = (node: Element) => !node.textContent!.trim() && Array.from(node.querySelectorAll('*'))
  .every((child) => dom.isBR(child) || dom.isInline(child) && !dom.isVoid(child));

/**
 * Look for the start of a line at the end of copied markup, with nothing of that
 * line: a triple click selects that far, and browsers paste it as an empty line.
 *
 * An empty line that was selected as a whole is content, also if it is the last.
 *
 * @return what is before it, one paragraph or something else, or null if the
 *   markup does not end like that
 */
export function findLineStart(markup: string): 'paragraph' | 'other' | null {
  const { body } = new DOMParser().parseFromString(markup, 'text/html');
  let end = lastLeaf(body);
  const isEnd = dom.isBR(end)
    // Chromium and WebKit, or Chromium if the next line is empty: it does not close that
    ? end.className === 'Apple-interchange-newline' ||
      dom.isPara(end.parentNode) && /<br[^>]*>(?:\s|<!--EndFragment-->|<\/body>|<\/html>)*$/i.test(markup)
    : dom.isPara(end) && !end.textContent; // Firefox
  if (!isEnd) {
    return null;
  }
  while (end!.parentNode !== body && lastLeaf(end!.parentNode!) === end && end!.parentNode!.childNodes.length === 1) {
    end = end!.parentNode;
  }
  end!.parentNode!.removeChild(end!);
  const last = lastLeaf(body);
  // the last line is an empty one if it has only its filler
  if (!last || dom.isBR(last) && (!last.previousSibling || dom.isBR(last.previousSibling))) {
    return null;
  }
  return body.children.length === 1 && body.children[0].nodeName === 'P' ? 'paragraph' : 'other';
}

/**
 * Watch the browser paste such markup at the selection.
 *
 * @param isParagraph - whether it is one paragraph, which goes into the line
 * @return function to call after that. It takes away the empty line if there is
 *   one, and puts the caret behind the pasted text.
 */
export function watchLineEnd(editable: HTMLElement, isParagraph: boolean): () => void {
  const target = range.create();
  const line = target && dom.ancestor(target.sc, isBlock) as HTMLElement | null;
  const nodes = new Set(editable.querySelectorAll('*'));
  const next = target && (dom.isText(target.sc)
    ? target.so === target.sc.length ? target.sc.nextSibling : null
    : target.sc.childNodes[target.so]);
  const filler = dom.isBR(next) && !next.nextSibling ? next : null;

  return () => {
    const rng = range.create();
    if (!rng || !rng.isCollapsed() || !editable.contains(rng.sc)) {
      return;
    }
    // Chromium makes items without a line break.
    const start = dom.isPara(rng.sc) && !rng.sc.hasChildNodes() || dom.isBR(rng.sc) ? rng.sc : rng.sc.childNodes[rng.so];
    const isLineBreak = dom.isBR(start);
    if (!isLineBreak && start !== rng.sc || nodes.has(start as Element) && !line?.contains(start)) {
      return; // no empty line, or one that was there before
    }

    let last: Node | null = start.previousSibling;
    if (isLineBreak && dom.isBR(last)) { // in a cell, for example
      const before = last.previousSibling;
      if (!before || dom.isBR(before)) {
        return;
      }
      last.remove();
      if (!start.nextSibling) {
        start.remove();
      }
      last = before;
    } else {
      let empty: Node = start;
      while (empty.parentNode !== editable && !dom.isCell(empty.parentNode) && empty.parentNode!.childNodes.length === 1) {
        empty = empty.parentNode!;
      }
      last = empty.previousSibling;
      if (empty === start && isLineBreak || !last) {
        return;
      }
      empty.parentNode!.removeChild(empty);

      // Firefox leaves the empty line that the caret was in, or splits it off.
      const rest = [line, dom.ancestor(filler, dom.isPara) as HTMLElement | null]
        .find((node) => node && dom.isPara(node) && editable.contains(node) && isBlank(node));
      if (rest && rest !== last) {
        rest.remove();
      } else if (filler && filler === last.nextSibling) {
        filler.remove();
      }
      last = isParagraph ? joinLine(last, line, filler) : last;
    }

    while (last.lastChild) {
      last = last.lastChild;
      while (dom.isList(last) && nodes.has(last as Element) && last.previousSibling) {
        last = last.previousSibling; // the list below the item that was pasted into
      }
    }
    if (dom.isBR(last) && last.previousSibling) {
      range.createFromNodeBefore(last).select();
    } else {
      range.createFromNodeAfter(last).select();
    }
  };
}

/**
 * Put a pasted paragraph into the line with the caret, which Firefox does not.
 *
 * @return the last node of the pasted text
 */
function joinLine(para: Node, line: HTMLElement | null, filler: Node | null): Node {
  const { previousSibling, parentNode } = para;
  if (!(para instanceof HTMLParagraphElement) || para === line || para.attributes.length || !para.lastChild) {
    return para;
  }
  const last = para.lastChild;
  if (previousSibling && previousSibling === line) {
    if (filler && filler === line.lastChild) {
      line.removeChild(filler);
    }
    line.append(...para.childNodes);
    para.remove();
    return last;
  }
  if (parentNode === line && (!previousSibling || dom.isInline(previousSibling))) {
    if (filler && filler === previousSibling) {
      line!.removeChild(filler);
    }
    para.replaceWith(...para.childNodes);
    return last;
  }
  return para;
}
