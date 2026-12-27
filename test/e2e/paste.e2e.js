import { test, expect } from './support/fixtures.js';
import * as clipboard from '../support/clipboard.js';

// Pastes what applications put on the clipboard. A page writes it there, and
// the browser reads it: only the application is missing.

const caret = 'Z';

const word = (body) => `<html xmlns:o="urn:schemas-microsoft-com:office:office"><body>${body}</body></html>`;

/** Typing goes on right after the pasted text. */
async function pasteAndType(editor) {
  await editor.paste();
  await editor.type(caret);
}

[
  ['Word for Windows', clipboard.wordWindows, clipboard.wordCleaned.replace('<td><br></td>', `<td>${caret}</td>`)],
  ['Word for Mac', clipboard.wordMac, clipboard.wordCleaned.replace('<td><br></td>', `<td>${caret}</td>`)],
  ['Excel', clipboard.excel, clipboard.excelCleaned.replace('1,200', `1,200${caret}`)],
  ['Google Docs', clipboard.googleDocs, clipboard.googleDocsCleaned.replace('<td>B</td>', `<td>B${caret}</td>`)],
].forEach(([name, html, expected]) => {
  test(`pastes ${name} into an empty editor, and undoes it at once`, async({ editor }) => {
    await editor.open({ html: '<p><br></p>', options: { height: 300 }, record: ['onChange'] });
    await editor.setClipboard({ html, text: 'text' });
    await editor.focus();
    await editor.paste();
    await expect.poll(() => editor.html()).toContain('</table>');
    expect(await editor.calls('onChange')).toHaveLength(1);
    await editor.type(caret);
    await editor.expectHtml(expected);

    await editor.undo();
    await editor.undo();
    await editor.expectHtml('<p><br></p>');
  });
});

[
  ['a line', word('<p>X</p>'), '<p>ab|cd</p>', '<p>abXZcd</p>'],
  ['a part of a line', clipboard.googleDocsText, '<p>ab|cd</p>', '<p>absome <b>wordsZ</b>cd</p>'],
  ['two lines', word('<p>X</p><p>Y</p>'), '<p>ab|cd</p>', '<p>ab</p><p>X</p><p>YZ</p><p>cd</p>'],
  ['two lines', word('<p>X</p><p>Y</p>'), '<p>ab|</p>', '<p>ab</p><p>X</p><p>YZ</p>'],
  ['two lines', word('<p>X</p><p>Y</p>'), '<p>a[b</p><p>c]d</p>', '<p>a</p><p>X</p><p>YZ</p><p>d</p>'],
  ['two lines', word('<p>X</p><p>Y</p>'), '<p>[ab</p><p>cd]</p>', '<p>X</p><p>YZ</p>'],
  ['a line', word('<p>X</p>'), '<p>a[b]c</p>', '<p>aXZc</p>'],
  ['a list', word('<ul><li>X</li><li>Y</li></ul>'), '<p>ab|</p><p>cd</p>', '<p>ab</p><ul><li>X</li><li>YZ</li></ul><p>cd</p>'],
  ['a list', word('<ul><li>X</li><li>Y</li></ul>'), '<ul><li>|<br></li></ul>', '<ul><li>X</li><li>YZ</li></ul>'],
  ['two lines', word('<p>X</p><p>Y</p>'), '<table><tbody><tr><td>|<br></td></tr></tbody></table>', '<table><tbody><tr><td><p>X</p><p>YZ</p></td></tr></tbody></table>'],
  ['a line', word('<p>X</p>'), '<p>|<br></p>', '<p>XZ</p>'],
  ['a heading', word('<h1>X</h1>'), '<ul><li>ab|</li></ul>', '<ul><li>ab</li></ul><h1>XZ</h1>'],
].forEach(([name, html, before, after]) => {
  test(`pastes ${name} into ${before}`, async({ editor }) => {
    await editor.open();
    await editor.setClipboard({ html, text: 'text' });
    await editor.select(before);
    await pasteAndType(editor);

    await editor.expectHtml(after);
  });
});

test('keeps the styles of a page that is pasted over two paragraphs', async({ editor }) => {
  await editor.open();
  await editor.copyHtml('x<span style="color: rgb(255, 0, 0)">red</span>y');
  await editor.select('<p>a[b</p><p>c]d</p>');
  await editor.paste();

  await expect(editor.editable).toContainText('axredyd');
  await editor.page.waitForTimeout(50);
  expect(await editor.html()).toMatch(/color: rgb\(255, 0, 0\)[^>]*>red</);
});

test('goes on with a list of Word on Enter', async({ editor }) => {
  const item = (text) => `<p style='mso-list:l0 level1 lfo1'><span style='mso-list:Ignore'>\u00b7<span>&nbsp;&nbsp; </span></span>${text}</p>`;
  await editor.open();
  await editor.setClipboard({ html: word(item('one') + item('two')), text: 'text' });
  await editor.focus();
  await editor.paste();
  await editor.press('Enter');
  await editor.type('three');

  await editor.expectHtml('<ul><li>one</li><li>two</li><li>three</li></ul>');
});

test('scrolls to the end of a long text', async({ editor }) => {
  await editor.open({ options: { height: 200 } });
  await editor.setClipboard({ html: word('<p>line</p>'.repeat(50)), text: 'text' });
  await editor.focus();
  await editor.paste();

  await expect(editor.editable.locator('p')).toHaveCount(50);
  await expect(editor.editable.locator('p').last()).toBeInViewport();
});

test('pastes a page with its formatting', async({ editor }) => {
  await editor.open();
  await editor.setClipboard({ html: clipboard.webPage, text: 'text' });
  await editor.focus();
  await editor.paste();

  await expect(editor.editable.locator('h2.title')).toHaveText('Web title');
  await expect(editor.editable.locator('.content strong')).toHaveText('bold');
  await expect(editor.editable.locator('.content a.link')).toHaveAttribute('href', 'https://example.com/x');
});

test('pastes the formatting of a style sheet without the sheet', async({ editor }) => {
  await editor.open();
  await editor.setClipboard({ html: '<style>p { color: rgb(1, 2, 3) }</style><p>a</p><p>b</p>', text: 'text' });
  await editor.focus();
  await editor.paste();

  await expect(editor.editable.locator('p', { hasText: 'b' })).toHaveCSS('color', 'rgb(1, 2, 3)');
  await expect(editor.editable.locator('style')).toHaveCount(0);
});

test('pastes what was copied in the editor as it is', async({ editor, page }) => {
  await editor.open({ html: '<p class="MsoNormal" style="font-family: Arial;">one</p><p>two</p>' });
  await editor.focus();
  await editor.press('ControlOrMeta+A', 'ControlOrMeta+C');
  await page.evaluate(() => window.$('.note-editable').html('<p><br></p>'));
  await editor.focus();
  await editor.paste();

  await expect(editor.editable.locator('.MsoNormal')).toHaveText('one');
  await expect(editor.editable.locator('.MsoNormal')).toHaveCSS('font-family', 'Arial');
});

test.describe('a line that is copied up to the start of the next one', () => {
  const lines = '<p>Line 1</p><p>[Line 2</p><p>]Line 3</p>';
  const copy = async(editor, html) => {
    await editor.select(html);
    await editor.press('ControlOrMeta+C');
  };

  test('is pasted without an empty line after a triple click', async({ editor }) => {
    await editor.open({ html: '<p>Line 1</p><p>Line 2</p><p>Line 3</p>' });
    await editor.editable.locator('p').nth(1).click({ clickCount: 3 });
    await editor.press('ControlOrMeta+C');
    await editor.editable.locator('p').first().click();
    await editor.press('End');
    await pasteAndType(editor);

    await editor.expectHtml('<p>Line 1Line 2Z</p><p>Line 2</p><p>Line 3</p>');
  });

  [
    ['<p>x|</p><p>y</p>', '<p>xLine 2Z</p><p>y</p>'],
    ['<p>x|</p><p><br></p><p>y</p>', '<p>xLine 2Z</p><p><br></p><p>y</p>'],
    ['<h2>x|</h2>', '<h2>xLine 2Z</h2>'],
    ['<ul><li>x|</li><li>y</li></ul>', '<ul><li>xLine 2Z</li><li>y</li></ul>'],
    ['<ul><li>x|<ul><li>n</li></ul></li></ul>', '<ul><li>xLine 2Z<ul><li>n</li></ul></li></ul>'],
    ['<table><tbody><tr><td>x|</td><td>y</td></tr></tbody></table>', '<table><tbody><tr><td>xLine 2Z</td><td>y</td></tr></tbody></table>'],
    ['<p>|<br></p><p>y</p>', '<p>Line 2Z</p><p>y</p>'],
    ['<p>[ab]</p><p>y</p>', '<p>Line 2Z</p><p>y</p>'],
    ['<p>x<br>|<br></p>', '<p>x<br>Line 2Z</p>'],
  ].forEach(([before, after]) => {
    test(`is pasted into ${before}`, async({ editor }) => {
      await editor.open();
      await copy(editor, lines);
      await editor.select(before);
      await pasteAndType(editor);

      await editor.expectHtml(after);
    });
  });

  test('stays a line of its own at the start of another', async({ editor }) => {
    await editor.open();
    await copy(editor, lines);
    await editor.select('<p>|x</p>');
    await editor.paste();

    await editor.expectHtml('<p>Line 2</p><p>x</p>');
  });

  [
    ['before an empty line', '<p>[Line 2</p><p>]<br></p>', /^<p>xLine 2Z<\/p>$/],
    ['with a heading', '<h1>[A</h1><p>]Line 3</p>', /^<p>x<\/p><h1>AZ<\/h1>$/],
    ['with two paragraphs', '<p>[A</p><p>B</p><p>]Line 3</p>', /^<p>x(?:<\/p><p>)?A<\/p><p>BZ<\/p>$/],
    ['with an empty line in the middle', '<p>[A</p><p><br></p><p>B</p><p>]Line 3</p>', /^<p>x(?:<\/p><p>)?A<\/p><p><br><\/p><p>BZ<\/p>$/],
    ['with an empty line at the end', '<p>[A</p><p><br></p><p>]Line 3</p>', /^<p>x(?:<\/p><p>)?A<\/p>(?:<p><br><\/p>)?<p>Z<\/p>$/],
  ].forEach(([name, html, expected]) => {
    test(`keeps what was selected ${name}`, async({ editor }) => {
      await editor.open();
      await copy(editor, html);
      await editor.select('<p>x|</p>');
      await pasteAndType(editor);

      await expect.poll(() => editor.html()).toMatch(expected);
    });
  });

  test('is undone and done again at once', async({ editor, page }) => {
    await editor.open({ html: '<p>Line 1</p><p>Line 2</p><p>Line 3</p>', record: ['onChange', 'onPaste'] });
    await editor.select(lines);
    await editor.press('ControlOrMeta+C');
    await editor.editable.locator('p').first().click();
    await editor.press('End');
    await editor.paste();
    const after = '<p>Line 1Line 2</p><p>Line 2</p><p>Line 3</p>';
    await editor.expectHtml(after);
    await expect.poll(async() => (await editor.calls('onChange')).at(-1)).toEqual([after]);
    expect(await page.evaluate(() => window.calls.onPaste.length)).toBe(1);

    await editor.undo();
    await editor.expectHtml('<p>Line 1</p><p>Line 2</p><p>Line 3</p>');
    await editor.redo();
    await editor.expectHtml(after);
  });

  test('is not pasted if there is no room for it', async({ editor }) => {
    await editor.open({ options: { maxTextLength: 20 } });
    await copy(editor, lines);
    await editor.select('<p>0123456789abcdef|</p>');
    await editor.paste();
    await editor.page.waitForTimeout(50);

    expect(await editor.html()).toBe('<p>0123456789abcdef</p>');
  });

  test('is cut as before, and pasted at the end of a line', async({ editor }) => {
    await editor.open();
    await editor.select(lines);
    await editor.press('ControlOrMeta+X');
    // WebKit leaves a line break at the end
    await expect.poll(() => editor.html()).toMatch(/^<p>Line 1<\/p><p>Line 3(?:<br>)?<\/p>$/);
    await editor.editable.locator('p').first().click();
    await editor.press('End');
    await pasteAndType(editor);

    await expect.poll(() => editor.html()).toMatch(/^<p>Line 1Line 2Z<\/p><p>Line 3(?:<br>)?<\/p>$/);
  });
});

[['a page', clipboard.hostile], ['Word', clipboard.hostileWord]].forEach(([name, html]) => {
  test(`pastes what claims to be from ${name} without its scripts and styles`, async({ editor, page }) => {
    await editor.open();
    await editor.setClipboard({ html, text: 'text' });
    await editor.focus();
    await editor.paste();
    await expect(editor.editable).toContainText('hostile');
    // Parse it once more, as undo and forms do.
    await page.evaluate(async() => {
      window.$('.note-editable').html(window.$('#summernote').summernote('code'));
      await new Promise((resolve) => window.$('<img>').on('error', resolve).attr('src', 'data:image/png,').appendTo('body'));
    });

    expect(await page.evaluate(() => !!window.executed)).toBe(false);
    await expect(editor.editable.locator('script, link, meta, base, style:not(math *)')).toHaveCount(0);
    expect(await editor.editable.evaluate((root) => Array.from(root.querySelectorAll('*'))
      .flatMap((node) => Array.from(node.attributes, ({ name, value }) => `${name}=${value}`))
      .filter((attribute) => /^on|^(?:xlink:)?(?:href|src)=\s*java|^srcdoc/.test(attribute)))).toEqual([]);
    await expect(page.locator('body')).not.toHaveCSS('outline-color', 'rgb(1, 2, 3)');
  });
});

[false, true].forEach((isPrevented) => {
  test(isPrevented ? 'leaves an image to onPaste if that prevents the default' : 'pastes an image', async({ editor, page, context, browserName }) => {
    if (browserName === 'chromium') { // the others do not ask, and do not know these names
      await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    }
    await editor.open({ html: '<p>a</p>', record: ['onChange'] });
    await page.evaluate(async(isPrevented) => {
      window.$('#summernote').on('summernote.paste', (_, event) => {
        window.pastedFiles = event.originalEvent.clipboardData.files.length;
        if (isPrevented) {
          event.preventDefault();
        }
      });
      const canvas = document.createElement('canvas');
      const image = await new Promise((resolve) => canvas.toBlob(resolve));
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': image })]);
    }, isPrevented);
    await editor.focus();
    await editor.paste();

    await expect.poll(() => page.evaluate(() => window.pastedFiles)).toBe(1);
    if (isPrevented) {
      await page.waitForTimeout(200);
      await editor.expectHtml('<p>a</p>');
    } else {
      await expect(editor.editable.locator('img')).toHaveCount(1);
    }
  });
});

test('pastes plain text of Word with the shortcut for that', async({ editor, page, browserName }) => {
  test.skip(browserName === 'webkit', 'has no such shortcut in the tests');
  await editor.open();
  await editor.setClipboard({ html: word('<p><b>rich</b></p>'), text: 'plain' });
  await editor.focus();
  if (browserName === 'chromium') {
    const client = await page.context().newCDPSession(page);
    await client.send('Input.dispatchKeyEvent', {
      type: 'keyDown', key: 'v', code: 'KeyV', windowsVirtualKeyCode: 86, modifiers: 12, commands: ['pasteAndMatchStyle'],
    });
  } else {
    await editor.press('ControlOrMeta+Shift+V');
  }

  await editor.expectHtml('<p>plain</p>');
});
