import env from '@summernote/core/env';
import key from '@summernote/core/key';
import func from '@summernote/core/func';
import { discard } from '@summernote/core/contents';
import { find, getValue, setValues } from '../elements';
import { getHost } from '../host';
import type Context from '../Context';
import type { WrappedRange } from '@summernote/core/range';
import type { LangInfo, Settings, UI } from '../types';

const MAILTO_PATTERN = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
const TEL_PATTERN = /^(\+?\d{1,3}[\s-]?)?(\d{1,4})[\s-]?(\d{1,4})[\s-]?(\d{1,4})$/;
const URL_SCHEME_PATTERN = /^([A-Za-z][A-Za-z0-9+-.]*\:|#|\/)/;

/** What the link dialog shows, and what `editor.createLink` takes. */
export interface LinkInfo {
  /** The range to link. Defaults to the last range of the editor. */
  range?: WrappedRange;
  text: string;
  /** Undefined for an anchor without `href`. */
  url?: string;
  isNewWindow?: boolean;
}

export default class LinkDialog {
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

    context.memo('help.linkDialog.show', this.options.langInfo.help['linkDialog.show']);
  }

  initialize(): void {
    const $container = this.options.dialogsInBody ? this.$body : this.options.container;
    const checkbox = document.createElement('div');
    if (!this.options.disableLinkTarget) {
      getHost().append(checkbox, this.ui.checkbox({
        className: 'sn-checkbox-open-in-new-window',
        text: this.lang.link.openInNewWindow,
        checked: true,
      }).render());
    }
    const body = [
      '<div class="form-group note-form-group">',
        `<label for="note-dialog-link-txt-${this.options.id}" class="note-form-label">${this.lang.link.textToDisplay}</label>`,
        `<input id="note-dialog-link-txt-${this.options.id}" class="note-link-text form-control note-form-control note-input" type="text"/>`,
      '</div>',
      '<div class="form-group note-form-group">',
        `<label for="note-dialog-link-url-${this.options.id}" class="note-form-label">${this.lang.link.url}</label>`,
        `<input id="note-dialog-link-url-${this.options.id}" class="note-link-url form-control note-form-control note-input" type="text" value="http://"/>`,
      '</div>',
      checkbox.innerHTML,
    ].join('');

    const buttonClass = 'btn btn-primary note-btn note-btn-primary note-link-btn';
    const footer = `<button type="button" class="${buttonClass}" disabled>${this.lang.link.insert}</button>`;

    const $dialog = this.ui.dialog({
      className: 'link-dialog',
      title: this.lang.link.insert,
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

  checkLinkUrl(linkUrl: string): string {
    if (this.options.onCreateLink) {
      return linkUrl; // up to the callback, which editor.createLink calls
    }
    if (MAILTO_PATTERN.test(linkUrl)) {
      return 'mailto:' + linkUrl;
    } else if (TEL_PATTERN.test(linkUrl)) {
      return 'tel:' + linkUrl;
    } else if (!URL_SCHEME_PATTERN.test(linkUrl)) {
      return 'http://' + linkUrl;
    }
    return linkUrl;
  }

  onCheckLinkUrl($input: JQuery): void {
    getHost().on($input, 'blur', (event: JQuery.TriggeredEvent) => {
      (event.target as HTMLInputElement).value =
        (event.target as HTMLInputElement).value == '' ? '' : this.checkLinkUrl((event.target as HTMLInputElement).value);
    });
  }

  /**
   * toggle update button
   */
  toggleLinkBtn($linkBtn: JQuery, $linkText: JQuery, $linkUrl: JQuery): void {
    this.ui.toggleBtn($linkBtn, getValue($linkText) && getValue($linkUrl));
  }

  /**
   * Show link dialog and set event handlers on dialog controls.
   *
   * @param {Object} linkInfo
   * @return {Promise}
   */
  showLinkDialog(linkInfo: LinkInfo): JQuery.Promise<LinkInfo> {
    const deferred = getHost().deferred<LinkInfo>();
    const $linkText = find(this.$dialog, '.note-link-text');
    const $linkUrl = find(this.$dialog, '.note-link-url');
    const $linkBtn = find(this.$dialog, '.note-link-btn');
    const $openInNewWindow = find(this.$dialog, '.sn-checkbox-open-in-new-window input[type=checkbox]');

    this.ui.onDialogShown(this.$dialog, () => {
      this.context.triggerEvent('dialog.shown');

      // If no url was given and given text is valid URL then copy that into URL Field
      if (!linkInfo.url && func.isValidUrl(linkInfo.text)) {
        linkInfo.url = this.checkLinkUrl(linkInfo.text);
      }

      getHost().on($linkText, 'input paste propertychange', () => {
        // If linktext was modified by input events,
        // cloning text from linkUrl will be stopped.
        let text = getValue($linkText) as string;
        let div = document.createElement('div');
        div.innerText = text;
        text = div.innerHTML;
        linkInfo.text = text;
        this.toggleLinkBtn($linkBtn, $linkText, $linkUrl);
      });
      setValues($linkText, linkInfo.text);

      getHost().on($linkUrl, 'input paste propertychange', () => {
        // Display same text on `Text to display` as default
        // when linktext has no text
        if (!linkInfo.text) {
          setValues($linkText, getValue($linkUrl));
        }
        this.toggleLinkBtn($linkBtn, $linkText, $linkUrl);
      });
      setValues($linkUrl, linkInfo.url);

      if (!env.isSupportTouch) {
        getHost().trigger($linkUrl, 'focus');
      }

      this.toggleLinkBtn($linkBtn, $linkText, $linkUrl);
      this.bindEnterKey($linkUrl, $linkBtn);
      this.bindEnterKey($linkText, $linkBtn);
      this.onCheckLinkUrl($linkUrl);

      const isNewWindowChecked = linkInfo.isNewWindow !== undefined
        ? linkInfo.isNewWindow : this.context.options.linkTargetBlank;

      if (isNewWindowChecked !== undefined) {
        Array.from($openInNewWindow).forEach((input) => {
          (input as HTMLInputElement).checked = isNewWindowChecked;
        });
      }

      getHost().one($linkBtn, 'click', (event: JQuery.TriggeredEvent) => {
        event.preventDefault();

        deferred.resolve({
          range: linkInfo.range,
          url: getValue($linkUrl) as string,
          text: getValue($linkText) as string,
          isNewWindow: Array.from($openInNewWindow).some((input) => (input as HTMLInputElement).checked),
        });
        this.ui.hideDialog(this.$dialog);
      });
    });

    this.ui.onDialogHidden(this.$dialog, () => {
      // detach events
      getHost().off($linkText);
      getHost().off($linkUrl);
      getHost().off($linkBtn);

      if (deferred.state() === 'pending') {
        deferred.reject();
      }
    });

    this.ui.showDialog(this.$dialog);

    return deferred.promise();
  }

  /**
   * @param {Object} layoutInfo
   */
  show(): void {
    const linkInfo: LinkInfo = this.context.invoke('editor.getLinkInfo');

    this.context.invoke('editor.saveRange');
    this.showLinkDialog(linkInfo).then((linkInfo) => {
      this.context.invoke('editor.restoreRange');
      this.context.invoke('editor.createLink', linkInfo);
    }).fail(() => {
      this.context.invoke('editor.restoreRange');
    });
  }
}
