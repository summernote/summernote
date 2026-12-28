import { discard } from '@summernote/core/contents';
import { hide, show } from '@summernote/core/css';
import { createElementFrom } from '@summernote/core/markup';
import { getHost } from '../host';
import type Context from '../Context';
import type { EventHandler, Settings } from '../types';
export default class Placeholder {
  context: Context;
  $editingArea: JQuery;
  options: Settings;
  events: Record<string, EventHandler>;
  $placeholder!: JQuery;

  constructor(context: Context) {
    this.context = context;

    this.$editingArea = context.layoutInfo.editingArea;
    this.options = context.options;

    if (this.options.inheritPlaceholder === true) {
      // get placeholder value from the original element
      this.options.placeholder = this.context.$note[0].getAttribute('placeholder') || this.options.placeholder;
    }

    this.events = {
      'summernote.init summernote.change': () => {
        this.update();
      },
      'summernote.codeview.toggled': () => {
        this.update();
      },
    };
  }

  shouldInitialize(): boolean {
    return !!this.options.placeholder;
  }

  initialize(): void {
    const placeholder = createElementFrom('<div class="note-placeholder"></div>');
    this.$placeholder = getHost().wrap(placeholder);
    getHost().on(placeholder, 'click', () => {
      this.context.invoke('focus');
    });
    // in this order, as scripts in the contents only run in the page
    this.$editingArea[0].insertBefore(placeholder, this.$editingArea[0].firstChild);
    getHost().setContents(placeholder, this.options.placeholder);

    this.update();
  }

  destroy(): void {
    discard([this.$placeholder[0]]);
  }

  update(): void {
    const isShow = !this.context.invoke('codeview.isActivated') && this.context.invoke('editor.isEmpty');
    (isShow ? show : hide)(this.$placeholder[0]);
  }
}
