import { test, expect, styles } from './support/fixtures.js';

/** The computed values of some properties, to compare a component in two places. */
const computed = (locator, names) => locator.evaluate((node, names) => {
  const style = getComputedStyle(node);
  return names.map((name) => `${name}: ${style.getPropertyValue(name)}`);
}, names);

// not the height of a text, which depends on the font of the page
const LAYOUT = ['padding', 'margin', 'width', 'min-width', 'display', 'border-top-width'];

for (const style of Object.keys(styles)) {
  test.describe(style, () => {
    test('draws the color dropdown of air mode like the one of the toolbar', async({ editor, page }) => {
      const parts = async(root) => {
        await root.locator('.note-color .dropdown-toggle').click();
        const menu = root.locator('.note-color .note-dropdown-menu');
        await expect(menu).toBeVisible();
        return Promise.all(['.note-color-btn', '.note-palette', '.note-palette-title', '.note-color-reset']
          .map((selector) => computed(menu.locator(selector).first(), LAYOUT)));
      };
      await editor.open({ style, html: '<p>hello world</p>' });
      const expected = await parts(editor.toolbar);
      expect(expected[0]).toEqual(expect.arrayContaining(['width: 20px', 'padding: 0px']));

      await editor.open({ style, html: '<p>hello world</p>', options: { airMode: true } });
      await editor.editable.locator('p').dblclick({ position: { x: 20, y: 8 } });
      const popover = page.locator('.note-air-popover');
      await expect(popover).toBeVisible();
      expect(await parts(popover)).toEqual(expected);
      expect(await computed(popover.locator('.note-children-container'), ['padding'])).toEqual(['padding: 0px 0px 5px 5px']);
    });

    test('highlights the active hint and scrolls a long list', async({ editor, page }) => {
      await editor.open({ style });
      await page.evaluate(() => {
        const words = Array.from({ length: 30 }, (_, i) => `apple${i}`);
        window.$('#summernote').summernote('destroy');
        window.$('#summernote').summernote({
          hint: { match: /\b(\w+)$/, search: (word, callback) => callback(words.filter((item) => item.startsWith(word))) },
        });
      });
      await editor.focus();
      await editor.type('ap');

      const content = page.locator('.note-hint-popover .note-children-container');
      await expect(content).toBeVisible();
      expect(await computed(content, ['padding', 'max-height', 'overflow-y']))
        .toEqual(['padding: 3px', 'max-height: 150px', 'overflow-y: auto']);
      expect(await computed(content.locator('.note-hint-item.active'), ['color', 'background-color']))
        .toEqual(['color: rgb(255, 255, 255)', 'background-color: rgb(66, 139, 202)']);
    });

    test('draws the toolbar in toolbarContainer like the one in the editor', async({ editor, page }) => {
      const parts = async() => {
        await editor.button('font').locator('xpath=..').locator('.dropdown-toggle').click();
        await expect(editor.toolbar.locator('.note-color .note-dropdown-menu')).toBeVisible();
        return Promise.all([
          computed(editor.toolbar, ['padding', 'margin', 'background-color']),
          ...['.note-btn-group', '.note-color-btn', '.note-palette', '.note-dimension-picker-mousecatcher']
            .map((selector) => computed(editor.toolbar.locator(selector).first(), LAYOUT)),
        ]);
      };
      await editor.open({ style });
      const expected = await parts();

      await editor.open({ style });
      await page.evaluate(() => {
        window.$('#summernote').summernote('destroy');
        window.$('<div id="bar"></div>').prependTo('body');
        window.$('#summernote').summernote({ toolbarContainer: '#bar' });
      });
      await expect(page.locator('#bar > .note-toolbar')).toBeVisible();
      expect(await parts()).toEqual(expected);
    });
  });
}
