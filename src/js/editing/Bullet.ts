import $ from 'jquery';
import lists from '../core/lists';
import dom from '../core/dom';
import range from '../core/range';
import type { BoundaryPoint } from '../core/dom';
import type { WrappedRange } from '../core/range';

/** Elements that cannot be in a paragraph, so they end a line of text. */
const BLOCKS = 'address,article,aside,blockquote,caption,colgroup,dd,details,dialog,div,dl,dt,fieldset,' +
  'figcaption,figure,footer,form,h1,h2,h3,h4,h5,h6,header,hr,li,main,menu,nav,ol,p,pre,section,summary,' +
  'table,tbody,td,tfoot,th,thead,tr,ul';

/** Elements that take only certain children, so no paragraph or list. */
const STRICT_PARENTS = 'colgroup,dl,menu,ol,table,tbody,tfoot,thead,tr,ul';

/** Whether the node is a block or has one in it. */
function isBlock(node: Node | null | undefined): boolean {
  return dom.isElement(node) && (node.matches(BLOCKS) || !!node.querySelector(BLOCKS));
}

/** Whether the node is a paragraph that has only text and inline elements in it. */
function isLeafPara(node: Node | null | undefined): node is HTMLElement {
  return dom.isPurePara(node) && !node.querySelector(BLOCKS);
}

/** Whether the node shows nothing between blocks: a comment or the whitespace of the source. */
function isBlank(node: Node): boolean {
  return node.nodeType === Node.COMMENT_NODE || (dom.isText(node) && /^[ \t\r\n\f]*$/.test(node.data));
}

function contents(node: Node): Node[] {
  return lists.from(node.childNodes).filter((child) => !isBlank(child));
}

/** Leave out what is blank at both ends, but not a space between elements. */
function trim(nodes: ArrayLike<Node>): Node[] {
  const all = lists.from(nodes);
  const visible = all.filter((node) => !isBlank(node));
  return visible.length ? all.slice(all.indexOf(visible[0]), all.indexOf(lists.last(visible)!) + 1) : [];
}

/** Keep the look of text that leaves the elements for another one. */
function withTextStyle(nodes: Node[], elements: HTMLElement[], target: Node): Node[] {
  const span = dom.create('span');
  elements.forEach(({ style }) => lists.from(style)
    .filter((name) => /^(?:color|font|letter-spacing|text-(?:decoration|transform)|word-spacing)/.test(name))
    .forEach((name) => span.style.setProperty(name, style.getPropertyValue(name))));
  if (!span.style.length || span.style.cssText === (target as HTMLElement).style.cssText) {
    return nodes;
  }
  move(nodes, span);
  return [span];
}

function previousContent(node: Node): Node | null {
  let previous = node.previousSibling;
  while (previous && isBlank(previous)) {
    previous = previous.previousSibling;
  }
  return previous;
}

function followingSiblings(node: Node): Node[] {
  return dom.listNext(node.nextSibling);
}

/** Move the nodes into the parent, to its end or in front of a child. */
function move(nodes: ArrayLike<Node>, parent: Node, before: Node | null = null) {
  lists.from(nodes).forEach((node) => parent.insertBefore(node, before));
}

function removeIfBlank(node: Node) {
  if (!contents(node).length) {
    dom.remove(node, true);
  }
}

/** The item that the node belongs to, unless it is in a table or a quote inside of it. */
function itemOf(node: Node): HTMLElement | null {
  const element = dom.isElement(node) ? node : node.parentElement;
  const ancestor = element && element.closest('li,td,th,caption,blockquote,.note-editable');
  return dom.isLi(ancestor) ? ancestor : null;
}

/** Whether there is nothing visible between the start of the block and the point. */
function isAtStart(point: BoundaryPoint, block: Node): boolean {
  let { node, offset } = point;
  if (dom.isText(node) && !/^[ \t\r\n\f]*$/.test(node.data.slice(0, offset))) {
    return false;
  }
  if (dom.isText(node)) {
    offset = 0;
  }
  while (lists.from(node.childNodes).slice(0, offset).every(isBlank)) {
    if (node === block) {
      return true;
    }
    offset = dom.position(node);
    node = node.parentNode!;
  }
  return false;
}

/**
 * Add the attributes to the ones of the element. The kind of marker is left
 * out, as it would overrule the list that an item gets into.
 */
function addAttributes(element: HTMLElement, from: HTMLElement, except: string[] = []) {
  lists.from(from.attributes).forEach(({ name, value }) => {
    if (name === 'style') {
      element.style.cssText = from.style.cssText + element.style.cssText;
      removeMarkerStyle(element);
    } else if (name === 'class') {
      element.className = lists.unique((value + ' ' + element.className).split(/\s+/).filter(Boolean)).join(' ');
    } else if (!lists.contains(except, name) && !element.hasAttribute(name)) {
      element.setAttribute(name, value);
    }
  });
}

function removeMarkerStyle(element: HTMLElement) {
  if (element.style.listStyleType) {
    element.style.removeProperty('list-style-type');
    if (!element.style.length) {
      element.removeAttribute('style');
    }
  }
}

function toItem(para: HTMLElement): HTMLElement {
  const item = dom.create('LI');
  addAttributes(item, para);
  move(para.childNodes, item);
  dom.remove(para, true);
  return item;
}

/** Change the type of the list, but keep what does not depend on it. */
function convertList(list: HTMLElement, listName: string) {
  const newList = dom.create(listName);
  addAttributes(newList, list, ['type', 'start', 'reversed']);
  move(list.childNodes, newList);
  lists.from(newList.children).filter(dom.isLi).forEach(removeMarkerStyle);
  list.parentNode!.replaceChild(newList, list);
}

/** Take what follows the item out of its list, into a list of the same kind. */
function splitListAfter(item: Node): HTMLElement | null {
  const rest = followingSiblings(item);
  if (rest.every(isBlank)) {
    return null;
  }
  const list = item.parentNode!.cloneNode(false) as HTMLElement;
  list.removeAttribute('id');
  list.removeAttribute('start');
  move(rest, list);
  return list;
}

/** Append the list to the item, or its items to the list that the item ends with. */
function appendList(item: Node, list: HTMLElement) {
  const last = lists.last(contents(item));
  if (dom.isList(last) && last.nodeName === list.nodeName) {
    move(list.childNodes, last);
    dom.remove(list, true);
  } else {
    dom.appendChildNodes(item, [list]);
  }
}

/** Wrap the text around the node with a paragraph. */
function wrapText(node: Node): HTMLElement {
  let first = node;
  let last = node;
  while (first.previousSibling && !isBlock(first.previousSibling)) {
    first = first.previousSibling;
  }
  while (last.nextSibling && !isBlock(last.nextSibling)) {
    last = last.nextSibling;
  }
  while (isBlank(first)) {
    first = first.nextSibling!;
  }
  while (isBlank(last)) {
    last = last.previousSibling!;
  }

  const para = dom.create('P');
  const nodes = dom.listNext(first, (next) => next === last).concat(last);
  first.parentNode!.insertBefore(para, first);
  move(nodes, para);
  return para;
}

/** The item or the paragraph of a node without children. Text without one is wrapped. */
function blockOf(leaf: Node): HTMLElement | null {
  const parent = leaf.parentNode!;
  if (isBlank(leaf) && (!dom.isText(leaf) || isBlock(leaf.previousSibling) || isBlock(leaf.nextSibling) ||
      (parent as Element).matches(STRICT_PARENTS))) {
    return null;
  }
  if (dom.isElement(leaf) && leaf.matches(BLOCKS) && !dom.isPara(leaf)) {
    return dom.isCell(leaf) ? leaf.appendChild(dom.create('P')) : null;
  }

  const item = itemOf(leaf);
  if (item) {
    if (!dom.isList(item.parentNode)) {
      // an item without a list
      const list = dom.create('UL');
      const items = dom.listNext(item, (next) => !dom.isLi(next) && !isBlank(next));
      item.parentNode!.insertBefore(list, item);
      move(items, list);
    }
    return item;
  }

  let node = leaf;
  while (!isBlock(node) && !isBlock(node.parentNode)) {
    node = node.parentNode!;
  }
  if (isLeafPara(node)) {
    return node;
  }
  if (isLeafPara(node.parentNode) && !dom.isEditable(node.parentNode)) {
    return node.parentNode;
  }
  return isBlank(node) || (node.parentNode as Element).matches(STRICT_PARENTS) ? null : wrapText(node);
}

/** The node without children at the point, or in front of it if there is none. */
function leafAt({ node, offset }: BoundaryPoint, isBefore?: boolean): BoundaryPoint {
  while (node.firstChild) {
    const isLast = offset > 0 && (isBefore || offset === node.childNodes.length);
    node = node.childNodes[isLast ? offset - 1 : offset];
    // 1 is behind a node that has no contents, such as an image
    offset = isLast ? dom.nodeLength(node) || (dom.isText(node) ? 0 : 1) : 0;
  }
  return { node, offset };
}

/** The nearest end of the contents if the point is in the whitespace around them. */
function besideBlank(point: BoundaryPoint): BoundaryPoint {
  const previous = previousContent(point.node);
  const next = followingSiblings(point.node).find((node) => !isBlank(node));
  if (!isBlank(point.node) || !previous === !next) {
    return point;
  }
  return previous
    ? leafAt({ node: previous, offset: dom.nodeLength(previous) || 1 }, true)
    : leafAt({ node: next!, offset: 0 });
}

interface SelectedBlocks {
  /** paragraphs and items in document order, without the ones that only have a selected one in them */
  blocks: HTMLElement[];
  /** select the same text again after it was moved */
  restore(): void;
}

/**
 * @param {HTMLElement} [editable]
 * @param {Boolean} [isLeaving] - whether contents may leave their item, without the whitespace around them
 */
function selectedBlocks(editable?: HTMLElement, isLeaving?: boolean): SelectedBlocks {
  let rng = range.create(editable!);
  if (rng.isCollapsed() && dom.isBodyContainer(rng.sc) && dom.isEmpty(rng.sc)) {
    (rng.sc as HTMLElement).innerHTML = dom.emptyPara;
    rng = range.create(rng.sc.firstChild!, 0);
  }
  rng = rng.normalize();

  const isCollapsed = rng.isCollapsed();
  let start = leafAt(rng.getStartPoint());
  let end = isCollapsed ? start : leafAt(rng.getEndPoint(), true);
  // Normalizing a range without contents can put its start behind its end.
  if (end.node.compareDocumentPosition(start.node) & Node.DOCUMENT_POSITION_FOLLOWING) {
    end = start;
  }

  const leaves: Node[] = [];
  const root = (start.node.parentElement && start.node.parentElement.closest('.note-editable')) || document.body;
  const walker = document.createTreeWalker(root);
  walker.currentNode = start.node;
  for (let node: Node | null = start.node; node; node = node === end.node ? null : walker.nextNode()) {
    // A triple click selects up to the start of the next line, which is not meant.
    const isBehind = node === end.node && node !== start.node && end.offset === 0 &&
      (dom.isText(node) || (dom.isVoid(node) && !dom.isBR(node)));
    if (!node.firstChild && !isBehind) {
      leaves.push(node);
    }
  }

  const inBlocks = leaves.map((leaf) => ({ leaf, block: blockOf(leaf) })).filter(({ block }) => block);
  const blocks = lists.unique(inBlocks.map(({ block }) => block!)) as HTMLElement[];
  blocks.filter((block) => !(isLeaving && dom.isLi(block) ? contents(block) : block.childNodes).length).forEach((block) => block.appendChild(dom.create('BR')));

  // Whitespace between blocks may stay behind, so the selection cannot be tied
  // to it. An empty block had no child yet.
  const [head, last] = [lists.head(inBlocks), lists.last(inBlocks)];
  if (head && head.leaf !== start.node) {
    start = { node: head.leaf, offset: 0 };
  }
  if (isCollapsed) {
    end = start;
  } else if (last && last.leaf !== end.node && isBlank(end.node)) {
    end = { node: last.leaf, offset: dom.nodeLength(last.leaf) || 1 };
  }
  // The whitespace is gone once the contents left, so each end also has a point in them.
  const points = [start, end].map((point) => [point, besideBlank(point)]
    .map(({ node, offset }) => ({ node: node.firstChild || node, offset })));
  const locate = ({ node, offset }: BoundaryPoint): BoundaryPoint => (
    dom.isText(node) ? { node, offset } : { node: node.parentNode!, offset: dom.position(node) + (offset ? 1 : 0) }
  );

  return {
    blocks,
    restore() {
      const [from, to] = points.map((options) => options.find(({ node }) => node.isConnected));
      if (from && to) {
        const [first, second] = [locate(from), locate(to)];
        range.create(first.node, first.offset, second.node, second.offset).select();
      }
    },
  };
}

/** The items without the ones inside of another, which move along with it. */
function outermost(items: HTMLElement[]): HTMLElement[] {
  const all = new Set<Node>(items);
  return items.filter((item) => !dom.ancestor(item.parentNode, (node) => all.has(node)));
}

/** The list on the first level that the item is in. */
function rootListOf(item: Node): Node {
  let list = item.parentNode!;
  while (dom.isLi(list.parentNode) || dom.isList(list.parentNode)) {
    list = list.parentNode;
  }
  return list;
}

function addMargin(paras: HTMLElement[], add: (margin: number) => number | string) {
  $.each(paras, (idx, para) => {
    $(para).css('marginLeft', (idx, val) => add(parseInt(val, 10) || 0));
  });
}

export default class Bullet {
  /**
   * toggle ordered list
   */
  insertOrderedList(editable: HTMLElement) {
    this.toggleList('OL', editable);
  }

  /**
   * toggle unordered list
   */
  insertUnorderedList(editable: HTMLElement) {
    this.toggleList('UL', editable);
  }

  /**
   * Indent. An item without one before it has nothing to be nested into. It
   * stays, and so do the ones selected with it in the same list, as their
   * levels would no longer match.
   */
  indent(editable: HTMLElement) {
    const { blocks, restore } = selectedBlocks(editable);

    const items = outermost(blocks.filter(dom.isLi));
    const fixedLists = new Set(items.filter((item) => !item.previousElementSibling).map(rootListOf));
    items.filter((item) => !fixedLists.has(rootListOf(item))).forEach((item) => this.indentItem(item));
    addMargin(blocks.filter(dom.isPurePara), (margin) => margin + 25);

    restore();
  }

  /**
   * outdent
   */
  outdent(editable: HTMLElement) {
    const { blocks, restore } = selectedBlocks(editable, true);

    const runs = lists.clusterBy(outermost(blocks.filter(dom.isLi)), (previous, item) => (
      item.previousElementSibling === previous && dom.isLi(item.parentNode!.parentNode)
    ));
    runs.forEach((run) => this.outdentItem(run[0], run));
    addMargin(blocks.filter(dom.isPurePara), (margin) => margin > 25 ? margin - 25 : '');

    restore();
  }

  /**
   * toggle list
   *
   * @param {String} listName - OL or UL
   */
  toggleList(listName: string, editable?: HTMLElement) {
    const { blocks, restore } = selectedBlocks(editable, true);
    const items = blocks.filter((block) => dom.isLi(block));
    const paras = blocks.filter(dom.isPurePara);
    const otherLists = lists.unique(items.map((item) => item.parentNode as HTMLElement))
      .filter((list) => list.nodeName !== listName);

    if (paras.length || otherLists.length) {
      otherLists.forEach((list) => convertList(list, listName));
      this.wrapList(paras, listName);
    } else {
      items.forEach((item: HTMLElement) => {
        // one that had only a sublist and the text behind it is gone with them
        while (dom.isLi(item) && item.parentNode) {
          item = this.outdentItem(item);
        }
      });
    }

    restore();
  }

  /**
   * Turn the paragraphs into items, in a list for each run of them.
   */
  wrapList(paras: HTMLElement[], listName: string) {
    const runs: HTMLElement[][] = [];
    paras.forEach((para) => {
      const run = lists.last(runs);
      if (run && previousContent(para) === lists.last(run)) {
        run.push(para);
      } else {
        runs.push([para]);
      }
    });

    runs.forEach((run) => {
      const isSameList = (node: Node | null) => dom.isList(node) && node.nodeName === listName;
      const last = lists.last(run)!;
      const previous = run[0].previousSibling;
      const next = last.nextSibling;
      const list = isSameList(previous) ? previous! : dom.insertAfter(dom.create(listName), last);

      run.forEach((para) => list.appendChild(toItem(para)));
      if (isSameList(next)) {
        move(next!.childNodes, list);
        dom.remove(next!, true);
      }
    });
  }

  /**
   * Move the item to the end of the previous one, which has to exist.
   */
  indentItem(item: HTMLElement) {
    const previous = item.previousElementSibling!;
    if (dom.isList(previous)) {
      // a list right in the list belongs to the item before it
      if (dom.isLi(previous.previousElementSibling)) {
        previous.previousElementSibling.appendChild(previous);
      }
      previous.appendChild(item);
      return;
    }

    let sublist = lists.last(contents(previous));
    if (!dom.isList(sublist)) {
      sublist = dom.create(item.parentNode!.nodeName);
      dom.appendChildNodes(previous, [sublist]);
    }
    sublist.appendChild(item);
  }

  /**
   * Move the item one level up, or out of the list if it is on the first. What
   * follows the item stays behind it and, if possible, on its level.
   *
   * @param {HTMLElement} item
   * @param {HTMLElement[]} [run] - the nested items from it on that move at once
   * @return {HTMLElement} the item, or the paragraph that it became
   */
  outdentItem(item: HTMLElement, run = [item]): HTMLElement {
    const list = item.parentNode as HTMLElement;
    const parent = list.parentNode!;
    // The rest of the list can stay in it behind the first item. Moving it for
    // each item would take seconds in a long list.
    const isFirst = !previousContent(item) && !dom.isLi(parent) && !dom.isList(parent);
    const rest = isFirst ? item.nextElementSibling && list : splitListAfter(lists.last(run)!);

    if (dom.isLi(parent)) {
      const last = lists.last(run)!;
      const tail = followingSiblings(list);
      if (rest) {
        appendList(last, rest);
      }
      if (!tail.every(isBlank)) {
        const end = lists.last(contents(last));
        if (!isBlock(end) && !dom.isBR(end) && !isBlock(tail.filter((node) => !isBlank(node))[0])) {
          last.appendChild(dom.create('BR'));
        }
        move(tail, last);
      }
      move(run, parent.parentNode!, parent.nextSibling);
      removeIfBlank(list);
      removeIfBlank(parent);
      return item;
    }

    if (dom.isList(parent)) {
      dom.insertAfter(item, list);
      if (rest) {
        dom.insertAfter(rest, item);
      }
      removeIfBlank(list);
      return item;
    }

    const next = isFirst ? list : list.nextSibling;
    const nodes = this.unwrapItem(item);
    move(nodes, parent, next);
    dom.remove(item, true);
    if (rest) {
      const last = lists.last(nodes);
      if (dom.isList(last) && last.nodeName === rest.nodeName) {
        move(last.childNodes, rest, rest.firstChild);
        dom.remove(last, true);
      }
      if (!isFirst) {
        parent.insertBefore(rest, next);
      }
    }
    removeIfBlank(list);
    return nodes[0] as HTMLElement;
  }

  /**
   * Take the contents out of an item: its text as paragraphs, and its blocks.
   */
  unwrapItem(item: HTMLElement): Node[] {
    contents(item).forEach((node) => {
      if (node.parentNode === item && !isBlock(node)) {
        wrapText(node);
      }
    });

    const nodes = contents(item);
    if (nodes.every((node): boolean => dom.isList(node))) {
      nodes.unshift($(dom.emptyPara)[0]);
    }
    nodes.filter(dom.isPurePara).forEach((para, idx) => {
      addAttributes(para, item, ['value', 'type'].concat(idx ? 'id' : []));
    });
    return nodes;
  }

  /**
   * Leave an empty item, or an empty paragraph at the end of an item, as Enter
   * does.
   *
   * @param {Node} para - item or paragraph
   * @return {HTMLElement|null} where the caret goes, null if there is no such item
   */
  leaveItem(para: Node): HTMLElement | null {
    const item = itemOf(para);
    const children = item ? contents(item) : [];
    if (!item || !dom.isList(item.parentNode) || para.textContent!.replace(/[ \t\r\n\f]/g, '')) {
      return null;
    }
    // a line may only have the <br> that holds it open
    const leaves = dom.listDescendant(para, (node) => !node.firstChild && !isBlank(node));
    if (leaves.filter(dom.isBR).length > 1 || leaves.some((node) => dom.isVoid(node) && !dom.isBR(node)) ||
        (para as Element).querySelector(BLOCKS + ',svg,canvas,object,math,select,textarea')) {
      return null;
    }

    if (para === item || (children.length === 1 && children[0] === para)) {
      return this.outdentItem(item);
    }
    if (para.parentNode !== item || children[0] === para || lists.last(children.filter((node) => !dom.isList(node))) !== para) {
      return null;
    }
    const newItem = item.cloneNode(false) as HTMLElement;
    newItem.removeAttribute('id');
    newItem.removeAttribute('value');
    move([para].concat(followingSiblings(para)), newItem);
    return dom.insertAfter(newItem, item);
  }

  /**
   * Whether the caret is at the start of an item
   */
  isAtItemStart(rng: WrappedRange): boolean {
    const item = rng.isCollapsed() && itemOf(rng.sc);
    return !!item && dom.isList(item.parentNode) && isAtStart({ node: rng.sc, offset: rng.so }, item);
  }

  /**
   * How to join the item at the caret with the line before it in the list, as
   * Backspace does. Firefox loses the caret or does nothing, and the others
   * leave an empty item with the sublist.
   *
   * @return {Function|null} null if it is left to the browser
   */
  getJoin(rng: WrappedRange): (() => void) | null {
    if (!this.isAtItemStart(rng)) {
      return null;
    }

    const item = itemOf(rng.sc)!;
    const list = item.parentNode!;
    const parent = list.parentNode!;
    const previous = item.previousElementSibling;
    const children = contents(item);
    const sublists = children.filter((node) => dom.isList(node)) as HTMLElement[];
    const end = children[children.length - sublists.length];
    const text = trim(lists.from(item.childNodes).slice(0, end ? dom.position(end) : undefined));

    if (!previous && !dom.isLi(parent)) {
      const isEmpty = !sublists.length && text.length < 2 && text.every((node) => dom.isBR(node));
      const isFirst = !previousContent(list) && (dom.isEditable(parent) || dom.isCell(parent));
      return isEmpty && isFirst ? () => range.create(this.outdentItem(item), 0).select() : null;
    }

    const para = text.length === 1 && isLeafPara(text[0]) ? text[0] : null;
    let source = para ? trim(para.childNodes) : text;
    if (source.some(isBlock)) {
      return null;
    }

    // the line before it: the end of the last item in the previous one, or the text of the parent
    let container: Node = previous || parent;
    let before: Node | null = previous ? null : list;
    let last = previous ? lists.last(contents(previous)) : previousContent(list);
    while (previous && (dom.isList(container) || dom.isList(last))) {
      const next = dom.isList(container) ? last : (last as Element).lastElementChild;
      if (!next) {
        return null;
      }
      container = next;
      last = lists.last(contents(container));
    }
    if (isLeafPara(last)) {
      container = last;
      before = null;
      last = lists.last(contents(container));
    }
    if (isBlock(last)) {
      return null;
    }

    return () => {
      // a <br> at the end only holds the line open
      if (dom.isBR(last)) {
        const br = last;
        last = previousContent(br);
        dom.remove(br, true);
      }
      if (dom.isText(last)) {
        last.data = last.data.replace(/[ \t]*[\r\n][ \t\r\n]*$/, '');
      }
      if (!last || source.length !== 1 || !dom.isBR(source[0])) {
        source = withTextStyle(source, para ? [item, para] : [item], container);
        move(source, container, before);
      }
      sublists.forEach((sublist) => {
        if (dom.isLi(previous)) {
          appendList(previous, sublist);
        } else {
          move(sublist.childNodes, previous || list, previous ? null : item);
        }
      });
      dom.remove(item, true);
      removeIfBlank(list);

      let caret: Node = last || source[0] || container;
      while (last && caret.lastChild) {
        caret = caret.lastChild;
      }
      if (dom.isVoid(caret)) {
        range.create(caret.parentNode!, dom.position(caret) + (last ? 1 : 0)).select();
      } else {
        range.create(caret, last ? dom.nodeLength(caret) : 0).select();
      }
    };
  }
}
