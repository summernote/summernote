import $ from 'jquery';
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
      this.options.placeholder = this.context.$note.attr('placeholder') || this.options.placeholder;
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
    this.$placeholder = $('<div class="note-placeholder"></div>');
    this.$placeholder.on('click', () => {
      this.context.invoke('focus');
    }).html(this.options.placeholder!).prependTo(this.$editingArea);

    this.update();
  }

  destroy(): void {
    this.$placeholder.remove();
  }

  update(): void {
    const isShow = !this.context.invoke('codeview.isActivated') && this.context.invoke('editor.isEmpty');
    this.$placeholder.toggle(isShow);
  }
}
