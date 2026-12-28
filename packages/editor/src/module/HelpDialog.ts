import env from '@summernote/core/env';
import { discard } from '@summernote/core/contents';
import { setStyles } from '@summernote/core/css';
import { createElementFrom } from '@summernote/core/markup';
import { getHost } from '../host';
import type Context from '../Context';
import type { LangInfo, Settings, UI } from '../types';

export default class HelpDialog {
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
    const $container = this.options.dialogsInBody ? this.$body : this.options.container;
    const body = [
      '<p class="text-center">',
        '<a href="http://summernote.org/" target="_blank" rel="noopener noreferrer">Summernote ' + getHost().statics.version + '</a> · ',
        '<a href="https://github.com/summernote/summernote" target="_blank" rel="noopener noreferrer">Project</a> · ',
        '<a href="https://github.com/summernote/summernote/issues" target="_blank" rel="noopener noreferrer">Issues</a>',
      '</p>',
    ].join('');

    const $dialog = this.ui.dialog({
      title: this.lang.options.help,
      fade: this.options.dialogsFade,
      body: this.createShortcutList(),
      footer: body,
      lang: this.lang,
      callback: ($node) => {
        Array.from($node).forEach((node) => {
          node.querySelectorAll<HTMLElement>('.modal-body,.note-modal-body').forEach((body) => {
            setStyles(body, { 'max-height': 300, 'overflow': 'scroll' });
          });
        });
      },
    }).render();
    this.$dialog = getHost().appendTo($dialog, $container);
  }

  destroy(): void {
    this.ui.hideDialog(this.$dialog);
    discard(Array.from(this.$dialog));
  }

  createShortcutList(): string {
    const keyMap = this.options.keyMap[env.isMac ? 'mac' : 'pc'];
    const keys = Object.keys(keyMap).filter((key) => !(this.options.tabDisable && /(^|\+)TAB$/.test(key)));
    return keys.map((key) => {
      const command = keyMap[key];
      const row = createElementFrom('<div><div class="help-list-item"></div></div>');
      const label = createElementFrom('<label><kbd>' + key + '</kbd></label>');
      setStyles(label, { 'width': 180, 'margin-right': 10 });
      const description = document.createElement('span');
      getHost().setContents(description, this.context.memo('help.' + command) || command);
      row.appendChild(label);
      row.appendChild(description);
      return row.innerHTML;
    }).join('');
  }

  /**
   * show help dialog
   *
   * @return {Promise}
   */
  showHelpDialog(): JQuery.Promise<void> {
    const deferred = getHost().deferred<void>();
    this.ui.onDialogShown(this.$dialog, () => {
      this.context.triggerEvent('dialog.shown');
      deferred.resolve();
    });
    this.ui.showDialog(this.$dialog);

    return deferred.promise();
  }

  show(): void {
    this.context.invoke('editor.saveRange');
    this.showHelpDialog().then(() => {
      this.context.invoke('editor.restoreRange');
    });
  }
}
