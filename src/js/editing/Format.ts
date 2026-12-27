import dom from '../core/dom';
import lists from '../core/lists';
import range from '../core/range';
import type { WrappedRange } from '../core/range';

/** The formats that a text has or has not. */
export type ToggleName = 'bold' | 'italic' | 'underline' | 'strikethrough' | 'superscript' | 'subscript';

export type Align = 'left' | 'center' | 'right' | 'justify';

/** What can give a format to a text: a tag, a declaration in a style attribute, an attribute of <font>. */
interface Format {
  tags?: RegExp;
  properties: string[];
  /** Properties that are taken off blocks as well. */
  blockProperties?: string[];
  /** The part of the value that counts, if the property also holds others. */
  value?: RegExp;
  fontAttribute?: string;
  /** Whether the other attributes of a tag go with it. */
  isTagRemoved?: boolean;
}

interface Toggle extends Format {
  tag: string;
  on: string;
  /** What overrides a format that comes from the block or a style sheet. */
  off?: string;
}

interface Wrapper {
  tag: string;
  set?: (el: HTMLElement) => void;
  /** Whether an element around all of the text takes the format, instead of a new one. */
  isReusable?: (el: Element) => boolean;
  /** Whether the wrapper goes into an element, even if all of it is selected. */
  isOuter?: (el: Element) => boolean;
  /** Whether the wrapper goes around an element, even if that is all there is. */
  isInner?: (el: Element) => boolean;
  /** Whether a leaf has the format already. */
  isDone?: (leaf: Node) => boolean;
}

const BLOCK = /^(?:ADDRESS|ARTICLE|ASIDE|BLOCKQUOTE|CAPTION|CENTER|COL|COLGROUP|D[DLT]|DETAILS|DIALOG|DIR|DIV|FIELDSET|FIGCAPTION|FIGURE|FOOTER|FORM|H[1-6R]|HEADER|HGROUP|LEGEND|LI|MAIN|MENU|NAV|[OU]L|P|PRE|SEARCH|SECTION|SUMMARY|TABLE|T[DHR]|TBODY|TFOOT|THEAD)$/;
/** Blocks that another block goes into, instead of replacing them. */
const CONTAINER = /^(?:CAPTION|D[DT]|DETAILS|FIELDSET|FIGCAPTION|FIGURE|FORM|LEGEND|LI|SUMMARY|T[DH])$/;
/** Blocks that hold only text and inline elements. */
const TEXT_BLOCK = /^(?:H[1-6]|P|PRE)$/;
/** What the formatBlock command of the browsers takes. */
const FORMAT_BLOCK = /^(?:ADDRESS|ARTICLE|ASIDE|BLOCKQUOTE|D[DLT]|DIV|FOOTER|H[1-6]|HEADER|HGROUP|MAIN|NAV|P|PRE|SECTION)$/;
const ATOM = /^(?:AUDIO|BUTTON|CANVAS|IFRAME|MATH|METER|OBJECT|PROGRESS|SELECT|SVG|TEXTAREA|VIDEO)$/i;

const DECORATION = ['text-decoration-line'];

const TOGGLES: Record<ToggleName, Toggle> = {
  bold: { tag: 'b', tags: /^(?:B|STRONG)$/, properties: ['font-weight'], blockProperties: ['font-weight'], on: 'bold', off: 'normal' },
  italic: { tag: 'i', tags: /^(?:I|EM)$/, properties: ['font-style'], blockProperties: ['font-style'], on: 'italic', off: 'normal' },
  underline: { tag: 'u', tags: /^U$/, properties: DECORATION, blockProperties: DECORATION, value: /\bunderline\b/, on: 'underline' },
  strikethrough: { tag: 'strike', tags: /^(?:S|STRIKE)$/, properties: DECORATION, blockProperties: DECORATION, value: /\bline-through\b/, on: 'line-through' },
  superscript: { tag: 'sup', tags: /^SU[BP]$/, properties: ['vertical-align'], value: /^(?:super|sub)$/, on: 'super' },
  subscript: { tag: 'sub', tags: /^SU[BP]$/, properties: ['vertical-align'], value: /^(?:super|sub)$/, on: 'sub' },
};

const TEXT_PROPERTIES = ['color', 'font', 'font-family', 'font-size', 'font-style', 'font-variant', 'font-weight',
  'letter-spacing', 'text-align', 'text-decoration-line', 'text-indent', 'text-transform', 'white-space', 'word-spacing'];

const EVERYTHING: Format = {
  tags: /^(?:ACRONYM|B|BDO|BIG|CITE|CODE|DFN|EM|FONT|I|INS|KBD|NOBR|Q|S|SAMP|SMALL|STRIKE|STRONG|SU[BP]|TT|U|VAR)$/,
  properties: [...TEXT_PROPERTIES, 'background-color', 'vertical-align'],
  blockProperties: TEXT_PROPERTIES,
  isTagRemoved: true,
};

const FONT_SIZE: Format = { properties: ['font-size'], fontAttribute: 'size' };

const LINK: Format = { tags: /^A$/, properties: [], isTagRemoved: true };

const FONT_ATTRIBUTES: Record<string, string> = { color: 'color', 'font-family': 'face', 'font-size': 'size' };

function isRoot(node: Node): boolean {
  return dom.isElement(node) && node.classList.contains('note-editable');
}

function isBlock(node: Node): boolean {
  return BLOCK.test(node.nodeName) && !isRoot(node);
}

function isLocked(node: Node): boolean {
  return dom.isElement(node) && node.getAttribute('contenteditable') === 'false';
}

/** Whether there is nothing in the node to format: it has no children, or they are not ours. */
function isLeaf(node: Node): boolean {
  return !node.firstChild || ATOM.test(node.nodeName) || isLocked(node);
}

function childrenOf(node: Node): Node[] {
  return isLeaf(node) ? [] : lists.from(node.childNodes);
}

function firstLeaf(node: Node): Node {
  return isLeaf(node) ? node : firstLeaf(node.firstChild!);
}

function lastLeaf(node: Node): Node {
  return isLeaf(node) ? node : lastLeaf(node.lastChild!);
}

function nextLeaf(node: Node): Node | null {
  while (!node.nextSibling) {
    node = node.parentNode!;
    if (!node || isRoot(node)) {
      return null;
    }
  }
  return firstLeaf(node.nextSibling);
}

function someLeaf(node: Node, pred: (leaf: Node) => boolean): boolean {
  return isLeaf(node) ? pred(node) : lists.from(node.childNodes).some((child) => someLeaf(child, pred));
}

/** Whether a leaf shows something. Whitespace between blocks only formats the markup. */
function isContent(leaf: Node): boolean {
  if (!dom.isText(leaf)) {
    return dom.isElement(leaf) && (!!dom.isVoid(leaf) || leaf.hasChildNodes());
  }
  const { parentNode, previousSibling, nextSibling } = leaf;
  return leaf.data !== '' && (/[^ \t\r\n\f]/.test(leaf.data) || !(isBlock(parentNode!) || isRoot(parentNode!)) ||
    !!(previousSibling && !isBlock(previousSibling)) || !!(nextSibling && !isBlock(nextSibling)));
}

function isPhrasing(node: Node): boolean {
  return !isBlock(node) && childrenOf(node).every(isPhrasing);
}

/** Leaves next to each other in the document. */
class Selected {
  leaves: Node[];
  set: Set<Node>;

  constructor(leaves: Node[]) {
    this.leaves = leaves;
    this.set = new Set(leaves);
  }

  covers(node: Node): boolean {
    return this.set.has(firstLeaf(node)) && this.set.has(lastLeaf(node));
  }

  touches(node: Node): boolean {
    return this.set.has(firstLeaf(node)) || this.set.has(lastLeaf(node)) || node.contains(this.leaves[0]);
  }

  /** The range around them, for after a command: none of them is ever replaced. */
  toRange(): WrappedRange {
    const content = this.leaves.filter((leaf) => isContent(leaf) && leaf.isConnected);
    const first = content[0];
    const last = content[content.length - 1];
    return restoreAnchors([{ leaf: first, offset: 0 }, { leaf: last, offset: dom.isText(last) ? last.length : 1 }], first);
  }
}

/** Return what is in the range, if there is anything to format. A command has to split the texts at its ends first. */
function select(rng: WrappedRange): Selected | null {
  const { sc, so, ec, eo } = rng;
  const locked = dom.ancestor(sc, (node) => dom.isElement(node) && isLeaf(node) && node.hasChildNodes());
  const end = !dom.isText(ec) && eo > 0 ? lastLeaf(ec.childNodes[eo - 1]) : ec;
  let leaf: Node | null;
  if (locked) {
    leaf = locked;
  } else if (dom.isText(sc)) {
    leaf = so < sc.length ? sc : nextLeaf(sc);
  } else {
    leaf = sc.childNodes[so] ? firstLeaf(sc.childNodes[so]) : nextLeaf(lastLeaf(sc));
  }

  const leaves: Node[] = [];
  if (rng.isCollapsed() || (leaf && end.compareDocumentPosition(leaf) === Node.DOCUMENT_POSITION_FOLLOWING)) {
    return null;
  }
  while (leaf) {
    const isLast = leaf.contains(end);
    // an end at the start of a node leaves that out
    if (end.contains(leaf) && !(isLast && eo > 0)) {
      break;
    }
    leaves.push(leaf);
    leaf = isLast ? null : nextLeaf(leaf);
  }
  return leaves.some(isContent) ? new Selected(leaves) : null;
}

/** The declarations of the format in the style attribute of the node. */
function declared(node: Node, format: Format): [name: string, value: string][] {
  const { style } = node as HTMLElement;
  const properties = isBlock(node) ? format.blockProperties : format.properties;
  if (!properties || !style || !style.length) {
    return [];
  }
  return properties
    .map((name): [string, string] => [name, style.getPropertyValue(name)])
    .filter(([, value]) => value && (!format.value || format.value.test(value)));
}

function isTagOf(node: Node, format: Format): boolean {
  return !!format.tags && format.tags.test(node.nodeName);
}

function hasFontAttribute(node: Node, format: Format): boolean {
  return node.nodeName === 'FONT' && !!format.fontAttribute && (node as Element).hasAttribute(format.fontAttribute);
}

function carries(node: Node, format: Format): boolean {
  return isTagOf(node, format) || hasFontAttribute(node, format) || declared(node, format).length > 0;
}

function wrapNodes(nodes: Node[], wrapper: HTMLElement): HTMLElement {
  const parent = nodes[0].parentNode!;
  const next = nodes[nodes.length - 1].nextSibling;
  wrapper.append(...nodes);
  parent.insertBefore(wrapper, next);
  return wrapper;
}

function unwrap(el: Element) {
  el.replaceWith(...lists.from(el.childNodes));
}

/** Take the format off the element, and remove the element if nothing is left of it. */
function strip(el: HTMLElement, format: Format) {
  declared(el, format).forEach(([name, value]) => {
    const rest = format.value ? value.replace(format.value, '').trim() : '';
    if (rest) {
      el.style.setProperty(name, rest);
    } else {
      // its color and thickness mean nothing without a line
      el.style.removeProperty(name === 'text-decoration-line' ? 'text-decoration' : name);
    }
  });
  if (el.hasAttribute('style') && !el.style.length) {
    el.removeAttribute('style');
  }
  if (hasFontAttribute(el, format)) {
    el.removeAttribute(format.fontAttribute!);
  }

  const isTag = isTagOf(el, format);
  if (isTag && el.attributes.length && !format.isTagRemoved) {
    const span = wrapNodes([el], dom.create('span'));
    lists.from(el.attributes).forEach(({ name, value }) => span.setAttribute(name, value));
  }
  if (isTag || (/^(?:SPAN|FONT)$/.test(el.nodeName) && !el.attributes.length)) {
    unwrap(el);
  }
}

/** An element that has the format of the given one, and nothing else of it. */
function copyFormat(el: HTMLElement, format: Format): HTMLElement {
  const copy = document.createElement(isTagOf(el, format) || hasFontAttribute(el, format) ? el.nodeName : 'span');
  if (hasFontAttribute(el, format)) {
    copy.setAttribute(format.fontAttribute!, el.getAttribute(format.fontAttribute!)!);
  }
  declared(el, format).forEach(([name, value]) => {
    copy.style.setProperty(name, format.value ? value.match(format.value)![0] : value);
  });
  return copy;
}

/** Collect the runs of siblings that are whole, also in the nodes that are not. */
function findRuns(nodes: Node[], isWhole: (node: Node) => boolean, runs: Node[][] = []): Node[][] {
  let run: Node[] = [];
  const flush = () => {
    if (run.some((node) => someLeaf(node, isContent))) {
      runs.push(run);
    }
    run = [];
  };
  nodes.forEach((node) => {
    if (isWhole(node)) {
      run.push(node);
    } else {
      flush();
      findRuns(childrenOf(node), isWhole, runs);
    }
  });
  flush();
  return runs;
}

/** Take the format off an element of which only a part is selected, and give it to the rest. */
function pushDown(el: HTMLElement, format: Format, selected: Selected) {
  // A link stays one, and so does a block. Only their contents are wrapped.
  const isSplit = isTagOf(el, format) || (/^(?:SPAN|FONT)$/.test(el.nodeName));

  (function keepRest(parent: Node) {
    const children = childrenOf(parent);
    const touched = children.filter((child) => selected.touches(child));
    const start = children.indexOf(touched[0]);
    [children.slice(0, start), children.slice(start + touched.length)].forEach((rest, idx) => {
      if (parent !== el || !isSplit) {
        findRuns(rest, isPhrasing).forEach((run) => wrapNodes(run, copyFormat(el, format)));
      } else if (rest.some((node) => someLeaf(node, isContent))) {
        const clone = el.cloneNode(false) as HTMLElement;
        clone.append(...rest);
        el.parentNode!.insertBefore(clone, idx ? el.nextSibling : el);
      }
    });
    touched.filter((child) => !selected.covers(child)).forEach(keepRest);
  })(el);

  strip(el, format);
}

/** Take the format off the selected leaves. */
function clear(selected: Selected, format: Format, isCleared: (el: HTMLElement) => boolean = () => true) {
  const visited = new Set<Node>();
  const carriers: HTMLElement[] = [];
  selected.leaves.forEach((leaf) => {
    for (let node = leaf.parentNode!; !isRoot(node) && !visited.has(node); node = node.parentNode!) {
      visited.add(node);
      if (carries(node, format) && isCleared(node as HTMLElement)) {
        carriers.push(node as HTMLElement);
      }
    }
  });

  const partial = carriers.filter((el) => !selected.covers(el));
  carriers.filter((el) => partial.indexOf(el) < 0).forEach((el) => strip(el, format));
  // from the inside, so that the elements keep their order
  partial.filter((el) => format !== EVERYTHING || !isBlock(el))
    .sort((a, b) => dom.listAncestor(b).length - dom.listAncestor(a).length)
    .forEach((el) => pushDown(el, format, selected));
}

function isSameElement(a: Node | null, b: HTMLElement): a is HTMLElement {
  return !!a && a.nodeName === b.nodeName && a.cloneNode(false).isEqualNode(b.cloneNode(false));
}

/** Join the element with those next to it that are the same. */
function merge(el: HTMLElement) {
  const { previousSibling, nextSibling } = el;
  if (isSameElement(previousSibling, el)) {
    el.prepend(...lists.from(previousSibling.childNodes));
    previousSibling.remove();
  }
  if (isSameElement(nextSibling, el)) {
    el.append(...lists.from(nextSibling.childNodes));
    nextSibling.remove();
  }
}

/** Give a format to the selected leaves, with one element for each run of siblings. */
function wrap(selected: Selected, format: Format, wrapper: Wrapper): HTMLElement[] {
  const { isReusable, isOuter, isInner, isDone, set } = wrapper;
  const last = selected.leaves[selected.leaves.length - 1];
  let root = selected.leaves[0].parentNode!;
  while (!root.contains(last) || (!isBlock(root) && !isRoot(root) && selected.covers(root))) {
    root = root.parentNode!;
  }

  const cache = new Map<Node, boolean>();
  const isWhole = (node: Node): boolean => {
    let result = cache.get(node);
    if (result === undefined) {
      if (isLeaf(node)) {
        result = selected.set.has(node) && !isBlock(node) && !isLocked(node);
      } else {
        result = !isBlock(node) && !(isOuter && isOuter(node as Element)) && childrenOf(node).every(isWhole);
      }
      cache.set(node, result);
    }
    return result;
  };
  const isMissing = (leaf: Node) => isContent(leaf) && !(isDone && isDone(leaf));

  const wrappers = findRuns(childrenOf(root), isWhole)
    .filter((run) => run.some((node) => someLeaf(node, isMissing)))
    .map((run) => {
      const around: HTMLElement[] = [];
      while (run.length === 1 && !isLeaf(run[0]) && !(isInner && isInner(run[0] as Element))) {
        around.unshift(run[0] as HTMLElement);
        run = childrenOf(run[0]);
      }
      const reusable = isReusable ? around.filter(isReusable) : [];
      const reused = reusable.filter(dom.isSpan).pop() || reusable[0];
      const el = reused || document.createElement(wrapper.tag);
      const parent = run[0].parentNode!;
      const next = run[run.length - 1].nextSibling;
      if (!reused) {
        el.append(...run);
      }
      if (set) {
        set(el);
      }
      lists.from(el.querySelectorAll<HTMLElement>('*'))
        .filter((node) => carries(node, format) && (format.isTagRemoved || !isTagOf(node, format) || !node.attributes.length))
        .forEach((node) => strip(node, format));
      // last, as Firefox is slow with every change in the editable
      if (!reused) {
        parent.insertBefore(el, next);
      }
      return el;
    });
  if (format !== LINK) {
    wrappers.forEach(merge);
  }
  return wrappers;
}

/** Whether the element, by itself, turns the format on or off. */
function turnsOn(el: Node, name: ToggleName): boolean {
  const [declaration] = declared(el, TOGGLES[name]);
  const value = declaration && declaration[1];
  switch (name) {
    case 'bold':
      return !value || /^bold/.test(value) || parseInt(value, 10) >= 600;
    case 'italic':
      return !value || value !== 'normal';
    case 'superscript':
    case 'subscript':
      return value ? value === TOGGLES[name].on : el.nodeName === TOGGLES[name].tag.toUpperCase();
    default:
      return true;
  }
}

/** Make a function that tells whether a text has the format, by its tags or else by the style sheets. */
function makeIsOn(name: ToggleName): (leaf: Node) => boolean {
  const format = TOGGLES[name];
  const cache = new Map<Node, boolean>();

  const isElementOn = (el: Element): boolean => {
    let result = cache.get(el);
    if (result === undefined) {
      if (format.properties === DECORATION) {
        // not inherited, but drawn through the contents
        result = carries(el, format) || format.value!.test(getComputedStyle(el).textDecorationLine) ||
          (!isRoot(el) && !!el.parentElement && isElementOn(el.parentElement));
      } else {
        const carrier = dom.ancestor(el, (node) => carries(node, format) || isBlock(node) || isRoot(node));
        if (carrier && carries(carrier, format)) {
          result = turnsOn(carrier, name);
        } else {
          const { fontWeight, fontStyle } = getComputedStyle(el);
          result = name === 'bold' ? parseInt(fontWeight, 10) >= 600 : name === 'italic' && fontStyle !== 'normal';
        }
      }
      cache.set(el, result);
    }
    return result;
  };
  return (leaf) => isElementOn(leaf.parentElement!);
}

function isAllOn(selected: Selected, name: ToggleName): boolean {
  const content = selected.leaves.filter(isContent);
  const texts = content.filter(dom.isText);
  return (texts.length ? texts : content).every(makeIsOn(name));
}

/** Whether all of the text in the range has the format. */
export function isOn(rng: WrappedRange, name: ToggleName): boolean {
  if (rng.isCollapsed()) {
    return makeIsOn(name)(dom.isText(rng.sc) ? rng.sc : rng.sc.firstChild || rng.sc);
  }
  const selected = select(rng);
  return !!selected && isAllOn(selected, name);
}

/**
 * Turn the format on, or off if all of the text has it.
 *
 * @return the range to select, or `null` if there is nothing to format in it
 */
export function toggle(rng: WrappedRange, name: ToggleName, isWithCSS: boolean): WrappedRange | null {
  const selected = select(rng.splitText());
  if (!selected) {
    return null;
  }

  const format = TOGGLES[name];
  const withStyle = (value: string): Wrapper => ({
    tag: 'span',
    set: ({ style }) => {
      const [property] = format.properties;
      const others = format.properties === DECORATION ? style.getPropertyValue(property).replace('none', '') : '';
      style.setProperty(property, `${value} ${others}`.trim());
    },
    isReusable: () => isWithCSS,
  });

  const wasOn = isAllOn(selected, name);
  clear(selected, format, (el) => turnsOn(el, name) === wasOn);
  if (wasOn && format.off && isAllOn(selected, name)) {
    // a heading, for example
    wrap(selected, format, withStyle(format.off));
  } else if (!wasOn && !isAllOn(selected, name)) {
    wrap(selected, format, {
      ...(isWithCSS ? withStyle(format.on) : { tag: format.tag }),
      isDone: (leaf) => {
        const isEdge = (node: Node) => carries(node, format) || isBlock(node) || isRoot(node);
        const el = dom.ancestor(leaf.parentNode, isEdge)!;
        return !isBlock(el) && carries(el, format);
      },
      // a line takes its position and thickness from the font size of its element
      isOuter: format.properties === DECORATION ? (el) => carries(el, FONT_SIZE) : undefined,
    });
  }
  return selected.toRange();
}

/** Return the color as #rrggbb, `null` if it cannot be written so, or '' if it is no color. */
function toHex(color: string): string | null {
  const el = document.createElement('span');
  el.style.color = color;
  if (!el.style.color) {
    return '';
  }
  document.body.appendChild(el);
  const parts = /^rgb\((\d+), (\d+), (\d+)\)$/.exec(getComputedStyle(el).color);
  el.remove();
  return parts && '#' + parts.slice(1).map((part) => ('0' + Number(part).toString(16)).slice(-2)).join('');
}

/**
 * Set a style of the text, or remove it if the value is empty.
 *
 * @param isReusable - whether an element around all of the text takes the style
 * @return the range to select, or `null` if there is nothing to format in it
 */
export function setStyle(
  rng: WrappedRange, property: string, value: string, isReusable: (el: Element) => boolean = dom.isSpan
): WrappedRange | null {
  const selected = select(rng.splitText());
  if (!selected) {
    return null;
  }

  const format = { properties: [property], fontAttribute: FONT_ATTRIBUTES[property] };
  clear(selected, format);
  if (value) {
    wrap(selected, format, {
      tag: 'span',
      set: (el) => el.style.setProperty(property, value),
      isReusable,
      // see toggle()
      isInner: property === 'font-size' ? (el) => /^(?:U|S|STRIKE)$/.test(el.nodeName) : undefined,
    });
  }
  return selected.toRange();
}

export function setColor(rng: WrappedRange, name: 'foreColor' | 'backColor', color: string, isWithCSS: boolean): WrappedRange | null {
  const property = name === 'foreColor' ? 'color' : 'background-color';
  const isReset = /^(?:inherit|initial|unset)$/.test(color) || (name === 'backColor' && color === 'transparent');
  const hex = isReset ? null : toHex(color);
  if (hex === '') {
    return null;
  }
  if (isReset || isWithCSS || name === 'backColor' || !hex) {
    return setStyle(rng, property, isReset ? '' : color, () => true);
  }

  const selected = select(rng.splitText());
  if (!selected) {
    return null;
  }
  const format = { properties: [property], fontAttribute: 'color' };
  clear(selected, format);
  wrap(selected, format, {
    tag: 'font',
    set: (el) => el.setAttribute('color', hex),
    isReusable: (el) => el.nodeName === 'FONT',
  });
  return selected.toRange();
}

/**
 * What the browser holds for the text typed next at the caret, for example
 * after ctrl+B, as commands with their values.
 */
export function getPending(rng: WrappedRange): [command: ToggleName | 'foreColor' | 'backColor', value?: string][] {
  const parent = (dom.isElement(rng.sc) ? rng.sc : rng.sc.parentNode) as Element;
  const isElementColor = (name: 'color' | 'backgroundColor', value: string) => {
    const el = name === 'color' ? parent : dom.ancestor(parent, (node) => (
      dom.isElement(node) && !isTransparent(getComputedStyle(node).backgroundColor)
    ));
    return isTransparent(value) || (!!el && getComputedStyle(el as Element)[name] === value);
  };
  const foreColor = document.queryCommandValue('foreColor');
  const backColor = document.queryCommandValue('backColor');

  return [
    ...(Object.keys(TOGGLES) as ToggleName[])
      .filter((name) => document.queryCommandState(name) !== isOn(rng, name))
      .map((name): [ToggleName] => [name]),
    ...(isElementColor('color', foreColor) ? [] : [['foreColor', foreColor] as ['foreColor', string]]),
    ...(isElementColor('backgroundColor', backColor) ? [] : [['backColor', backColor] as ['backColor', string]]),
  ];
}

function isTransparent(color: string): boolean {
  return !color || color === 'transparent' || /^rgba.*, 0\)$/.test(color);
}

/** Remove the formatting tags and the styles of the text, also of the blocks that are in the range as a whole. */
export function removeFormat(rng: WrappedRange): WrappedRange | null {
  const selected = select(rng.splitText());
  if (selected) {
    clear(selected, EVERYTHING);
  }
  return selected && selected.toRange();
}

/**
 * Put the text in links: one for each paragraph, as far as possible.
 *
 * @return the links, none if there is no text
 */
export function wrapWithLink(rng: WrappedRange): HTMLElement[] {
  const selected = select(rng.splitText());
  if (!selected || !selected.leaves.some((leaf) => dom.isText(leaf) && isContent(leaf))) {
    return [];
  }
  // keep a link that is there already, with its attributes
  clear(selected, LINK, (el) => !selected.covers(el));
  return wrap(selected, LINK, {
    tag: 'a',
    isReusable: dom.isAnchor,
    isDone: (leaf) => !dom.isText(leaf),
  });
}

/** Lines of text next to each other in a block. */
interface Lines {
  /** The block, or an element around blocks. */
  parent: HTMLElement;
  nodes: Node[];
  /** The other lines of the same text. */
  before: Node[];
  after: Node[];
  /** Whether the parent holds nothing but this text. */
  isAlone: boolean;
}

/** Find the lines of text in the range, or the one of the caret. */
function findLines(rng: WrappedRange): Lines[] {
  let leaves: Node[];
  if (rng.isCollapsed()) {
    const { sc, so } = rng;
    if ((isRoot(sc) || (isBlock(sc) && !dom.isVoid(sc))) && !sc.firstChild) {
      sc.appendChild(dom.create('br'));
    }
    leaves = [sc.childNodes[so] ? firstLeaf(sc.childNodes[so]) : lastLeaf(sc)];
  } else {
    leaves = select(rng)?.leaves.filter(isContent) || [];
  }

  const selected = new Set(leaves);
  const visited = new Set<Node>();
  const result: Lines[] = [];
  leaves.forEach((leaf) => {
    let node = leaf;
    if (isBlock(leaf)) {
      if (!dom.isVoid(leaf) && !leaf.firstChild) {
        result.push({ parent: leaf as HTMLElement, nodes: [], before: [], after: [], isAlone: true });
      }
      return;
    }
    while (!isBlock(node.parentNode!) && !isRoot(node.parentNode!) && isPhrasing(node.parentNode!)) {
      node = node.parentNode!;
    }
    if (visited.has(node)) {
      return;
    }

    const isText = (sibling: Node) => isPhrasing(sibling) && (!isLeaf(sibling) || isContent(sibling) || sibling.nodeType === Node.COMMENT_NODE);
    const siblings = childrenOf(node.parentNode!);
    const index = siblings.indexOf(node);
    let start = index;
    while (start > 0 && isText(siblings[start - 1])) {
      start--;
    }
    let end = index + 1;
    while (end < siblings.length && isText(siblings[end])) {
      end++;
    }

    const lines: Node[][] = [[]];
    siblings.slice(start, end).forEach((sibling) => {
      visited.add(sibling);
      if (dom.isBR(lists.last(lines[lines.length - 1]))) {
        lines.push([]);
      }
      lines[lines.length - 1].push(sibling);
    });
    const isTouched = lines.map((line) => line.some((sibling) => someLeaf(sibling, (child) => selected.has(child))));
    const first = isTouched.indexOf(true);
    const last = isTouched.lastIndexOf(true) + 1;
    result.push({
      parent: node.parentNode as HTMLElement,
      before: ([] as Node[]).concat(...lines.slice(0, first)),
      nodes: ([] as Node[]).concat(...lines.slice(first, last)),
      after: ([] as Node[]).concat(...lines.slice(last)),
      isAlone: siblings.every((sibling, idx) => (idx >= start && idx < end) || !someLeaf(sibling, isContent)),
    });
  });
  return result;
}

/** A point that stays with its text when the blocks around it are replaced. */
interface Anchor {
  leaf: Node;
  offset: number;
}

function anchorsOf({ sc, so, ec, eo }: WrappedRange): Anchor[] {
  const toAnchor = (node: Node, offset: number, isEnd: boolean): Anchor => {
    if (dom.isText(node)) {
      return { leaf: node, offset };
    }
    const child = isEnd ? node.childNodes[offset - 1] : node.childNodes[offset];
    if (child) {
      const leaf = isEnd ? lastLeaf(child) : firstLeaf(child);
      return { leaf, offset: isEnd ? (dom.isText(leaf) ? leaf.length : 1) : 0 };
    }
    const leaf = isEnd ? firstLeaf(node) : lastLeaf(node);
    return { leaf, offset: isEnd ? 0 : (dom.isText(leaf) ? leaf.length : 1) };
  };
  const start = toAnchor(sc, so, false);
  return [start, sc === ec && so === eo ? start : toAnchor(ec, eo, true)];
}

/** @param fallback - the block to go to if the text is gone */
function restoreAnchors(anchors: Anchor[], fallback: Node): WrappedRange {
  const [start, end] = anchors.map(({ leaf, offset }): [Node, number] => {
    if (!leaf.isConnected) {
      return [fallback, 0];
    }
    return dom.isText(leaf) ? [leaf, offset] : [leaf.parentNode!, dom.position(leaf) + offset];
  });
  return range.create(...start, ...end);
}

/** Turn the line breaks of a <pre> into elements, as they mean nothing in other blocks. */
function replaceNewlines(pre: Node, anchors: Anchor[]) {
  dom.listDescendant(pre, dom.isText).forEach((text) => {
    for (let idx = text.data.indexOf('\n'); idx >= 0; idx = text.data.indexOf('\n')) {
      const rest = text.splitText(idx + 1);
      text.deleteData(idx, 1);
      text.parentNode!.insertBefore(dom.create('br'), rest);
      anchors.filter(({ leaf, offset }) => leaf === text && offset > idx).forEach((anchor) => {
        anchor.leaf = rest;
        anchor.offset -= idx + 1;
      });
      text = rest;
    }
  });
}

/** Remove the line break at the end of the lines, where a block ends the line now. */
function dropBreak(nodes: Node[]) {
  const last = lists.last(nodes);
  if (nodes.length > 1 && dom.isBR(last)) {
    last.remove();
  }
}

/**
 * Change the blocks in the range to the given one, or put it around text that
 * is in no block or in a list item or a table cell.
 *
 * @return the range to select, or `null` if nothing changed
 */
export function formatBlock(rng: WrappedRange, tagName: string): WrappedRange | null {
  const name = tagName.replace(/^<|>$/g, '').toUpperCase();
  if (!FORMAT_BLOCK.test(name)) {
    return null;
  }

  const lines = findLines(rng); // first, as it opens a line in an empty block
  const anchors = anchorsOf(rng);
  let previous: HTMLElement | null = null;
  let changed: HTMLElement | null = null;
  lines.forEach(({ parent, nodes, before, after, isAlone }) => {
    const isReplaced = isAlone && isBlock(parent) && !CONTAINER.test(parent.nodeName);
    if (isReplaced && parent.nodeName === name) {
      previous = null;
      return;
    }

    let block = document.createElement(name);
    if (isReplaced) {
      if (dom.isPre(parent)) {
        replaceNewlines(parent, anchors);
        nodes = childrenOf(parent);
        before = after = [];
      }
      if (parent.style.length) {
        block.style.cssText = parent.style.cssText;
      }
      if (before.length) {
        const clone = parent.cloneNode(false) as HTMLElement;
        clone.append(...before);
        parent.parentNode!.insertBefore(clone, parent);
      }
      const container = parent.parentNode!;
      const next = after.length ? parent : parent.nextSibling;
      if (!after.length) {
        parent.remove();
      }
      block.append(...nodes);
      container.insertBefore(block, next);
    } else {
      wrapNodes(nodes.length ? nodes : [parent.appendChild(dom.create('br'))], block);
    }
    dropBreak(before);
    if (after.length) {
      dropBreak(nodes);
    }

    // These are for several lines, the others are one paragraph each.
    let sibling: Node | null = previous && previous.nextSibling;
    while (sibling && sibling !== block && !someLeaf(sibling, isContent)) {
      sibling = sibling.nextSibling;
    }
    if (previous && sibling === block && /^(?:PRE|BLOCKQUOTE)$/.test(name)) {
      if (!dom.isBR(previous.lastChild)) {
        previous.appendChild(dom.create('br'));
      }
      previous.append(...nodes);
      block.remove();
      block = previous;
    }
    previous = changed = block;
  });
  return changed && restoreAnchors(anchors, changed);
}

/** @return the range to select */
export function justify(rng: WrappedRange, align: Align): WrappedRange {
  const anchors = anchorsOf(rng);
  findLines(rng).forEach(({ parent, nodes, before, after, isAlone }) => {
    const { textAlign, direction } = getComputedStyle(parent);
    const [start, end] = direction === 'rtl' ? ['right', 'left'] : ['left', 'right'];
    // an align attribute gives -webkit-center
    const current = textAlign.replace(/^-(?:webkit|moz)-/, '').replace(/^(?:start|auto)$/, start).replace('end', end);
    if (current === align) {
      return;
    }

    let block = parent;
    if (!isBlock(parent) || !isAlone || ((before.length || after.length) && !TEXT_BLOCK.test(parent.nodeName))) {
      block = wrapNodes(nodes, dom.create('div'));
      dropBreak(before);
      if (after.length) {
        dropBreak(nodes);
      }
    }
    block.removeAttribute('align');
    block.style.textAlign = align;
  });
  return restoreAnchors(anchors, rng.sc);
}

/**
 * Merge the texts that a command has split, and keep the range on them. The
 * selection does not follow in WebKit, but a range of the document does.
 */
export function mergeTexts(rng: WrappedRange, root: Node): WrappedRange {
  const native = rng.nativeRange();
  root.normalize();
  return range.create(native.startContainer, native.startOffset, native.endContainer, native.endOffset);
}

/** @return the range around what was in the link */
export function unlink(anchor: HTMLAnchorElement): WrappedRange {
  const selected = select(range.createFromNode(anchor));
  if (anchor.style.length) {
    wrapNodes([anchor], dom.create('span')).style.cssText = anchor.style.cssText;
  }
  const { parentNode } = anchor;
  const offset = dom.position(anchor);
  unwrap(anchor);
  return selected ? selected.toRange() : range.create(parentNode!, offset);
}

function blockOf(node: Node): HTMLElement {
  return dom.ancestor(node, (parent) => isBlock(parent) || isRoot(parent)) as HTMLElement;
}

function listDeclarations({ style }: HTMLElement): [name: string, declaration: string][] {
  return lists.from(style).map((name) => [name, `${name}: ${style.getPropertyValue(name)}`]);
}

/**
 * Look at blocks that the browser is about to join. Chromium and WebKit give
 * the text that moves the look it had before, as inline styles.
 *
 * @param target - what the browser is going to delete
 * @return a function that takes these styles off again, `null` if no blocks are joined
 */
export function watchJoin(target: AbstractRange): (() => void) | null {
  const from = blockOf(target.startContainer);
  const moved = blockOf(target.endContainer);
  if (!from || !moved || from === moved) {
    return null;
  }

  const known = new Set<string>();
  [from, moved].forEach((block) => {
    lists.from(block.querySelectorAll<HTMLElement>('[style]')).forEach((el) => {
      listDeclarations(el).forEach(([, declaration]) => known.add(declaration));
    });
  });
  // these styles are part of the content, so the text may take them along
  for (let node: Node = moved; !isRoot(node); node = node.parentNode!) {
    listDeclarations(node as HTMLElement).forEach(([name]) => known.add(name));
  }

  return () => {
    const rng = range.create();
    const block = rng && blockOf(rng.sc);
    if (!block) {
      return;
    }
    const anchors = anchorsOf(rng);
    let isChanged = false;
    lists.from(block.querySelectorAll<HTMLElement>('[style]')).forEach((el) => {
      const added = listDeclarations(el).filter(([name, declaration]) => !known.has(name) && !known.has(declaration));
      if (added.length) {
        isChanged = true;
        strip(el, { properties: added.map(([name]) => name) });
      }
    });
    if (isChanged) {
      restoreAnchors(anchors, block).select();
    }
  };
}
