import env from '@summernote/core/env';
import key from '@summernote/core/key';
import { discard, setValue } from '@summernote/core/contents';
import { find, getValue, setValues } from '../elements';
import { getHost } from '../host';
import type Context from '../Context';
import type { LangInfo, Settings, UI } from '../types';

export default class ImageDialog {
  context: Context;
  ui: UI;
  $body: JQuery;
  $editor: JQuery;
  options: Settings;
  lang: LangInfo;
  $dialog!: JQuery;

  constructor(context: Context) {
    this.context = context;
    this.ui = context.ui || getHost().statics.ui;
    this.$body = getHost().wrap(document.body);
    this.$editor = context.layoutInfo.editor;
    this.options = context.options;
    this.lang = this.options.langInfo;
  }

  initialize(): void {
    let imageLimitation = '';
    if (this.options.maximumImageFileSize) {
      const unit = Math.floor(Math.log(this.options.maximumImageFileSize) / Math.log(1024));
      const readableSize = (this.options.maximumImageFileSize / Math.pow(1024, unit)).toFixed(2) as unknown as number * 1 +
                         ' ' + ' KMGTP'[unit] + 'B';
      imageLimitation = `<small>${this.lang.image.maximumFileSize + ' : ' + readableSize}</small>`;
    }

    const $container = this.options.dialogsInBody ? this.$body : this.options.container;
    const body = [
      '<div class="form-group note-form-group note-group-select-from-files">',
        '<label for="note-dialog-image-file-' + this.options.id + '" class="note-form-label">' + this.lang.image.selectFromFiles + '</label>',
        '<input id="note-dialog-image-file-' + this.options.id + '" class="note-image-input form-control-file note-form-control note-input" ',
        ' type="file" name="files" accept="'+this.options.acceptImageFileTypes+'" multiple="multiple"/>',
        imageLimitation,
      '</div>',
      '<div class="form-group note-group-image-url">',
        '<label for="note-dialog-image-url-' + this.options.id + '" class="note-form-label">' + this.lang.image.url + '</label>',
        '<input id="note-dialog-image-url-' + this.options.id + '" class="note-image-url form-control note-form-control note-input" type="text"/>',
      '</div>',
    ].join('');
    const buttonClass = 'btn btn-primary note-btn note-btn-primary note-image-btn';
    const footer = `<button type="button" class="${buttonClass}" disabled>${this.lang.image.insert}</button>`;

    const $dialog = this.ui.dialog({
      title: this.lang.image.insert,
      fade: this.options.dialogsFade,
      body: body,
      footer: footer,
      lang: this.lang,
    }).render();
    this.$dialog = getHost().appendTo($dialog, $container);
  }

  destroy(): void {
    this.ui.hideDialog(this.$dialog);
    discard(Array.from(this.$dialog));
  }

  bindEnterKey($input: JQuery, $btn: JQuery): void {
    getHost().on($input, 'keypress', (event: JQuery.KeyPressEvent) => {
      if (event.keyCode === key.code.ENTER) {
        event.preventDefault();
        getHost().trigger($btn, 'click');
      }
    });
  }

  show(): void {
    this.context.invoke('editor.saveRange');
    this.showImageDialog().then((data) => {
      // [workaround] hide dialog before restore range for IE range focus
      this.ui.hideDialog(this.$dialog);
      this.context.invoke('editor.restoreRange');

      if (typeof data === 'string') { // image url
        // If onImageLinkInsert set,
        if (this.options.callbacks.onImageLinkInsert) {
          this.context.triggerEvent('image.link.insert', data);
        } else {
          this.context.invoke('editor.insertImage', data);
        }
      } else { // array of files
        this.context.invoke('editor.insertImagesOrCallback', data);
      }
    }).fail(() => {
      this.context.invoke('editor.restoreRange');
    });
  }

  /**
   * show image dialog
   *
   * @param {jQuery} $dialog
   * @return {Promise}
   */
  showImageDialog(): JQuery.Promise<FileList | string> {
    const deferred = getHost().deferred<FileList | string>();
    const $imageInput = find(this.$dialog, '.note-image-input');
    const $imageUrl = find(this.$dialog, '.note-image-url');
    const $imageBtn = find(this.$dialog, '.note-image-btn');

    this.ui.onDialogShown(this.$dialog, () => {
      this.context.triggerEvent('dialog.shown');

      // Cloning imageInput to clear element.
      Array.from($imageInput).forEach((input) => {
        const clone = input.cloneNode(true) as HTMLInputElement;
        getHost().on(clone, 'change', (event: JQuery.TriggeredEvent) => {
          deferred.resolve((event.target as HTMLInputElement).files || (event.target as HTMLInputElement).value);
        });
        setValue(clone, '');
        input.parentNode?.replaceChild(clone, input);
        discard([input]);
      });

      getHost().on($imageUrl, 'input paste propertychange', () => {
        this.ui.toggleBtn($imageBtn, getValue($imageUrl));
      });
      setValues($imageUrl, '');

      if (!env.isSupportTouch) {
        getHost().trigger($imageUrl, 'focus');
      }

      getHost().on($imageBtn, 'click', (event: JQuery.TriggeredEvent) => {
        event.preventDefault();
        deferred.resolve(getValue($imageUrl) as string);
      });

      this.bindEnterKey($imageUrl, $imageBtn);
    });

    this.ui.onDialogHidden(this.$dialog, () => {
      getHost().off($imageInput);
      getHost().off($imageUrl);
      getHost().off($imageBtn);

      if (deferred.state() === 'pending') {
        deferred.reject();
      }
    });

    this.ui.showDialog(this.$dialog);

    return deferred;
  }
}
