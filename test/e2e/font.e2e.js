import { test, expect } from './support/fixtures.js';
import { createIme } from './support/ime.js';

const options = {
  toolbar: [['font', ['bold', 'fontname', 'fontsize']]],
  fontNamesIgnoreCheck: ['Impact'], // not installed everywhere
};
const FILLER = '\ufeff';

async function pick(editor, type, value) {
  await editor.toolbar.locator(`button:has(.note-current-${type})`).click();
  await editor.toolbar.locator(`.dropdown-${type} [data-value="${value}"]`).click();
}

/** A browser draws the caret only when nothing is selected. */
function hasCaret(editor) {
  return editor.page.evaluate(() => {
    const selection = window.getSelection();
    return selection.isCollapsed && document.activeElement.contains(selection.anchorNode) &&
      document.activeElement.classList.contains('note-editable');
  });
}

test.describe('font of the text to come', () => {
  test.beforeEach(async({ editor }) => {
    await editor.open({ options });
    await editor.focus();
    await editor.type('ab');
  });

  test('keeps the caret and leaves no filler behind', async({ editor }) => {
    await pick(editor, 'fontname', 'Impact');
    expect(await hasCaret(editor)).toBe(true);

    await editor.type('cd');
    await expect(editor.editable.locator('span')).toHaveText('cd');
    await expect(editor.editable.locator('span')).toHaveCSS('font-family', 'Impact');
    expect(await editor.html()).not.toContain(FILLER);
  });

  test('leaves no filler behind when text comes without a key', async({ editor }) => {
    await pick(editor, 'fontname', 'Impact');
    // like an emoji picker
    await editor.page.keyboard.insertText('\u{1f600}');
    await expect(editor.editable.locator('span')).toHaveText('\u{1f600}');
    expect(await editor.html()).not.toContain(FILLER);
    expect(await hasCaret(editor)).toBe(true);
  });

  test('keeps the same character where it is part of the content', async({ editor }) => {
    await editor.open({ html: `<p>${FILLER}abc</p>` });
    await editor.focus();
    await editor.press('End');
    await editor.type('d');
    await editor.page.keyboard.insertText('e');
    expect(await editor.html()).toContain(`${FILLER}abcde`);
  });

  test('takes a size and bold as well', async({ editor }) => {
    await pick(editor, 'fontname', 'Impact');
    await pick(editor, 'fontsize', '24');
    await editor.shortcut('B');
    expect(await hasCaret(editor)).toBe(true);

    await editor.type('cd');
    await expect(editor.editable).toHaveText('abcd');
    expect(await editor.html()).not.toContain(FILLER);
    const style = await editor.page.evaluate(() => {
      const { fontFamily, fontSize, fontWeight } = getComputedStyle(window.getSelection().anchorNode.parentNode);
      return { fontFamily, fontSize, isBold: fontWeight >= 700 };
    });
    expect(style).toEqual({ fontFamily: 'Impact', fontSize: '24px', isBold: true });
  });

  test('leaves no filler behind a space', async({ editor, browserName }) => {
    test.skip(browserName === 'firefox', 'AutoLink reads the replaced text, see #1759');
    await pick(editor, 'fontname', 'Impact');
    await editor.press('Space');
    await editor.type('cd');
    // the browser may turn the span into a <font>
    await expect(editor.editable.locator('p > *')).toHaveText(/^\s?cd$/);
    await expect(editor.editable.locator('p > *')).toHaveCSS('font-family', 'Impact');
    expect(await editor.html()).not.toContain(FILLER);
  });

  test('lets the arrow keys leave', async({ editor }) => {
    await pick(editor, 'fontname', 'Impact');
    await editor.press('ArrowLeft', 'ArrowLeft', 'ArrowLeft', 'ArrowLeft');
    await editor.type('x');
    await expect.poll(async() => (await editor.editable.textContent()).replace(FILLER, '')).toBe('xab');
  });

  test('lets Shift and an arrow key select', async({ editor }) => {
    await pick(editor, 'fontname', 'Impact');
    await editor.press('Shift+ArrowLeft', 'Shift+ArrowLeft', 'Shift+ArrowLeft', 'Shift+ArrowLeft');
    expect((await editor.selectedText()).replace(FILLER, '')).toBe('ab');
  });

  test('replaces the filler by the spaces of a tab', async({ editor, page }) => {
    await page.evaluate(() => { window.$('#summernote').data('summernote').options.tabDisable = false; });
    await pick(editor, 'fontname', 'Impact');
    await editor.press('Tab');
    await expect.poll(async() => (await editor.editable.textContent()).length).toBe(6);
    expect(await editor.html()).not.toContain(FILLER);
  });

  test('deletes an image that is selected together with the filler', async({ editor }) => {
    await pick(editor, 'fontname', 'Impact');
    await editor.page.evaluate(() => {
      const filler = document.querySelector('.note-editable span');
      const image = document.createElement('img');
      filler.before(image);
      const selected = document.createRange();
      selected.setStart(image.previousSibling, 2);
      selected.setEnd(filler.firstChild, 1);
      window.getSelection().removeAllRanges();
      window.getSelection().addRange(selected);
    });
    await editor.press('Delete');
    await expect(editor.editable.locator('img')).toHaveCount(0);
    await expect(editor.editable).toHaveText('ab');
  });

  test('keeps the caret after keys that type nothing', async({ editor }) => {
    await pick(editor, 'fontname', 'Impact');
    await editor.press('Shift', 'Escape');
    expect(await hasCaret(editor)).toBe(true);
    await editor.type('C');
    await expect(editor.editable.locator('span')).toHaveText('C');
  });

  test('keeps the caret after undo and redo', async({ editor }) => {
    await pick(editor, 'fontname', 'Impact');
    await editor.undo();
    await editor.expectHtml('<p>ab</p>');
    await editor.redo();
    expect(await hasCaret(editor)).toBe(true);
    await editor.type('cd');
    await expect(editor.editable.locator('span')).toHaveText('cd');
    expect(await editor.html()).not.toContain(FILLER);
  });

  test('replaces the filler by a paste', async({ editor, browserName }) => {
    await editor.copyText('cd');
    await editor.focus();
    await editor.press('End');
    await pick(editor, 'fontname', 'Impact');
    await editor.paste();
    await expect(editor.editable).toHaveText('abcd');
    expect(await editor.html()).not.toContain(FILLER);
    // WebKit on macOS drops the font along with the filler, so the toolbar is right there.
    if (browserName !== 'webkit' || process.platform !== 'darwin') {
      await expect(editor.toolbar.locator('.note-current-fontname')).toHaveText('Impact');
    }
  });

  test('composes Hangul', async({ editor, page, context, browserName }) => {
    test.skip(browserName !== 'chromium', 'the IME is driven over CDP');
    const ime = await createIme(context, page);
    await pick(editor, 'fontname', 'Impact');
    await ime.compose('ㅎ', '하', '한');
    await ime.commit('한');
    await ime.compose('ㄱ', '그', '글');
    await ime.commit('글');
    await expect(editor.editable.locator('span')).toHaveText('한글');
    expect(await editor.html()).not.toContain(FILLER);
  });
});

test('a font and then a size apply to text selected behind other text', async({ editor }) => {
  await editor.open({ html: '<p>hello world</p>', options });
  await editor.focus();
  await editor.press('End');
  await editor.selectLeft(5);
  await pick(editor, 'fontname', 'Impact');
  expect(await editor.selectedText()).toBe('world');
  await pick(editor, 'fontsize', '24');

  await expect(editor.editable).toHaveText('hello world');
  await expect(editor.editable.locator('span')).toHaveText('world');
  await expect(editor.editable.locator('span')).toHaveCSS('font-size', '24px');
  expect(await editor.selectedText()).toBe('world');
});

test('a size keeps its fraction in the toolbar and when its unit changes', async({ editor }) => {
  await editor.open({
    options: { toolbar: [['font', ['fontsize', 'fontsizeunit', 'height']]], fontSizes: ['10', '10.5', '13.333'] },
  });
  await editor.editable.evaluate((node) => { node.style.lineHeight = 1.5; });
  await editor.focus();
  const current = editor.toolbar.locator('.note-current-fontsize');
  const checked = editor.toolbar.locator('.dropdown-fontsize a.checked');
  const lineHeight = editor.toolbar.locator('.dropdown-line-height a.checked');

  // browsers give the computed size with a different number of digits
  await editor.select('<p style="font-size: 16px"><span style="font-size: calc(1em / 1.2)">ab|cd</span></p>');
  await editor.press('ArrowLeft');
  await expect(current).toHaveText('13.333');
  await expect(checked).toHaveAttribute('data-value', '13.333');
  await expect(lineHeight).toHaveAttribute('data-value', '1.5');

  await editor.select('<p><span style="font-size: 10.5pt">[abcd]</span></p>');
  await editor.press('Shift+ArrowLeft');
  await expect(current).toHaveText('10.5');
  await expect(checked).toHaveAttribute('data-value', '10.5');
  await expect(lineHeight).toHaveAttribute('data-value', '1.5');

  await editor.select('<p><span style="font-size: 10.5pt">[abcd]</span></p>');
  await pick(editor, 'fontsizeunit', 'px');
  await editor.expectHtml('<p><span style="font-size: 10.5px;">abcd</span></p>');
  await expect(current).toHaveText('10.5');
});
