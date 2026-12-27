import lists from '../lists';
import { createElementFrom } from '../markup';
import { blankHTML, isEditable, isLi, isList, isVoid, nodeLength } from './predicates';
import type { MaybeNode, NodePredicate, TagElement } from './predicates';

/** Internet Explorer has a method to remove a node. */
type IENode = Node & { removeNode?(isRemoveChild?: boolean): void };

/**
 * padding blankHTML if node is empty (for cursor position)
 */
export function paddingBlankHTML(node: Node) {
  if (!isVoid(node) && !nodeLength(node)) {
    (node as Element).innerHTML = blankHTML;
  }
}

/**
 * wrap node with new tag.
 *
 * @param wrapperName - tagName of wrapper, which plugins may write like 'span class="a"' or 'span/'
 * @return wrapper
 */
export function wrap<Name extends string>(node: Node, wrapperName: Name): TagElement<Name> {
  const parent = node.parentNode!;
  const wrapper = (/[\s/]/.test(wrapperName) ? createElementFrom(`<${wrapperName}>`) : create(wrapperName)) as TagElement<Name>;

  parent.insertBefore(wrapper, node);
  wrapper.appendChild(node);

  return wrapper;
}

/**
 * insert node after preceding
 *
 * @param preceding - predicate function
 */
export function insertAfter<T extends Node>(node: T, preceding: Node): T {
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
export function appendChildNodes<T extends Node>(node: T, aChild: ArrayLike<Node>, isSkipPaddingBlankHTML?: boolean): T {
  lists.from(aChild || []).forEach(function(child) {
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

export function create<Name extends string>(nodeName: Name): TagElement<Name> {
  return document.createElement(nodeName) as TagElement<Name>;
}

export function createText(text: string): Text {
  return document.createTextNode(text);
}

/**
 * @method remove
 *
 * remove node, (isRemoveChild: remove child or not)
 */
export function remove(node: MaybeNode, isRemoveChild?: boolean): void {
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
export function removeWhile(node: MaybeNode, pred: NodePredicate) {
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
export function replace<Name extends string>(node: HTMLElement, nodeName: Name): TagElement<Name> {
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
