import { discard } from '@summernote/core/contents';
import { heightOf, setHeight, setWidth, widthOf } from '@summernote/core/geometry';
import { createElementFrom } from '@summernote/core/markup';
import sanitize from '@summernote/core/sanitize';
import { getHost } from '../host';
import type Context from '../Context';
import type { LangInfo, Settings } from '../types';

export default class Dropzone {
  context: Context;
  $eventListener: JQuery<Document | HTMLElement>;
  $editor: JQuery;
  $editable: JQuery;
  options: Settings;
  lang: LangInfo;
  documentEventHandlers: Record<string, (event: JQuery.TriggeredEvent) => void>;
  $dropzone: JQuery;
  ownDragHandler: ((event: Event) => void) | null;

  constructor(context: Context) {
    this.context = context;
    this.$eventListener = getHost().wrap(document);
    this.$editor = context.layoutInfo.editor;
    this.$editable = context.layoutInfo.editable;
    this.options = context.options;
    this.lang = this.options.langInfo;
    this.documentEventHandlers = {};
    this.ownDragHandler = null;

    const dropzone = createElementFrom([
      '<div class="note-dropzone">',
        '<div class="note-dropzone-message"></div>',
      '</div>',
    ].join(''));
    this.$editor[0].insertBefore(dropzone, this.$editor[0].firstChild);
    this.$dropzone = getHost().wrap(dropzone);
  }

  /**
   * attach Drag and Drop Events
   */
  initialize() {
    if (!this.options.disableDragAndDrop) {
      this.attachDragAndDropEvent();
      return;
    }

    // Keep the browser from inserting or opening what is dropped on the contents,
    // unless it comes from there: a selection can still be moved.
    const editingArea = this.context.layoutInfo.editingArea[0];
    let ownDrag: Event | null = null;

    // while capturing, as the page may stop the event further inside
    this.ownDragHandler = (event) => {
      ownDrag = event.type === 'dragstart' ? event : null;
    };
    editingArea.addEventListener('dragstart', this.ownDragHandler, true);
    editingArea.addEventListener('dragend', this.ownDragHandler, true);

    const refuse = (e: JQuery.TriggeredEvent) => {
      // There is no dragend after a dragstart that the page prevented, or if the
      // drop took all of the dragged text out of the editor.
      const isOwn = ownDrag && !ownDrag.defaultPrevented && editingArea.contains(ownDrag.target as Node);
      if (!isOwn && !this.context.invoke('codeview.isActivated')) {
        e.preventDefault();
      }
    };
    // Where nothing can be typed, as on the placeholder, a drop only comes after
    // a prevented dragover. The dropEffect stays as it is: "none" would take the
    // drop away from the handlers of the page as well.
    this.documentEventHandlers.onDragover = refuse;
    this.documentEventHandlers.onDrop = refuse;

    // do not consider outside of the contents
    this.$eventListener = getHost().wrap(editingArea);
    getHost().on(this.$eventListener, 'dragover', this.documentEventHandlers.onDragover);
    getHost().on(this.$eventListener, 'drop', this.documentEventHandlers.onDrop);
  }

  /**
   * attach Drag and Drop Events
   */
  attachDragAndDropEvent() {
    const editor = this.$editor[0];
    const dropzone = this.$dropzone[0];
    const message = dropzone.querySelector('.note-dropzone-message');
    // what the drag is over: it enters a node before it leaves the last one
    const targets = new Set<EventTarget>();

    // A site may have replaced the message, and a language may lack the text.
    const setMessage = (text: string | undefined) => {
      if (message && text !== undefined) {
        message.textContent = text;
      }
    };

    this.documentEventHandlers.onDragenter = (e) => {
      const isCodeview = this.context.invoke('codeview.isActivated');
      const hasEditorSize = widthOf(editor) > 0 && heightOf(editor) > 0;
      if (!isCodeview && !targets.size && hasEditorSize) {
        editor.classList.add('dragover');
        setWidth(dropzone, widthOf(editor));
        setHeight(dropzone, heightOf(editor));
        setMessage(this.lang.image.dragImageHere);
      }
      targets.add(e.target);
    };

    this.documentEventHandlers.onDragleave = (e) => {
      targets.delete(e.target);

      // If nodeName is BODY, then just make it over (fix for IE)
      if (!targets.size || e.target.nodeName === 'BODY') {
        targets.clear();
        editor.classList.remove('dragover');
      }
    };

    this.documentEventHandlers.onDrop = () => {
      targets.clear();
      editor.classList.remove('dragover');
    };

    // show dropzone on dragenter when dragging a object to document
    // -but only if the editor is visible, i.e. has a positive width and height
    getHost().on(this.$eventListener, 'dragenter', this.documentEventHandlers.onDragenter);
    getHost().on(this.$eventListener, 'dragleave', this.documentEventHandlers.onDragleave);
    getHost().on(this.$eventListener, 'drop', this.documentEventHandlers.onDrop);

    // change dropzone's message on hover.
    getHost().on(dropzone, 'dragenter', () => {
      dropzone.classList.add('hover');
      setMessage(this.lang.image.dropImage);
    });
    getHost().on(dropzone, 'dragleave', () => {
      dropzone.classList.remove('hover');
      setMessage(this.lang.image.dragImageHere);
    });

    // attach dropImage
    getHost().on(dropzone, 'drop', (event) => {
      const dataTransfer = (event.originalEvent as DragEvent).dataTransfer;

      // stop the browser from opening the dropped content
      event.preventDefault();

      if (this.context.isDisabled()) {
        return;
      }

      if (dataTransfer && dataTransfer.files && dataTransfer.files.length) {
        getHost().trigger(this.$editable, 'focus');
        this.context.invoke('editor.insertImagesOrCallback', dataTransfer.files);
      } else {
        this.insertContents(dataTransfer!);
      }
    });
    getHost().on(dropzone, 'dragover', () => false); // prevent default dragover event
  }

  /**
   * The types are alternatives of the same content, so insert only one: the
   * richest that fits. Other types are not meant to be inserted.
   *
   * @param {DataTransfer} dataTransfer
   */
  insertContents(dataTransfer: DataTransfer) {
    const fits = (data: string) => data && !this.context.invoke('editor.isLimited', data.length);

    const markup = dataTransfer.getData('text/html');
    if (fits(markup)) {
      const contents = this.sanitize(markup);
      if (contents.hasChildNodes()) {
        this.context.invoke('editor.insertContents', contents);
        return;
      }
    }

    const text = ['text/plain', 'text/uri-list'].map((type) => dataTransfer.getData(type)).find(fits);
    if (text) {
      this.context.invoke('editor.pasteText', text.replace(/\r\n?/g, '\n').replace(/\n+$/, ''));
    }
  }

  /**
   * Dropped HTML may come from any page or application, and unlike its own drop
   * or paste, the browser does not sanitize what a script inserts.
   *
   * @param {String} markup
   * @return {HTMLElement}
   */
  sanitize(markup: string): HTMLElement {
    // The filter of the code view may be customized, so it applies here as well.
    // It edits a string, which can turn an attribute into markup: sanitize last.
    return sanitize(this.context.invoke('codeview.purify', sanitize(markup).innerHTML));
  }

  destroy() {
    Object.keys(this.documentEventHandlers).forEach((key) => {
      getHost().off(this.$eventListener, key.slice(2).toLowerCase(), this.documentEventHandlers[key]);
    });
    this.documentEventHandlers = {};
    if (this.ownDragHandler) {
      const editingArea = this.context.layoutInfo.editingArea[0];
      editingArea.removeEventListener('dragstart', this.ownDragHandler, true);
      editingArea.removeEventListener('dragend', this.ownDragHandler, true);
      this.ownDragHandler = null;
    }
    discard([this.$dropzone[0]]);
  }
}
