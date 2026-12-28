import env from '@summernote/core/env';
import cleanOffice, { cleanPage } from '@summernote/core/cleanPaste';
import { findLineStart, watchLineEnd } from '@summernote/core/lineEnd';
import { getHost } from '../host';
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
    getHost().on(this.$editable[0], 'paste', this.pasteByEvent.bind(this));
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
      const hasImage = clipboardFiles.length > 0 && this.options.allowClipboardImagePasting;

      // onPaste ran before this, and may have pasted in its own way
      const isPrevented = (event.originalEvent as ClipboardEvent).defaultPrevented;
      if (!isPrevented) {
        const contents = this.options.cleanPaste && this.clean(clipboardData.getData('text/html'), hasImage);
        if (contents) {
          event.preventDefault();
          if (contents.hasChildNodes()) {
            this.context.invoke('editor.pasteContents', contents);
          }
          return;
        }
      }

      // paste img file
      if (hasImage && !isPrevented) {
        this.context.invoke('editor.insertImagesOrCallback', clipboardFiles);
        event.preventDefault();
      }

      // paste text with maxTextLength check
      const added = clipboardText.length - (this.context.invoke('cellSelection.getTextLength') || 0);
      if (clipboardText.length > 0 && this.context.invoke('editor.isLimited', added)) {
        event.preventDefault();
      } else if (!isPrevented && !hasImage) {
        this.context.invoke('cellSelection.replace');
        const copied = findLineStart(clipboardData.getData('text/html'));
        if (copied) {
          const removeLine = watchLineEnd(this.$editable[0], copied === 'paragraph');
          getHost().off(this.$editable[0], 'input.lineEnd');
          getHost().one(this.$editable[0], 'input.lineEnd', () => {
            removeLine();
            this.context.invoke('editor.setLastRange');
          });
        }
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
      getHost().off(this.$editable[0], 'input.lineEnd'); // nothing was pasted
      this.context.invoke('editor.afterCommand');
    }, 10);
  }

  /**
   * @param {String} markup
   * @param {Boolean} hasImage - whether there is an image to paste instead
   * @return {HTMLElement|null} contents to insert, or null to go on as if there
   *   was no markup
   */
  clean(markup: string, hasImage: boolean): HTMLElement | null {
    if (!markup) {
      return null;
    }
    const contents = cleanOffice(markup);
    if (contents) {
      // Office applications also offer a picture of what is copied. Use it only
      // for a picture, which the markup has by a name on the disk of the user.
      return hasImage && !contents.textContent!.trim() && !contents.querySelector('table, hr') ? null : contents;
    }
    // Browsers paste no scripts, but Firefox pastes style sheets, which apply to
    // the whole page.
    return env.isFF && !hasImage && /<style/i.test(markup) ? cleanPage(markup) : null;
  }
}
