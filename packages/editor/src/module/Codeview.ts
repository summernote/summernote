import dom from '@summernote/core/dom';
import { setValue } from '@summernote/core/contents';
import { heightOf, outerHeightOf, setHeight } from '@summernote/core/geometry';
import { markupOf, prettyMarkupOf, stripBlockLinebreaks } from '@summernote/core/serialize';
import key from '@summernote/core/key';
import { isScriptAllowed } from '@summernote/core/disarm';
import { getHost } from '../host';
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

const NAMES = ['aria-label', 'aria-labelledby', 'title'];

/** Whether the element has a name of its own, as a plugin or the site may give it. */
const isNamed = (element: Element) => NAMES.some((name) => element.getAttribute(name)?.trim());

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
          getHost().getData(this.$codable[0], 'cmEditor').getDoc().setValue(html);
        } else {
          setValue(this.$codable[0], html);
        }
      } else {
        if (CodeMirror) {
          getHost().getData(this.$codable[0], 'cmEditor').save();
        }
      }
    }
  }

  initialize() {
    const codable = this.$codable[0];
    const name = this.options.langInfo.options.codeview;
    if (codable && name !== undefined && !isNamed(codable)) {
      codable.setAttribute('aria-label', name);
    }

    getHost().on(this.$codable, 'keyup.codeview', (event) => {
      if (event.keyCode === key.code.ESCAPE && this.isActivated()) {
        this.toggle();
      }
    });
  }

  /**
   * @return {Boolean}
   */
  isActivated(): boolean {
    return this.$editor[0].classList.contains('codeview');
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
    return getHost().disarm(value, (name, src, tag) => {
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
    const codable = this.$codable[0] as HTMLTextAreaElement;
    const editable = this.$editable[0];
    this.context.invoke('editor.recordChanges');
    setValue(codable, prettyMarkupOf(editable, this.options.prettifyHtml));
    setHeight(codable, heightOf(editable));

    this.context.invoke('toolbar.updateCodeview', true);
    this.context.invoke('airPopover.updateCodeview', true);

    this.$editor[0].classList.add('codeview');
    getHost().trigger(codable, 'focus');

    // activate CodeMirror as codable
    if (CodeMirror) {
      const cmEditor = CodeMirror.fromTextArea(codable, this.options.codemirror);

      // CodeMirror hides the textarea and takes the input in an element of its own.
      const input = cmEditor.getInputField?.();
      if (input && !isNamed(input)) {
        NAMES.forEach((name) => {
          const value = codable.getAttribute(name);
          if (value) {
            input.setAttribute(name, value);
          } else {
            input.removeAttribute(name);
          }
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
      cmEditor.setSize(null, outerHeightOf(editable));
      getHost().setData(codable, 'cmEditor', cmEditor);
    } else {
      getHost().on(codable, 'blur.codeview', (event) => {
        this.context.triggerEvent('blur.codeview', codable.value, event);
      });
      getHost().on(codable, 'input.codeview', () => {
        this.context.triggerEvent('change.codeview', codable.value, this.$codable);
      });
    }
  }

  /**
   * deactivate code view
   */
  deactivate() {
    const CodeMirror = this.CodeMirrorConstructor;
    const codable = this.$codable[0];
    const editable = this.$editable[0];
    // deactivate CodeMirror as codable
    if (CodeMirror) {
      const cmEditor: CodeMirrorEditor = getHost().getData(codable, 'cmEditor');
      setValue(codable, cmEditor.getValue());
      cmEditor.toTextArea();
    }

    const source = markupOf(codable);
    const value = this.purify((this.options.prettifyHtml ? stripBlockLinebreaks(source) : source) || dom.emptyPara);
    const isChange = editable.innerHTML !== value;

    getHost().setContents(editable, value);
    // Fullscreen sizes both panes, even while the editable is hidden.
    if (!this.context.invoke('fullscreen.isFullscreen')) {
      setHeight(editable, this.options.height ? heightOf(codable) : 'auto');
    }
    this.$editor[0].classList.remove('codeview');

    if (isChange) {
      this.context.triggerEvent('change', editable.innerHTML, this.$editable);
    }

    getHost().trigger(editable, 'focus');
    // only now, as this takes the focus from the code view, which is a blur
    getHost().off(codable, 'blur.codeview input.codeview');
    this.context.invoke('editor.recordChanges');

    this.context.invoke('toolbar.updateCodeview', false);
    this.context.invoke('airPopover.updateCodeview', false);
  }

  destroy() {
    if (this.isActivated()) {
      this.deactivate();
    }
    getHost().off(this.$codable, '.codeview');
  }
}
