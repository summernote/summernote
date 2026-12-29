import { applyOps, blockLength, joinInlines, sameRecord } from './doc';
import type { Schema } from './schema';
import type { Block, Doc, Op } from './types';

/**
 * The operations that make a document valid. Changes that are valid on their own
 * can break the rules of the schema once they are merged. The result depends on
 * nothing but the document, so every client gets the same. A fragment is a part of
 * a document: it can be empty, and none of its blocks is the first one.
 */
export function repairOps(schema: Schema, doc: Doc, isFragment = false): Op[] {
  const { defaultBlock, firstBlock } = schema.spec;
  if (!doc.blocks.length) {
    return isFragment ? [] : [{ type: 'insertBlocks', index: 0, blocks: [schema.createBlock(firstBlock)] }];
  }
  return doc.blocks.flatMap((block, index) => {
    const ops: Op[] = [];
    let blockType = schema.block(block.type) ? block.type : defaultBlock;
    const isFirst = index === 0 && !isFragment;
    if (firstBlock && isFirst !== (blockType === firstBlock)) {
      blockType = isFirst ? firstBlock : defaultBlock;
    }
    const attrs = schema.cleanAttrs(blockType, block.attrs);
    if (blockType !== block.type || !sameRecord(attrs, block.attrs)) {
      ops.push({ type: 'setBlock', block: index, blockType, attrs });
    }
    let from = 0;
    block.inlines.forEach(({ text, marks }) => {
      Object.entries(marks).filter(([name, value]) => !schema.allowsMark(blockType, name, value)).forEach(([name]) => {
        ops.push({ type: 'setMark', block: index, from, to: from + text.length, name, value: null });
      });
      from += text.length;
    });
    return ops;
  });
}

function isCanonical({ inlines }: Block): boolean {
  return inlines.every(({ text, marks }, idx) => text && (!idx || !sameRecord(marks, inlines[idx - 1].marks)));
}

export function repair(schema: Schema, doc: Doc, isFragment = false): Doc {
  const { blocks } = applyOps(doc, repairOps(schema, doc, isFragment));
  if (blocks.every(isCanonical)) {
    return blocks === doc.blocks ? doc : { blocks };
  }
  return { blocks: blocks.map((block) => isCanonical(block) ? block : { ...block, inlines: joinInlines(block.inlines) }) };
}

export function isEmptyDoc(doc: Doc): boolean {
  return doc.blocks.length === 1 && blockLength(doc.blocks[0]) === 0;
}
