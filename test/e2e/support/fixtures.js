import { test as base, expect } from '@playwright/test';
import { origin, serve } from './site.js';
import { styles } from './styles.js';

/**
 * Page object of the one editor on a test page.
 */
class EditorPage {
  constructor(page, context) {
    this.page = page;
    this.context = context;
    this.note = page.locator('#summernote');
    this.root = page.locator('.note-editor');
    this.toolbar = page.locator('.note-toolbar');
    this.editable = page.locator('.note-editable');
    this.codable = page.locator('.note-codable');
  }

  /**
   * Open a page with the given build and start summernote on it.
   *
   * @param {Object} [setup]
   * @param {String} [setup.style] - key of `styles`
   * @param {String} [setup.html] - initial content
   * @param {Object} [setup.options] - summernote options, JSON only
   * @param {Boolean} [setup.isQuirky] - a page without a doctype
   * @param {String[]} [setup.record] - callbacks to record, read by calls()
   */
  async open({ style = 'lite', html = '', options = {}, record = [], isQuirky = false } = {}) {
    await serve(this.context, styles[style], isQuirky);
    await this.page.goto(origin);
    await this.page.evaluate(({ html, options, record }) => {
      window.calls = {};
      const callbacks = {};
      record.forEach((name) => {
        window.calls[name] = [];
        // A FileList is emptied once its event is over, so describe it now.
        callbacks[name] = (...args) => window.calls[name].push(args.map((arg) => (
          arg instanceof FileList ? Array.from(arg, ({ name, type }) => ({ name, type })) : arg
        )));
      });
      window.$('#summernote').html(html).summernote({ ...options, callbacks });
    }, { html, options, record });

    // summernote picks its keymap from this same string.
    this.mod = await this.page.evaluate(() => navigator.appVersion.includes('Mac')) ? 'Meta' : 'Control';
    this.redoKeys = this.mod === 'Meta' ? 'Meta+Shift+Z' : 'Control+Y';
  }

  /** Arguments of every call of a recorded callback; a jQuery one is dropped. */
  calls(name) {
    return this.page.evaluate((name) => (
      window.calls[name].map((args) => args.filter((arg) => !(arg instanceof window.$)))
    ), name);
  }

  /**
   * Click the middle of the editor. That is past the end of a short line, so
   * the caret lands at its end.
   */
  async focus() {
    await this.editable.click();
    await expect(this.editable).toBeFocused();
  }

  /** Type with one key press per character. */
  async type(text) {
    await this.page.keyboard.type(text);
  }

  async press(...keys) {
    for (const key of keys) {
      await this.page.keyboard.press(key);
    }
  }

  /** Press a summernote shortcut, e.g. shortcut('B'). */
  async shortcut(key) {
    await this.page.keyboard.press(`${this.mod}+${key}`);
  }

  async undo() {
    await this.shortcut('Z');
  }

  async redo() {
    await this.page.keyboard.press(this.redoKeys);
  }

  /**
   * Copy with the keyboard from a field outside the editor, so that the paste
   * after it reads what the browser itself put on the clipboard.
   */
  async copyText(text) {
    await this.copyFrom('<textarea id="source"></textarea>', text);
  }

  async copyHtml(html) {
    await this.copyFrom('<div id="source" contenteditable="true"></div>', html);
  }

  async copyFrom(markup, content) {
    await this.page.evaluate(([markup, content]) => {
      window.$(markup).html(content).appendTo('body');
    }, [markup, content]);
    await this.page.locator('#source').click();
    // The browser's own shortcuts follow the host, not the user agent.
    await this.press('ControlOrMeta+A', 'ControlOrMeta+C');
    await this.page.evaluate(() => window.$('#source').remove());
  }

  /** Put data on the clipboard like an application, not like a page that is copied from. */
  async setClipboard({ html, text }) {
    await this.page.evaluate(([html, text]) => {
      window.$('<textarea id="source">source</textarea>').appendTo('body').on('copy', (event) => {
        event.originalEvent.clipboardData.setData('text/html', html);
        event.originalEvent.clipboardData.setData('text/plain', text);
        event.preventDefault();
      });
    }, [html, text]);
    await this.page.locator('#source').click();
    await this.press('ControlOrMeta+A', 'ControlOrMeta+C');
    await this.page.evaluate(() => window.$('#source').remove());
  }

  /** Set the contents, with the caret at "|" or a selection from "[" to "]". */
  async select(html) {
    await this.page.evaluate((html) => {
      const editable = window.$('.note-editable').html(html).trigger('focus')[0];
      const take = (mark) => {
        const walker = document.createTreeWalker(editable, NodeFilter.SHOW_TEXT);
        while (walker.nextNode()) {
          const offset = walker.currentNode.data.indexOf(mark);
          if (offset >= 0) {
            const text = walker.currentNode;
            text.deleteData(offset, 1);
            if (text.length) {
              return [text, offset];
            }
            const position = [text.parentNode, Array.from(text.parentNode.childNodes).indexOf(text)];
            text.remove();
            return position;
          }
        }
      };
      const start = take('|') || take('[');
      const end = take(']') || start;
      window.getSelection().setBaseAndExtent(...start, ...end);
    }, html);
  }

  async paste() {
    await this.press('ControlOrMeta+V');
  }

  /** Extend the selection to the left, character by character. */
  async selectLeft(count) {
    for (let i = 0; i < count; i++) {
      await this.page.keyboard.press('Shift+ArrowLeft');
    }
  }

  /** Toolbar button by the name of its icon. */
  button(name) {
    return this.toolbar.locator(`button:has(.note-icon-${name})`);
  }

  async expectHtml(html) {
    await expect.poll(() => this.html()).toBe(html);
  }

  html() {
    return this.editable.evaluate((node) => node.innerHTML);
  }

  selectedText() {
    return this.page.evaluate(() => window.getSelection().toString());
  }
}

export const test = base.extend({
  /**
   * Everything that went wrong on the page. Checked after every test, so a
   * script error fails it even when the assertions pass.
   */
  problems: [async({ page }, use, testInfo) => {
    const problems = [];
    page.on('pageerror', (error) => problems.push(`pageerror: ${error.message}`));
    page.on('console', (message) => {
      if (message.type() === 'error') {
        problems.push(`console: ${message.text()}`);
      }
    });
    page.on('requestfailed', (request) => {
      problems.push(`request failed: ${request.url()}`);
    });
    page.on('response', (response) => {
      if (response.status() >= 400) {
        problems.push(`${response.status()}: ${response.url()}`);
      }
    });

    await use(problems);

    // test.fail() expects its own assertion to fail, not the page to break.
    if (problems.length) {
      testInfo.expectedStatus = 'passed';
    }
    expect(problems, 'errors on the page').toEqual([]);
  }, { auto: true }],

  editor: async({ page, context }, use) => {
    await use(new EditorPage(page, context));
  },
});

export { expect, styles };
