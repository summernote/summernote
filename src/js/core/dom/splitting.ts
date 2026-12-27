import func from '../func';
import lists from '../lists';
import { isPicture } from '../blocks';
import { isBodyContainer, isEmpty, isPara, isText, nodeLength } from './predicates';
import { listAncestor, listNext, position } from './traversal';
import { isEdgePoint, isLeftEdgePoint, isRightEdgePoint } from './points';
import { appendChildNodes, insertAfter, paddingBlankHTML, remove } from './mutation';
import type { MaybeNode, NodePredicate } from './predicates';
import type { BoundaryPoint } from './points';

export interface SplitOptions {
  isSkipPaddingBlankHTML?: boolean;
  isNotSplitEdgePoint?: boolean;
  isDiscardEmptySplits?: boolean;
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
        remove(point.node, true);
      }
      if (isEmpty(clone)) {
        remove(clone, true);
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
export function splitTree(root: Node, point: BoundaryPoint, options?: SplitOptions): Node | null {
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
      if (nestSibling.nodeType == 1 && (!nestSibling.firstChild || isPicture(nestSibling))) {
        // An element without children, e.g. <br> or <img>, has no first child
        // to move to, and a <picture> has to stay whole, so split right before it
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
export function splitPoint(point: BoundaryPoint, isInline?: boolean): { rightNode: MaybeNode; container: Node } {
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
