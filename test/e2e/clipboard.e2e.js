import { test, expect } from './support/fixtures.js';

// These use the real clipboard of the browser. Nothing dispatches a paste
// event: a scripted one is untrusted and inserts nothing.

test('pastes copied text as text', async({ editor }) => {
  await editor.open();
  await editor.copyText('a &lt;b&gt; c');
  await editor.focus();
  await editor.type('1');
  await editor.paste();
  await editor.type('2');

  await editor.expectHtml('<p>1a &lt;b&gt; c2</p>');
});

test('pastes copied HTML with its formatting, and undoes it', async({ editor }) => {
  await editor.open({ record: ['onChange'] });
  await editor.copyHtml('<b>rich</b> <a href="https://example.com/">link</a>');
  await editor.focus();
  await editor.type('text ');
  await editor.paste();

  // Browsers add inline styles of their own, so check the elements only.
  await expect(editor.editable).toHaveText('text rich link');
  await expect(editor.editable.locator('b')).toHaveText('rich');
  await expect(editor.editable.locator('a')).toHaveAttribute('href', 'https://example.com/');

  // The paste is recorded by a timer, which ends in onChange.
  await expect.poll(async() => (await editor.calls('onChange')).at(-1)).toEqual([await editor.html()]);
  await editor.undo();
  await expect(editor.editable).toHaveText('text');
  await expect(editor.editable.locator('b')).toHaveCount(0);
});

test('hands a pasted image to onImageUpload', async({ editor, page, context, browserName }) => {
  await editor.open({ record: ['onImageUpload'] });
  if (browserName === 'chromium') {
    // The others allow it on a click.
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  }
  await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    const png = new Promise((resolve) => canvas.toBlob(resolve));
    window.$('<button id="copy">Copy</button>').appendTo('body').on('click', () => {
      window.copied = navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]);
    });
  });
  await page.locator('#copy').click();
  await page.evaluate(() => window.copied);

  await editor.focus();
  await editor.paste();

  await expect.poll(() => editor.calls('onImageUpload')).toEqual([
    [[{ name: 'image.png', type: 'image/png' }]],
  ]);
  await editor.expectHtml('<p><br></p>');
});
