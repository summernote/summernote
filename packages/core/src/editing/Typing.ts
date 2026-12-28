import dom from '../core/dom';
import lists from '../core/lists';
import range from '../core/range';
import { isSection } from '../core/blocks';
import { createElementFrom } from '../core/markup';
import Bullet from '../editing/Bullet';
import type { EditingContext } from '../core/types';
import type { WrappedRange } from '../core/range';
import type { EditingOptions } from '../core/types';

function isBehind(node: Node, rng: WrappedRange): boolean {
  return dom.position(node) >= rng.so && node.parentNode === rng.sc ||
    !!(rng.sc.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING && !rng.sc.contains(node));
}

/**
 * @class editing.Typing
 *
 * Typing
 *
 */
export default class Typing {
  bullet: Bullet;
  options: EditingOptions;

  constructor(context: EditingContext) {
    // a Bullet instance to toggle lists off
    this.bullet = new Bullet();
    this.options = context.options;
  }

  /**
   * insert tab
   *
   * @param {WrappedRange} rng
   * @param {Number} tabsize
   */
  insertTab(rng: WrappedRange, tabsize: number) {
    const tab = dom.createText(new Array(tabsize + 1).join(dom.NBSP_CHAR));
    rng = rng.deleteContents();
    rng.insertNode(tab, true);

    rng = range.create(tab, tabsize);
    rng.select();
  }

  /**
   * insert paragraph
   *
   * @param {HTMLElement} editable
   * @param {WrappedRange} rng Can be used in unit tests to "mock" the range
   *
   * blockquoteBreakingLevel
   *   0 - No break, the new paragraph remains inside the quote
   *   1 - Break the first blockquote in the ancestors list
   *   2 - Break all blockquotes, so that the new paragraph is not quoted (this is the default)
   */
  insertParagraph(editable: HTMLElement, rng?: WrappedRange | null) {
    rng = rng || range.create(editable);

    // deleteContents on range.
    rng = rng.deleteContents();

    // Wrap range if it needs to be wrapped by paragraph
    rng = rng.wrapBodyInlineWithPara();

    // finding paragraph
    const paraOrParentOf = (node: Node) => dom.ancestor(node, (node) => dom.isPara(node) || dom.isCell(node) || isSection(node));
    let paraOrParent = paraOrParentOf(rng.sc);
    if (!dom.isPara(paraOrParent) && dom.isText(rng.sc)) {
      // The caret was in a <div> or an item, next to a section or a table with this text.
      rng = rng.wrapBodyInlineWithPara();
      paraOrParent = paraOrParentOf(rng.sc);
    }
    const splitRoot = dom.isPara(paraOrParent) ? paraOrParent : null;

    let nextPara: Node;
    // on paragraph: split paragraph
    if (splitRoot) {
      // on an empty line of a list: leave the item
      const left = this.bullet.leaveItem(splitRoot);
      if (left) {
        nextPara = left;
      } else {
        // Browsers keep a <br> after inline elements to hold an empty line open. It
        // shows nothing once there is text, but would become a line of its own.
        const last = splitRoot.lastChild;
        if (dom.isBR(last) && last.previousSibling && last.previousSibling.contains(rng.sc) &&
          !dom.isEmpty(splitRoot) && dom.isRightEdgePointOf(rng.getStartPoint(), last.previousSibling)) {
          dom.remove(last);
        }

        let blockquote = null;
        if (this.options.blockquoteBreakingLevel === 1) {
          blockquote = dom.ancestor(splitRoot, dom.isBlockquote);
        } else if (this.options.blockquoteBreakingLevel === 2) {
          blockquote = dom.lastAncestor(splitRoot, dom.isBlockquote);
        }

        if (blockquote) {
          // We're inside a blockquote and options ask us to break it
          nextPara = createElementFrom(dom.emptyPara);
          // If the split is right before a <br>, remove it so that there's no "empty line"
          // after the split in the new blockquote created
          if (dom.isRightEdgePoint(rng.getStartPoint()) && dom.isBR(rng.sc.nextSibling)) {
            dom.remove(rng.sc.nextSibling);
          }
          // an empty quote is gone after the split
          const { parentNode: parent, nextSibling: next } = blockquote;
          const split = dom.splitTree(blockquote, rng.getStartPoint(), { isDiscardEmptySplits: true });
          if (split) {
            split.parentNode!.insertBefore(nextPara, split);
          } else {
            parent!.insertBefore(nextPara, next); // There's no split if we were at the end of the blockquote
          }
        } else {
          // The sublist of an item goes to the new one as a whole, or the split
          // at the end of the text would be in its first item.
          const sublist = dom.isLi(splitRoot) &&
            lists.from(splitRoot.childNodes).find((node) => dom.isList(node) && isBehind(node, rng!));
          const tail = sublist ? dom.listNext(sublist) : [];
          tail.forEach((node) => splitRoot.removeChild(node));
          nextPara = dom.splitTree(splitRoot, rng.getStartPoint())!;
          dom.appendChildNodes(nextPara, tail);

          // not a blockquote, just insert the paragraph
          let emptyAnchors = dom.listDescendant(splitRoot, dom.isEmptyAnchor);
          emptyAnchors = emptyAnchors.concat(dom.listDescendant(nextPara, dom.isEmptyAnchor));

          emptyAnchors.forEach((anchor) => {
            dom.remove(anchor);
          });

          // replace empty heading, pre or custom-made styleTag with P tag
          if ((dom.isHeading(nextPara) || dom.isPre(nextPara) || dom.isCustomStyleTag(nextPara)) && dom.isEmpty(nextPara)) {
            nextPara = dom.replace(nextPara as HTMLElement, 'p');
          }
        }
      }
    // no paragraph: insert empty paragraph
    } else {
      const next = rng.sc.childNodes[rng.so];
      nextPara = createElementFrom(dom.emptyPara);
      if (next) {
        rng.sc.insertBefore(nextPara, next);
      } else {
        rng.sc.appendChild(nextPara);
      }
    }

    range.create(nextPara, 0).normalize().select().scrollIntoView(editable);
  }
}
