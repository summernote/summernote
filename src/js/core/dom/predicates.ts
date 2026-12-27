import lists from '../lists';
import env from '../env';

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
export type Cell = NamedElement<'TD' | 'TH', HTMLTableCellElement>;

export type MaybeNode = Node | null | undefined;

/** Whether the node has the class, or one of the nodes of a jQuery object, which plugins pass as well. */
function hasClass(node: Node, name: string): boolean {
  const nodes = node.nodeType ? [node] : lists.from(node as unknown as ArrayLike<Node>);
  return nodes.some((item) => isElement(item) && item.classList.contains(name));
}

/**
 * @method isEditable
 *
 * returns whether node is `note-editable` or not.
 */
export function isEditable(node: MaybeNode) {
  return node && hasClass(node, 'note-editable');
}

/**
 * @method isControlSizing
 *
 * returns whether node is `note-control-sizing` or not.
 */
export function isControlSizing(node: MaybeNode) {
  return node && hasClass(node, 'note-control-sizing');
}

/**
 * @method makePredByNodeName
 *
 * returns predicate which judge whether nodeName is same
 */
export function makePredByNodeName<Name extends string>(nodeName: Name) {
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
export function isText(node: MaybeNode): node is Text {
  return (node && node.nodeType === 3) as boolean;
}

/**
 * @method isElement
 *
 *
 *
 * @return true if node's type is element(1)
 */
export function isElement(node: MaybeNode): node is Element {
  return (node && node.nodeType === 1) as boolean;
}

/**
 * ex) br, col, embed, hr, img, input, ...
 * @see http://www.w3.org/html/wg/drafts/html/master/syntax.html#void-elements
 */
export function isVoid(node: MaybeNode) {
  return node && /^BR|^IMG|^HR|^IFRAME|^BUTTON|^INPUT|^AUDIO|^VIDEO|^EMBED/.test(node.nodeName.toUpperCase());
}

export function isPara(node: MaybeNode): node is Para {
  if (isEditable(node)) {
    return false;
  }

  // Chrome(v31.0), FF(v25.0.1) use DIV for paragraph
  return (node && /^DIV|^P|^LI|^H[1-7]/.test(node.nodeName.toUpperCase())) as boolean;
}

export function isHeading(node: MaybeNode): node is HeadingElement {
  return (node && /^H[1-7]/.test(node.nodeName.toUpperCase())) as boolean;
}

export const isPre = makePredByNodeName('PRE');

export const isLi = makePredByNodeName('LI');

export function isPurePara(node: MaybeNode): node is PurePara {
  return isPara(node) && !isLi(node);
}

export const isTable = makePredByNodeName('TABLE');

export const isData = makePredByNodeName('DATA');

export function isInline(node: MaybeNode): boolean {
  return !isBodyContainer(node) &&
         !isList(node) &&
         !isHr(node) &&
         !isPara(node) &&
         !isTable(node) &&
         !isBlockquote(node) &&
         !isData(node);
}

export function isList(node: MaybeNode): node is List {
  return (node && /^UL|^OL/.test(node.nodeName.toUpperCase())) as boolean;
}

const isHr = makePredByNodeName('HR');

export function isCell(node: MaybeNode): node is Cell {
  return (node && /^T[DH]$/.test(node.nodeName.toUpperCase())) as boolean;
}

export const isBlockquote = makePredByNodeName('BLOCKQUOTE');

export function isBodyContainer(node: MaybeNode) {
  return isCell(node) || isBlockquote(node) || isEditable(node);
}

export const isAnchor = makePredByNodeName('A');

export const isBody = makePredByNodeName('BODY');

/**
 * blank HTML for cursor position
 * - [workaround] old IE only works with &nbsp;
 * - [workaround] IE11 and other browser works with bogus br
 */
export const blankHTML = env.isMSIE && env.browserVersion! < 11 ? '&nbsp;' : '<br>';

/**
 * @method nodeLength
 *
 * returns #text's text size or element's childNodes size
 */
export function nodeLength(node: MaybeNode): number {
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
export function deepestChildIsEmpty(node: Element): boolean {
  do {
    if (node.firstElementChild === null || node.firstElementChild.innerHTML === '') break;
  } while ((node = node.firstElementChild!));

  return isEmpty(node);
}

/**
 * returns whether node is empty or not.
 */
export function isEmpty(node: MaybeNode): boolean {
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

export function hasChildren(node: MaybeNode): boolean {
  return !!(node && node.childNodes && node.childNodes.length);
}

export const isTextarea = makePredByNodeName('TEXTAREA');

/**
 * @method isCustomStyleTag
 *
 * assert if a node contains a "note-styletag" class,
 * which implies that's a custom-made style tag node
 *
 */
export function isCustomStyleTag(node: MaybeNode) {
  return node && !isText(node) && lists.contains((node as Element).classList, 'note-styletag');
}
