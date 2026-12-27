import { hasChildren, isEditable, isEmpty, isTable, isText, isVoid, nodeLength } from './predicates';
import { position } from './traversal';
import type { MaybeNode } from './predicates';

export const NBSP_CHAR = String.fromCharCode(160);

/** A position in the document: before the child, or the character, at `offset` of `node`. */
export interface BoundaryPoint {
  node: Node;
  offset: number;
}

/**
 * returns whether boundaryPoint is left edge or not.
 */
export function isLeftEdgePoint(point: BoundaryPoint): boolean {
  return point.offset === 0;
}

/**
 * returns whether boundaryPoint is right edge or not.
 */
export function isRightEdgePoint(point: BoundaryPoint): boolean {
  return point.offset === nodeLength(point.node);
}

/**
 * returns whether boundaryPoint is edge or not.
 */
export function isEdgePoint(point: BoundaryPoint): boolean {
  return isLeftEdgePoint(point) || isRightEdgePoint(point);
}

/**
 * returns whether node is left edge of ancestor or not.
 */
export function isLeftEdgeOf(node: MaybeNode, ancestor: MaybeNode): boolean {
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
export function isRightEdgeOf(node: MaybeNode, ancestor: MaybeNode): boolean {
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
export function isLeftEdgePointOf(point: BoundaryPoint, ancestor: MaybeNode): boolean {
  return isLeftEdgePoint(point) && isLeftEdgeOf(point.node, ancestor);
}

/**
 * returns whether point is right edge of ancestor or not.
 */
export function isRightEdgePointOf(point: BoundaryPoint, ancestor: MaybeNode): boolean {
  return isRightEdgePoint(point) && isRightEdgeOf(point.node, ancestor);
}

/**
 * returns previous boundaryPoint
 */
export function prevPoint(point: BoundaryPoint, isSkipInnerOffset?: boolean): BoundaryPoint | null {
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
export function nextPoint(point: BoundaryPoint, isSkipInnerOffset?: boolean): BoundaryPoint | null {
  let node: Node, offset: number;

  if (nodeLength(point.node) === point.offset) {
    if (isEditable(point.node)) {
      return null;
    }

    // an element in between has points of its own
    if (isText(point.node.nextSibling)) {
      node = point.node.nextSibling;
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
export function nextPointWithEmptyNode(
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

/**
 * returns whether pointA and pointB is same or not.
 */
export function isSamePoint(pointA: BoundaryPoint, pointB: BoundaryPoint): boolean {
  return pointA.node === pointB.node && pointA.offset === pointB.offset;
}

/**
 * returns whether point is visible (can set cursor) or not.
 */
export function isVisiblePoint(point: BoundaryPoint): boolean {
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
export function prevPointUntil(point: BoundaryPoint | null, pred: (point: BoundaryPoint) => unknown): BoundaryPoint | null {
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
export function nextPointUntil(point: BoundaryPoint | null, pred: (point: BoundaryPoint) => unknown): BoundaryPoint | null {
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
export function isCharPoint(point: BoundaryPoint) {
  if (!isText(point.node)) {
    return false;
  }

  const ch = point.node.nodeValue!.charAt(point.offset - 1);
  return ch && (ch !== ' ' && ch !== NBSP_CHAR);
}

/**
 * returns whether point has space or not.
 */
export function isSpacePoint(point: BoundaryPoint): boolean {
  if (!isText(point.node)) {
    return false;
  }

  const ch = point.node.nodeValue!.charAt(point.offset - 1);
  return ch === ' ' || ch === NBSP_CHAR;
}

/**
 * @method walkPoint - preorder / depth first traversal of the DOM
 */
export function walkPoint(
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
