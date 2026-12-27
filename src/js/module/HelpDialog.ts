import $ from 'jquery';
import env from '../core/env';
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

    this.ui = context.ui || $.summernote.ui;
    this.$body = $(document.body);
    this.$editor = context.layoutInfo.editor;
    this.options = context.options;
    this.lang = this.options.langInfo;
  }

  initialize(): void {
    const $container = this.options.dialogsInBody ? this.$body : this.options.container;
    const body = [
      '<p class="text-center">',
        '<a href="http://summernote.org/" target="_blank" rel="noopener noreferrer">Summernote ' + $.summernote.version + '</a> · ',
        '<a href="https://github.com/summernote/summernote" target="_blank" rel="noopener noreferrer">Project</a> · ',
        '<a href="https://github.com/summernote/summernote/issues" target="_blank" rel="noopener noreferrer">Issues</a>',
      '</p>',
    ].join('');

    this.$dialog = this.ui.dialog({
      title: this.lang.options.help,
      fade: this.options.dialogsFade,
      body: this.createShortcutList(),
      footer: body,
      lang: this.lang,
      callback: ($node) => {
        $node.find('.modal-body,.note-modal-body').css({
          'max-height': 300,
          'overflow': 'scroll',
        });
      },
    }).render().appendTo($container!);
  }

  destroy(): void {
    this.ui.hideDialog(this.$dialog);
    this.$dialog.remove();
  }

  createShortcutList(): string {
    const keyMap = this.options.keyMap[env.isMac ? 'mac' : 'pc'];
    const keys = Object.keys(keyMap).filter((key) => !(this.options.tabDisable && /(^|\+)TAB$/.test(key)));
    return keys.map((key) => {
      const command = keyMap[key];
      const $row = $('<div><div class="help-list-item"></div></div>');
      $row.append($('<label><kbd>' + key + '</kdb></label>').css({
        'width': 180,
        'margin-right': 10,
      })).append($('<span></span>').html(this.context.memo('help.' + command) || command));
      return $row.html();
    }).join('');
  }

  /**
   * show help dialog
   *
   * @return {Promise}
   */
  showHelpDialog(): JQuery.Promise<void> {
    return $.Deferred<void>((deferred) => {
      this.ui.onDialogShown(this.$dialog, () => {
        this.context.triggerEvent('dialog.shown');
        deferred.resolve();
      });
      this.ui.showDialog(this.$dialog);
    }).promise();
  }

  show(): void {
    this.context.invoke('editor.saveRange');
    this.showHelpDialog().then(() => {
      this.context.invoke('editor.restoreRange');
    });
  }
}
