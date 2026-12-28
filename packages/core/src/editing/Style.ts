import func from '../core/func';
import lists from '../core/lists';
import dom from '../core/dom';
import { getStyle, setStyle } from '../core/css';
import { isOn as isFormatOn } from './Format';
import type { NonEmptyArray } from '../core/lists';
import type { WrappedRange } from '../core/range';
import type { ToggleName } from './Format';

/**
 * The style of a node, and with `Style.current()` also that of the selection:
 * the optional properties come only from there.
 */
export interface StyleInfo {
  'font-family': string;
  /** With up to three decimals. `NaN` if the font size does not start with a number. */
  'font-size': number;
  /** The match of the unit in the font size, such as `['px']`. */
  'font-size-unit': RegExpMatchArray | null;
  'text-align': string;
  'list-style-type': string;
  'line-height': string;

  // missing too if the browser cannot tell the state of its commands
  'font-bold'?: 'bold' | 'normal';
  'font-italic'?: 'italic' | 'normal';
  'font-underline'?: 'underline' | 'normal';
  'font-subscript'?: 'subscript' | 'normal';
  'font-superscript'?: 'superscript' | 'normal';
  'font-strikethrough'?: 'strikethrough' | 'normal';

  'list-style'?: 'none' | 'ordered' | 'unordered';
  /** The link around the start of the selection, `false` or `null` if there is none. */
  anchor?: HTMLAnchorElement | false | null;
  /** From the start of the selection up to the editable, which is left out. */
  ancestors?: Node[];
  range?: WrappedRange;
}

export interface StyleNodesOptions {
  nodeName?: string;
  expandClosestSibling?: boolean;
  onlyPartialContains?: boolean;
}

export default class Style {
  /**
   * returns style object from node
   *
   * @param {HTMLElement} node
   * @return {Object}
   */
  fromNode(node: HTMLElement): StyleInfo {
    const properties = ['font-family', 'font-size', 'text-align', 'list-style-type', 'line-height'];
    const styleInfo = {} as StyleInfo & Record<string, unknown>;
    properties.forEach((name) => { styleInfo[name] = getStyle(node, name); });

    // a keyword such as `large` or a calc() has no size and unit to read
    const inlineSize = node.style.fontSize;
    const fontSize = /^[\d.]+[a-z%]+$/.test(inlineSize) ? inlineSize : (styleInfo['font-size'] as unknown as string);

    // Three decimals keep a size such as 0.875rem, and hide that browsers give
    // a computed 13.3333px with a different number of digits.
    styleInfo['font-size'] = Math.round(parseFloat(fontSize) * 1000) / 1000;
    styleInfo['font-size-unit'] = fontSize.match(/[a-z%]+$/);

    return styleInfo;
  }

  /**
   * paragraph level style
   *
   * @param {WrappedRange} rng
   * @param {Object} styleInfo
   */
  stylePara(rng: WrappedRange, styleInfo: Record<string, string | number>) {
    rng.nodes(dom.isPara, {
      includeAncestor: true,
    }).forEach((para) => {
      Object.keys(styleInfo).forEach((name) => setStyle(para as HTMLElement, name, styleInfo[name]));
    });
  }

  /**
   * insert and returns styleNodes on range.
   *
   * @param {WrappedRange} rng
   * @param {Object} [options] - options for styleNodes
   * @param {String} [options.nodeName] - default: `SPAN`
   * @param {Boolean} [options.expandClosestSibling] - default: `false`
   * @param {Boolean} [options.onlyPartialContains] - default: `false`
   * @return {Node[]}
   */
  styleNodes(rng: WrappedRange, options?: StyleNodesOptions): HTMLElement[] {
    rng = rng.splitText();

    const nodeName = (options && options.nodeName) || 'SPAN';
    const expandClosestSibling = !!(options && options.expandClosestSibling);
    const onlyPartialContains = !!(options && options.onlyPartialContains);

    if (rng.isCollapsed()) {
      return [rng.insertNode(dom.create(nodeName))];
    }

    let pred = dom.makePredByNodeName(nodeName);
    const nodes = rng.nodes(dom.isText, {
      fullyContains: true,
    }).map((text) => {
      return dom.singleChildAncestor(text, pred) || dom.wrap(text, nodeName);
    });

    if (expandClosestSibling) {
      if (onlyPartialContains) {
        const nodesInRange = rng.nodes();
        // compose with partial contains predication
        pred = func.and(pred, (node) => {
          return lists.contains(nodesInRange, node);
        }) as typeof pred;
      }

      return nodes.map((node) => {
        const siblings = dom.withClosestSiblings(node, pred) as NonEmptyArray<HTMLElement>;
        const head = lists.head(siblings);
        const tails = lists.tail(siblings);
        tails.forEach((elem) => {
          dom.appendChildNodes(head, lists.from(elem.childNodes));
          dom.remove(elem);
        });
        return lists.head(siblings);
      });
    } else {
      return nodes;
    }
  }

  /**
   * get current style on cursor
   *
   * @param {WrappedRange} rng
   * @return {Object} - object contains style properties.
   */
  current(rng: WrappedRange): StyleInfo {
    const container = (!dom.isElement(rng.sc) ? rng.sc.parentNode : rng.sc) as HTMLElement;
    const styleInfo = this.fromNode(container);

    // At a caret, only the browser knows what the text typed next will be.
    const isOn = (name: ToggleName) => rng.isCollapsed() ? document.queryCommandState(name) : isFormatOn(rng, name);
    // [workaround] prevent Firefox nsresult: "0x80004005 (NS_ERROR_FAILURE)"
    try {
      Object.assign(styleInfo, {
        'font-bold': isOn('bold') ? 'bold' : 'normal',
        'font-italic': isOn('italic') ? 'italic' : 'normal',
        'font-underline': isOn('underline') ? 'underline' : 'normal',
        'font-subscript': isOn('subscript') ? 'subscript' : 'normal',
        'font-superscript': isOn('superscript') ? 'superscript' : 'normal',
        'font-strikethrough': isOn('strikethrough') ? 'strikethrough' : 'normal',
      });
    } catch (e) {
      // eslint-disable-next-line
    }

    // list-style-type to list-style(unordered, ordered)
    if (!rng.isOnList()) {
      styleInfo['list-style'] = 'none';
    } else {
      const orderedTypes = ['circle', 'disc', 'disc-leading-zero', 'square'];
      const isUnordered = orderedTypes.indexOf(styleInfo['list-style-type']) > -1;
      styleInfo['list-style'] = isUnordered ? 'unordered' : 'ordered';
    }

    const para = dom.ancestor(rng.sc, dom.isPara);
    if (para && (para.style as unknown as Record<string, string>)['line-height']) {
      styleInfo['line-height'] = para.style.lineHeight;
    } else {
      // both computed, so in px: the font size in styleInfo may have another unit
      const lineHeight = parseFloat(styleInfo['line-height']) / parseFloat(getStyle(container, 'font-size'));
      styleInfo['line-height'] = lineHeight.toFixed(1);
    }

    styleInfo.anchor = rng.isOnAnchor() && dom.ancestor(rng.sc, dom.isAnchor);
    styleInfo.ancestors = dom.listAncestor(rng.sc, dom.isEditable);
    styleInfo.range = rng;

    return styleInfo;
  }
}
