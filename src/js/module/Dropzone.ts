import $ from 'jquery';
import sanitize from '../core/sanitize';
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
    this.$eventListener = $(document);
    this.$editor = context.layoutInfo.editor;
    this.$editable = context.layoutInfo.editable;
    this.options = context.options;
    this.lang = this.options.langInfo;
    this.documentEventHandlers = {};
    this.ownDragHandler = null;

    this.$dropzone = $([
      '<div class="note-dropzone">',
        '<div class="note-dropzone-message"></div>',
      '</div>',
    ].join('')).prependTo(this.$editor);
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
    this.$eventListener = $(editingArea);
    this.$eventListener.on('dragover', this.documentEventHandlers.onDragover)
      .on('drop', this.documentEventHandlers.onDrop);
  }

  /**
   * attach Drag and Drop Events
   */
  attachDragAndDropEvent() {
    let collection: JQuery = $();
    const $dropzoneMessage = this.$dropzone.find('.note-dropzone-message');

    this.documentEventHandlers.onDragenter = (e) => {
      const isCodeview = this.context.invoke('codeview.isActivated');
      const hasEditorSize = this.$editor.width()! > 0 && this.$editor.height()! > 0;
      if (!isCodeview && !collection.length && hasEditorSize) {
        this.$editor.addClass('dragover');
        this.$dropzone.width(this.$editor.width()!);
        this.$dropzone.height(this.$editor.height()!);
        $dropzoneMessage.text(this.lang.image.dragImageHere);
      }
      collection = collection.add(e.target);
    };

    this.documentEventHandlers.onDragleave = (e) => {
      collection = collection.not(e.target);

      // If nodeName is BODY, then just make it over (fix for IE)
      if (!collection.length || e.target.nodeName === 'BODY') {
        collection = $();
        this.$editor.removeClass('dragover');
      }
    };

    this.documentEventHandlers.onDrop = () => {
      collection = $();
      this.$editor.removeClass('dragover');
    };

    // show dropzone on dragenter when dragging a object to document
    // -but only if the editor is visible, i.e. has a positive width and height
    this.$eventListener.on('dragenter', this.documentEventHandlers.onDragenter)
      .on('dragleave', this.documentEventHandlers.onDragleave)
      .on('drop', this.documentEventHandlers.onDrop);

    // change dropzone's message on hover.
    this.$dropzone.on('dragenter', () => {
      this.$dropzone.addClass('hover');
      $dropzoneMessage.text(this.lang.image.dropImage);
    }).on('dragleave', () => {
      this.$dropzone.removeClass('hover');
      $dropzoneMessage.text(this.lang.image.dragImageHere);
    });

    // attach dropImage
    this.$dropzone.on('drop', (event) => {
      const dataTransfer = (event.originalEvent as DragEvent).dataTransfer;

      // stop the browser from opening the dropped content
      event.preventDefault();

      if (this.context.isDisabled()) {
        return;
      }

      if (dataTransfer && dataTransfer.files && dataTransfer.files.length) {
        this.$editable.trigger('focus');
        this.context.invoke('editor.insertImagesOrCallback', dataTransfer.files);
      } else {
        this.insertContents(dataTransfer!);
      }
    }).on('dragover', false); // prevent default dragover event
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
      this.$eventListener.off(key.slice(2).toLowerCase(), this.documentEventHandlers[key]);
    });
    this.documentEventHandlers = {};
    if (this.ownDragHandler) {
      const editingArea = this.context.layoutInfo.editingArea[0];
      editingArea.removeEventListener('dragstart', this.ownDragHandler, true);
      editingArea.removeEventListener('dragend', this.ownDragHandler, true);
      this.ownDragHandler = null;
    }
    this.$dropzone.remove();
  }
}
