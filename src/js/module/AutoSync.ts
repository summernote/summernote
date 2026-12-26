import dom from '../core/dom';
import type Context from '../Context';
import type { EventHandler } from '../types';

/**
 * textarea auto sync.
 */
export default class AutoSync {
  $note: JQuery;
  events: Record<string, EventHandler>;

  constructor(context: Context) {
    this.$note = context.layoutInfo.note;
    this.events = {
      'summernote.change': () => {
        this.$note.val(context.invoke('code'));
      },
    };
  }

  shouldInitialize(): boolean {
    return dom.isTextarea(this.$note[0]);
  }
}
