import { blockLength } from '../doc';
import type { Block, Doc, Op } from '../types';
import { blockAttrs, encodeText, END, markAttrs, markName } from './FlatText';
import type { Edit, TextAttrs } from './FlatText';

/** Where the text of a block starts. */
export function startOfBlock(doc: Doc, block: number): number {
  return doc.blocks.slice(0, block).reduce((sum, each) => sum + blockLength(each) + 1, 0);
}

function changedAttrs(before: TextAttrs, after: TextAttrs): TextAttrs {
  return Object.fromEntries([...new Set([...Object.keys(before), ...Object.keys(after)])]
    .map((name) => [name, after[name] ?? null] as const)
    .filter(([name, value]) => value !== (before[name] ?? null)));
}

/** What an operation changes in the text of a document. */
export function toEdits(doc: Doc, op: Op): Edit[] {
  const endOf = (block: number) => startOfBlock(doc, block) + blockLength(doc.blocks[block]);
  const setBlock = (block: number, next: Pick<Block, 'type' | 'attrs'>): Edit[] => {
    const attrs = changedAttrs(blockAttrs(doc.blocks[block]), blockAttrs(next));
    return Object.keys(attrs).length ? [{ type: 'style', at: endOf(block), length: 1, attrs }] : [];
  };

  switch (op.type) {
    case 'insertText':
      return op.text ? [{ type: 'insert', at: startOfBlock(doc, op.at.block) + op.at.offset, text: encodeText(op.text), attrs: markAttrs(op.marks) }] : [];
    case 'deleteText':
      return op.from < op.to ? [{ type: 'delete', at: startOfBlock(doc, op.block) + op.from, length: op.to - op.from }] : [];
    case 'setMark':
      return op.from < op.to ? [{
        type: 'style',
        at: startOfBlock(doc, op.block) + op.from,
        length: op.to - op.from,
        attrs: { [markName(op.name)]: op.value },
      }] : [];
    case 'splitBlock': {
      const { block, offset } = op.at;
      // At the end, the new line goes behind the line break of the block. What
      // somebody else types at the end meanwhile then stays in the block.
      const at = offset === blockLength(doc.blocks[block]) ? endOf(block) + 1 : startOfBlock(doc, block) + offset;
      return [{ type: 'insert', at, text: END, attrs: blockAttrs(doc.blocks[block]) }];
    }
    case 'mergeBlock':
      // the line break that is left is the one of the second block
      return [...setBlock(op.block + 1, doc.blocks[op.block]), { type: 'delete', at: endOf(op.block), length: 1 }];
    case 'setBlock':
      return setBlock(op.block, { type: op.blockType, attrs: op.attrs });
    case 'insertBlocks': {
      let at = startOfBlock(doc, op.index);
      return op.blocks.flatMap((block) => [
        ...block.inlines.filter(({ text }) => text).map(({ text, marks }) => ({ text: encodeText(text), attrs: markAttrs(marks) })),
        { text: END, attrs: blockAttrs(block) },
      ]).map((run) => {
        at += run.text.length;
        return { type: 'insert', at: at - run.text.length, ...run };
      });
    }
    case 'deleteBlocks': {
      const at = startOfBlock(doc, op.index);
      return op.count ? [{ type: 'delete', at, length: startOfBlock(doc, op.index + op.count) - at }] : [];
    }
  }
}
