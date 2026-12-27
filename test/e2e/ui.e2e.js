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

    test('has one tab stop in the toolbar and arrows between its buttons', async({ editor, page }) => {
      await editor.open({ style, html: '<p>hello</p>' });
      await page.evaluate(() => window.$('<input id="before">').prependTo('body'));
      const toolbar = page.getByRole('toolbar');
      const first = editor.button('magic');
      const last = editor.button('question');

      await page.locator('#before').focus();
      await editor.press('Tab');
      await expect(first).toBeFocused();
      await editor.press('ArrowLeft');
      await expect(last).toBeFocused();
      await editor.press('ArrowRight', 'ArrowRight');
      await expect(editor.button('bold')).toBeFocused();
      await editor.press('End');
      await expect(last).toBeFocused();
      await editor.press('Home', 'ArrowRight');
      await expect(toolbar.locator('button[tabindex="0"]')).toHaveCount(1);
      await editor.press('Tab');
      await expect(editor.editable).toBeFocused();
      await editor.press('Shift+Tab');
      await expect(editor.button('bold')).toBeFocused();
      await editor.press('Shift+Tab');
      await expect(page.locator('#before')).toBeFocused();
    });

    test('formats the selection with the keyboard in the toolbar', async({ editor }) => {
      await editor.open({ style, html: '<p>hello</p>' });
      const bold = editor.button('bold');
      await expect(bold).toHaveAttribute('aria-pressed', 'false');
      await editor.focus();
      await editor.selectLeft(5);
      await editor.press('Shift+Tab', 'ArrowRight', 'Enter');
      await editor.expectHtml('<p><b>hello</b></p>');
      await expect(bold).toHaveAttribute('aria-pressed', 'true');
      await expect(editor.editable).toBeFocused();
      expect(await editor.selectedText()).toBe('hello');
    });

    test('opens a menu with the keyboard, picks from it and leaves it', async({ editor }) => {
      await editor.open({ style, html: '<p>hello</p>' });
      const toggle = editor.button('magic');
      const menu = editor.toolbar.getByRole('menu', { name: 'Style' });
      await expect(toggle).toHaveAttribute('aria-expanded', 'false');

      for (const open of ['Enter', 'Space', 'ArrowDown']) {
        await toggle.focus();
        await editor.press(open);
        await expect(menu).toBeVisible();
        await expect(toggle).toHaveAttribute('aria-expanded', 'true');
        await expect(menu.getByRole('menuitem').first()).toBeFocused();
        await editor.press('Escape');
        await expect(menu).toBeHidden();
        await expect(toggle).toHaveAttribute('aria-expanded', 'false');
        await expect(toggle).toBeFocused();
      }

      await editor.press('Enter', 'ArrowDown', 'Tab');
      await expect(menu).toBeHidden();
      await expect(editor.editable).toBeFocused();

      for (const [pick, tag] of [['Enter', 'h1'], ['Space', 'h2']]) {
        await toggle.focus();
        await editor.press('Enter');
        const item = menu.locator(`[data-value="${tag}"]`);
        for (let i = 0; i < 20 && !await item.evaluate((node) => node === document.activeElement); i++) {
          await editor.press('ArrowDown');
        }
        await editor.press(pick);
        await expect(menu).toBeHidden();
        await expect(toggle).toHaveAttribute('aria-expanded', 'false');
        await expect(editor.editable.locator(tag)).toHaveText('hello');
      }
    });

    test('picks a color and an alignment with the keyboard', async({ editor }) => {
      await editor.open({ style, html: '<p>hello</p>' });
      await editor.focus();
      await editor.selectLeft(5);
      const color = editor.toolbar.locator('.note-color .dropdown-toggle');
      for (const open of ['Enter', 'ArrowDown']) {
        await color.focus();
        await editor.press(open);
        await expect(editor.toolbar.locator('.note-color-reset').first()).toBeFocused();
        await editor.press('Escape');
        await expect(color).toBeFocused();
      }
      await editor.press('Enter', 'ArrowRight', 'ArrowRight', 'Enter');
      await expect(editor.editable.locator('[style*="background-color: rgb(66, 66, 66)"]')).toHaveText('hello');

      await editor.button('align-left').first().focus();
      await editor.press('Enter', 'ArrowRight', 'Enter');
      await expect(editor.editable.locator('p')).toHaveCSS('text-align', 'center');
    });

    test('presses the buttons in a menu once with Space', async({ editor, page }) => {
      await editor.open({ style, html: '<p>hello</p>' });
      await editor.focus();
      await page.evaluate(() => {
        window.clicks = [];
        document.addEventListener('click', ({ target }) => {
          if (target.closest('.note-align, .note-palette')) {
            window.clicks.push(target.className);
          }
        }, true);
      });
      await editor.button('align-left').first().focus();
      await editor.press('Enter', 'ArrowRight', 'Space');
      await expect(editor.editable.locator('p')).toHaveCSS('text-align', 'center');
      expect(await page.evaluate(() => window.clicks.length)).toBe(1);
    });

    test('moves with all arrows in menus of buttons', async({ editor }) => {
      await editor.open({ style, html: '<p>hello</p>' });
      for (const [toggle, items] of [
        [editor.toolbar.locator('.note-color .dropdown-toggle'), editor.toolbar.locator('.note-color .note-dropdown-menu button:visible')],
        [editor.button('align-left').first(), editor.toolbar.locator('.note-align button')],
      ]) {
        await toggle.focus();
        await editor.press('ArrowDown');
        await expect(items.nth(0)).toBeFocused();
        for (const [key, idx] of [['ArrowDown', 1], ['ArrowDown', 2], ['ArrowUp', 1], ['ArrowRight', 2], ['ArrowLeft', 1]]) {
          await editor.press(key);
          await expect(items.nth(idx)).toBeFocused();
        }
        await editor.press('Escape');
        await expect(toggle).toBeFocused();
      }
    });

    test('closes the colors after a pick with the keyboard, not with the mouse', async({ editor }) => {
      await editor.open({ style, html: '<p>hello</p>' });
      await editor.focus();
      await editor.selectLeft(5);
      const toggle = editor.toolbar.locator('.note-color .dropdown-toggle');
      const menu = editor.toolbar.locator('.note-color .note-dropdown-menu');

      await toggle.click();
      await menu.locator('[data-value="#FF0000"]').first().click();
      await expect(editor.editable.locator('[style*="rgb(255, 0, 0)"]')).toHaveText('hello');
      await expect(menu).toBeVisible();
      await toggle.click();
      await expect(menu).toBeHidden();

      for (const [key, color] of [['Enter', 'rgb(66, 66, 66)'], ['Space', 'rgb(99, 99, 99)']]) {
        await toggle.focus();
        await editor.press('Enter', 'ArrowRight', 'ArrowRight', ...(key === 'Space' ? ['ArrowRight'] : []), key);
        await expect(editor.editable.locator(`[style*="${color}"]`)).toHaveText('hello');
        await expect(menu).toBeHidden();
        await expect(toggle).toHaveAttribute('aria-expanded', 'false');
        await expect(editor.editable).toBeFocused();
      }
    });

    test('tells the current value in a menu', async({ editor }) => {
      await editor.open({
        style, html: '<p style="font-family: Arial">hello</p>',
        options: { toolbar: [['font', ['fontname']]], fontNames: ['Arial', 'Verdana'], fontNamesIgnoreCheck: ['Arial', 'Verdana'] },
      });
      await editor.focus();
      await editor.press('ArrowLeft');
      await editor.toolbar.getByRole('button', { name: /Font Family/ }).click();
      const menu = editor.toolbar.getByRole('menu', { name: 'Font Family' });
      await expect(menu.getByRole('menuitemradio', { name: 'Arial', checked: true })).toBeVisible();
      await expect(menu.getByRole('menuitemradio', { name: 'Verdana', checked: false })).toBeVisible();
    });

    test('keeps a tab stop in the code view and gives one to a plugin', async({ editor, page }) => {
      await editor.open({ style });
      await page.evaluate(() => {
        window.$('#summernote').summernote('destroy');
        window.$('#summernote').summernote({
          toolbar: [['mine', ['raw', 'made']], ['view', ['codeview']]],
          buttons: {
            raw: () => window.$('<button type="button" class="raw">raw</button>'),
            made: () => window.$.summernote.ui.button({ contents: 'made', className: 'made' }).render(),
          },
        });
      });
      const stop = editor.toolbar.locator('button[tabindex="0"]');
      await expect(stop).toHaveText('raw');
      await stop.focus();
      await editor.press('ArrowRight');
      await expect(editor.toolbar.locator('.made')).toBeFocused();

      await editor.press('ArrowRight', 'Enter');
      await expect(editor.codable).toBeVisible();
      await expect(stop).toHaveClass(/btn-codeview/);
      await expect(stop).toHaveAttribute('aria-pressed', 'true');
    });

    test('is dark only if the page says so', async({ editor, page }) => {
      const luminance = (color) => {
        const [r, g, b] = color.match(/[\d.]+/g).map(Number);
        return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
      };
      /** The text and the background of the surfaces, as light (1) or dark (0). */
      const surfaces = async() => {
        const colors = await page.evaluate(() => {
          const $ = window.$;
          $('.note-modal, .note-link-popover').css('display', 'block');
          return ['.note-fontname .note-dropdown-menu', '.note-link-popover', '.modal-content, .note-modal-content'].map((selector) => {
            const { color, backgroundColor } = getComputedStyle($(selector)[0]);
            return [color, backgroundColor];
          });
        });
        return colors.map((pair) => pair.map((color) => Math.round(luminance(color))));
      };
      const light = Array(3).fill([0, 1]);
      const html = '<p style="color: rgb(1, 2, 3)">hello</p>';
      const setTheme = (selector, theme) => page.evaluate(([selector, theme]) => {
        window.$(selector).attr('data-bs-theme', theme);
      }, [selector, theme]);

      await page.emulateMedia({ colorScheme: 'dark' });
      await editor.open({ style, html });
      expect(await surfaces()).toEqual(light);

      await setTheme('html', 'dark');
      expect(await surfaces()).toEqual(['bs5', 'lite'].includes(style) ? Array(3).fill([1, 0]) : light);
      await expect(editor.editable.locator('p')).toHaveCSS('color', 'rgb(1, 2, 3)');

      await setTheme('.note-editor', 'light');
      expect(await surfaces()).toEqual(light);
    });

    test('takes its colors from the page in any theme', async({ editor, page }) => {
      await editor.open({ style });
      const bar = () => editor.root.locator('.note-statusbar').evaluate((node) => getComputedStyle(node).backgroundColor);
      const color = 'rgb(1, 2, 3)';
      for (const selector of ['html', ':root', 'body', '.note-editor']) {
        const tag = await page.addStyleTag({ content: `${selector} { --note-bar-bg: ${color}; }` });
        for (const theme of [null, 'light', 'dark']) {
          await page.evaluate((theme) => window.$('html').attr('data-bs-theme', theme), theme);
          expect(await bar(), `${selector}, ${theme}`).toBe(color);
        }
        // a light part of a light page changes nothing either
        await page.evaluate(() => {
          window.$('html').attr('data-bs-theme', 'light');
          window.$('.note-editor').attr('data-bs-theme', 'light');
        });
        expect(await bar(), `${selector}, light twice`).toBe(color);
        await page.evaluate(() => window.$('.note-editor').removeAttr('data-bs-theme'));
        await tag.evaluate((node) => node.remove());
      }
    });

    if (style === 'lite') {
      test('has readable dialogs and a background with the own colors of a page', async({ editor, page }) => {
        await editor.open({ style, options: { dialogsInBody: true } });
        const css = (selector, name) => page.evaluate(([selector, name]) => (
          getComputedStyle(window.$(selector)[0]).getPropertyValue(name)
        ), [selector, name]);
        const tag = await page.addStyleTag({ content: 'body { --note-bg: rgb(1, 1, 1); --note-color: rgb(250, 250, 250); }' });
        for (const selector of ['.note-modal-content', '.note-popover', '.note-input']) {
          expect(await css(selector, 'color'), selector).toBe('rgb(250, 250, 250)');
        }
        await tag.evaluate((node) => node.remove());

        await page.evaluate(() => window.$('.note-editor').attr('data-bs-theme', 'dark'));
        expect(await css('.note-editor', 'background-color')).not.toBe('rgba(0, 0, 0, 0)');
      });

      test('has a readable main button in a dark dialog', async({ editor, page }) => {
        await editor.open({ style });
        const contrast = () => page.evaluate(() => {
          const { color, backgroundColor } = getComputedStyle(window.$('.note-btn-primary')[0]);
          const [a, b] = [color, backgroundColor].map((value) => {
            const [r, g, b] = value.match(/[\d.]+/g).map((part) => {
              const c = part / 255;
              return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
            });
            return 0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05;
          });
          return Math.max(a, b) / Math.min(a, b);
        });
        expect(await contrast()).toBeCloseTo(2.99, 1);
        await page.evaluate(() => window.$('html').attr('data-bs-theme', 'dark'));
        expect(await contrast()).toBeGreaterThan(4.5);
      });
    }
  });
}
