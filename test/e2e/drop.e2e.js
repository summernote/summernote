import { test, expect } from './support/fixtures.js';

// What `disableDragAndDrop` leaves to the browser, and what it does not.

const options = { height: 200, disableDragAndDrop: true };
const source = '<div id="source">outside <b id="dropped" data-x="1">bold</b></div>';

/** Select the contents of an element, and drag them with the mouse. */
async function dragContents(page, from, to) {
  await from.evaluate((node) => window.getSelection().selectAllChildren(node));
  const start = await from.boundingBox();
  const end = await to.boundingBox();

  await page.mouse.move(start.x + 10, start.y + start.height / 2);
  await page.mouse.down();
  // On a Mac, a press that moves at once selects instead of dragging.
  await page.waitForTimeout(400);
  await page.mouse.move(start.x + 25, start.y + start.height / 2, { steps: 4 });
  await page.mouse.move(end.x + end.width / 2, end.y + end.height / 2, { steps: 6 });
  await page.mouse.up();
}

/** Counts the drops, so that a drag that never started fails the test. */
async function countDrops(page) {
  await page.evaluate(() => {
    window.drops = 0;
    document.addEventListener('drop', () => window.drops++);
  });
  return (count) => expect.poll(() => page.evaluate(() => window.drops)).toBe(count);
}

test('refuses contents of the page with disableDragAndDrop', async({ editor, page }) => {
  await editor.open({ html: '<p>text</p>', options });
  await page.evaluate((source) => window.$(source).prependTo('body'), source);
  const expectDrops = await countDrops(page);

  await dragContents(page, page.locator('#source'), editor.editable);
  await expectDrops(1);
  await editor.expectHtml('<p>text</p>');
});

test('moves a selection inside of the editor with disableDragAndDrop', async({ editor, page }) => {
  await editor.open({ html: '<p>one <b>two</b></p><p>three</p>', options });
  const expectDrops = await countDrops(page);

  await dragContents(page, editor.editable.locator('b'), editor.editable.locator('p').last());
  await expectDrops(1);
  await expect(editor.editable.locator('p').first()).not.toContainText('two');
  await expect(editor.editable.locator('p').last()).toContainText('two');
});

test('refuses contents after a selection was dragged out of the editor', async({ editor, page }) => {
  await editor.open({ html: '<p>text</p>', options });
  await page.evaluate((source) => window.$(source).prependTo('body').after('<input id="field">'), source);
  const expectDrops = await countDrops(page);

  await dragContents(page, editor.editable.locator('p'), page.locator('#field'));
  await expectDrops(1);
  await expect(page.locator('#field')).toHaveValue('text');
  // WebKit takes the first press after a drag for the end of it, on any page.
  await page.locator('#source').click();

  await dragContents(page, page.locator('#source'), editor.editable);
  await expectDrops(2);
  await expect(editor.editable).not.toContainText('outside');
});

test('does not open a dropped file with disableDragAndDrop', async({ editor, page, context, browserName }) => {
  test.skip(browserName !== 'chromium', 'files are dragged over CDP');
  await editor.open({ options: { ...options, placeholder: 'write here' } });
  const expectDrops = await countDrops(page);
  const cdp = await context.newCDPSession(page);

  const dropFile = async(target) => {
    const box = await target.boundingBox();
    for (const type of ['dragEnter', 'dragOver', 'drop']) {
      await cdp.send('Input.dispatchDragEvent', {
        type,
        x: box.x + box.width / 2,
        y: box.y + box.height / 2,
        data: { items: [], files: [import.meta.filename], dragOperationsMask: 1 },
      });
    }
  };

  await dropFile(page.locator('.note-placeholder'));
  await expectDrops(1);
  await page.evaluate(() => window.$('#summernote').summernote('code', '<p>text</p>'));
  await dropFile(editor.editable);
  await expectDrops(2);

  await page.waitForTimeout(300); // the browser opens a file in a new tab
  expect(context.pages()).toHaveLength(1);
  await editor.expectHtml('<p>text</p>');
});
