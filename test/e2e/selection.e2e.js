import { test, expect } from './support/fixtures.js';

const html = '<p>hello world</p>';

/** The text between two offsets of the first paragraph, on the page. */
function rectOf(page, start, end = start) {
  return page.evaluate(([start, end]) => {
    const range = document.createRange();
    const text = document.querySelector('.note-editable p').firstChild;
    range.setStart(text, start);
    range.setEnd(text, end);
    const { left, right, top, height } = range.getBoundingClientRect();
    return { left, right, y: top + height / 2 };
  }, [start, end]);
}

const invoke = (page, ...args) => page.evaluate((args) => { window.$('#summernote').summernote(...args); }, args);
const lastText = (page) => page.evaluate(() => window.$('#summernote').summernote('getLastRange').toString());

/** Wait until the page got the event for a selection that is made before. */
const settle = (page) => page.evaluate(() => new Promise((resolve) => {
  requestAnimationFrame(() => setTimeout(resolve, 0));
}));

const sizeByToolbar = async(editor) => {
  await editor.toolbar.locator('button:has(.note-current-fontsize)').click();
  await editor.toolbar.locator('.dropdown-fontsize a[data-value="36"]').click();
};

const sized = (text) => `<span style="font-size: 36px;">${text}</span>`;
const options = { toolbar: [['font', ['fontsize', 'bold']], ['insert', ['link']]] };

test('inserts at a caret that moved without a key', async({ editor, page }) => {
  await editor.open({ html });
  await editor.focus();
  await page.evaluate(() => {
    getSelection().collapse(document.querySelector('.note-editable p').firstChild, 5);
  });
  await settle(page);
  await invoke(page, 'insertText', ',');
  await editor.expectHtml('<p>hello, world</p>');
});

test('inserts at a caret that moved just before', async({ editor, page }) => {
  await editor.open({ html });
  await editor.focus();
  await page.evaluate(() => {
    getSelection().collapse(document.querySelector('.note-editable p').firstChild, 5);
    window.$('#summernote').summernote('insertText', ',');
  });
  await editor.expectHtml('<p>hello, world</p>');
});

test('formats a selection that was released outside the editor', async({ editor, page }) => {
  await editor.open({ html, options });
  await editor.focus();
  const { left, y } = await rectOf(page, 5);
  await page.mouse.move(left, y);
  await page.mouse.down();
  await page.mouse.move(left - 10, y, { steps: 3 });
  await page.mouse.move(2, y, { steps: 3 });
  await page.mouse.move(2, 2, { steps: 3 });
  await page.mouse.up();
  expect(await editor.selectedText()).toBe('hello');
  await settle(page);
  expect(await lastText(page)).toBe('hello');
  await sizeByToolbar(editor);
  await editor.expectHtml(`<p>${sized('hello')} world</p>`);
});

// https://github.com/summernote/summernote/issues/4735
test('forgets a selection after a click inside it', async({ editor, page }) => {
  await editor.open({ html });
  const { left, right, y } = await rectOf(page, 6, 11);
  await page.mouse.dblclick((left + right) / 2, y);
  expect((await editor.selectedText()).trim()).toBe('world');
  await page.waitForTimeout(700); // or it is a triple click
  const { left: middle } = await rectOf(page, 8);
  await page.mouse.click(middle, y);
  await expect.poll(() => editor.selectedText()).toBe('');
  await settle(page);
  expect(await lastText(page)).toBe('');
  await invoke(page, 'insertText', '-');
  await editor.expectHtml('<p>hello wo-rld</p>');
});

test('keeps the selection while a dropdown is open', async({ editor, page }) => {
  await editor.open({ html, options });
  await editor.select('<p>hello [world]</p>');
  await settle(page);
  await sizeByToolbar(editor);
  await editor.expectHtml(`<p>hello ${sized('world')}</p>`);
});

test('keeps the selection while a dialog is open', async({ editor, page }) => {
  await editor.open({ html, options });
  await editor.select('<p>hello [world]</p>');
  await settle(page);
  await editor.button('link').click();
  await page.locator('.note-link-url').fill('http://example.com');
  await settle(page);
  expect(await lastText(page)).toBe('world');
  await page.locator('.note-link-btn').click();
  await expect(editor.editable.locator('a')).toHaveText('world');
});

test('keeps the selection while a field of the page has the focus', async({ editor, page }) => {
  await editor.open({ html, options });
  await page.evaluate(() => window.$('<input id="other">').appendTo('body'));
  await editor.select('<p>hello [world]</p>');
  await settle(page);
  await page.locator('#other').click();
  await page.keyboard.type('abc');
  expect(await lastText(page)).toBe('world');
  await invoke(page, 'fontSize', '36');
  await editor.expectHtml(`<p>hello ${sized('world')}</p>`);
});
