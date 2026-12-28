import func from '../func';
import lists from '../lists';
import { hasChildren, isEditable, isInline, isPara, nodeLength } from './predicates';
import type { NonEmptyArray } from '../lists';
import type { MaybeNode, NodePredicate } from './predicates';

export function isParaInline(node: MaybeNode): boolean {
  return isInline(node) && !!ancestor(node, isPara);
}

export function isBodyInline(node: MaybeNode): boolean {
  return isInline(node) && !ancestor(node, isPara);
}

/**
 * returns whether nodeB is closest sibling of nodeA
 */
export function isClosestSibling(nodeA: Node, nodeB: MaybeNode): boolean {
  return nodeA.nextSibling === nodeB ||
         nodeA.previousSibling === nodeB;
}

/**
 * returns array of closest siblings with node
 *
 * @param [pred] - predicate function
 */
export function withClosestSiblings(node: Node, pred?: NodePredicate): NonEmptyArray<Node> {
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
 * find nearest ancestor predicate hit
 *
 * @param pred - predicate function
 */
export function ancestor<T extends Node>(node: MaybeNode, pred: (node: Node) => node is T): T | null;
export function ancestor(node: MaybeNode, pred: NodePredicate): Node | null;
export function ancestor(node: MaybeNode, pred: NodePredicate) {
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
export function singleChildAncestor<T extends Node>(node: Node, pred: (node: Node) => node is T): T | null;
export function singleChildAncestor(node: Node, pred: NodePredicate): Node | null;
export function singleChildAncestor(node: Node | null, pred: NodePredicate) {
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
export function listAncestor(node: MaybeNode, pred?: NodePredicate): Node[] {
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
export function lastAncestor<T extends Node>(node: MaybeNode, pred: (node: Node) => node is T): T | undefined;
export function lastAncestor(node: MaybeNode, pred: NodePredicate): Node | undefined;
export function lastAncestor(node: MaybeNode, pred: NodePredicate) {
  const ancestors = listAncestor(node);
  return lists.last(ancestors.filter(pred));
}

/**
 * returns common ancestor node between two nodes.
 */
export function commonAncestor(nodeA: MaybeNode, nodeB: MaybeNode): Node | null {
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
export function listPrev(node: MaybeNode, pred?: NodePredicate): Node[] {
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
export function listNext(node: MaybeNode, pred?: NodePredicate): Node[] {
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
export function listDescendant<T extends Node>(node: Node, pred: (node: Node) => node is T): T[];
export function listDescendant(node: Node, pred?: NodePredicate): Node[];
export function listDescendant(node: Node, pred?: NodePredicate) {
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
 * returns offset from parent.
 */
export function position(node: Node): number {
  let offset = 0;
  while ((node = node.previousSibling!)) {
    offset += 1;
  }
  return offset;
}

/**
 * @method makeOffsetPath
 *
 * return offsetPath(array of offset) from ancestor
 *
 * @param ancestor - ancestor node
 */
export function makeOffsetPath(ancestor: Node, node: Node): number[] {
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
export function fromOffsetPath(ancestor: Node, offsets: number[]): Node {
  let current = ancestor;
  for (let i = 0, len = offsets.length; i < len && hasChildren(current); i++) {
    if (current.childNodes.length <= offsets[i]) {
      current = current.childNodes[current.childNodes.length - 1];
    } else {
      current = current.childNodes[offsets[i]];
    }
  }
  return current;
}
