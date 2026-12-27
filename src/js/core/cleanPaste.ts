import sanitize from './sanitize';

// How to tell the HTML of an application from that of a web page, by what only
// the application writes. Pages may have classes such as "MsoNormal" as well,
// from what was pasted there before.
const OFFICE_MARKS = [
  // Microsoft Office: Word, Excel, Outlook and others
  'html[xmlns\\:o]', 'meta[name="ProgId" i]', 'meta[name="Generator" i][content^="Microsoft" i]', 'o\\:p',
  // Google Docs and Sheets
  '[id^="docs-internal-guid"]', 'google-sheets-html-origin',
].join(',');

const TAGS: Record<string, string> = {
  b: 'b', strong: 'b', i: 'i', em: 'i', u: 'u', ins: 'u', s: 's', strike: 's', del: 's', sub: 'sub', sup: 'sup', code: 'code',
};
const TAG_ORDER = ['b', 'i', 'u', 's', 'sub', 'sup', 'code'];

// Other elements that are not known here are inline ones.
const TRANSPARENT_BLOCK = /^(?:address|article|aside|center|dd|div|dl|dt|figcaption|figure|footer|header|main|nav|section)$/;

const DEFAULT_COLOR = /^(?:black|windowtext|initial|rgb\(0, 0, 0\))$/;
const DEFAULT_LINK_COLOR = /^(?:blue|rgb\((?:0, 0, 255|5, 99, 193|17, 85, 204|70, 120, 134)\))$/;
const DEFAULT_BACKGROUND = /^(?:transparent|white|window|initial|rgba\(0, 0, 0, 0\)|rgb\(255, 255, 255\))$/;

const LIST_TYPES: Record<string, string> = {
  'alpha-lower': 'a', 'alpha-upper': 'A', 'roman-lower': 'i', 'roman-upper': 'I', // Word
  'lower-alpha': 'a', 'upper-alpha': 'A', 'lower-latin': 'a', 'upper-latin': 'A', 'lower-roman': 'i', 'upper-roman': 'I',
};

/** What text gets from the elements around it. */
interface Format {
  tags: Record<string, boolean>;
  color?: string;
  background?: string;
  href?: string;
  align?: string;
  isRtl?: boolean;
  whiteSpace?: string;
}

/** An element that takes blocks, while it is filled. */
interface Flow {
  box: Element;
  /** The paragraph that takes text, if there is one. */
  para: Element | null;
  /** The elements around the last text in it, with what tells them apart. */
  chain: { key: string; node: Element }[];
  /** Whether a space would be the second one, or the first of a line. */
  isAfterSpace: boolean;
  /** The lists that the next list paragraph of Word may continue. */
  lists: { key: string; level: number; node: Element }[];
}

function styleSheets(source: Document): CSSStyleSheet[] {
  return Array.from(source.querySelectorAll('style'))
    .map((node) => node.sheet)
    .filter((sheet): sheet is CSSStyleSheet => !!sheet);
}

/** Split at the commas that are not in brackets, as in :is(a, b), or escaped. */
function splitSelectors(text: string): string[] {
  const count = (part: string, bracket: string) => part.split(bracket).length;
  const isOpen = (part: string) => (
    count(part, '(') !== count(part, ')') || count(part, '[') !== count(part, ']') || part.endsWith('\\')
  );
  return text.split(',').reduce<string[]>((parts, part) => {
    const last = parts[parts.length - 1];
    return last && isOpen(last) ? [...parts.slice(0, -1), `${last},${part}`] : [...parts, part];
  }, []);
}

/** The specificity of a selector without a comma, as a number to compare. */
function specificityOf(selector: string): number {
  const count = (pattern: RegExp) => (selector.match(pattern) || []).length;
  return count(/#[\w-]+/g) * 1e6 + count(/\.[\w-]+|\[[^\]]*\]|[^:]:[\w-]+/g) * 1e3 + count(/(?:^|[\s>+~])[a-z][\w-]*/gi);
}

/** Write the rules of style sheets into the elements, like browsers do to paste them. */
function inlineStyles(contents: HTMLElement, sheets: CSSStyleSheet[], isUsed?: (selector: string) => boolean) {
  const rules = sheets.reduce<CSSRule[]>((all, sheet) => all.concat(Array.from(sheet.cssRules)), [])
    .filter((rule): rule is CSSStyleRule => rule instanceof CSSStyleRule && (!isUsed || isUsed(rule.selectorText)))
    .reduce<{ selector: string; style: CSSStyleDeclaration }[]>((all, { selectorText, style }) => (
      all.concat(splitSelectors(selectorText).map((selector) => ({ selector, style })))
    ), []);
  // The first to set a property wins: the important rules, then the style of the element, then the others.
  rules.reverse().sort((a, b) => specificityOf(b.selector) - specificityOf(a.selector));
  ['important', ''].forEach((priority) => rules.forEach((rule) => {
    contents.querySelectorAll<HTMLElement>(rule.selector).forEach(({ style }) => {
      // a control with that name hides the style of its form
      if (style instanceof CSSStyleDeclaration) {
        Array.from(rule.style)
          .filter((name) => rule.style.getPropertyPriority(name) === priority)
          .filter((name) => priority ? !style.getPropertyPriority(name) : !style.getPropertyValue(name))
          .forEach((name) => style.setProperty(name, rule.style.getPropertyValue(name), priority));
      }
    });
  }));
}

/** The number that a marker stands for in a list of the given type. */
function parseMarker(marker: string, type: string | undefined): number {
  const letters = marker.toLowerCase();
  if (/^i$/i.test(type || '')) {
    const values = letters.split('').map((letter) => (
      ({ i: 1, v: 5, x: 10, l: 50, c: 100, d: 500, m: 1000 } as Record<string, number>)[letter]
    ));
    return values.reduce((sum, value, idx) => sum + (value < values[idx + 1] ? -value : value), 0);
  }
  if (/^a$/i.test(type || '')) {
    return (letters.length - 1) * 26 + letters.charCodeAt(0) - 96; // Word goes on with aa, bb after z
  }
  return Number(marker);
}

/**
 * Make the contents of a page harmless that has style sheets, which Firefox
 * would paste as they are.
 */
export function cleanPage(markup: string): HTMLElement {
  const sheets = styleSheets(new DOMParser().parseFromString(markup, 'text/html'));
  return sanitize(markup, (body) => inlineStyles(body, sheets));
}

/** The number formats of the lists of Word, by list and level: { 'l0:level1': 'bullet' } */
function listFormats(source: Document) {
  const formats: Record<string, string> = {};
  source.querySelectorAll('style').forEach((node) => {
    node.textContent!.split('}').forEach((rule) => {
      const [selector, declarations = ''] = rule.split('{');
      const match = /@list\s+(l\d+:level\d+)\s*$/.exec(selector);
      if (match) {
        // Word leaves out the default.
        formats[match[1]] = (/mso-level-number-format:\s*([\w-]+)/.exec(declarations) || [])[1] || 'decimal';
      }
    });
  });
  return formats;
}

/**
 * Write the HTML of an office application anew, with only what it means: the
 * markup of these is made to look the same, not to be edited.
 *
 * @param markup
 * @return contents, in a document that runs and loads nothing, or null if the
 *   markup is from somewhere else
 */
export default function cleanOffice(markup: string): HTMLElement | null {
  const source = new DOMParser().parseFromString(markup, 'text/html');
  if (!source.querySelector(OFFICE_MARKS)) {
    return null;
  }

  const contents = sanitize(markup);
  // The browser drops the properties of Word when a style is written.
  const msoStyles = new Map<Element, string>();
  contents.querySelectorAll('[style*="mso-" i], br[style]').forEach((node) => msoStyles.set(node, node.getAttribute('style')!));
  // Excel puts the format of cells in classes. Those of Word are its defaults.
  inlineStyles(contents, styleSheets(source), (selector) => /\.(?!mso)[\w-]+$/i.test(selector));
  const formats = listFormats(source);

  const inert = contents.ownerDocument;
  const create = (tagName: string) => inert.createElement(tagName);
  const scratch = create('span');

  function parseColor(value: string | null) {
    scratch.style.color = '';
    scratch.style.color = value || '';
    return scratch.style.color;
  }

  function formatOf(node: HTMLElement, format: Format): Format {
    const { style, localName } = node;
    const isCell = /^t[dh]$/.test(localName);
    const tags = { ...format.tags };
    const next = { ...format, tags };

    if (TAGS[localName]) {
      tags[TAGS[localName]] = true;
    }
    // The headings of a page have a weight of their own.
    if (style.fontWeight && !/^h[1-6]$/.test(localName)) {
      tags.b = /^(?:bold|bolder|[6-9]00)$/.test(style.fontWeight);
    }
    if (style.fontStyle) {
      tags.i = /^(?:italic|oblique)/.test(style.fontStyle);
    }
    const decoration = style.textDecorationLine || style.textDecoration;
    tags.u = tags.u || decoration.includes('underline');
    tags.s = tags.s || decoration.includes('line-through');
    if (/^su[bp](?:er)?$/.test(style.verticalAlign) && !isCell) {
      tags[style.verticalAlign.slice(0, 3)] = true;
    }

    const color = style.color || parseColor(node.getAttribute('color'));
    if (color && !/^(?:inherit|currentcolor)$/i.test(color)) {
      next.color = DEFAULT_COLOR.test(color) ? undefined : color;
    }
    const background = style.backgroundColor || parseColor(node.getAttribute('bgcolor'));
    if (background && background !== 'inherit') {
      next.background = DEFAULT_BACKGROUND.test(background) ? undefined : background;
    }

    if (node.dir) {
      next.isRtl = node.dir === 'rtl';
    }
    // These align the element itself.
    const align = style.textAlign || (/^(?:hr|img|table)$/.test(localName) ? '' : node.getAttribute('align') || '');
    if (align) {
      const isKept = /^(?:left|right|center|justify)$/i.test(align) && align !== (next.isRtl ? 'right' : 'left');
      next.align = isKept ? align.toLowerCase() : undefined;
    }

    if (localName === 'pre') {
      next.whiteSpace = 'pre';
    } else if (style.whiteSpace) {
      next.whiteSpace = style.whiteSpace;
    }
    if (localName === 'a') {
      const href = node.getAttribute('href') || '';
      // Others lead to a bookmark or a file next to the document.
      next.href = /^[a-z][\w+.-]*:/i.test(href.trim()) ? href : undefined;
    }
    return next;
  }

  const createFlow = (box: Element): Flow => ({ box, para: null, chain: [], isAfterSpace: true, lists: [] });

  function openPara(flow: Flow, tagName: string, format: Format) {
    const para = create(tagName);
    if (format.align) {
      para.style.textAlign = format.align;
    }
    if (format.isRtl) {
      para.dir = 'rtl';
    }
    flow.box.append(para);
    Object.assign(flow, { para, chain: [], isAfterSpace: true, lists: [] });
    return para;
  }

  function closePara(flow: Flow) {
    const { para } = flow;
    flow.para = null;
    flow.isAfterSpace = true;
    if (!para) {
      return;
    }
    if (!para.hasChildNodes()) {
      para.remove();
    } else if (!para.textContent!.trim() && !para.querySelector('img')) {
      // Word puts a non-breaking space into an empty line.
      para.textContent = '';
      para.append(create('br'));
    }
  }

  function append(node: Node, flow: Flow, format: Format) {
    const para = flow.para || openPara(flow, 'p', format);
    const { href } = format;
    const color = href && DEFAULT_LINK_COLOR.test(format.color || '') ? undefined : format.color;
    const wrappers = TAG_ORDER
      .filter((tag) => format.tags[tag] && !(tag === 'u' && href))
      .map((tag) => ({ key: tag, node: create(tag) }));
    if (href) {
      const link = create('a');
      link.setAttribute('href', href);
      wrappers.unshift({ key: `a ${href}`, node: link });
    }
    if (color || format.background) {
      const span = create('span');
      span.style.color = color || '';
      span.style.backgroundColor = format.background || '';
      wrappers.push({ key: `span ${span.getAttribute('style')}`, node: span });
    }

    // Go on in the elements of the text before it, as far as they are the same.
    let depth = 0;
    while (depth < wrappers.length && flow.chain[depth]?.key === wrappers[depth].key) {
      depth++;
    }
    flow.chain = flow.chain.slice(0, depth);
    wrappers.slice(depth).forEach((wrapper) => {
      (flow.chain[flow.chain.length - 1]?.node || para).append(wrapper.node);
      flow.chain.push(wrapper);
    });
    (flow.chain[flow.chain.length - 1]?.node || para).append(node);
  }

  function appendText(text: string, flow: Flow, format: Format) {
    if (format.whiteSpace !== 'pre' || flow.para?.localName !== 'pre') {
      if (/^(?:pre|break-spaces)/.test(format.whiteSpace || '')) {
        text = text.replace(/\t/g, '    ').replace(/\n/g, ' ').replace(/ (?= )/g, '\u00a0');
        text = flow.isAfterSpace ? text.replace(/^ /, '\u00a0') : text;
      } else {
        text = text.replace(/[ \t\r\n\f]+/g, ' ');
        text = flow.isAfterSpace ? text.replace(/^ /, '') : text;
      }
    }
    if (text) {
      append(inert.createTextNode(text), flow, format);
      flow.isAfterSpace = / $/.test(text);
    }
  }

  /** @param node - a paragraph, item or cell with only one paragraph needs none */
  function unwrapPara(node: Element) {
    const [first, ...others] = Array.from(node.childNodes);
    if (first instanceof HTMLParagraphElement && others.every((other) => /^[OU]L$/.test(other.nodeName))) {
      if (first.style.textAlign) {
        (node as HTMLElement).style.textAlign = first.style.textAlign;
      }
      if (first.dir) {
        (node as HTMLElement).dir = first.dir;
      }
      first.replaceWith(...first.childNodes);
    }
  }

  function fillBox(box: HTMLElement, node: Node, format: Format) {
    const flow = createFlow(box);
    walk(node, flow, { ...format, align: undefined });
    closePara(flow);
    unwrapPara(box);
    if (!box.hasChildNodes()) {
      box.append(create('br'));
    }
    if (format.align && !box.style.textAlign) {
      box.style.textAlign = format.align;
    }
  }

  function createList(isOrdered: boolean, type: string | undefined, start: number) {
    const list = create(isOrdered ? 'ol' : 'ul');
    if (isOrdered && type) {
      list.setAttribute('type', type);
    }
    if (isOrdered && start > 1) {
      list.setAttribute('start', String(start));
    }
    return list;
  }

  /** Word writes the items of a list as paragraphs, each with its level and its marker. */
  function appendListPara(node: HTMLElement, flow: Flow, format: Format, [, id, depth, override]: RegExpExecArray) {
    const { lists, box } = flow;
    const level = Number(depth);
    const marker = Array.from(node.querySelectorAll('span'))
      .filter((span) => isMarker(span))
      .map((span) => span.textContent!.replace(/[\s\u00a0]+/g, ''))[0] || '';
    const number = /(\d+|[a-z]+)[^\da-z]*$/i.exec(marker)?.[1] || '';
    const isNumbered = number !== '' && /[\d.)]/.test(marker);
    const numberFormat = formats[`${id}:level${level}`] || (isNumbered ? 'decimal' : 'bullet');
    const isOrdered = !/^(?:bullet|image|none)$/.test(numberFormat);
    const key = isOrdered ? `${id} ${override}` : '';

    closePara(flow);
    while (lists.length && lists[lists.length - 1].level > level) {
      lists.pop();
    }
    if (lists.length && lists[lists.length - 1].level === level && lists[lists.length - 1].key !== key) {
      lists.pop();
    }
    if (!lists.length || lists[lists.length - 1].level < level) {
      const type = LIST_TYPES[numberFormat];
      const list = createList(isOrdered, type, parseMarker(number, type));
      (lists[lists.length - 1]?.node.lastElementChild || box).append(list);
      lists.push({ key, level, node: list });
    }

    const item = create('li');
    lists[lists.length - 1].node.append(item);
    fillBox(item, node, format);
  }

  function fillList(list: Element, node: Element, format: Format) {
    node.childNodes.forEach((child) => {
      if (!(child instanceof HTMLElement)) {
        return;
      }
      const isList = /^[ou]l$/.test(child.localName);
      if (isList && list.lastElementChild) {
        appendList(child, list.lastElementChild, format); // It belongs in the item before it.
      } else if (isList) {
        fillList(list, child, formatOf(child, format));
      } else {
        const item = create('li');
        list.append(item);
        fillBox(item, child, formatOf(child, format));
      }
    });
  }

  function appendList(node: HTMLElement, box: Element, format: Format) {
    const type = node.style.listStyleType || (node.querySelector('li') as HTMLElement | null)?.style.listStyleType || '';
    const typeAttribute = /^[aAiI]$/.exec(node.getAttribute('type') || '')?.[0];
    const list = createList(node.localName === 'ol', LIST_TYPES[type] || typeAttribute, Number(node.getAttribute('start')));
    fillList(list, node, formatOf(node, format));
    if (list.hasChildNodes()) {
      box.append(list);
    }
  }

  function fillTable(target: Element, node: HTMLElement, format: Format) {
    Array.from(node.children).forEach((child) => {
      // Excel has a hidden row for the widths of the columns.
      if (!(child instanceof HTMLElement) || child.style.display === 'none' || /^col(?:group)?$/.test(child.localName)) {
        return;
      }
      const next = formatOf(child, format);
      const copy = create(child.localName);
      target.append(copy);
      if (/^t[dh]$/.test(child.localName)) {
        ['colspan', 'rowspan'].forEach((name) => {
          const span = parseInt(child.getAttribute(name) || '', 10);
          if (span > 1) {
            copy.setAttribute(name, String(span));
          }
        });
        copy.style.backgroundColor = next.background || '';
        fillBox(copy, child, { ...next, background: undefined });
      } else if (child.localName === 'caption') {
        fillBox(copy, child, next);
      } else {
        fillTable(copy, child, next);
        if (!copy.hasChildNodes()) {
          copy.remove();
        }
      }
    });
  }

  function appendTable(node: HTMLElement, flow: Flow, format: Format) {
    const table = create('table');
    const cell = node.querySelector<HTMLElement>('td, th');
    // Google Docs and Excel draw the lines with styles of the cells.
    const isBordered = Number(node.getAttribute('border')) > 0 ||
      !!cell && /solid|double|dotted|dashed/.test(cell.style.borderTopStyle + cell.style.borderBottomStyle);
    if (isBordered) {
      table.setAttribute('border', '1');
      table.style.borderCollapse = 'collapse';
    }
    if (format.isRtl) {
      table.dir = 'rtl';
    }
    fillTable(table, node, format);
    if (table.hasChildNodes()) {
      flow.box.append(table);
    }
  }

  const isMarker = (node: Element) => /mso-list:\s*ignore/i.test(msoStyles.get(node) || '');

  // at the end of the copied text, or lines between paragraphs
  const breakLines: Element[] = [];

  function walk(parent: Node, flow: Flow, format: Format) {
    parent.childNodes.forEach((node) => {
      if (node instanceof Text) {
        // WebKit has made one of a space.
        const isSpace = node.data === '\u00a0' && node.parentElement!.className === 'Apple-converted-space';
        appendText(isSpace ? ' ' : node.data, flow, format);
      } else if (node instanceof HTMLElement) {
        walkElement(node, flow, format);
      }
    });
  }

  function walkElement(node: HTMLElement, flow: Flow, format: Format) {
    const { localName } = node;
    const msoStyle = msoStyles.get(node) || '';
    const next = formatOf(node, format);

    if (node.style.display === 'none' || /mso-(?:special-character:\s*comment|element:\s*comment-list)/i.test(msoStyle)) {
      return; // hidden text and the comments of reviewers
    }
    if (isMarker(node)) {
      // A numbered heading stays one, with its number as text.
      if (/^h[1-6]$/.test(flow.para?.localName || '')) {
        appendText(node.textContent!.replace(/[\s\u00a0]+/g, ' ').trim() + ' ', flow, format);
      }
      return;
    }

    if (localName === 'br') {
      if (node.className === 'Apple-interchange-newline' || /page-break-before:\s*always|section-break/i.test(msoStyle)) {
        return;
      }
      if (flow.para) {
        append(create('br'), flow, format);
        flow.isAfterSpace = true;
      } else {
        const para = openPara(flow, 'p', format);
        para.append(create('br'));
        closePara(flow);
        breakLines.push(para);
      }
      return;
    }
    if (localName === 'img') {
      const src = (node.getAttribute('src') || '').trim();
      // Word names files on the disk of the user.
      if (/^(?:https?:|blob:|data:)/i.test(src)) {
        const image = create('img');
        image.setAttribute('src', src);
        ['alt', 'width', 'height'].filter((name) => node.getAttribute(name))
          .forEach((name) => image.setAttribute(name, node.getAttribute(name)!));
        append(image, flow, { ...format, tags: {}, color: undefined, background: undefined });
        flow.isAfterSpace = false;
      }
      return;
    }

    const listPara = localName === 'p' && /mso-list:\s*(l\d+)\s+level(\d+)(?:\s+(lfo\d+))?/i.exec(msoStyle);
    if (listPara) {
      appendListPara(node, flow, next, listPara);
    } else if (/^(?:p|h[1-6]|pre)$/.test(localName)) {
      closePara(flow);
      openPara(flow, localName, next);
      walk(node, flow, next);
      closePara(flow);
    } else if (/^(?:hr|[ou]l|table|blockquote)$/.test(localName)) {
      closePara(flow);
      flow.lists = [];
      if (localName === 'hr') {
        flow.box.append(create('hr'));
      } else if (localName === 'table') {
        appendTable(node, flow, next);
      } else if (localName === 'blockquote') {
        const quote = createFlow(create('blockquote'));
        flow.box.append(quote.box);
        walk(node, quote, next);
        closePara(quote);
      } else {
        appendList(node, flow.box, format);
      }
    } else if (TRANSPARENT_BLOCK.test(localName)) {
      closePara(flow);
      walk(node, flow, next);
      closePara(flow);
    } else {
      walk(node, flow, next);
    }
  }

  const result = create('div');
  const flow = createFlow(result);
  walk(contents, flow, { tags: {} });
  closePara(flow);
  while (result.lastElementChild && breakLines.includes(result.lastElementChild)) {
    result.lastElementChild.remove();
  }
  // A part of a line, or a whole one, goes into the line with the caret.
  const [first] = Array.from(result.children);
  if (result.children.length === 1 && !first.attributes.length && first.textContent!.trim()) {
    unwrapPara(result);
  }
  return result;
}
