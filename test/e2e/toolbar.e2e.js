import { test, expect, styles } from './support/fixtures.js';

for (const style of Object.keys(styles)) {
  test(`inserts a table from the picker at the caret (${style})`, async({ page, editor }) => {
    await editor.open({ style, html: '<p>first</p><p>second</p><p>third</p>' });
    await editor.editable.locator('p').nth(1).click();
    await editor.type('!');
    await editor.button('table').click();
    // away from the tooltip of the button, which covers the first rows
    const { x, y, width, height } = await page.locator('.note-dimension-picker-mousecatcher').boundingBox();
    const [left, top] = [x + width * 0.35, y + height * 0.45];
    await page.mouse.move(left - 2, top - 2);
    await page.mouse.move(left, top);
    await page.mouse.down();
    await page.mouse.up();

    await expect(editor.editable.locator('table')).toHaveCount(1);
    const blocks = await editor.editable.evaluate((node) => (
      Array.from(node.children, ({ tagName, textContent }) => tagName === 'TABLE' ? tagName : textContent.trim()).filter(Boolean)
    ));
    expect(blocks).toEqual(['first', 'second!', 'TABLE', 'third']);
    expect(await page.evaluate(() => (
      document.activeElement.classList.contains('note-editable') &&
      document.activeElement.contains(window.getSelection().anchorNode)
    ))).toBe(true);
  });
}
