import { Editor } from '../Editor';
import { MemoryStore } from '../MemoryStore';
import type { Op } from '../types';

class RecordingStore extends MemoryStore {
  readonly ops: Op[] = [];

  apply(ops: readonly Op[]): void {
    super.apply(ops);
    this.ops.push(...ops);
  }
}

/** Runs several commands on a copy, and dispatches what they did as one undo step. */
export function runAsOneStep(editor: Editor, run: (copy: Editor) => void): void {
  const { schema, state } = editor;
  const store = new RecordingStore(schema, state.doc);
  const copy = new Editor(schema, store);
  copy.dispatch({ selection: state.selection, storedMarks: state.storedMarks });
  run(copy);
  copy.destroy();
  editor.dispatch({ ops: store.ops, selection: copy.state.selection, storedMarks: copy.state.storedMarks });
}
