import { blockLength, blockText, applyOp } from '@summernote/collab/doc';

/** Numbers that are the same for the same seed (mulberry32). */
export function createRandom(seed) {
  let state = seed;
  const next = () => {
    state = (state + 0x6D2B79F5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (max) => Math.floor(next() * max);
  return { int, pick: (items) => items[int(items.length)], chance: (value) => next() < value };
}

const marks = [{}, { bold: 'true' }, { italic: 'true' }, { bold: 'true', link: 'https://a.io' }];
const texts = ['x', 'yz', ' ', '\u{1F600}', '한', 'a\nb'];
const blockTypes = [
  ['paragraph', {}],
  ['heading', { level: '2' }],
  ['listItem', { kind: 'bullet', level: '1' }],
  ['listItem', { kind: 'ordered', level: '0' }],
];

export const kinds = ['insertText', 'deleteText', 'setMark', 'splitBlock', 'mergeBlock', 'setBlock', 'insertBlocks', 'deleteBlocks'];

/** An operation that fits the document, or null if there is none of this kind. */
export function randomOp(random, doc, kind) {
  const block = random.int(doc.blocks.length);
  const length = blockLength(doc.blocks[block]);
  const text = blockText(doc.blocks[block]);
  // not in the middle of a surrogate pair
  const offset = () => {
    const at = random.int(length + 1);
    return /[\udc00-\udfff]/.test(text.charAt(at)) ? at - 1 : at;
  };
  const [from, to] = [offset(), offset()].sort((a, b) => a - b);
  switch (kind) {
    case 'insertText':
      return { type: kind, at: { block, offset: from }, text: random.pick(texts), marks: random.pick(marks) };
    case 'deleteText':
      return from < to ? { type: kind, block, from, to } : null;
    case 'setMark': {
      const [name, value] = random.pick([['bold', 'true'], ['bold', null], ['italic', 'true'], ['link', 'https://b.io']]);
      return from < to ? { type: kind, block, from, to, name, value } : null;
    }
    case 'splitBlock':
      return { type: kind, at: { block, offset: from } };
    case 'mergeBlock':
      return block + 1 < doc.blocks.length ? { type: kind, block } : null;
    case 'setBlock': {
      const [blockType, attrs] = random.pick(blockTypes);
      return { type: kind, block, blockType, attrs };
    }
    case 'insertBlocks':
      return { type: kind, index: random.int(doc.blocks.length + 1), blocks: [
        { type: 'paragraph', attrs: {}, inlines: random.chance(0.5) ? [{ text: 'new', marks: random.pick(marks) }] : [] },
        { type: 'heading', attrs: { level: '1' }, inlines: [{ text: 'b', marks: {} }, { text: 'c', marks: { italic: 'true' } }] },
      ].slice(random.int(2)) };
    case 'deleteBlocks': {
      const count = 1 + random.int(Math.min(2, doc.blocks.length - block));
      return count < doc.blocks.length ? { type: kind, index: block, count } : null;
    }
  }
}

/** Operations of which each fits the document after the one before. */
export function randomOps(random, doc, count, from = kinds) {
  const ops = [];
  let current = doc;
  for (let tries = 0; ops.length < count; tries++) {
    // most of what people do is typing, which also fits when nothing else does
    const isTyping = tries > 20 || (random.chance(0.4) && from.includes('insertText'));
    const op = randomOp(random, current, isTyping ? 'insertText' : random.pick(from));
    if (op) {
      ops.push(op);
      current = applyOp(current, op);
    }
  }
  return ops;
}
