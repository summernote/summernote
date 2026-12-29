import { describe, expect, it } from 'vitest';
import { applyOp, blockLength, blockText, endOfChange, mapPoint, mapPointByDiff, sameRecord } from '@summernote/collab/doc';
import { fromHTML, toHTML } from '@summernote/collab/html';
import { repair, repairOps } from '@summernote/collab/repair';
import { basicSchema, Schema } from '@summernote/collab/schema';

const RUNS = 500;

const article = new Schema({
  name: 'article',
  version: 1,
  firstBlock: 'title',
  defaultBlock: 'paragraph',
  blocks: {
    title: { tag: 'h1', marks: [], next: 'paragraph' },
    paragraph: { tag: 'p' },
    heading: basicSchema.spec.blocks.heading,
    listItem: basicSchema.spec.blocks.listItem,
    code: { tag: 'pre', marks: [] },
  },
  marks: basicSchema.spec.marks,
});

/** mulberry32 */
function createRandom(seed) {
  let state = seed;
  const next = () => {
    state = (state + 0x6D2B79F5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (max) => Math.floor(next() * (max + 1));
  const pick = (list) => list[int(list.length - 1)];
  return { int, pick, chance: (rate) => next() < rate, list: (max, create) => Array.from({ length: int(max) }, create) };
}

const TYPES = ['title', 'paragraph', 'heading', 'listItem', 'code', 'table', 'constructor', '__proto__'];
const MARKS = [['bold', 'true'], ['bold', 'yes'], ['italic', 'true'], ['underline', 'true'], ['link', '/a?b&"c"'],
  ['link', 'https://example.com'], ['link', 'javascript:alert(1)'], ['blink', 'true'], ['toString', 'true'], ['__proto__', 'true']];
const ATTRS = [['level', '0'], ['level', '1'], ['level', '3'], ['level', '7'], ['level', '99'], ['kind', 'ordered'], ['kind', 'x'], ['constructor', 'x']];
const TEXTS = ['a', 'bc', ' ', '  ', '\n', '\t', '<b>', '&amp;', '"', '한글', '😀', '\u00a0', ''];

const randomMarks = (random) => Object.fromEntries(random.list(3, () => random.pick(MARKS)));
const randomBlock = (random) => ({
  type: random.pick(TYPES),
  attrs: Object.fromEntries(random.list(3, () => random.pick(ATTRS))),
  inlines: random.list(5, () => ({ text: random.list(3, () => random.pick(TEXTS)).join(''), marks: randomMarks(random) })),
});
const randomDoc = (random) => ({ blocks: random.list(6, () => randomBlock(random)) });

function expectCanonical(doc) {
  doc.blocks.forEach(({ inlines }) => inlines.forEach((inline, idx) => {
    expect(inline.text).not.toBe('');
    expect(idx > 0 && sameRecord(inline.marks, inlines[idx - 1].marks)).toBe(false);
  }));
}

function expectValid(schema, doc) {
  expect(doc.blocks.length).toBeGreaterThan(0);
  doc.blocks.forEach(({ type, attrs, inlines }, index) => {
    expect(Object.keys(schema.spec.blocks)).toContain(type);
    if (schema.spec.firstBlock) {
      expect(type === schema.spec.firstBlock).toBe(index === 0);
    }
    expect(attrs).toEqual(schema.cleanAttrs(type, attrs));
    inlines.forEach(({ marks }) => expect(marks).toEqual(schema.cleanMarks(type, marks)));
  });
  expectCanonical(doc);
}

/** Every character is another one, so that it can be found again. */
function createUniqueText() {
  let code = 0x4E00;
  return (length) => Array.from({ length }, () => String.fromCharCode(code++)).join('');
}

function randomOp(random, doc, text) {
  const block = random.int(doc.blocks.length - 1);
  const length = blockLength(doc.blocks[block]);
  const offset = random.int(length);
  const from = random.int(offset);
  const newBlock = () => ({
    ...basicSchema.createBlock(random.pick(['paragraph', 'heading'])),
    inlines: random.list(3, () => ({ text: text(random.int(3)), marks: random.pick([{}, { italic: 'true' }]) })),
  });
  const type = random.pick(['insertText', 'deleteText', 'setMark', 'splitBlock', 'mergeBlock', 'setBlock', 'insertBlocks', 'deleteBlocks']);
  switch (type) {
    case 'insertText':
      return { type, at: { block, offset }, text: text(random.int(3)), marks: random.pick([{}, { bold: 'true' }]) };
    case 'deleteText':
      return { type, block, from, to: offset };
    case 'setMark':
      return { type, block, from, to: offset, name: random.pick(['bold', 'italic']), value: random.pick(['true', null]) };
    case 'splitBlock':
      return { type, at: { block, offset } };
    case 'mergeBlock':
      return block + 1 < doc.blocks.length ? { type, block } : { type: 'splitBlock', at: { block, offset } };
    case 'setBlock':
      return { type, block, blockType: 'heading', attrs: { level: '2' } };
    case 'insertBlocks':
      return { type, index: random.int(doc.blocks.length), blocks: random.list(3, newBlock) };
    default:
      return { type, index: block, count: random.int(Math.min(doc.blocks.length - block, doc.blocks.length - 1)) };
  }
}

function expectInside(doc, { block, offset }) {
  expect(Number.isInteger(block) && block >= 0 && block < doc.blocks.length).toBe(true);
  expect(Number.isInteger(offset) && offset >= 0 && offset <= blockLength(doc.blocks[block])).toBe(true);
}

const allPoints = (doc) => doc.blocks.flatMap((item, block) => (
  Array.from({ length: blockLength(item) + 1 }, (_, offset) => ({ block, offset }))
));
const around = (doc, { block, offset }) => {
  const text = blockText(doc.blocks[block]);
  return { left: text[offset - 1], right: text[offset] };
};

describe('collab model', () => {
  [basicSchema, article].forEach((schema) => {
    describe(`with the schema ${schema.spec.name}`, () => {
      it('should repair any document and keep its text', () => {
        for (let seed = 0; seed < RUNS; seed++) {
          const doc = randomDoc(createRandom(seed));
          const repaired = repair(schema, doc);
          expectValid(schema, repaired);
          expect(repairOps(schema, repaired)).toEqual([]);
          expect(repair(schema, repaired)).toBe(repaired);
          expect(repaired.blocks.map(blockText)).toEqual(doc.blocks.length ? doc.blocks.map(blockText) : ['']);

          const part = repair(schema, doc, true);
          expect(part.blocks.map(blockText)).toEqual(doc.blocks.map(blockText));
          expect(part.blocks.some(({ type }) => type === schema.spec.firstBlock || !schema.block(type))).toBe(false);
          expect(repairOps(schema, part, true)).toEqual([]);
        }
      });

      it('should read the HTML that it wrote', () => {
        for (let seed = 0; seed < RUNS; seed++) {
          const doc = repair(schema, randomDoc(createRandom(seed)));
          expect(fromHTML(schema, toHTML(schema, doc)), `seed ${seed}: ${toHTML(schema, doc)}`).toEqual(doc);
        }
      });
    });
  });

  it('should keep blocks that need no repair', () => {
    const valid = basicSchema.createBlock();
    const doc = repair(basicSchema, { blocks: [valid, { ...valid, inlines: [{ text: '', marks: {} }] }] });
    expect(doc.blocks[0]).toBe(valid);
    expect(doc.blocks[1]).toEqual(valid);
  });

  it('should apply operations and map points', () => {
    for (let seed = 0; seed < RUNS; seed++) {
      const random = createRandom(seed);
      const text = createUniqueText();
      let doc = { blocks: [{ ...basicSchema.createBlock(), inlines: [{ text: text(5), marks: {} }] }] };
      for (let step = 0; step < 10; step++) {
        const op = randomOp(random, doc, text);
        const before = doc;
        doc = applyOp(before, op);
        expectCanonical(doc);
        const all = doc.blocks.map(blockText).join('');
        allPoints(before).forEach((point) => {
          const message = `seed ${seed}, ${JSON.stringify(op)}, ${JSON.stringify(point)}`;
          const mapped = mapPoint(before, op, point);
          expectInside(doc, mapped);
          const { left, right } = around(before, point);
          const isAtPoint = op.at && op.at.block === point.block && op.at.offset === point.offset;
          if (right && all.includes(right)) {
            expect(around(doc, mapped).right, message).toBe(right);
          }
          if (left && all.includes(left) && !isAtPoint) {
            expect(around(doc, mapped).left, message).toBe(left);
          }

          const byDiff = mapPointByDiff(before, doc, point);
          expectInside(doc, byDiff);
          expect(mapPointByDiff(before, before, point)).toEqual(point);
        });
        expectInside(doc, endOfChange(before, doc));
      }
    }
  });

  it('should map a point in deleted blocks to where they were, also after a merge', () => {
    const block = (text) => ({ ...basicSchema.createBlock(), inlines: [{ text, marks: {} }] });
    const doc = { blocks: [block('ab'), block('x'), block('cd')] };
    const remove = { type: 'deleteBlocks', index: 1, count: 1 };
    const point = mapPoint(doc, remove, { block: 1, offset: 1 });
    expect(mapPoint(applyOp(doc, remove), { type: 'mergeBlock', block: 0 }, point)).toEqual({ block: 0, offset: 2 });
  });

  it('should not put the caret into a character', () => {
    // both end with the same half
    const doc = (text) => ({ blocks: [{ ...basicSchema.createBlock(), inlines: [{ text, marks: {} }] }] });
    expect(endOfChange(doc('\u{1F600}'), doc('\u{1FA00}'))).toEqual({ block: 0, offset: 2 });
    expect(endOfChange(doc('\u{1F600}'), doc('\u{1F601}\u{1F600}'))).toEqual({ block: 0, offset: 4 });
  });
});
