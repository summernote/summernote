import { test as base, expect } from '@playwright/test';
import { createIme } from './support/ime.js';

// Home and End do not move the caret on a Mac, except in Chromium.
const isMac = process.platform === 'darwin';
const lineStart = isMac ? 'Meta+ArrowLeft' : 'Home';
const lineEnd = isMac ? 'Meta+ArrowRight' : 'End';

/** The example page: two editors of one document. */
class CollabPage {
  constructor(page) {
    this.page = page;
    this.editors = page.locator('.sn-collab');
    this.left = this.editors.nth(0);
    this.right = this.editors.nth(1);
    this.offline = page.getByRole('checkbox', { name: 'Offline' });
  }

  async open() {
    await this.page.goto('http://localhost:4174/examples/collab.html');
    await expect(this.editors).toHaveCount(2);
    // start with an empty document
    await this.left.click();
    await this.page.keyboard.press('ControlOrMeta+A');
    await this.page.keyboard.press('Backspace');
    await this.page.keyboard.press('Backspace');
    await this.expectBlocks(['paragraph ']);
  }

  blocks(index) {
    return this.page.evaluate((index) => window.editors[index].state.doc.blocks.map(({ type, inlines }) => (
      `${type} ${inlines.map(({ text, marks }) => [text, ...Object.keys(marks)].join(':')).join('|')}`
    )), index);
  }

  /** Both editors have these blocks, and show them. */
  async expectBlocks(blocks) {
    for (const index of [0, 1]) {
      await expect.poll(() => this.blocks(index)).toEqual(blocks);
      const texts = blocks.map((block) => block.replace(/^\S+ /, '').replace(/:\w+/g, '').replace(/\|/g, ''));
      await expect.poll(() => this.editors.nth(index).evaluate((node) => Array.from(node.children, (child) => child.textContent))).toEqual(texts);
    }
  }
}

const test = base.extend({
  collab: async({ page }, use) => {
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    const collab = new CollabPage(page);
    await collab.open();
    await use(collab);
    expect(errors).toEqual([]);
  },
});

test('typing, Enter and Backspace reach the other editor', async({ collab, page }) => {
  await page.keyboard.type('hello world');
  await page.keyboard.press('Enter');
  await page.keyboard.type('second');
  await collab.expectBlocks(['paragraph hello world', 'paragraph second']);

  await page.keyboard.press(lineStart);
  await page.keyboard.press('Backspace');
  await collab.expectBlocks(['paragraph hello worldsecond']);
  await page.keyboard.type(' ');
  await collab.expectBlocks(['paragraph hello world second']);
});

test('typing in the middle keeps the caret, also with repeated letters', async({ collab, page }) => {
  await page.keyboard.type('aaaa');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.type('aab');
  await collab.expectBlocks(['paragraph aaaabaa']);
});

test('formats apply to a selection and to what is typed next', async({ collab, page }) => {
  await page.keyboard.type('one ');
  await page.keyboard.press('ControlOrMeta+B');
  await page.keyboard.type('two');
  await page.keyboard.press('ControlOrMeta+B');
  await page.keyboard.type(' three');
  await collab.expectBlocks(['paragraph one |two:bold| three']);

  await page.keyboard.press(`Shift+${lineStart}`);
  await page.keyboard.press('ControlOrMeta+I');
  await collab.expectBlocks(['paragraph one :italic|two:bold:italic| three:italic']);
});

test('undo takes back only the changes of one editor', async({ collab, page }) => {
  await page.keyboard.type('a');
  await collab.expectBlocks(['paragraph a']);
  await collab.right.click();
  await page.keyboard.press(lineEnd);
  await page.keyboard.type('b');
  await collab.expectBlocks(['paragraph ab']);

  await collab.left.click();
  await page.keyboard.press('ControlOrMeta+Z');
  await collab.expectBlocks(['paragraph b']);
  await page.keyboard.press('ControlOrMeta+Shift+Z');
  await collab.expectBlocks(['paragraph ab']);
});

test('changes that were made offline are merged', async({ collab, page }) => {
  await page.keyboard.type('hello world');
  await collab.expectBlocks(['paragraph hello world']);

  await collab.offline.check();
  await collab.left.click();
  await page.keyboard.press(lineStart);
  await page.keyboard.type('L');
  await collab.right.click();
  await page.keyboard.press(lineEnd);
  await page.keyboard.type('R');
  await page.keyboard.press('Enter');
  await page.keyboard.type('next');
  expect(await collab.blocks(0)).toEqual(['paragraph Lhello world']);
  expect(await collab.blocks(1)).toEqual(['paragraph hello worldR', 'paragraph next']);

  await collab.offline.uncheck();
  await collab.expectBlocks(['paragraph Lhello worldR', 'paragraph next']);
});

test('a merge that breaks the schema looks the same on both sides', async({ collab, page }) => {
  await page.keyboard.type('title');
  await collab.expectBlocks(['paragraph title']);
  await collab.offline.check();
  await collab.left.click();
  await page.evaluate(() => window.commands.setBlock(window.editors[0], 'heading', { level: '2' }));
  await collab.right.click();
  await page.keyboard.press('ControlOrMeta+A');
  await page.keyboard.press('ControlOrMeta+B');
  await collab.offline.uncheck();

  // headings of this schema are not bold
  await collab.expectBlocks(['heading title']);
  await expect(collab.left.locator('h2')).toHaveText('title');
});

test('pasted HTML gets only what the schema has', async({ collab, page }) => {
  await page.evaluate(() => {
    const data = new DataTransfer();
    data.setData('text/html', '<h2 onclick="x()">T</h2><table><tr><td>c</td></tr></table>' +
      '<ul><li><b>i</b><a href="javascript:x()">j</a></li></ul><script>window.bad = 1</script><img src=x onerror="window.bad = 1">');
    const event = new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true });
    // Firefox makes an empty one
    if (!event.clipboardData || !event.clipboardData.types.length) {
      Object.defineProperty(event, 'clipboardData', { value: data });
    }
    document.querySelector('.sn-collab').dispatchEvent(event);
  });
  await collab.expectBlocks(['heading T', 'paragraph c', 'listItem i:bold|j']);
  expect(await page.evaluate(() => window.bad)).toBeUndefined();
});

test.describe('input methods', () => {
  test.skip(({ browserName }) => browserName !== 'chromium', 'the IME is driven over CDP');

  test('composed Hangul arrives once', async({ collab, page, context }) => {
    const ime = await createIme(context, page);
    await ime.compose('ㅎ', '하', '한');
    await ime.commit('한');
    await ime.compose('ㄱ', '그', '글');
    await ime.commit('글');
    await page.keyboard.press('Enter');
    await ime.compose('ㄷ', '다');
    await ime.commit('다');
    await collab.expectBlocks(['paragraph 한글', 'paragraph 다']);

    await page.keyboard.press('ControlOrMeta+Z');
    await collab.expectBlocks(['paragraph 한글', 'paragraph ']);
  });

  test('somebody else types in the same line meanwhile', async({ collab, page, context }) => {
    await page.keyboard.type('ab');
    await collab.expectBlocks(['paragraph ab']);
    const ime = await createIme(context, page);
    await ime.compose('ㅎ', '하');
    await page.evaluate(() => window.editors[1].dispatch({
      ops: [{ type: 'insertText', at: { block: 0, offset: 0 }, text: 'X', marks: {} }],
    }));
    await ime.compose('한');
    await ime.commit('한');
    await collab.expectBlocks(['paragraph Xab한']);
  });
});
