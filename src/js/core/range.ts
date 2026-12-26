import $ from 'jquery';
import env from './env';
import func from './func';
import lists from './lists';
import dom from './dom';
import type { BoundaryPoint, NodePredicate } from './dom';

/** The start and the end of a range. */
export interface BoundaryPoints {
  sc: Node;
  so: number;
  ec: Node;
  eo: number;
}

/** A range as offsets from an ancestor, which outlives changes of the nodes. */
export interface Bookmark {
  s: { path: number[]; offset: number };
  e: { path: number[]; offset: number };
}

/** The range of old IE, which the types of the DOM no longer have. */
interface TextRange {
  text: string;
  collapse(toStart?: boolean): void;
  compareEndPoints(how: string, sourceRange: TextRange): number;
  duplicate(): TextRange;
  moveStart(unit: string, count?: number): number;
  moveToElementText(element: Node): void;
  parentElement(): Element;
  select(): void;
  setEndPoint(how: string, sourceRange: TextRange): void;
}

type TextRangeBody = HTMLElement & { createTextRange(): TextRange };
type TextRangeDocument = Document & { selection: { createRange(): TextRange } };

/** `node` is never set, but `createFromSelection` reads it. */
type TextRangePoint = { cont: Node; offset: number; node?: Node };

/**
 * return boundaryPoint from TextRange, inspired by Andy Na's HuskyRange.js
 *
 * @param {TextRange} textRange
 * @param {Boolean} isStart
 * @return {BoundaryPoint}
 *
 * @see http://msdn.microsoft.com/en-us/library/ie/ms535872(v=vs.85).aspx
 */
function textRangeToPoint(textRange: TextRange, isStart: boolean): TextRangePoint {
  let container: Node = textRange.parentElement();
  let offset;

  const tester = (document.body as TextRangeBody).createTextRange();
  let prevContainer: Node | undefined;
  const childNodes: Node[] = lists.from(container.childNodes);
  for (offset = 0; offset < childNodes.length; offset++) {
    if (dom.isText(childNodes[offset])) {
      continue;
    }
    tester.moveToElementText(childNodes[offset]);
    if (tester.compareEndPoints('StartToStart', textRange) >= 0) {
      break;
    }
    prevContainer = childNodes[offset];
  }

  if (offset !== 0 && dom.isText(childNodes[offset - 1])) {
    const textRangeStart = (document.body as TextRangeBody).createTextRange();
    let curTextNode: Node | null = null;
    textRangeStart.moveToElementText(prevContainer || container);
    textRangeStart.collapse(!prevContainer);
    curTextNode = prevContainer ? prevContainer.nextSibling : container.firstChild;

    const pointTester = textRange.duplicate();
    pointTester.setEndPoint('StartToStart', textRangeStart);
    let textCount = pointTester.text.replace(/[\r\n]/g, '').length;

    while (textCount > curTextNode!.nodeValue!.length && curTextNode!.nextSibling) {
      textCount -= curTextNode!.nodeValue!.length;
      curTextNode = curTextNode!.nextSibling;
    }

    // [workaround] enforce IE to re-reference curTextNode, hack
    const dummy = curTextNode!.nodeValue; // eslint-disable-line

    if (isStart && curTextNode!.nextSibling && dom.isText(curTextNode!.nextSibling) &&
      textCount === curTextNode!.nodeValue!.length) {
      textCount -= curTextNode!.nodeValue!.length;
      curTextNode = curTextNode!.nextSibling;
    }

    container = curTextNode!;
    offset = textCount;
  }

  return {
    cont: container,
    offset: offset,
  };
}

/**
 * return TextRange from boundary point (inspired by google closure-library)
 * @param {BoundaryPoint} point
 * @return {TextRange}
 */
function pointToTextRange(point: BoundaryPoint): TextRange {
  const textRangeInfo = function(container: Node, offset: number): { node: Node; collapseToStart: boolean; offset: number } {
    let node: Node, isCollapseToStart: boolean;

    if (dom.isText(container)) {
      const prevTextNodes: Node[] = dom.listPrev(container, func.not(dom.isText));
      const prevContainer = lists.last(prevTextNodes)!.previousSibling;
      node = prevContainer || container.parentNode!;
      offset += lists.sum(lists.tail(prevTextNodes), dom.nodeLength);
      isCollapseToStart = !prevContainer;
    } else {
      node = container.childNodes[offset] || container;
      if (dom.isText(node)) {
        return textRangeInfo(node, 0);
      }

      offset = 0;
      isCollapseToStart = false;
    }

    return {
      node: node,
      collapseToStart: isCollapseToStart,
      offset: offset,
    };
  };

  const textRange = (document.body as TextRangeBody).createTextRange();
  const info = textRangeInfo(point.node, point.offset);

  textRange.moveToElementText(info.node);
  textRange.collapse(info.collapseToStart);
  textRange.moveStart('character', info.offset);
  return textRange;
}

/**
   * Wrapped Range
   *
   * @constructor
   * @param {Node} sc - start container
   * @param {Number} so - start offset
   * @param {Node} ec - end container
   * @param {Number} eo - end offset
   */
class WrappedRange {
  sc: Node;
  so: number;
  ec: Node;
  eo: number;
  isOnEditable: () => boolean;
  isOnList: () => boolean;
  isOnAnchor: () => boolean;
  isOnCell: () => boolean;
  isOnData: () => boolean;

  constructor(sc: Node, so: number, ec: Node, eo: number) {
    this.sc = sc;
    this.so = so;
    this.ec = ec;
    this.eo = eo;

    // isOnEditable: judge whether range is on editable or not
    this.isOnEditable = this.makeIsOn(dom.isEditable);
    // isOnList: judge whether range is on list node or not
    this.isOnList = this.makeIsOn(dom.isList);
    // isOnAnchor: judge whether range is on anchor node or not
    this.isOnAnchor = this.makeIsOn(dom.isAnchor);
    // isOnCell: judge whether range is on cell node or not
    this.isOnCell = this.makeIsOn(dom.isCell);
    // isOnData: judge whether range is on data node or not
    this.isOnData = this.makeIsOn(dom.isData);
  }

  // nativeRange: get nativeRange from sc, so, ec, eo
  nativeRange(): Range {
    if (env.isW3CRangeSupport) {
      const w3cRange = document.createRange();
      w3cRange.setStart(this.sc, this.so);
      w3cRange.setEnd(this.ec, (this.ec as Text).data ? Math.min(this.eo, (this.ec as Text).data.length) : this.eo);

      return w3cRange;
    } else {
      const textRange = pointToTextRange({
        node: this.sc,
        offset: this.so,
      });

      textRange.setEndPoint('EndToEnd', pointToTextRange({
        node: this.ec,
        offset: this.eo,
      }));

      return textRange as unknown as Range;
    }
  }

  getPoints(): BoundaryPoints {
    return {
      sc: this.sc,
      so: this.so,
      ec: this.ec,
      eo: this.eo,
    };
  }

  getStartPoint(): BoundaryPoint {
    return {
      node: this.sc,
      offset: this.so,
    };
  }

  getEndPoint(): BoundaryPoint {
    return {
      node: this.ec,
      offset: this.eo,
    };
  }

  /**
   * select update visible range
   */
  select() {
    const nativeRng = this.nativeRange();
    if (env.isW3CRangeSupport) {
      const selection = document.getSelection()!;
      if (selection.rangeCount > 0) {
        selection.removeAllRanges();
      }
      selection.addRange(nativeRng);
    } else {
      (nativeRng as unknown as TextRange).select();
    }

    return this;
  }

  /**
   * Scrolls the container down if the start of the range is below its visible part
   *
   * @return {WrappedRange}
   */
  scrollIntoView(container: HTMLElement) {
    container = $(container)[0]; // may be a jQuery object
    // rectangles are scaled by the transforms around the container, scrollTop is not
    const box = container.getBoundingClientRect();
    const scale = box.height / container.offsetHeight || 1;
    const element = (dom.isElement(this.sc) ? this.sc : this.sc.parentNode) as Element;
    // a caret in an empty paragraph has no rectangle of its own
    const rect = this.collapse(true).getClientRects()[0] || element.getBoundingClientRect();
    const below = (rect.bottom - box.top) / scale - container.clientTop - container.clientHeight;
    if (below > 0) {
      container.scrollTop += Math.ceil(below);
    }

    return this;
  }

  /**
   * @return {WrappedRange}
   */
  normalize(): WrappedRange {
    /**
     * @param {BoundaryPoint} point
     * @param {Boolean} isLeftToRight - true: prefer to choose right node
     *                                - false: prefer to choose left node
     * @return {BoundaryPoint}
     */
    const getVisiblePoint = function(point: BoundaryPoint, isLeftToRight: boolean): BoundaryPoint {
      if (!point) {
        return point;
      }

      // Just use the given point [XXX:Adhoc]
      //  - case 01. if the point is on the middle of the node
      //  - case 02. if the point is on the right edge and prefer to choose left node
      //  - case 03. if the point is on the left edge and prefer to choose right node
      //  - case 04. if the point is on the right edge and prefer to choose right node but the node is void
      //  - case 05. if the point is on the left edge and prefer to choose left node but the node is void
      //  - case 06. if the point is on the block node and there is no children
      if (dom.isVisiblePoint(point)) {
        if (!dom.isEdgePoint(point) ||
            (dom.isRightEdgePoint(point) && !isLeftToRight) ||
            (dom.isLeftEdgePoint(point) && isLeftToRight) ||
            (dom.isRightEdgePoint(point) && isLeftToRight && dom.isVoid(point.node.nextSibling)) ||
            (dom.isLeftEdgePoint(point) && !isLeftToRight && dom.isVoid(point.node.previousSibling)) ||
            (dom.isBlock(point.node) && dom.isEmpty(point.node))) {
          return point;
        }
      }

      // point on block's edge
      const block = dom.ancestor(point.node, dom.isBlock) as Node;
      let hasRightNode: boolean | null | undefined = false;

      if (!hasRightNode) {
        const prevPoint: { node: Node | null } = dom.prevPoint(point) || { node: null };
        hasRightNode = (dom.isLeftEdgePointOf(point, block) || dom.isVoid(prevPoint.node)) && !isLeftToRight;
      }

      let hasLeftNode: boolean | null | undefined = false;
      if (!hasLeftNode) {
        const nextPoint: { node: Node | null } = dom.nextPoint(point) || { node: null };
        hasLeftNode = (dom.isRightEdgePointOf(point, block) || dom.isVoid(nextPoint.node)) && isLeftToRight;
      }

      if (hasRightNode || hasLeftNode) {
        // returns point already on visible point
        if (dom.isVisiblePoint(point)) {
          return point;
        }
        // reverse direction
        isLeftToRight = !isLeftToRight;
      }

      const nextPoint: BoundaryPoint | null = isLeftToRight ? dom.nextPointUntil(dom.nextPoint(point)!, dom.isVisiblePoint)
        : dom.prevPointUntil(dom.prevPoint(point)!, dom.isVisiblePoint);
      return nextPoint || point;
    };

    const endPoint = getVisiblePoint(this.getEndPoint(), false);
    const startPoint = this.isCollapsed() ? endPoint : getVisiblePoint(this.getStartPoint(), true);

    return new WrappedRange(
      startPoint.node,
      startPoint.offset,
      endPoint.node,
      endPoint.offset
    );
  }

  /**
   * returns matched nodes on range
   *
   * @param {Function} [pred] - predicate function
   * @param {Object} [options]
   * @param {Boolean} [options.includeAncestor]
   * @param {Boolean} [options.fullyContains]
   * @return {Node[]}
   */
  nodes(pred?: NodePredicate | null, options?: { includeAncestor?: boolean; fullyContains?: boolean }): Node[] {
    pred = pred || func.ok;

    const includeAncestor = options && options.includeAncestor;
    const fullyContains = options && options.fullyContains;

    // TODO compare points and sort
    const startPoint = this.getStartPoint();
    let endPoint = this.getEndPoint();

    // The walk goes from child to child of the editable, so it would miss an end
    // between two of them and go on to the last one.
    if (dom.isEditable(endPoint.node) && endPoint.offset > 0) {
      const lastChild = endPoint.node.childNodes[endPoint.offset - 1];
      endPoint = { node: lastChild, offset: dom.nodeLength(lastChild) };
    }

    const nodes: Node[] = [];
    const leftEdgeNodes: Node[] = [];

    dom.walkPoint(startPoint, endPoint, function(point: BoundaryPoint) {
      if (dom.isEditable(point.node)) {
        return;
      }

      let node: Node | null | undefined;
      if (fullyContains) {
        if (dom.isLeftEdgePoint(point)) {
          leftEdgeNodes.push(point.node);
        }
        if (dom.isRightEdgePoint(point) && lists.contains(leftEdgeNodes, point.node)) {
          node = point.node;
        }
      } else if (includeAncestor) {
        node = dom.ancestor(point.node, pred);
      } else {
        node = point.node;
      }

      if (node && pred(node)) {
        nodes.push(node);
      }
    }, true);

    return lists.unique(nodes);
  }

  /**
   * returns commonAncestor of range
   * @return {Element} - commonAncestor
   */
  commonAncestor(): Node | null {
    return dom.commonAncestor(this.sc, this.ec);
  }

  /**
   * returns expanded range by pred
   *
   * @param {Function} pred - predicate function
   * @return {WrappedRange}
   */
  expand(pred: NodePredicate): WrappedRange {
    const startAncestor: Node | null = dom.ancestor(this.sc, pred);
    const endAncestor: Node | null = dom.ancestor(this.ec, pred);

    if (!startAncestor && !endAncestor) {
      return new WrappedRange(this.sc, this.so, this.ec, this.eo);
    }

    const boundaryPoints = this.getPoints();

    if (startAncestor) {
      boundaryPoints.sc = startAncestor;
      boundaryPoints.so = 0;
    }

    if (endAncestor) {
      boundaryPoints.ec = endAncestor;
      boundaryPoints.eo = dom.nodeLength(endAncestor);
    }

    return new WrappedRange(
      boundaryPoints.sc,
      boundaryPoints.so,
      boundaryPoints.ec,
      boundaryPoints.eo
    );
  }

  /**
   * @param {Boolean} isCollapseToStart
   * @return {WrappedRange}
   */
  collapse(isCollapseToStart?: boolean): WrappedRange {
    if (isCollapseToStart) {
      return new WrappedRange(this.sc, this.so, this.sc, this.so);
    } else {
      return new WrappedRange(this.ec, this.eo, this.ec, this.eo);
    }
  }

  /**
   * splitText on range
   */
  splitText(): WrappedRange {
    const isSameContainer = this.sc === this.ec;
    const boundaryPoints = this.getPoints();

    if (dom.isText(this.ec) && !dom.isEdgePoint(this.getEndPoint())) {
      (this.ec as Text).splitText(this.eo);
    }

    if (dom.isText(this.sc) && !dom.isEdgePoint(this.getStartPoint())) {
      boundaryPoints.sc = (this.sc as Text).splitText(this.so);
      boundaryPoints.so = 0;

      if (isSameContainer) {
        boundaryPoints.ec = boundaryPoints.sc;
        boundaryPoints.eo = this.eo - this.so;
      }
    }

    return new WrappedRange(
      boundaryPoints.sc,
      boundaryPoints.so,
      boundaryPoints.ec,
      boundaryPoints.eo
    );
  }

  /**
   * delete contents on range
   * @return {WrappedRange}
   */
  deleteContents(): WrappedRange {
    if (this.isCollapsed()) {
      return this;
    }
    // Normalizing a range without contents, such as <i>a|</i>|b, can put its
    // start behind its end. A native range collapses then.
    if (this.nativeRange().collapsed) {
      return this.collapse(true);
    }

    const rng = this.splitText();
    const nodes = rng.nodes(null, {
      fullyContains: true,
    });

    // find new cursor point
    const point: BoundaryPoint = dom.prevPointUntil(rng.getStartPoint(), function(point: BoundaryPoint) {
      return !lists.contains(nodes, point.node);
    })!;

    const emptyParents: Node[] = [];
    $.each(nodes, function(idx, node) {
      // find empty parents
      const parent = node.parentNode!;
      if (point.node !== parent && dom.nodeLength(parent) === 1) {
        emptyParents.push(parent);
      }
      dom.remove(node, false);
    });

    // remove empty parents
    $.each(emptyParents, function(idx, node) {
      dom.remove(node, false);
    });

    return new WrappedRange(
      point.node,
      point.offset,
      point.node,
      point.offset
    ).normalize();
  }

  /**
   * makeIsOn: return isOn(pred) function
   */
  makeIsOn(pred: NodePredicate): () => boolean {
    return function(this: WrappedRange) {
      const ancestor: Node | null = dom.ancestor(this.sc, pred);
      return !!ancestor && (ancestor === dom.ancestor(this.ec, pred));
    };
  }

  /**
   * @param {Function} pred
   * @return {Boolean}
   */
  isLeftEdgeOf(pred: NodePredicate): boolean | null {
    if (!dom.isLeftEdgePoint(this.getStartPoint())) {
      return false;
    }

    const node: Node | null = dom.ancestor(this.sc, pred);
    return node && dom.isLeftEdgeOf(this.sc, node);
  }

  /**
   * returns whether range was collapsed or not
   */
  isCollapsed(): boolean {
    return this.sc === this.ec && this.so === this.eo;
  }

  /**
   * wrap inline nodes which children of body with paragraph
   *
   * @return {WrappedRange}
   */
  wrapBodyInlineWithPara(): WrappedRange {
    if (dom.isBodyContainer(this.sc) && dom.isEmpty(this.sc)) {
      (this.sc as HTMLElement).innerHTML = dom.emptyPara;
      return new WrappedRange(this.sc.firstChild!, 0, this.sc.firstChild!, 0);
    }

    /**
     * [workaround] firefox often create range on not visible point. so normalize here.
     *  - firefox: |<p>text</p>|
     *  - chrome: <p>|text|</p>
     */
    const rng = this.normalize();
    if (dom.isParaInline(this.sc) || dom.isPara(this.sc)) {
      return rng;
    }

    // find inline top ancestor
    let topAncestor: Node | undefined;
    if (dom.isInline(rng.sc)) {
      const ancestors: Node[] = dom.listAncestor(rng.sc, func.not(dom.isInline));
      topAncestor = lists.last(ancestors);
      if (!dom.isInline(topAncestor)) {
        topAncestor = ancestors[ancestors.length - 2] || rng.sc.childNodes[rng.so];
      }
    } else {
      topAncestor = rng.sc.childNodes[rng.so > 0 ? rng.so - 1 : 0];
    }

    if (topAncestor) {
      // siblings not in paragraph
      let inlineSiblings: Node[] = dom.listPrev(topAncestor, dom.isParaInline).reverse();
      inlineSiblings = inlineSiblings.concat(dom.listNext(topAncestor.nextSibling!, dom.isParaInline));

      // wrap with paragraph
      if (inlineSiblings.length) {
        const para = dom.wrap(lists.head(inlineSiblings)!, 'p');
        dom.appendChildNodes(para, lists.tail(inlineSiblings));
      }
    }

    return this.normalize();
  }

  /**
   * insert node at current cursor
   *
   * @param {Node} node
   * @param {Boolean} doNotInsertPara - default is false, removes added <p> that's added if true
   * @return {Node}
   */
  insertNode<T extends Node>(node: T, doNotInsertPara = false): T {
    let rng: WrappedRange = this;

    if (dom.isText(node) || dom.isInline(node)) {
      rng = this.wrapBodyInlineWithPara().deleteContents();
    }

    const info = dom.splitPoint(rng.getStartPoint(), dom.isInline(node));
    if (info.rightNode) {
      info.rightNode.parentNode!.insertBefore(node, info.rightNode);
      // an <hr> or a video has no children either, but is not empty
      const isBlank = dom.isEmpty(info.rightNode) && (!dom.isVoid(info.rightNode) || dom.isBR(info.rightNode));
      if (isBlank && (doNotInsertPara || dom.isPara(node))) {
        info.rightNode.parentNode!.removeChild(info.rightNode);
      }
    } else {
      info.container!.appendChild(node);
    }

    return node;
  }

  /**
   * Replace the contents of this range with the node and keep the caret where
   * it is. Every browser moves a Range along when text nodes are split or
   * merged, but WebKit does not move the selection.
   *
   * @param {Node} node - a text is merged with the ones next to it
   */
  replaceWithNode(node: Node): void {
    const selection = document.getSelection()!;
    const caret = selection.rangeCount && selection.isCollapsed ? selection.getRangeAt(0).cloneRange() : null;

    this.insertNode(node);
    if (dom.isText(node)) {
      node.parentNode!.normalize();
    }

    if (caret && (selection.anchorNode !== caret.startContainer || selection.anchorOffset !== caret.startOffset)) {
      selection.removeAllRanges();
      selection.addRange(caret);
    }
  }

  /**
   * insert html at current cursor
   */
  pasteHTML(markup: string): Node[] {
    markup = ((markup || '') + '').trim();

    return this.insertContents($('<div></div>').html(markup)[0]);
  }

  /**
   * insert the child nodes of the container at current cursor
   *
   * @param {Node} container
   * @return {Node[]}
   */
  insertContents(container: Node): Node[] {
    const childNodes: Node[] = lists.from(container.childNodes);

    // Delete the contents once: the range is stale after that.
    const rng = childNodes.some(dom.isInline) ? this.wrapBodyInlineWithPara().deleteContents() : this;

    // Splitting at the start of a text leaves the text on the right, so move the
    // point out to where it stays on the left of everything that is inserted.
    let point = rng.getStartPoint();
    while (dom.isLeftEdgePoint(point) && dom.isInline(point.node)) {
      point = { node: point.node.parentNode!, offset: dom.position(point.node) };
    }

    // from the last to the first
    let next: Node | undefined;
    childNodes.slice().reverse().forEach((node) => {
      const isInline = dom.isInline(node);
      if (!next) {
        rng.insertNode(node, !isInline);
      } else if (isInline === dom.isInline(next)) {
        next.parentNode!.insertBefore(node, next);
      } else {
        const info = dom.splitPoint(point, isInline);
        info.container.insertBefore(node, info.rightNode || null);
        // the split left a <br> to hold the empty paragraph open
        if (isInline && dom.isBR(node.nextSibling) && !node.previousSibling && !node.nextSibling.nextSibling) {
          dom.remove(node.nextSibling);
        }
      }
      next = node;
    });

    return childNodes;
  }

  /**
   * returns text in range
   *
   * @return {String}
   */
  toString(): string {
    const nativeRng = this.nativeRange();
    return env.isW3CRangeSupport ? nativeRng.toString() : (nativeRng as unknown as TextRange).text;
  }

  /**
   * returns range for word before cursor
   *
   * @param {Boolean} [findAfter] - find after cursor, default: false
   * @return {WrappedRange}
   */
  getWordRange(findAfter?: boolean): WrappedRange {
    let endPoint = this.getEndPoint();

    if (!dom.isCharPoint(endPoint)) {
      return this;
    }

    const startPoint: BoundaryPoint = dom.prevPointUntil(endPoint, function(point: BoundaryPoint) {
      return !dom.isCharPoint(point);
    })!;

    if (findAfter) {
      endPoint = dom.nextPointUntil(endPoint, function(point: BoundaryPoint) {
        return !dom.isCharPoint(point);
      })!;
    }

    return new WrappedRange(
      startPoint.node,
      startPoint.offset,
      endPoint.node,
      endPoint.offset
    );
  }

  /**
   * returns range for words before cursor
   *
   * @param {Boolean} [findAfter] - find after cursor, default: false
   * @return {WrappedRange}
   */
  getWordsRange(findAfter?: boolean): WrappedRange {
    var endPoint = this.getEndPoint();

    var isNotTextPoint = function(point: BoundaryPoint) {
      return !dom.isCharPoint(point) && !dom.isSpacePoint(point);
    };

    if (isNotTextPoint(endPoint)) {
      return this;
    }

    var startPoint: BoundaryPoint = dom.prevPointUntil(endPoint, isNotTextPoint)!;

    if (findAfter) {
      endPoint = dom.nextPointUntil(endPoint, isNotTextPoint)!;
    }

    return new WrappedRange(
      startPoint.node,
      startPoint.offset,
      endPoint.node,
      endPoint.offset
    );
  }

  /**
   * returns range for words before cursor that match with a Regex
   *
   * example:
   *  range: 'hi @Peter Pan'
   *  regex: '/@[a-z ]+/i'
   *  return range: '@Peter Pan'
   *
   * @param {RegExp} [regex]
   * @return {WrappedRange|null}
   */
  getWordsMatchRange(regex: RegExp): WrappedRange | null {
    var endPoint = this.getEndPoint();

    var startPoint: BoundaryPoint = dom.prevPointUntil(endPoint, function(point: BoundaryPoint) {
      if (!dom.isCharPoint(point) && !dom.isSpacePoint(point)) {
        return true;
      }
      var rng = new WrappedRange(
        point.node,
        point.offset,
        endPoint.node,
        endPoint.offset
      );
      var result = regex.exec(rng.toString());
      return (result && result.index === 0) as boolean;
    })!;

    var rng = new WrappedRange(
      startPoint.node,
      startPoint.offset,
      endPoint.node,
      endPoint.offset
    );

    var text = rng.toString();
    var result = regex.exec(text);

    if (result && result[0].length === text.length) {
      return rng;
    } else {
      return null;
    }
  }

  /**
   * create offsetPath bookmark
   *
   * @param {Node} editable
   */
  bookmark(editable: Node): Bookmark {
    return {
      s: {
        path: dom.makeOffsetPath(editable, this.sc),
        offset: this.so,
      },
      e: {
        path: dom.makeOffsetPath(editable, this.ec),
        offset: this.eo,
      },
    };
  }

  /**
   * create offsetPath bookmark base on paragraph
   *
   * @param {Node[]} paras
   */
  paraBookmark(paras: Node[]): Bookmark {
    return {
      s: {
        path: lists.tail(dom.makeOffsetPath(lists.head(paras)!, this.sc)),
        offset: this.so,
      },
      e: {
        path: lists.tail(dom.makeOffsetPath(lists.last(paras)!, this.ec)),
        offset: this.eo,
      },
    };
  }

  /**
   * getClientRects
   * @return {Rect[]}
   */
  getClientRects(): DOMRectList {
    const nativeRng = this.nativeRange();
    return nativeRng.getClientRects();
  }
}

export type { WrappedRange };

interface CreateRange {
  (sc: Node, so: number, ec: Node, eo: number): WrappedRange;
  /** Collapsed at the point. */
  (sc: Node, so: number): WrappedRange;
  /** The selection, or a point in the element if there is none. */
  (bodyElement: Element): WrappedRange;
  /** The selection, if there is one. */
  (): WrappedRange | null;
}

/** What `create` calls on the object that it belongs to. */
interface SelectionRanges {
  createFromBodyElement(bodyElement: Node, isCollapseToStart?: boolean): WrappedRange;
  createFromSelection(): WrappedRange | null;
}

/**
 * Data structure
 *  * BoundaryPoint: a point of dom tree
 *  * BoundaryPoints: two boundaryPoints corresponding to the start and the end of the Range
 *
 * See to http://www.w3.org/TR/DOM-Level-2-Traversal-Range/ranges.html#Level-2-Range-Position
 */
export default {
  /**
   * create Range Object From arguments or Browser Selection
   *
   * @param {Node} sc - start container
   * @param {Number} so - start offset
   * @param {Node} ec - end container
   * @param {Number} eo - end offset
   * @return {WrappedRange}
   */
  create: function(this: SelectionRanges, sc?: Node, so?: number, ec?: Node, eo?: number): WrappedRange | null {
    if (arguments.length === 4) {
      return new WrappedRange(sc!, so!, ec!, eo!);
    } else if (arguments.length === 2) { // collapsed
      ec = sc;
      eo = so;
      return new WrappedRange(sc!, so!, ec!, eo!);
    } else {
      let wrappedRange = this.createFromSelection();

      if (!wrappedRange && arguments.length === 1) {
        let bodyElement: Node = arguments[0];
        if (dom.isEditable(bodyElement)) {
          bodyElement = bodyElement.lastChild || bodyElement;
        }
        return this.createFromBodyElement(bodyElement, dom.emptyPara === arguments[0].innerHTML);
      }
      return wrappedRange;
    }
  } as CreateRange,

  createFromBodyElement: function(bodyElement: Node, isCollapseToStart = false): WrappedRange {
    var wrappedRange = this.createFromNode(bodyElement);
    return wrappedRange.collapse(isCollapseToStart);
  },

  createFromSelection: function(): WrappedRange | null {
    let sc: Node, so: number, ec: Node, eo: number;
    if (env.isW3CRangeSupport) {
      const selection = document.getSelection();
      if (!selection || selection.rangeCount === 0) {
        return null;
      } else if (dom.isBody(selection.anchorNode)) {
        // Firefox: returns entire body as range on initialization.
        // We won't never need it.
        return null;
      }

      const nativeRng = selection.getRangeAt(0);
      sc = nativeRng.startContainer;
      so = nativeRng.startOffset;
      ec = nativeRng.endContainer;
      eo = nativeRng.endOffset;
    } else { // IE8: TextRange
      const textRange = (document as TextRangeDocument).selection.createRange();
      const textRangeEnd = textRange.duplicate();
      textRangeEnd.collapse(false);
      const textRangeStart = textRange;
      textRangeStart.collapse(true);

      let startPoint = textRangeToPoint(textRangeStart, true);
      let endPoint = textRangeToPoint(textRangeEnd, false);

      // same visible point case: range was collapsed.
      if (dom.isText(startPoint.node) && dom.isLeftEdgePoint(startPoint as BoundaryPoint) &&
        (dom as unknown as { isTextNode: NodePredicate }).isTextNode(endPoint.node!) && dom.isRightEdgePoint(endPoint as BoundaryPoint) &&
        endPoint.node!.nextSibling === startPoint.node) {
        startPoint = endPoint;
      }

      sc = startPoint.cont;
      so = startPoint.offset;
      ec = endPoint.cont;
      eo = endPoint.offset;
    }

    return new WrappedRange(sc, so, ec, eo);
  },

  /**
   * @method
   *
   * create WrappedRange from node
   *
   * @param {Node} node
   * @return {WrappedRange}
   */
  createFromNode: function(node: Node): WrappedRange {
    let sc = node;
    let so = 0;
    let ec = node;
    let eo: number = dom.nodeLength(ec);

    // browsers can't target a picture or void node
    if (dom.isVoid(sc)) {
      so = dom.listPrev(sc).length - 1;
      sc = sc.parentNode!;
    }
    if (dom.isBR(ec)) {
      eo = dom.listPrev(ec).length - 1;
      ec = ec.parentNode!;
    } else if (dom.isVoid(ec)) {
      eo = dom.listPrev(ec).length;
      ec = ec.parentNode!;
    }

    return this.create(sc, so, ec, eo);
  },

  /**
   * create WrappedRange from node after position
   *
   * @param {Node} node
   * @return {WrappedRange}
   */
  createFromNodeBefore: function(node: Node): WrappedRange {
    return this.createFromNode(node).collapse(true);
  },

  /**
   * create WrappedRange from node after position
   *
   * @param {Node} node
   * @return {WrappedRange}
   */
  createFromNodeAfter: function(node: Node): WrappedRange {
    return this.createFromNode(node).collapse();
  },

  /**
   * @method
   *
   * create WrappedRange from bookmark
   *
   * @param {Node} editable
   * @param {Object} bookmark
   * @return {WrappedRange}
   */
  createFromBookmark: function(editable: Node, bookmark: Bookmark): WrappedRange {
    const sc = dom.fromOffsetPath(editable, bookmark.s.path);
    const so = bookmark.s.offset;
    const ec = dom.fromOffsetPath(editable, bookmark.e.path);
    const eo = bookmark.e.offset;
    return new WrappedRange(sc, so, ec, eo);
  },

  /**
   * @method
   *
   * create WrappedRange from paraBookmark
   *
   * @param {Object} bookmark
   * @param {Node[]} paras
   * @return {WrappedRange}
   */
  createFromParaBookmark: function(bookmark: Bookmark, paras: Node[]): WrappedRange {
    const so = bookmark.s.offset;
    const eo = bookmark.e.offset;
    const sc = dom.fromOffsetPath(lists.head(paras)!, bookmark.s.path);
    const ec = dom.fromOffsetPath(lists.last(paras)!, bookmark.e.path);

    return new WrappedRange(sc, so, ec, eo);
  },
};
