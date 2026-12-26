import $ from 'jquery';
import func from './func';
import lists from './lists';
import env from './env';
import type { NonEmptyArray } from './lists';
import type { EventHandler } from '../types';

/** A position in the document: before the child, or the character, at `offset` of `node`. */
export interface BoundaryPoint {
  node: Node;
  offset: number;
}

export type NodePredicate = (node: Node) => unknown;

/**
 * An element with a certain node name. Type guards use this instead of only
 * the element: `HTMLElement` is the same type as `HTMLSpanElement`, so "not a
 * <span>" would leave nothing of it.
 */
export type NamedElement<Name extends string, E extends HTMLElement = HTMLElement> = E & { readonly nodeName: Name };

/** The type of the element that a tag name creates. */
export type TagElement<Name extends string> =
  Lowercase<Name> extends keyof HTMLElementTagNameMap ? HTMLElementTagNameMap[Lowercase<Name>] : HTMLElement;

export type HeadingElement = NamedElement<`H${1 | 2 | 3 | 4 | 5 | 6 | 7}`>;
export type PurePara = NamedElement<`DIV${string}` | `P${string}`> | HeadingElement;
export type Para = PurePara | NamedElement<'LI', HTMLLIElement>;
export type List = NamedElement<'UL', HTMLUListElement> | NamedElement<'OL', HTMLOListElement>;
/** `isCell` lets a <thead> pass too, which this leaves out. */
export type Cell = NamedElement<'TD' | 'TH', HTMLTableCellElement>;

export interface SplitOptions {
  isSkipPaddingBlankHTML?: boolean;
  isNotSplitEdgePoint?: boolean;
  isDiscardEmptySplits?: boolean;
}

type MaybeNode = Node | null | undefined;

/** Internet Explorer has a method to remove a node. */
type IENode = Node & { removeNode?(isRemoveChild?: boolean): void };

const NBSP_CHAR = String.fromCharCode(160);
const ZERO_WIDTH_NBSP_CHAR = '\ufeff';

/**
 * @method isEditable
 *
 * returns whether node is `note-editable` or not.
 */
function isEditable(node: MaybeNode) {
  return node && $(node as HTMLElement).hasClass('note-editable');
}

/**
 * @method isControlSizing
 *
 * returns whether node is `note-control-sizing` or not.
 */
function isControlSizing(node: MaybeNode) {
  return node && $(node as HTMLElement).hasClass('note-control-sizing');
}

/**
 * @method makePredByNodeName
 *
 * returns predicate which judge whether nodeName is same
 */
function makePredByNodeName<Name extends string>(nodeName: Name) {
  nodeName = nodeName.toUpperCase() as Name;
  return function(node: MaybeNode): node is NamedElement<Uppercase<Name>, TagElement<Name>> {
    return (node && node.nodeName.toUpperCase() === nodeName) as boolean;
  };
}

/**
 * @method isText
 *
 *
 *
 * @return true if node's type is text(3)
 */
function isText(node: MaybeNode): node is Text {
  return (node && node.nodeType === 3) as boolean;
}

/**
 * @method isElement
 *
 *
 *
 * @return true if node's type is element(1)
 */
function isElement(node: MaybeNode): node is Element {
  return (node && node.nodeType === 1) as boolean;
}

/**
 * ex) br, col, embed, hr, img, input, ...
 * @see http://www.w3.org/html/wg/drafts/html/master/syntax.html#void-elements
 */
function isVoid(node: MaybeNode) {
  return node && /^BR|^IMG|^HR|^IFRAME|^BUTTON|^INPUT|^AUDIO|^VIDEO|^EMBED/.test(node.nodeName.toUpperCase());
}

function isPara(node: MaybeNode): node is Para {
  if (isEditable(node)) {
    return false;
  }

  // Chrome(v31.0), FF(v25.0.1) use DIV for paragraph
  return (node && /^DIV|^P|^LI|^H[1-7]/.test(node.nodeName.toUpperCase())) as boolean;
}

function isHeading(node: MaybeNode): node is HeadingElement {
  return (node && /^H[1-7]/.test(node.nodeName.toUpperCase())) as boolean;
}

const isPre = makePredByNodeName('PRE');

const isLi = makePredByNodeName('LI');

function isPurePara(node: MaybeNode): node is PurePara {
  return isPara(node) && !isLi(node);
}

const isTable = makePredByNodeName('TABLE');

const isData = makePredByNodeName('DATA');

function isInline(node: MaybeNode): boolean {
  return !isBodyContainer(node) &&
         !isList(node) &&
         !isHr(node) &&
         !isPara(node) &&
         !isTable(node) &&
         !isBlockquote(node) &&
         !isData(node);
}

function isList(node: MaybeNode): node is List {
  return (node && /^UL|^OL/.test(node.nodeName.toUpperCase())) as boolean;
}

const isHr = makePredByNodeName('HR');

function isCell(node: MaybeNode): node is Cell {
  return (node && /^TD|^TH/.test(node.nodeName.toUpperCase())) as boolean;
}

const isBlockquote = makePredByNodeName('BLOCKQUOTE');

function isBodyContainer(node: MaybeNode) {
  return isCell(node) || isBlockquote(node) || isEditable(node);
}

const isAnchor = makePredByNodeName('A');

function isParaInline(node: MaybeNode): boolean {
  return isInline(node) && !!ancestor(node, isPara);
}

function isBodyInline(node: MaybeNode): boolean {
  return isInline(node) && !ancestor(node, isPara);
}

const isBody = makePredByNodeName('BODY');

/**
 * returns whether nodeB is closest sibling of nodeA
 */
function isClosestSibling(nodeA: Node, nodeB: MaybeNode): boolean {
  return nodeA.nextSibling === nodeB ||
         nodeA.previousSibling === nodeB;
}

/**
 * returns array of closest siblings with node
 *
 * @param [pred] - predicate function
 */
function withClosestSiblings(node: Node, pred?: NodePredicate): NonEmptyArray<Node> {
  pred = pred || func.ok;

  const siblings: Node[] = [];
  if (node.previousSibling && pred(node.previousSibling)) {
    siblings.push(node.previousSibling);
  }
  siblings.push(node);
  if (node.nextSibling && pred(node.nextSibling)) {
    siblings.push(node.nextSibling);
  }
  return siblings as NonEmptyArray<Node>;
}

/**
 * blank HTML for cursor position
 * - [workaround] old IE only works with &nbsp;
 * - [workaround] IE11 and other browser works with bogus br
 */
const blankHTML = env.isMSIE && env.browserVersion! < 11 ? '&nbsp;' : '<br>';

/**
 * @method nodeLength
 *
 * returns #text's text size or element's childNodes size
 */
function nodeLength(node: MaybeNode): number {
  if (isText(node)) {
    return node.nodeValue!.length;
  }

  if (node) {
    return node.childNodes.length;
  }

  return 0;
}

/**
 * returns whether deepest child node is empty or not.
 */
function deepestChildIsEmpty(node: Element): boolean {
  do {
    if (node.firstElementChild === null || node.firstElementChild.innerHTML === '') break;
  } while ((node = node.firstElementChild!));

  return isEmpty(node);
}

/**
 * returns whether node is empty or not.
 */
function isEmpty(node: MaybeNode): boolean {
  const len = nodeLength(node);

  if (len === 0) {
    return true;
  } else if (!isText(node) && len === 1 && (node as Element).innerHTML === blankHTML) {
    // ex) <p><br></p>, <span><br></span>
    return true;
  } else if (lists.all(node!.childNodes, isText) && (node as Element).innerHTML === '') {
    // ex) <p></p>, <span></span>
    return true;
  }

  return false;
}

/**
 * padding blankHTML if node is empty (for cursor position)
 */
function paddingBlankHTML(node: Node) {
  if (!isVoid(node) && !nodeLength(node)) {
    (node as Element).innerHTML = blankHTML;
  }
}

/**
 * find nearest ancestor predicate hit
 *
 * @param pred - predicate function
 */
function ancestor<T extends Node>(node: MaybeNode, pred: (node: Node) => node is T): T | null;
function ancestor(node: MaybeNode, pred: NodePredicate): Node | null;
function ancestor(node: MaybeNode, pred: NodePredicate) {
  while (node) {
    if (pred(node)) { return node; }
    if (isEditable(node)) { break; }

    node = node.parentNode;
  }
  return null;
}

/**
 * find nearest ancestor only single child blood line and predicate hit
 *
 * @param pred - predicate function
 */
function singleChildAncestor<T extends Node>(node: Node, pred: (node: Node) => node is T): T | null;
function singleChildAncestor(node: Node, pred: NodePredicate): Node | null;
function singleChildAncestor(node: Node | null, pred: NodePredicate) {
  node = node!.parentNode;

  while (node) {
    if (nodeLength(node) !== 1) { break; }
    if (pred(node)) { return node; }
    if (isEditable(node)) { break; }

    node = node.parentNode;
  }
  return null;
}

/**
 * returns new array of ancestor nodes (until predicate hit).
 *
 * @param [pred] - predicate function
 */
function listAncestor(node: MaybeNode, pred?: NodePredicate): Node[] {
  pred = pred || func.fail;

  const ancestors: Node[] = [];
  ancestor(node, function(el) {
    if (!isEditable(el)) {
      ancestors.push(el);
    }

    return pred!(el);
  });
  return ancestors;
}

/**
 * find farthest ancestor predicate hit
 */
function lastAncestor<T extends Node>(node: MaybeNode, pred: (node: Node) => node is T): T | undefined;
function lastAncestor(node: MaybeNode, pred: NodePredicate): Node | undefined;
function lastAncestor(node: MaybeNode, pred: NodePredicate) {
  const ancestors = listAncestor(node);
  return lists.last(ancestors.filter(pred));
}

/**
 * returns common ancestor node between two nodes.
 */
function commonAncestor(nodeA: MaybeNode, nodeB: MaybeNode): Node | null {
  const ancestors = listAncestor(nodeA);
  for (let n: MaybeNode = nodeB; n; n = n.parentNode) {
    if (ancestors.indexOf(n) > -1) return n;
  }
  return null; // difference document area
}

/**
 * listing all previous siblings (until predicate hit).
 *
 * @param [pred] - predicate function
 */
function listPrev(node: MaybeNode, pred?: NodePredicate): Node[] {
  pred = pred || func.fail;

  const nodes: Node[] = [];
  while (node) {
    if (pred(node)) { break; }
    nodes.push(node);
    node = node.previousSibling;
  }
  return nodes;
}

/**
 * listing next siblings (until predicate hit).
 *
 * @param [pred] - predicate function
 */
function listNext(node: MaybeNode, pred?: NodePredicate): Node[] {
  pred = pred || func.fail;

  const nodes: Node[] = [];
  while (node) {
    if (pred(node)) { break; }
    nodes.push(node);
    node = node.nextSibling;
  }
  return nodes;
}

/**
 * listing descendant nodes
 *
 * @param [pred] - predicate function
 */
function listDescendant<T extends Node>(node: Node, pred: (node: Node) => node is T): T[];
function listDescendant(node: Node, pred?: NodePredicate): Node[];
function listDescendant(node: Node, pred?: NodePredicate) {
  const descendants: Node[] = [];
  pred = pred || func.ok;

  // start DFS(depth first search) with node
  (function fnWalk(current: Node) {
    if (node !== current && pred!(current)) {
      descendants.push(current);
    }
    for (let idx = 0, len = current.childNodes.length; idx < len; idx++) {
      fnWalk(current.childNodes[idx]);
    }
  })(node);

  return descendants;
}

/**
 * wrap node with new tag.
 *
 * @param wrapperName - tagName of wrapper
 * @return wrapper
 */
function wrap<Name extends string>(node: Node, wrapperName: Name): TagElement<Name> {
  const parent = node.parentNode!;
  const wrapper = $('<' + wrapperName + '>')[0] as TagElement<Name>;

  parent.insertBefore(wrapper, node);
  wrapper.appendChild(node);

  return wrapper;
}

/**
 * insert node after preceding
 *
 * @param preceding - predicate function
 */
function insertAfter<T extends Node>(node: T, preceding: Node): T {
  const next = preceding.nextSibling;
  let parent = preceding.parentNode!;
  if (next) {
    parent.insertBefore(node, next);
  } else {
    parent.appendChild(node);
  }
  return node;
}

/**
 * append elements.
 */
function appendChildNodes<T extends Node>(node: T, aChild: ArrayLike<Node>, isSkipPaddingBlankHTML?: boolean): T {
  $.each(aChild, function(idx, child) {
    // special case: appending a pure UL/OL to a LI element creates inaccessible LI element
    // e.g. press enter in last LI which has UL/OL-subelements
    // Therefore, if current node is LI element with no child nodes (text-node) and appending a list, add a br before
    if (!isSkipPaddingBlankHTML && isLi(node) && node.firstChild === null && isList(child)) {
      node.appendChild(create("br"));
    }

    node.appendChild(child);
  });
  return node;
}

/**
 * returns whether boundaryPoint is left edge or not.
 */
function isLeftEdgePoint(point: BoundaryPoint): boolean {
  return point.offset === 0;
}

/**
 * returns whether boundaryPoint is right edge or not.
 */
function isRightEdgePoint(point: BoundaryPoint): boolean {
  return point.offset === nodeLength(point.node);
}

/**
 * returns whether boundaryPoint is edge or not.
 */
function isEdgePoint(point: BoundaryPoint): boolean {
  return isLeftEdgePoint(point) || isRightEdgePoint(point);
}

/**
 * returns whether node is left edge of ancestor or not.
 */
function isLeftEdgeOf(node: MaybeNode, ancestor: MaybeNode): boolean {
  while (node && node !== ancestor) {
    if (position(node) !== 0) {
      return false;
    }
    node = node.parentNode;
  }

  return true;
}

/**
 * returns whether node is right edge of ancestor or not.
 */
function isRightEdgeOf(node: MaybeNode, ancestor: MaybeNode): boolean {
  if (!ancestor) {
    return false;
  }
  while (node && node !== ancestor) {
    if (position(node) !== nodeLength(node.parentNode) - 1) {
      return false;
    }
    node = node.parentNode;
  }

  return true;
}

/**
 * returns whether point is left edge of ancestor or not.
 */
function isLeftEdgePointOf(point: BoundaryPoint, ancestor: MaybeNode): boolean {
  return isLeftEdgePoint(point) && isLeftEdgeOf(point.node, ancestor);
}

/**
 * returns whether point is right edge of ancestor or not.
 */
function isRightEdgePointOf(point: BoundaryPoint, ancestor: MaybeNode): boolean {
  return isRightEdgePoint(point) && isRightEdgeOf(point.node, ancestor);
}

/**
 * returns offset from parent.
 */
function position(node: Node): number {
  let offset = 0;
  while ((node = node.previousSibling!)) {
    offset += 1;
  }
  return offset;
}

function hasChildren(node: MaybeNode): boolean {
  return !!(node && node.childNodes && node.childNodes.length);
}

/**
 * returns previous boundaryPoint
 */
function prevPoint(point: BoundaryPoint, isSkipInnerOffset?: boolean): BoundaryPoint | null {
  let node: Node;
  let offset: number;

  if (point.offset === 0) {
    if (isEditable(point.node)) {
      return null;
    }

    node = point.node.parentNode!;
    offset = position(point.node);
  } else if (hasChildren(point.node)) {
    node = point.node.childNodes[point.offset - 1];
    offset = nodeLength(node);
  } else {
    node = point.node;
    offset = isSkipInnerOffset ? 0 : point.offset - 1;
  }

  return {
    node: node,
    offset: offset,
  };
}

/**
 * returns next boundaryPoint
 */
function nextPoint(point: BoundaryPoint, isSkipInnerOffset?: boolean): BoundaryPoint | null {
  let node: Node, offset: number;

  if (nodeLength(point.node) === point.offset) {
    if (isEditable(point.node)) {
      return null;
    }

    let nextTextNode = getNextTextNode(point.node);
    if (nextTextNode) {
      node = nextTextNode;
      offset = 0;
    } else {
      node = point.node.parentNode!;
      offset = position(point.node) + 1;
    }
  } else if (hasChildren(point.node)) {
    node = point.node.childNodes[point.offset];
    offset = 0;
  } else {
    node = point.node;
    offset = isSkipInnerOffset ? nodeLength(point.node) : point.offset + 1;
  }

  return {
    node: node,
    offset: offset,
  };
}

/**
 * Find next boundaryPoint for preorder / depth first traversal of the DOM
 * returns next boundaryPoint with empty node
 */
function nextPointWithEmptyNode(
  point: BoundaryPoint,
  isSkipInnerOffset?: boolean
): BoundaryPoint | { node: null; offset: number } | null {
  let node: Node | null, offset = 0;

  if (nodeLength(point.node) === point.offset) {
    if (isEditable(point.node)) {
      return null;
    }

    node = point.node.parentNode;
    offset = position(point.node) + 1;

    // if parent node is editable,  return current node's sibling node.
    if (isEditable(node)) {
      node = point.node.nextSibling;
      offset = 0;
    }
  } else if (hasChildren(point.node)) {
    node = point.node.childNodes[point.offset];
    offset = 0;
  } else {
    node = point.node;
    offset = isSkipInnerOffset ? nodeLength(point.node) : point.offset + 1;
  }

  return {
    node: node,
    offset: offset,
  } as BoundaryPoint | { node: null; offset: number };
}

/*
* returns the next Text node index or 0 if not found.
*/
function getNextTextNode(actual: Node & { parent?: unknown }): Text | undefined {
  if(!actual.nextSibling) return undefined;
  if(actual.parent !== (actual.nextSibling as Node & { parent?: unknown }).parent) return undefined;

  if(isText(actual.nextSibling) ) return actual.nextSibling;
  else return getNextTextNode(actual.nextSibling);
}

/**
 * returns whether pointA and pointB is same or not.
 */
function isSamePoint(pointA: BoundaryPoint, pointB: BoundaryPoint): boolean {
  return pointA.node === pointB.node && pointA.offset === pointB.offset;
}

/**
 * returns whether point is visible (can set cursor) or not.
 */
function isVisiblePoint(point: BoundaryPoint): boolean {
  if (isText(point.node) || !hasChildren(point.node) || isEmpty(point.node)) {
    return true;
  }

  const leftNode = point.node.childNodes[point.offset - 1];
  const rightNode = point.node.childNodes[point.offset];
  if ((!leftNode || isVoid(leftNode)) && (!rightNode || isVoid(rightNode)) || isTable(rightNode)) {
    return true;
  }

  return false;
}

/**
 * @method prevPointUtil
 */
function prevPointUntil(point: BoundaryPoint | null, pred: (point: BoundaryPoint) => unknown): BoundaryPoint | null {
  while (point) {
    if (pred(point)) {
      return point;
    }

    point = prevPoint(point);
  }

  return null;
}

/**
 * @method nextPointUntil
 */
function nextPointUntil(point: BoundaryPoint | null, pred: (point: BoundaryPoint) => unknown): BoundaryPoint | null {
  while (point) {
    if (pred(point)) {
      return point;
    }

    point = nextPoint(point);
  }

  return null;
}

/**
 * returns whether point has character or not.
 */
function isCharPoint(point: BoundaryPoint) {
  if (!isText(point.node)) {
    return false;
  }

  const ch = point.node.nodeValue!.charAt(point.offset - 1);
  return ch && (ch !== ' ' && ch !== NBSP_CHAR);
}

/**
 * returns whether point has space or not.
 */
function isSpacePoint(point: BoundaryPoint): boolean {
  if (!isText(point.node)) {
    return false;
  }

  const ch = point.node.nodeValue!.charAt(point.offset - 1);
  return ch === ' ' || ch === NBSP_CHAR;
}

/**
 * @method walkPoint - preorder / depth first traversal of the DOM
 */
function walkPoint(
  startPoint: BoundaryPoint,
  endPoint: BoundaryPoint,
  handler: (point: BoundaryPoint) => void,
  isSkipInnerOffset?: boolean
) {
  let point: ReturnType<typeof nextPointWithEmptyNode> = startPoint;

  while (point && point.node) {
    handler(point);

    if (isSamePoint(point, endPoint)) {
      break;
    }

    const isSkipOffset = isSkipInnerOffset &&
                       startPoint.node !== point.node &&
                       endPoint.node !== point.node;
    point = nextPointWithEmptyNode(point, isSkipOffset);
  }
}

/**
 * @method makeOffsetPath
 *
 * return offsetPath(array of offset) from ancestor
 *
 * @param ancestor - ancestor node
 */
function makeOffsetPath(ancestor: Node, node: Node): number[] {
  const ancestors = listAncestor(node, func.eq(ancestor));
  return ancestors.map(position).reverse();
}

/**
 * @method fromOffsetPath
 *
 * return element from offsetPath(array of offset)
 *
 * @param ancestor - ancestor node
 * @param offsets - offsetPath
 */
function fromOffsetPath(ancestor: Node, offsets: number[]): Node {
  let current = ancestor;
  for (let i = 0, len = offsets.length; i < len; i++) {
    if (current.childNodes.length <= offsets[i]) {
      current = current.childNodes[current.childNodes.length - 1];
    } else {
      current = current.childNodes[offsets[i]];
    }
  }
  return current;
}

/**
 * @method splitNode
 *
 * split element or #text
 *
 * @param [options.isSkipPaddingBlankHTML] - default: false
 * @param [options.isNotSplitEdgePoint] - default: false
 * @param [options.isDiscardEmptySplits] - default: false
 * @return right node of boundaryPoint
 */
function splitNode(point: BoundaryPoint, options?: SplitOptions): Node | null {
  let isSkipPaddingBlankHTML = options && options.isSkipPaddingBlankHTML;
  const isNotSplitEdgePoint = options && options.isNotSplitEdgePoint;
  const isDiscardEmptySplits = options && options.isDiscardEmptySplits;

  if (isDiscardEmptySplits) {
    isSkipPaddingBlankHTML = true;
  }

  // edge case
  if (isEdgePoint(point) && (isText(point.node) || isNotSplitEdgePoint)) {
    if (isLeftEdgePoint(point)) {
      return point.node;
    } else if (isRightEdgePoint(point)) {
      return point.node.nextSibling;
    }
  }

  // split #text
  if (isText(point.node)) {
    // Guard against a stale point whose offset was computed against a
    // longer version of this text node (e.g. before the browser merged
    // or shortened it during a paste). Without this, splitText throws
    // IndexSizeError.
    const offset = Math.min(point.offset, point.node.length);
    return point.node.splitText(offset);
  } else {
    const childNode = point.node.childNodes[point.offset];
    let childNodes = listNext(childNode);

    const clone = insertAfter(point.node.cloneNode(false), point.node);
    appendChildNodes(clone, childNodes);

    if (!isSkipPaddingBlankHTML) {
      paddingBlankHTML(point.node);
      paddingBlankHTML(clone);
    }

    if (isDiscardEmptySplits) {
      if (isEmpty(point.node)) {
        remove(point.node);
      }
      if (isEmpty(clone)) {
        remove(clone);
        return point.node.nextSibling;
      }
    }

    return clone;
  }
}

/**
 * @method splitTree
 *
 * split tree by point
 *
 * @param root - split root
 * @param [options.isSkipPaddingBlankHTML] - default: false
 * @param [options.isNotSplitEdgePoint] - default: false
 * @return right node of boundaryPoint
 */
function splitTree(root: Node, point: BoundaryPoint, options?: SplitOptions): Node | null {
  // ex) [#text, <span>, <p>]
  let ancestors = listAncestor(point.node, func.eq(root));

  if (!ancestors.length) {
    return null;
  } else if (ancestors.length === 1) {
    return splitNode(point, options);
  }
  // Filter elements with sibling elements
  if (ancestors.length > 2) {
    let domList = ancestors.slice(0, ancestors.length - 1);
    let ifHasNextSibling = domList.find(item => item.nextSibling);
    if (ifHasNextSibling && point.offset != 0 && isRightEdgePoint(point)) {
      let nestSibling = ifHasNextSibling.nextSibling!;
      let textNode;
      if (nestSibling.nodeType == 1 && !nestSibling.firstChild) {
        // An element without children, e.g. <br> or <img>, has no first child
        // to move to, so split right before it instead
        point = {
          node: nestSibling.parentNode!,
          offset: position(nestSibling),
        };
        ancestors = listAncestor(point.node, func.eq(root));
      }
      else if (nestSibling.nodeType == 1) {
        textNode = nestSibling.childNodes[0];
        ancestors = listAncestor(textNode, func.eq(root));
        point = {
          node: textNode,
          offset: 0,
        };
      }
      else if (nestSibling.nodeType == 3 && !(nestSibling as Text).data.match(/[\n\r]/g)) {
        textNode = nestSibling;
        ancestors = listAncestor(textNode, func.eq(root));
        point = {
          node: textNode,
          offset: 0,
        };
      }
    }
  }
  if (ancestors.length === 1) {
    return splitNode(point, options);
  }
  return (ancestors as (Node | null)[]).reduce(function(node, parent) {
    if (node === point.node) {
      node = splitNode(point, options);
    }

    return splitNode({
      node: parent!,
      offset: node ? position(node) : nodeLength(parent),
    }, options);
  });
}

/**
 * split point
 */
function splitPoint(point: BoundaryPoint, isInline?: boolean): { rightNode: MaybeNode; container: Node } {
  // find splitRoot, container
  //  - inline: splitRoot is a child of paragraph
  //  - block: splitRoot is a child of bodyContainer
  const pred: NodePredicate = isInline ? isPara : isBodyContainer;
  const ancestors = listAncestor(point.node, pred);
  const topAncestor = lists.last(ancestors) || point.node;

  let splitRoot: Node | undefined, container: Node;
  if (pred(topAncestor)) {
    splitRoot = ancestors[ancestors.length - 2];
    container = topAncestor;
  } else {
    splitRoot = topAncestor;
    container = splitRoot.parentNode!;
  }

  // if splitRoot is exists, split with splitTree
  let pivot: MaybeNode = splitRoot && splitTree(splitRoot, point, {
    isSkipPaddingBlankHTML: isInline,
    isNotSplitEdgePoint: isInline,
  });

  // if container is point.node, find pivot with point.offset
  if (!pivot && container === point.node) {
    pivot = point.node.childNodes[point.offset];
  }

  return {
    rightNode: pivot,
    container: container,
  };
}

function create<Name extends string>(nodeName: Name): TagElement<Name> {
  return document.createElement(nodeName) as TagElement<Name>;
}

function createText(text: string): Text {
  return document.createTextNode(text);
}

/**
 * @method remove
 *
 * remove node, (isRemoveChild: remove child or not)
 */
function remove(node: MaybeNode, isRemoveChild?: boolean): void {
  if (!node || !node.parentNode) { return; }
  if ((node as IENode).removeNode) { return (node as IENode).removeNode!(isRemoveChild); }

  const parent = node.parentNode;
  if (!isRemoveChild) {
    const nodes: Node[] = [];
    for (let i = 0, len = node.childNodes.length; i < len; i++) {
      nodes.push(node.childNodes[i]);
    }

    for (let i = 0, len = nodes.length; i < len; i++) {
      parent.insertBefore(nodes[i], node);
    }
  }

  parent.removeChild(node);
}

/**
 * @method removeWhile
 */
function removeWhile(node: MaybeNode, pred: NodePredicate) {
  while (node) {
    if (isEditable(node) || !pred(node)) {
      break;
    }

    const parent = node.parentNode;
    remove(node);
    node = parent;
  }
}

/**
 * @method replace
 *
 * replace node with provided nodeName
 *
 * @return new node
 */
function replace<Name extends string>(node: HTMLElement, nodeName: Name): TagElement<Name> {
  if (node.nodeName.toUpperCase() === nodeName.toUpperCase()) {
    return node as TagElement<Name>;
  }

  const newNode = create(nodeName);

  if (node.style.cssText) {
    newNode.style.cssText = node.style.cssText;
  }

  appendChildNodes(newNode, lists.from(node.childNodes));
  insertAfter(newNode, node);
  remove(node);

  return newNode;
}

const isTextarea = makePredByNodeName('TEXTAREA');

/**
 * @param [stripLinebreaks] - default: false
 */
function value($node: JQuery, stripLinebreaks?: boolean): string {
  const val = isTextarea($node[0]) ? $node.val() as string : $node.html();
  if (stripLinebreaks) {
    return val.replace(/[\n\r]/g, '');
  }
  return val;
}

/**
 * @method html
 *
 * get the HTML contents of node
 */
function html($node: JQuery, isNewlineOnBlock?: boolean): string {
  let markup = value($node);

  if (isNewlineOnBlock) {
    const regexTag = /<(\/?)(\b(?!!)[^>\s]*)(.*?)(\s*\/?>)/g;
    markup = markup.replace(regexTag, function(match, endSlash: string, name: string) {
      name = name.toUpperCase();
      const isEndOfInlineContainer = /^DIV|^TD|^TH|^P|^LI|^H[1-7]/.test(name) &&
                                   !!endSlash;
      const isBlockNode = /^BLOCKQUOTE|^TABLE|^TBODY|^TR|^HR|^UL|^OL/.test(name);

      return match + ((isEndOfInlineContainer || isBlockNode) ? '\n' : '');
    });
    markup = markup.trim();
  }

  return markup;
}

function posFromPlaceholder(placeholder: Element): { left: number; top: number } {
  const $placeholder = $(placeholder);
  const pos = $placeholder.offset()!;
  const height = $placeholder.outerHeight(true)!; // include margin

  return {
    left: pos.left,
    top: pos.top + height,
  };
}

function attachEvents($node: JQuery, events: Record<string, EventHandler>) {
  Object.keys(events).forEach(function(key) {
    $node.on(key, events[key]);
  });
}

function detachEvents($node: JQuery, events: Record<string, EventHandler>) {
  Object.keys(events).forEach(function(key) {
    $node.off(key, events[key]);
  });
}

/**
 * @method isCustomStyleTag
 *
 * assert if a node contains a "note-styletag" class,
 * which implies that's a custom-made style tag node
 *
 */
function isCustomStyleTag(node: MaybeNode) {
  return node && !isText(node) && lists.contains((node as Element).classList, 'note-styletag');
}

export default {
  /** @property {String} NBSP_CHAR */
  NBSP_CHAR,
  /** @property {String} ZERO_WIDTH_NBSP_CHAR */
  ZERO_WIDTH_NBSP_CHAR,
  /** @property {String} blank */
  blank: blankHTML,
  /** @property {String} emptyPara */
  emptyPara: `<p>${blankHTML}</p>`,
  makePredByNodeName,
  isEditable,
  isControlSizing,
  isText,
  isElement,
  isVoid,
  isPara,
  isPurePara,
  isHeading,
  isInline,
  isBlock: func.not(isInline),
  isBodyInline,
  isBody,
  isParaInline,
  isPre,
  isList,
  isTable,
  isData,
  isCell,
  isBlockquote,
  isBodyContainer,
  isAnchor,
  isDiv: makePredByNodeName('DIV'),
  isLi,
  isBR: makePredByNodeName('BR'),
  isSpan: makePredByNodeName('SPAN'),
  isB: makePredByNodeName('B'),
  isU: makePredByNodeName('U'),
  isS: makePredByNodeName('S'),
  isI: makePredByNodeName('I'),
  isImg: makePredByNodeName('IMG'),
  isTextarea,
  deepestChildIsEmpty,
  isEmpty,
  isEmptyAnchor: func.and(isAnchor, isEmpty),
  isClosestSibling,
  withClosestSiblings,
  nodeLength,
  isLeftEdgePoint,
  isRightEdgePoint,
  isEdgePoint,
  isLeftEdgeOf,
  isRightEdgeOf,
  isLeftEdgePointOf,
  isRightEdgePointOf,
  prevPoint,
  nextPoint,
  nextPointWithEmptyNode,
  isSamePoint,
  isVisiblePoint,
  prevPointUntil,
  nextPointUntil,
  isCharPoint,
  isSpacePoint,
  walkPoint,
  ancestor,
  singleChildAncestor,
  listAncestor,
  lastAncestor,
  listNext,
  listPrev,
  listDescendant,
  commonAncestor,
  wrap,
  insertAfter,
  appendChildNodes,
  position,
  hasChildren,
  makeOffsetPath,
  fromOffsetPath,
  splitTree,
  splitPoint,
  create,
  createText,
  remove,
  removeWhile,
  replace,
  html,
  value,
  posFromPlaceholder,
  attachEvents,
  detachEvents,
  isCustomStyleTag,
};
