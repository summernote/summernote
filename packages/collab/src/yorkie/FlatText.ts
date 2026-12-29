import type { Text } from '@yorkie-js/sdk';
import { joinInlines, sameRecord } from '../doc';
import type { Block, Doc, Inline } from '../types';
import type { Piece } from './characters';

/**
 * The document as one text. A line break ends each block and has its type and
 * attributes. A line break inside of a block is another character.
 */
export const END = '\n';
const SOFT_BREAK = '\v';

/** By name, as in the Text. Null removes one. */
export type TextAttrs = Readonly<Record<string, string | null>>;

/** Changes of the text. Several in a list happen one after the other. */
export type Edit =
  | { type: 'insert'; at: number; text: string; attrs: TextAttrs }
  | { type: 'delete'; at: number; length: number }
  /** With `replaces`, only what still has these values is changed. */
  | { type: 'style'; at: number; length: number; attrs: TextAttrs; replaces?: TextAttrs };

interface Run {
  text: string;
  attrs: Record<string, string>;
}

const TYPE = 'type';
/** Blocks and marks can have attributes of the same name. */
const BLOCK_PREFIX = 'attr:';
const MARK_PREFIX = 'mark:';

const withPrefix = (prefix: string, values: Readonly<Record<string, string>>) => (
  Object.fromEntries(Object.entries(values).map(([name, value]) => [prefix + name, value]))
);

const withoutPrefix = (prefix: string, values: Readonly<Record<string, string>>) => (
  Object.fromEntries(Object.entries(values).filter(([name]) => name.startsWith(prefix)).map(([name, value]) => [name.slice(prefix.length), value]))
);

export const markAttrs = (marks: Readonly<Record<string, string>>) => withPrefix(MARK_PREFIX, marks);
export const markName = (name: string) => MARK_PREFIX + name;
export const blockAttrs = ({ type, attrs }: Pick<Block, 'type' | 'attrs'>) => ({ ...withPrefix(BLOCK_PREFIX, attrs), [TYPE]: type });
/** Of the same length. Yorkie refuses half of an emoji. */
export const encodeText = (text: string) => text.split(END).join(SOFT_BREAK)
  .replace(/[\ud800-\udbff][\udc00-\udfff]|[\ud800-\udfff]/g, (match) => match.length === 2 ? match : '\ufffd');
const decodeText = (text: string) => text.split(SOFT_BREAK).join(END);

/**
 * Others can write any JSON. A string is stored without quotes if it is not JSON
 * itself, and to find that out is slow.
 */
function parseValue(stored: string): string | null {
  let value: unknown = stored;
  try {
    value = JSON.parse(stored);
  } catch (e) {
    // it is the string
  }
  return ['string', 'number', 'boolean'].includes(typeof value) ? String(value) : null;
}

/** A copy of what is in a Yorkie Text, that tells how to take an edit back. */
export class FlatText {
  private constructor(private runs: Run[]) {}

  static read(pieces: readonly Piece[]): FlatText {
    const known = new Map<string, string | null>();
    return new FlatText(pieces.map(({ value }) => {
      const attrs: [string, string][] = [];
      Object.entries(value.getAttributes()).forEach(([name, stored]) => {
        let parsed = known.get(stored);
        if (parsed === undefined) {
          parsed = parseValue(stored);
          known.set(stored, parsed);
        }
        if (parsed !== null) {
          attrs.push([name, parsed]);
        }
      });
      return { text: value.getContent(), attrs: Object.fromEntries(attrs) };
    }));
  }

  copy(): FlatText {
    return new FlatText([...this.runs]);
  }

  toString(): string {
    return this.runs.map(({ text }) => text).join('');
  }

  /**
   * As it is, not repaired. Text behind the last line break, whose own one was
   * deleted by somebody else, is a block without a type.
   */
  toDoc(): Doc {
    const blocks: Block[] = [];
    let inlines: Inline[] = [];
    this.runs.forEach(({ text, attrs }) => {
      text.split(END).forEach((part, idx) => {
        if (idx > 0) {
          blocks.push({ type: attrs[TYPE] || '', attrs: withoutPrefix(BLOCK_PREFIX, attrs), inlines: joinInlines(inlines) });
          inlines = [];
        }
        inlines.push({ text: decodeText(part), marks: withoutPrefix(MARK_PREFIX, attrs) });
      });
    });
    const rest = joinInlines(inlines);
    return { blocks: rest.length ? [...blocks, { type: '', attrs: {}, inlines: rest }] : blocks };
  }

  /** Changes the copy, and returns the edits that take it back. */
  apply(edit: Edit): Edit[] {
    const start = this.splitAt(edit.at);
    if (edit.type === 'insert') {
      const attrs = Object.entries(edit.attrs).filter((entry): entry is [string, string] => entry[1] !== null);
      this.runs.splice(start, 0, { text: edit.text, attrs: Object.fromEntries(attrs) });
      return [{ type: 'delete', at: edit.at, length: edit.text.length }];
    }
    const end = this.splitAt(edit.at + edit.length);
    let { at } = edit;
    const undo: Edit[] = [];
    let joined: Run['attrs'] = {};
    this.runs.slice(start, end).forEach(({ text, attrs }, idx) => {
      if (edit.type === 'delete') {
        const last = undo[undo.length - 1];
        if (last?.type === 'insert' && sameRecord(joined, attrs)) {
          last.text += text;
        } else {
          undo.push({ type: 'insert', at, text, attrs });
          joined = attrs;
        }
      } else {
        const before = Object.fromEntries(Object.keys(edit.attrs).map((name) => [name, attrs[name] ?? null]));
        undo.push({ type: 'style', at, length: text.length, attrs: before, replaces: edit.attrs });
        this.runs[start + idx] = {
          text,
          attrs: Object.fromEntries(Object.entries({ ...attrs, ...edit.attrs }).filter((entry): entry is [string, string] => entry[1] !== null)),
        };
      }
      at += text.length;
    });
    if (edit.type === 'delete') {
      this.runs.splice(start, end - start);
    }
    return undo;
  }

  /** The parts of a style that still replace what they were made for. */
  resolve(edit: Edit): Edit[] {
    if (edit.type !== 'style' || !edit.replaces) {
      return [edit];
    }
    const { replaces } = edit;
    let { at } = edit;
    return this.runs.slice(this.splitAt(at), this.splitAt(at + edit.length)).flatMap(({ text, attrs }): Edit[] => {
      const own = Object.entries(edit.attrs).filter(([name]) => (attrs[name] ?? null) === replaces[name]);
      at += text.length;
      return own.length ? [{ type: 'style', at: at - text.length, length: text.length, attrs: Object.fromEntries(own) }] : [];
    });
  }

  /** The index of the run that starts there. */
  private splitAt(at: number): number {
    let rest = at;
    for (let idx = 0; idx < this.runs.length; idx++) {
      const { text, attrs } = this.runs[idx];
      if (rest === 0) {
        return idx;
      }
      if (rest < text.length) {
        this.runs.splice(idx, 1, { text: text.slice(0, rest), attrs }, { text: text.slice(rest), attrs });
        return idx + 1;
      }
      rest -= text.length;
    }
    return this.runs.length;
  }
}

/** Yorkie runs out of stack if one edit deletes more than about 10,000 pieces of text. */
const MAX_DELETE = 4000;

/** Writes to the Text and to its copy. Returns the edits that take it back. */
export function writeEdits(text: Text, flat: FlatText, edits: readonly Edit[]): Edit[] {
  const undos: Edit[][] = [];
  edits.forEach((each) => flat.resolve(each).forEach((edit) => {
    if (edit.type === 'insert') {
      text.edit(edit.at, edit.at, edit.text, { ...edit.attrs });
    } else if (edit.type === 'delete') {
      for (let rest = edit.length; rest > 0; rest -= MAX_DELETE) {
        text.edit(edit.at, edit.at + Math.min(rest, MAX_DELETE), '');
      }
    } else {
      text.setStyle(edit.at, edit.at + edit.length, { ...edit.attrs });
    }
    undos.push(flat.apply(edit));
  }));
  return undos.reverse().flat();
}
