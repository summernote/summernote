import type Context from '../Context';
import type { Settings } from '../types';

/** Internet Explorer has the clipboard here. */
type IEWindow = Window & { clipboardData?: DataTransfer };

export default class Clipboard {
  context: Context;
  options: Settings;
  $editable: JQuery;

  constructor(context: Context) {
    this.context = context;
    this.options = context.options;
    this.$editable = context.layoutInfo.editable;
  }

  initialize() {
    this.$editable.on('paste', this.pasteByEvent.bind(this));
  }

  /**
   * paste by clipboard event
   *
   * @param {Event} event
   */
  pasteByEvent(event: JQuery.TriggeredEvent) {

    if (this.context.isDisabled()) {
      return;
    }
    const clipboardData = (event.originalEvent as ClipboardEvent).clipboardData;

    if (clipboardData && clipboardData.items && clipboardData.items.length) {
      const clipboardFiles = clipboardData.files;
      const clipboardText = clipboardData.getData('Text');

      // paste img file
      if (clipboardFiles.length > 0 && this.options.allowClipboardImagePasting) {
        this.context.invoke('editor.insertImagesOrCallback', clipboardFiles);
        event.preventDefault();
      }

      // paste text with maxTextLength check
      if (clipboardText.length > 0 && this.context.invoke('editor.isLimited', clipboardText.length)) {
        event.preventDefault();
      }
    } else if ((window as IEWindow).clipboardData) {
      // for IE
      let text = (window as IEWindow).clipboardData!.getData('text');
      if (this.context.invoke('editor.isLimited', text.length)) {
        event.preventDefault();
      }
    }

    // Call editor.afterCommand after proceeding default event handler
    setTimeout(() => {
      this.context.invoke('editor.afterCommand');
    }, 10);
  }
}
