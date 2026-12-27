import $ from 'jquery';
import dom, { stripBlockLinebreaks } from '../jquery/dom';
import key from '../core/key';
import disarm, { isScriptAllowed } from '../jquery/disarm';
import { isNamed } from '../jquery/accessibleName';
import type Context from '../Context';
import type { Settings } from '../types';

/** What is used of an editor of CodeMirror 5. */
export interface CodeMirrorEditor {
  getDoc(): { setValue(content: string): void };
  getValue(): string;
  getInputField?(): HTMLElement;
  save(): void;
  setSize(width: number | string | null, height: number | string | null | undefined): void;
  toTextArea(): void;
  on(type: string, handler: (editor: CodeMirrorEditor, ...args: unknown[]) => void): void;
  ternServer?: TernServer;
}

interface TernServer {
  updateArgHints(editor: CodeMirrorEditor): void;
}

/** What is used of `CodeMirror` itself. The TernServer is one of its addons. */
interface CodeMirrorStatic {
  fromTextArea(textarea: HTMLTextAreaElement, options?: Record<string, unknown>): CodeMirrorEditor;
  TernServer: new (options: unknown) => TernServer;
}

function isTrustedIframe(tag: string, whitelist: string[]) {
  return whitelist.some((src) => (
    (new RegExp('src="(https?:)?\/\/' + src.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&') + '\/(.+)"')).test(tag)
  ));
}

/**
 * @class Codeview
 */
export default class CodeView {
  context: Context;
  $editor: JQuery;
  $editable: JQuery;
  $codable: JQuery;
  options: Settings;
  CodeMirrorConstructor: CodeMirrorStatic | undefined;

  constructor(context: Context) {
    this.context = context;
    this.$editor = context.layoutInfo.editor;
    this.$editable = context.layoutInfo.editable;
    this.$codable = context.layoutInfo.codable;
    this.options = context.options;
    this.CodeMirrorConstructor = (window as Window & { CodeMirror?: CodeMirrorStatic }).CodeMirror;

    if (this.options.codemirror.CodeMirrorConstructor) {
      this.CodeMirrorConstructor = this.options.codemirror.CodeMirrorConstructor as CodeMirrorStatic;
    }
  }

  sync(html?: string) {
    const isCodeview = this.isActivated();
    const CodeMirror = this.CodeMirrorConstructor;

    if (isCodeview) {
      if (html) {
        if (CodeMirror) {
          this.$codable.data('cmEditor').getDoc().setValue(html);
        } else {
          this.$codable.val(html);
        }
      } else {
        if (CodeMirror) {
          this.$codable.data('cmEditor').save();
        }
      }
    }
  }

  initialize() {
    if (!isNamed(this.$codable)) {
      this.$codable.attr('aria-label', this.options.langInfo.options.codeview);
    }

    this.$codable.on('keyup.codeview', (event) => {
      if (event.keyCode === key.code.ESCAPE && this.isActivated()) {
        this.toggle();
      }
    });
  }

  /**
   * @return {Boolean}
   */
  isActivated(): boolean {
    return this.$editor.hasClass('codeview');
  }

  /**
   * toggle codeview
   */
  toggle() {
    if (this.isActivated()) {
      this.deactivate();
    } else {
      this.activate();
    }
    this.context.triggerEvent('codeview.toggled');
  }

  /**
   * purify input value
   * @param value
   * @returns {*}
   */
  purify(value: string): string {
    const { codeviewFilter, codeviewFilterRegex, codeviewIframeFilter } = this.options;
    if (!codeviewFilter) {
      return value;
    }

    const whitelist = this.options.codeviewIframeWhitelistSrc.concat(this.options.codeviewIframeWhitelistSrcBase);
    const filter = (markup: string) => markup.replace(codeviewFilterRegex, '');

    // filter code view regex
    value = filter(value);
    // allow specific iframe tag
    if (codeviewIframeFilter) {
      value = value.replace(/(<iframe.*?>.*?(?:<\/iframe>)?)/gi, function(tag) {
        // remove if src attribute is duplicated
        if (/<.+src(?==?('|"|\s)?)[\s\S]+src(?=('|"|\s)?)[^>]*?>/i.test(tag)) {
          return '';
        }
        // pass if src is trusted
        return isTrustedIframe(tag, whitelist) ? tag : '';
      });
    }

    if (isScriptAllowed(this.options)) {
      return value;
    }
    return disarm(value, (name, src, tag) => {
      if (name === 'iframe' && codeviewIframeFilter) {
        return !!src && !isTrustedIframe(`src="${src.replace(/"/g, '%22')}"`, whitelist);
      }
      // The regex may have joined the parts of a tag that it removes.
      return !filter(tag).startsWith('<');
    });
  }

  /**
   * activate code view
   */
  activate() {
    const CodeMirror = this.CodeMirrorConstructor;
    this.context.invoke('editor.recordChanges');
    this.$codable.val(dom.html(this.$editable, this.options.prettifyHtml));
    this.$codable.height(this.$editable.height()!);

    this.context.invoke('toolbar.updateCodeview', true);
    this.context.invoke('airPopover.updateCodeview', true);

    this.$editor.addClass('codeview');
    this.$codable.trigger('focus');

    // activate CodeMirror as codable
    if (CodeMirror) {
      const cmEditor = CodeMirror.fromTextArea(this.$codable[0] as HTMLTextAreaElement, this.options.codemirror);

      // CodeMirror hides the textarea and takes the input in an element of its own.
      const $input = $(cmEditor.getInputField?.() || []);
      if (!isNamed($input)) {
        ['aria-label', 'aria-labelledby', 'title'].forEach((name) => {
          $input.attr(name, this.$codable.attr(name) || null);
        });
      }

      // CodeMirror TernServer
      if (this.options.codemirror.tern) {
        const server = new CodeMirror.TernServer(this.options.codemirror.tern);
        cmEditor.ternServer = server;
        cmEditor.on('cursorActivity', (cm) => {
          server.updateArgHints(cm);
        });
      }

      cmEditor.on('blur', (event) => {
        this.context.triggerEvent('blur.codeview', cmEditor.getValue(), event);
      });
      cmEditor.on('change', () => {
        this.context.triggerEvent('change.codeview', cmEditor.getValue(), cmEditor);
      });

      // CodeMirror hasn't Padding.
      cmEditor.setSize(null, this.$editable.outerHeight());
      this.$codable.data('cmEditor', cmEditor);
    } else {
      this.$codable.on('blur.codeview', (event) => {
        this.context.triggerEvent('blur.codeview', this.$codable.val(), event);
      });
      this.$codable.on('input.codeview', () => {
        this.context.triggerEvent('change.codeview', this.$codable.val(), this.$codable);
      });
    }
  }

  /**
   * deactivate code view
   */
  deactivate() {
    const CodeMirror = this.CodeMirrorConstructor;
    // deactivate CodeMirror as codable
    if (CodeMirror) {
      const cmEditor: CodeMirrorEditor = this.$codable.data('cmEditor');
      this.$codable.val(cmEditor.getValue());
      cmEditor.toTextArea();
    }

    const source = dom.value(this.$codable);
    const value = this.purify((this.options.prettifyHtml ? stripBlockLinebreaks(source) : source) || dom.emptyPara);
    const isChange = this.$editable.html() !== value;

    this.$editable.html(value);
    // Fullscreen sizes both panes, even while the editable is hidden.
    if (!this.context.invoke('fullscreen.isFullscreen')) {
      this.$editable.height(this.options.height ? this.$codable.height()! : 'auto');
    }
    this.$editor.removeClass('codeview');

    if (isChange) {
      this.context.triggerEvent('change', this.$editable.html(), this.$editable);
    }

    this.$editable.trigger('focus');
    // only now, as this takes the focus from the code view, which is a blur
    this.$codable.off('blur.codeview input.codeview');
    this.context.invoke('editor.recordChanges');

    this.context.invoke('toolbar.updateCodeview', false);
    this.context.invoke('airPopover.updateCodeview', false);
  }

  destroy() {
    if (this.isActivated()) {
      this.deactivate();
    }
    this.$codable.off('.codeview');
  }
}
