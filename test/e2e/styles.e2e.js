import { test, expect, styles } from './support/fixtures.js';

for (const style of Object.keys(styles)) {
  test.describe(style, () => {
    test('renders the editor and its icon font', async({ editor, page }) => {
      await editor.open({ style, html: '<p>hello</p>' });

      await expect(editor.toolbar).toBeVisible();
      await expect(editor.button('bold')).toBeVisible();
      await expect(editor.editable).toHaveText('hello');
      await expect(editor.note).toBeHidden();
      await expect.poll(() => page.evaluate(() => (
        [...document.fonts].filter(({ family }) => /summernote/.test(family)).map(({ status }) => status)
      ))).toEqual(['loaded']);
    });

    test('takes typed text', async({ editor }) => {
      await editor.open({ style });
      await editor.focus();
      await editor.type('hello');

      await editor.expectHtml('<p>hello</p>');
    });

    test('applies a block style from the toolbar dropdown', async({ editor }) => {
      await editor.open({ style, html: '<p>hello</p>' });
      await editor.focus();

      const menu = editor.toolbar.locator('.dropdown-style');
      await expect(menu).toBeHidden();
      await editor.button('magic').click();
      await expect(menu).toBeVisible();
      await menu.getByText('Header 2').click();

      await expect(menu).toBeHidden();
      await expect(editor.editable.locator('h2')).toHaveText('hello');
      await expect(editor.editable.locator('p')).toHaveCount(0);
    });

    test('applies a block style from its own toolbar button', async({ editor }) => {
      await editor.open({ style, html: '<p>hello</p>', options: { toolbar: [['style', ['style.blockquote']]] } });
      await editor.focus();
      await editor.toolbar.locator('.note-btn-style-blockquote').click();

      await expect(editor.editable.locator('blockquote')).toHaveText('hello');
      await expect(editor.editable.locator('.blockquote')).toHaveCount(['bs4', 'bs5'].includes(style) ? 1 : 0);
    });

    test('inserts a link from the dialog', async({ editor, page }) => {
      await editor.open({ style, html: '<p>hello</p>' });
      await editor.focus();

      const dialog = page.locator('.link-dialog');
      await expect(dialog).toBeHidden();
      await editor.button('link').click();
      await expect(dialog).toBeVisible();
      // Bound once the dialog has finished opening, which focuses this field.
      await expect(dialog.locator('.note-link-url')).toBeFocused();
      await dialog.locator('.note-link-text').click();
      await editor.type('site');
      await dialog.locator('.note-link-url').click();
      await editor.press('ControlOrMeta+A');
      await editor.type('example.com');
      await dialog.locator('.note-link-btn').click();

      await expect(dialog).toBeHidden();
      await expect(page.locator('.modal-backdrop, .note-modal-backdrop').filter({ visible: true })).toHaveCount(0);
      await editor.expectHtml('<p>hello<a href="http://example.com" target="_blank">site</a></p>');
    });

    test('gives the element back on destroy', async({ editor, page }) => {
      await editor.open({ style, html: '<p>hello</p>' });
      await editor.focus();
      await editor.type('!');
      await page.evaluate(() => window.$('#summernote').summernote('destroy'));

      await expect(editor.root).toHaveCount(0);
      await expect(editor.note).toBeVisible();
      expect(await editor.note.innerHTML()).toBe('<p>hello!</p>');
    });
  });
}
