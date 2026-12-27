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

    test('names the editing area and the code view', async({ editor, page }) => {
      const textbox = (name) => page.getByRole('textbox', { name, exact: true });
      await editor.open({ style, html: '<p>hello</p>' });
      await expect(textbox('Rich Text Editor')).toHaveText('hello');

      await editor.button('code').click();
      await expect(textbox('Code View')).toHaveValue('<p>hello</p>');
      await expect(textbox('Rich Text Editor')).toBeHidden();

      for (const airMode of [false, true]) {
        await page.evaluate((airMode) => {
          window.$('#summernote').summernote('destroy');
          window.$('#summernote, label').remove();
          window.$('<label>Body <textarea id="summernote">text</textarea></label>').appendTo('body');
          window.$('#summernote').summernote({ airMode });
        }, airMode);
        await expect(textbox('Body')).toHaveText('text');
      }
    });

    test('names the toolbar buttons without tooltips', async({ editor }) => {
      await editor.open({ style, options: { tooltip: false } });

      await expect(editor.toolbar.getByRole('button', { name: /^Bold/ })).toBeVisible();
      await expect(editor.toolbar.getByRole('button', { name: /^Picture/ })).toBeVisible();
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

    test('shows the popovers below their target', async({ editor, page }) => {
      const image = '<img src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7" width="50" height="50">';
      await editor.open({
        style,
        html: `<p><a href="#">link</a></p><table><tbody><tr><td>cell</td></tr></tbody></table><p>${image}</p>`,
        options: { height: 400, popatmouse: false },
      });

      for (const [name, selector] of [['link', 'a'], ['table', 'td'], ['image', 'img']]) {
        const popover = page.locator(`.note-${name}-popover`);
        const node = editor.editable.locator(selector);
        await node.click();
        await expect(popover).toBeVisible();

        const box = await popover.boundingBox();
        const target = await node.boundingBox();
        // An image popover starts at the top of the image.
        const top = target.y + (name === 'image' ? 0 : target.height);
        expect(Math.abs(box.x - target.x), `${name}: left`).toBeLessThan(20);
        expect(box.y - top, `${name}: top`).toBeGreaterThan(-5);
        expect(box.y - top, `${name}: top`).toBeLessThan(30);
        expect(box.width, `${name}: width`).toBeLessThan(500);

        // It may cover the next target.
        await page.evaluate(() => window.$('.note-popover').hide());
      }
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
