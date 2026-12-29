import { blockText, clampSelection, joinInlines, selectionRange, sliceInlines } from './doc';
import { repair } from './repair';
import { own } from './schema';
import type { BlockSpec, ParseRule, Schema } from './schema';
import type { Attrs, Block, Doc, Inline, Marks, Selection } from './types';

const PRE_WRAP = ' style="white-space: pre-wrap"';
// An item that only holds a deeper list, for a level that has no item itself
const NO_MARKER = ' style="list-style-type: none"';

function escapeHTML(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export interface ReadOptions {
  /**
   * Read a part of a document, such as what is pasted: no block gets the type of
   * the first block, and there is no block if there is nothing to read.
   */
  isFragment?: boolean;
}

/** The attributes that reading the element would not find out. */
function dataAttrs({ tag, parse, attrs: specs = {}, isListItem }: BlockSpec, attrs: Attrs): string {
  return Object.entries(attrs).filter(([name, value]) => {
    const isInTag = parse && typeof tag === 'function' && tag(attrs) !== tag({ ...attrs, [name]: specs[name].default });
    return value !== specs[name].default && !isInTag && !(isListItem && (name === 'kind' || name === 'level'));
  }).map(([name, value]) => ` data-${name}="${escapeHTML(value)}"`).join('');
}

/** `names` are the marks that are not written yet, the outermost first. */
function inlinesToHTML(schema: Schema, inlines: readonly Inline[], names: readonly string[]): string {
  const [name, ...rest] = names;
  if (name === undefined) {
    return inlines.map(({ text }) => escapeHTML(text).replace(/\n/g, '<br>')).join('');
  }
  let html = '';
  for (let start = 0, end = 0; start < inlines.length; start = end) {
    const value = own(inlines[start].marks, name);
    while (end < inlines.length && own(inlines[end].marks, name) === value) {
      end++;
    }
    const content = inlinesToHTML(schema, inlines.slice(start, end), rest);
    const mark = schema.mark(name);
    if (mark && value !== undefined) {
      const attr = mark.attr === undefined && value === 'true' ? '' : ` ${mark.attr ?? `data-${name}`}="${escapeHTML(value)}"`;
      html += `<${mark.tag}${attr}>${content}</${mark.tag}>`;
    } else {
      html += content;
    }
  }
  return html;
}

/** Leaves out what the schema does not know, but accepts any type as the first block: it may be a part of a document. */
export function toHTML(schema: Schema, doc: Doc): string {
  const names = Object.keys(schema.spec.marks);
  /** The names of the open lists. Each has an open item. */
  const lists: string[] = [];
  let html = '';

  const closeLists = (count: number) => {
    while (lists.length > count) {
      html += `</li></${lists.pop()}>`;
    }
  };

  doc.blocks.forEach((block) => {
    const type = schema.block(block.type) ? block.type : schema.spec.defaultBlock;
    const spec = schema.block(type);
    const attrs = schema.cleanAttrs(type, block.attrs);
    const tag = spec?.isListItem ? 'li' : typeof spec?.tag === 'function' ? spec.tag(attrs) : spec?.tag;
    const text = blockText(block);
    const isCollapsible = tag !== 'pre' && /(?:^|[ \n]) |[\t\f]| (?:\n|$)/.test(text);
    const open = `<${tag}${spec ? dataAttrs(spec, attrs) : ''}${isCollapsible ? PRE_WRAP : ''}>`;
    const content = inlinesToHTML(schema, block.inlines.map((inline) => ({
      text: inline.text,
      marks: schema.cleanMarks(type, inline.marks),
    })), names) + (!text || text.endsWith('\n') ? '<br>' : ''); // browsers do not show the last one

    if (!spec?.isListItem) {
      closeLists(0);
      html += `${open}${content}</${tag}>`;
      return;
    }

    const list = attrs.kind === 'ordered' ? 'ol' : 'ul';
    const level = Number(attrs.level) || 0;
    closeLists(level + 1);
    if (lists.length === level + 1) {
      if (lists[level] === list) {
        html += '</li>';
      } else {
        closeLists(level);
      }
    }
    while (lists.length < level) {
      html += `<ul><li${NO_MARKER}>`;
      lists.push('ul');
    }
    if (lists.length === level) {
      html += `<${list}>`;
      lists.push(list);
    }
    html += open + content;
  });
  closeLists(0);
  return html;
}

// Their contents are not text to read. The last one is what Chrome adds to a copy.
const DROPPED = [
  'applet', 'audio', 'canvas', 'embed', 'head', 'iframe', 'input', 'math', 'noembed', 'noframes', 'noscript', 'object',
  'script', 'select', 'style', 'svg', 'template', 'textarea', 'title', 'video', 'xml', 'xmp', 'br.Apple-interchange-newline',
].join(',');

const LISTS = new Set(['ul', 'ol', 'menu', 'dir']);

const BLOCKS = new Set([
  ...LISTS, 'address', 'article', 'aside', 'blockquote', 'body', 'caption', 'center', 'dd', 'details', 'dialog', 'div', 'dl',
  'dt', 'fieldset', 'figcaption', 'figure', 'footer', 'form', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'header', 'hgroup', 'hr',
  'legend', 'li', 'main', 'nav', 'option', 'p', 'pre', 'search', 'section', 'summary', 'table', 'tbody', 'td', 'tfoot', 'th',
  'thead', 'tr',
]);

/** What an element passes on to its contents. */
interface Context {
  type: string;
  attrs: Attrs;
  marks: Marks;
  /** Whether white space is kept. */
  isPre: boolean;
  /** How many lists it is in. */
  depth: number;
  isOrdered: boolean;
  /** Stands between blocks where they cannot be blocks of their own: in an item or a cell. */
  separator: '' | '\n' | ' ';
}

/** Collects text as blocks, with white space as a browser shows it. */
class Builder {
  readonly blocks: Block[] = [];
  private inlines: Inline[] = [];
  private current: Context | null = null;
  /** Whether the current block stays if it has no text. */
  private isKept = false;
  private isLineStart = true;
  /** Is only written if something follows. */
  private pending: (Inline & { kind: 'space' | 'break' | 'separator' }) | null = null;

  get isEmpty(): boolean {
    return !this.blocks.length && !this.isKept;
  }

  /** Start a block that stays even if it is empty. */
  start(context: Context) {
    this.flush();
    this.current = context;
    this.isKept = true;
  }

  flush() {
    if (this.current && this.isKept) {
      const { type, attrs } = this.current;
      this.blocks.push({ type, attrs, inlines: joinInlines(this.inlines) });
    }
    this.inlines = [];
    this.current = null;
    this.isKept = false;
    this.isLineStart = true;
    this.pending = null;
  }

  /** The start or the end of a block element. */
  boundary({ separator }: Context) {
    if (!separator) {
      this.flush();
    } else if (this.pending?.kind !== 'separator' && (!this.isLineStart || this.pending)) {
      this.pending = { kind: 'separator', text: separator, marks: {} };
    }
  }

  text(context: Context, data: string) {
    if (context.isPre) {
      data.split(/\r\n?|\n/).forEach((line, idx) => {
        if (idx) {
          this.lineBreak(context);
        }
        this.write(context, line);
      });
      return;
    }
    data.split(/([ \t\n\r\f]+)/).forEach((part, idx) => {
      if (idx % 2 === 0) {
        this.write(context, part);
      } else if (!this.isLineStart && !this.pending) {
        this.pending = { kind: 'space', text: ' ', marks: context.marks };
      }
    });
  }

  lineBreak(context: Context) {
    if (this.pending?.kind !== 'space') {
      this.writePending();
    }
    this.current = this.current || context;
    this.isKept = true;
    this.pending = { kind: 'break', text: '\n', marks: context.marks };
  }

  /** Between two cells. */
  tab(context: Context) {
    this.current = this.current || context;
    this.inlines.push({ text: '\t', marks: {} });
    this.isLineStart = true;
    this.pending = null;
  }

  private write(context: Context, text: string) {
    if (text) {
      this.writePending();
      this.current = this.current || context;
      this.inlines.push({ text, marks: context.marks });
      this.isKept = true;
      this.isLineStart = false;
    }
  }

  private writePending() {
    if (this.pending) {
      const { text, marks } = this.pending;
      this.inlines.push({ text, marks });
      this.isLineStart = true;
      this.pending = null;
    }
  }
}

/** What the inline style says about the marks with these names, if it says anything. */
function styledMarks({ style }: HTMLElement): Record<string, boolean | undefined> {
  const { fontWeight, fontStyle } = style;
  const line = style.textDecorationLine || style.textDecoration;
  return {
    bold: fontWeight && fontWeight !== 'inherit' ? /^bold/.test(fontWeight) || Number(fontWeight) >= 600 : undefined,
    italic: fontStyle && fontStyle !== 'inherit' ? /^(?:italic|oblique)/.test(fontStyle) : undefined,
    underline: line && line !== 'inherit' ? line.includes('underline') : undefined,
  };
}

function marksOf(schema: Schema, node: Element, outer: Marks): Marks {
  const marks = new Map(Object.entries(outer));
  Object.entries(schema.spec.marks).forEach(([name, { tag, attr, match, validate }]) => {
    if (node.localName === tag || (match && node.matches(match))) {
      const value = attr === undefined ? node.getAttribute(`data-${name}`) ?? 'true' : node.getAttribute(attr);
      if (value !== null && (!validate || validate(value))) {
        marks.set(name, value);
      }
    }
  });
  if (node instanceof HTMLElement && node.hasAttribute('style')) {
    Object.entries(styledMarks(node)).forEach(([name, isOn]) => {
      const mark = schema.mark(name);
      if (!mark || mark.attr !== undefined || isOn === undefined) {
        return;
      }
      if (isOn) {
        marks.set(name, 'true');
      } else if (name === 'underline' && own(outer, name)) {
        // the line of an outer element goes through its contents
      } else {
        marks.delete(name);
      }
    });
  }
  return Object.fromEntries(marks);
}

function keepsSpace(node: Element, outer: boolean): boolean {
  const value = node instanceof HTMLElement ? node.style.whiteSpace : '';
  return value && value !== 'inherit' ? /^(?:pre|pre-wrap|break-spaces)$/.test(value) : node.localName === 'pre' || outer;
}

/** The attributes that `toHTML()` wrote go before those of the rule, if they are valid. */
function readAttrs(schema: Schema, type: string, node: Element, rule?: ParseRule): Attrs {
  const attrs = schema.cleanAttrs(type, rule?.attrs?.(node));
  return Object.fromEntries(Object.entries(attrs).map(([name, value]) => {
    const written = node.getAttribute(`data-${name}`);
    return [name, written !== null && schema.cleanAttrs(type, { [name]: written })[name] === written ? written : value];
  }));
}

/** The block that an element stands for. The rules of all types go before their tags. */
function matchBlock(schema: Schema, node: Element, isFirst: boolean): { type: string; attrs: Attrs } | null {
  const specs = Object.entries(schema.spec.blocks).filter(([type]) => isFirst || type !== schema.spec.firstBlock);
  for (const [type, { parse = [] }] of specs) {
    const rule = parse.find(({ match }) => node.matches(match));
    if (rule) {
      return { type, attrs: readAttrs(schema, type, node, rule) };
    }
  }
  for (const [type, { tag, isListItem }] of specs) {
    const attrs = readAttrs(schema, type, node);
    if (!isListItem && node.localName === (typeof tag === 'function' ? tag(attrs) : tag)) {
      return { type, attrs };
    }
  }
  return null;
}

function matchItem(schema: Schema, node: Element, { depth, isOrdered }: Context): { type: string; attrs: Attrs } | null {
  const items = Object.entries(schema.spec.blocks).filter(([, { isListItem }]) => isListItem);
  const findRule = (parse: BlockSpec['parse']) => parse?.find(({ match }) => node.matches(match));
  const item = items.find(([, { parse }]) => findRule(parse)) || items[0];
  if (!item) {
    return null;
  }
  const [type, { parse }] = item;
  const attrs = readAttrs(schema, type, node, findRule(parse));
  const attrsAt = (level: number) => schema.cleanAttrs(type, {
    ...attrs,
    kind: isOrdered ? 'ordered' : 'bullet',
    level: String(level),
  });
  // the deepest level that the schema allows
  let level = Math.max(0, depth - 1);
  while (level > 0 && attrsAt(level).level !== String(level)) {
    level--;
  }
  return { type, attrs: attrsAt(level) };
}

/** Read any HTML, also of an unknown origin, as a document that the schema allows. */
export function fromHTML(schema: Schema, html: string, { isFragment = false }: ReadOptions = {}): Doc {
  // This document runs and loads nothing. Take the body before it has contents,
  // which can hide the properties of the document.
  const { body } = new DOMParser().parseFromString('', 'text/html');
  body.innerHTML = html;
  body.querySelectorAll(DROPPED).forEach((node) => node.remove());
  // a control named "childNodes" hides the property of its form
  body.querySelectorAll('button, fieldset, img, output').forEach((node) => {
    node.removeAttribute('name');
    node.removeAttribute('id');
  });

  const builder = new Builder();
  const { defaultBlock } = schema.spec;

  const readChildren = (parent: Element, context: Context) => {
    parent.childNodes.forEach((node) => {
      if (node instanceof Text) {
        builder.text(context, node.data);
      } else if (node instanceof Element) {
        readElement(node, context);
      }
    });
  };

  const readElement = (node: Element, outer: Context) => {
    const name = node.localName;
    if (name === 'br') {
      builder.lineBreak({ ...outer, marks: marksOf(schema, node, outer.marks) });
      return;
    }
    const context = { ...outer, marks: marksOf(schema, node, outer.marks), isPre: keepsSpace(node, outer.isPre) };

    // A row with one cell is often there for the layout, with a whole page in it.
    const cells = name === 'tr' ? Array.from(node.children).filter((cell) => /^t[dh]$/.test(cell.localName)) : [];
    if (cells.length > 1) {
      builder.boundary(outer);
      cells.forEach((cell, idx) => {
        if (idx) {
          builder.tab(context);
        }
        readChildren(cell, {
          ...context,
          marks: marksOf(schema, cell, context.marks),
          isPre: keepsSpace(cell, context.isPre),
          separator: ' ',
        });
      });
      builder.boundary(outer);
      return;
    }

    const isInCell = outer.separator === ' ';
    if (LISTS.has(name) && !isInCell) {
      builder.flush();
      readChildren(node, { ...context, depth: outer.depth + 1, isOrdered: name === 'ol' });
      builder.flush();
      return;
    }
    const item = name === 'li' && !isInCell ? matchItem(schema, node, outer) : null;
    if (item) {
      const inner: Context = { ...context, ...item, separator: '\n' };
      builder.flush();
      if (!(node instanceof HTMLElement) || node.style.listStyleType !== 'none') {
        builder.start(inner);
      }
      readChildren(node, inner);
      builder.flush();
      return;
    }

    const block = matchBlock(schema, node, builder.isEmpty && !isFragment);
    if (!block && !BLOCKS.has(name)) {
      readChildren(node, context);
      return;
    }
    builder.boundary(outer);
    // a paragraph in a quote is a part of the quote
    const isKnown = block && !outer.separator && (block.type !== defaultBlock || outer.type === defaultBlock);
    readChildren(node, isKnown ? { ...context, ...block } : context);
    builder.boundary(outer);
  };

  readChildren(body, {
    type: defaultBlock,
    attrs: schema.cleanAttrs(defaultBlock),
    marks: {},
    isPre: false,
    depth: 0,
    isOrdered: false,
    separator: '',
  });
  builder.flush();
  return repair(schema, { blocks: builder.blocks }, isFragment);
}

export function toText(doc: Doc): string {
  return doc.blocks.map(blockText).join('\n');
}

export function fromText(schema: Schema, text: string, { isFragment = false }: ReadOptions = {}): Doc {
  const lines = isFragment && !text ? [] : text.split(/\r\n?|\n/);
  return repair(schema, {
    blocks: lines.map((line) => ({
      ...schema.createBlock(),
      inlines: line ? [{ text: line, marks: {} }] : [],
    })),
  }, isFragment);
}

/** The selected part. Its first block can be one that the schema allows only further down. */
export function sliceDoc(doc: Doc, selection: Selection): Doc {
  const { from, to } = selectionRange(clampSelection(doc, selection));
  return {
    blocks: doc.blocks.slice(from.block, to.block + 1).map((block, idx) => ({
      ...block,
      inlines: sliceInlines(
        block.inlines,
        idx === 0 ? from.offset : 0,
        from.block + idx === to.block ? to.offset : Infinity
      ),
    })),
  };
}
