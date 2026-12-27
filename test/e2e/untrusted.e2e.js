import { test, expect } from './support/fixtures.js';

// Contents that somebody else made must not run a script in the editor.

const image = (quote = '"') => `<img src=${quote}data:image/png,${quote} onerror=${quote}window.executed=true${quote}>`;

/** Put contents of one type on the page to drag, and drag it with the mouse. */
async function drop(page, editor, type, content) {
  await page.evaluate(([type, content]) => {
    window.$('<div id="source" draggable="true">drag me</div>').prependTo('body').on('dragstart', (event) => {
      event.originalEvent.dataTransfer.setData(type, content);
    });
  }, [type, content]);

  await page.locator('#source').hover();
  await page.mouse.down();
  const box = await editor.editable.boundingBox();
  const target = [box.x + box.width / 2, box.y + box.height / 2];
  await page.mouse.move(...target, { steps: 5 });
  await expect(editor.root).toHaveClass(/dragover/);
  await page.mouse.move(target[0] + 5, target[1], { steps: 2 });
  await page.mouse.up();
}

/** An image fails to load, and so runs its handler, before this one does. */
function isExecuted(page) {
  return page.evaluate(async() => {
    await new Promise((resolve) => window.$('<img>').on('error', resolve).attr('src', 'data:image/png,').appendTo('body'));
    return !!window.executed;
  });
}

const open = (editor) => editor.open({ html: '<p>text</p>', options: { height: 200 } });

test('drops html without its scripts', async({ editor, page }) => {
  await open(editor);
  await drop(page, editor, 'text/html', `<b onclick="window.executed=true">bold</b>${image()}` +
    '<a href="javascript:window.executed=true">bad</a><a href="https://example.com/">good</a>');

  await expect(editor.editable.locator('b')).toHaveText('bold');
  expect(await isExecuted(page)).toBe(false);
  await expect(editor.editable.locator('[onclick], [onerror]')).toHaveCount(0);
  await expect(editor.editable.locator('a', { hasText: 'bad' })).not.toHaveAttribute('href');
  await expect(editor.editable.locator('a', { hasText: 'good' })).toHaveAttribute('href', 'https://example.com/');

  await editor.undo();
  await editor.expectHtml('<p>text</p>');
});

// Firefox and WebKit give such an element for `document.body`.
test('drops html around an element with the name of the body', async({ editor, page }) => {
  await open(editor);
  await drop(page, editor, 'text/html', `<p>before</p><form name="body"><p>inside</p></form>${image()}<p>after</p>` +
    `<img name="body" src="data:image/png," onerror="window.executed=true">`);

  for (const text of ['before', 'inside', 'after']) {
    await expect(editor.editable).toContainText(text);
  }
  expect(await isExecuted(page)).toBe(false);
  await expect(editor.editable.locator('[onerror], [name]')).toHaveCount(0);
});

test('drops plain text as text, line by line', async({ editor, page }) => {
  await open(editor);
  await drop(page, editor, 'text/plain', `${image()}\ndropped`);

  await expect(editor.editable).toContainText('dropped');
  expect(await isExecuted(page)).toBe(false);
  const lines = (await editor.editable.innerText()).split('\n').filter((line) => line);
  expect(lines.some((line) => line.includes(image()) && !line.includes('dropped'))).toBe(true);

  await editor.undo();
  await editor.expectHtml('<p>text</p>');
});

// The browser keeps the title of a pasted cell: it is harmless until the
// editor copies it to a new cell.
test('adds a row to a pasted table without running its attributes', async({ editor, page }) => {
  await open(editor);
  await page.evaluate((title) => {
    window.$('<textarea id="source">copy me</textarea>').appendTo('body').on('copy', (event) => {
      const $table = window.$('<table><tr><td>cell</td></tr></table>');
      $table.find('td').attr('title', title);
      event.originalEvent.clipboardData.setData('text/html', $table[0].outerHTML);
      event.preventDefault();
    });
  }, `'>${image('"')}`);
  await page.locator('#source').click();
  await editor.press('ControlOrMeta+A', 'ControlOrMeta+C');

  await editor.focus();
  await editor.paste();
  await editor.editable.locator('td').click();
  await page.locator('.note-table-popover button:has(.note-icon-row-below)').click();

  await expect(editor.editable.locator('td')).toHaveCount(2);
  expect(await isExecuted(page)).toBe(false);
  await expect(editor.editable.locator('img')).toHaveCount(0);
});

test('makes no link to a script in the link dialog', async({ editor, page }) => {
  await editor.open({ html: '<p>text</p>', options: { height: 200 }, record: ['onChange'] });
  await editor.focus();
  await editor.selectLeft(4);
  const link = async(url) => {
    await editor.button('link').click();
    const dialog = page.locator('.link-dialog');
    await dialog.locator('.note-link-url').fill(url);
    await dialog.locator('.note-link-btn').click();
    await expect(dialog).toBeHidden();
  };

  await link('JavaScript:window.executed=true');
  await editor.expectHtml('<p>text</p>');
  expect(await editor.calls('onChange')).toEqual([]);

  // The text is still selected, so the next try links it.
  await link('https://example.com/');
  await expect(editor.editable.locator('a')).toHaveAttribute('href', 'https://example.com/');
  await expect(editor.editable.locator('a')).toHaveText('text');
  await editor.undo();
  await editor.expectHtml('<p>text</p>');
});

test('leaves a typed script url as text', async({ editor }) => {
  await editor.open({ options: { height: 200 } });
  await editor.focus();
  await editor.type('javascript://%0awindow.executed=true www.example.com ');

  await expect(editor.editable.locator('a')).toHaveCount(1);
  await expect(editor.editable.locator('a')).toHaveAttribute('href', 'http://www.example.com');
  await expect(editor.editable).toContainText('javascript://%0awindow.executed=true www.example.com');
});
