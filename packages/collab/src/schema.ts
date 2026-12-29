import type { Attrs, Block, Marks } from './types';

export interface AttrSpec {
  default: string;
  /** Without it, every value is allowed. */
  validate?: (value: string) => boolean;
}

export interface ParseRule {
  /** CSS selector */
  match: string;
  attrs?: (node: Element) => Record<string, string>;
}

export interface BlockSpec {
  /** Name of the element. */
  tag: string | ((attrs: Attrs) => string);
  attrs?: Record<string, AttrSpec>;
  /** Marks its text may have. All of them if left out. */
  marks?: readonly string[];
  /** The type that Enter at the end creates, if not the same. */
  next?: string;
  /** An item of a list, with the attributes `kind` ("bullet" or "ordered") and `level` (from "0"). */
  isListItem?: boolean;
  parse?: readonly ParseRule[];
}

export interface MarkSpec {
  tag: string;
  /** Attribute of the element that holds the value, such as `href`. */
  attr?: string;
  validate?: (value: string) => boolean;
  /** Whether text typed at its end gets it as well. True if left out. */
  inclusive?: boolean;
  /** Other elements that mean the same in pasted HTML, as a CSS selector. */
  match?: string;
}

export interface SchemaSpec {
  /** Documents remember both. Clients with another schema cannot open them. */
  name: string;
  version: number;
  blocks: Record<string, BlockSpec>;
  marks: Record<string, MarkSpec>;
  /** The type of a block when nothing else is known. */
  defaultBlock: string;
  /** The type that the first block has, and no other. */
  firstBlock?: string;
}

/** Own keys only: the names come from other clients, and may be "constructor". */
export function own<T>(record: Record<string, T> | undefined, name: string): T | undefined {
  return record && Object.prototype.hasOwnProperty.call(record, name) ? record[name] : undefined;
}

/** The document model of a service: which blocks and marks there are, and where. */
export class Schema {
  readonly spec: SchemaSpec;

  constructor(spec: SchemaSpec) {
    [spec.defaultBlock, spec.firstBlock].forEach((type) => {
      if (type !== undefined && !own(spec.blocks, type)) {
        throw new Error(`The schema has no block "${type}".`);
      }
    });
    if (spec.firstBlock === spec.defaultBlock) {
      throw new Error('The first block needs a type of its own.');
    }
    Object.entries(spec.blocks).forEach(([type, block]) => {
      (block.marks || []).forEach((name) => {
        if (!own(spec.marks, name)) {
          throw new Error(`The block "${type}" allows the mark "${name}", which the schema does not have.`);
        }
      });
      if (block.next !== undefined && !own(spec.blocks, block.next)) {
        throw new Error(`The block "${type}" is followed by "${block.next}", which the schema does not have.`);
      }
    });
    this.spec = spec;
  }

  get id(): string {
    return `${this.spec.name}@${this.spec.version}`;
  }

  block(type: string): BlockSpec | undefined {
    return own(this.spec.blocks, type);
  }

  mark(name: string): MarkSpec | undefined {
    return own(this.spec.marks, name);
  }

  /** The attributes that a block of this type has: known ones only, with valid values. */
  cleanAttrs(type: string, attrs: Attrs = {}): Attrs {
    const specs = this.block(type)?.attrs || {};
    return Object.fromEntries(Object.entries(specs).map(([name, spec]) => {
      const value = own(attrs, name);
      return [name, value !== undefined && (!spec.validate || spec.validate(value)) ? value : spec.default];
    }));
  }

  allowsMark(type: string, name: string, value: string): boolean {
    const mark = this.mark(name);
    const allowed = this.block(type)?.marks;
    return !!mark && (!allowed || allowed.includes(name)) && (mark.validate ? mark.validate(value) : mark.attr !== undefined || value === 'true');
  }

  cleanMarks(type: string, marks: Marks): Marks {
    return Object.fromEntries(Object.entries(marks).filter(([name, value]) => this.allowsMark(type, name, value)));
  }

  /** An empty block. */
  createBlock(type: string = this.spec.defaultBlock, attrs: Attrs = {}): Block {
    return { type, attrs: this.cleanAttrs(type, attrs), inlines: [] };
  }
}

const isLink = (value: string) => {
  try {
    // the base only makes a relative URL valid
    return /^(?:https?|mailto|tel):$/.test(new URL(value, 'https://localhost/').protocol);
  } catch (e) {
    return false;
  }
};

/** Paragraphs, headings and lists, with the usual formats. */
export const basicSchema = new Schema({
  name: 'basic',
  version: 1,
  defaultBlock: 'paragraph',
  blocks: {
    paragraph: { tag: 'p', parse: [{ match: 'p, div' }] },
    heading: {
      tag: (attrs) => `h${attrs.level}`,
      attrs: { level: { default: '1', validate: (value) => /^[1-3]$/.test(value) } },
      marks: ['italic', 'underline', 'link'],
      next: 'paragraph',
      parse: [{ match: 'h1, h2, h3, h4, h5, h6', attrs: (node) => ({ level: String(Math.min(3, Number(node.localName[1]))) }) }],
    },
    listItem: {
      tag: 'div',
      isListItem: true,
      attrs: {
        kind: { default: 'bullet', validate: (value) => value === 'bullet' || value === 'ordered' },
        level: { default: '0', validate: (value) => /^[0-7]$/.test(value) },
      },
    },
  },
  marks: {
    bold: { tag: 'strong', match: 'b' },
    italic: { tag: 'em', match: 'i' },
    underline: { tag: 'u', match: 'ins' },
    link: { tag: 'a', attr: 'href', validate: isLink, inclusive: false },
  },
});
