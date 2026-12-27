import { test, expect } from './support/fixtures.js';

// Typing is recorded late: on Space, Enter, Backspace, Delete and mouseup, and
// before a command and by undo() itself when the content differs from the last record. Every step
// below is therefore a word or a paragraph, never a single character.

test('undo and redo walk through the typed paragraphs', async({ editor }) => {
  await editor.open();
  await editor.focus();
  await editor.type('one');
  await editor.press('Enter');
  await editor.type('two');

  await editor.undo();
  await editor.expectHtml('<p>one</p><p><br></p>');
  // Undoing Enter only joins the paragraphs, it keeps the typed text.
  await editor.undo();
  await editor.expectHtml('<p>one</p>');
  await editor.undo();
  await editor.expectHtml('<p><br></p>');

  await editor.redo();
  await editor.expectHtml('<p>one</p>');
  await editor.redo();
  await editor.expectHtml('<p>one</p><p><br></p>');
  await editor.redo();
  await editor.expectHtml('<p>one</p><p>two</p>');
});

test('typing continues where the caret was after undo and redo', async({ editor }) => {
  await editor.open();
  await editor.focus();
  await editor.type('one');
  await editor.press('Enter');
  await editor.type('two');

  await editor.undo();
  await editor.type('2');
  await editor.expectHtml('<p>one</p><p>2</p>');

  await editor.undo();
  await editor.redo();
  await editor.type('3');
  await editor.expectHtml('<p>one</p><p>23</p>');
});

test('undo brings the selection back', async({ editor }) => {
  await editor.open({ html: '<p>one two</p>' });
  // On the first word.
  await editor.editable.locator('p').dblclick({ position: { x: 8, y: 8 } });
  await expect.poll(() => editor.selectedText()).toBe('one');
  await editor.shortcut('B');
  await editor.expectHtml('<p><b>one</b> two</p>');

  await editor.undo();
  await editor.expectHtml('<p>one two</p>');
  expect(await editor.selectedText()).toBe('one');
  await editor.type('1');
  await editor.expectHtml('<p>1 two</p>');
});

test('typing after an undo drops the undone steps', async({ editor }) => {
  await editor.open();
  await editor.focus();
  await editor.type('one');
  await editor.press('Enter');
  await editor.type('two');
  await editor.undo();
  await editor.type('new ');
  await editor.redo();

  await expect(editor.editable.locator('p')).toHaveText(['one', 'new']);
});

test('undoing a command keeps the text typed before it', async({ editor }) => {
  await editor.open();
  await editor.focus();
  await editor.type('one two');
  await editor.selectLeft(3);
  await editor.shortcut('B');
  await editor.expectHtml('<p>one <b>two</b></p>');
  await editor.undo();
  await expect(editor.editable.locator('b')).toHaveCount(0);
  await expect(editor.editable).toHaveText('one two');
  expect(await editor.selectedText()).toBe('two');

  await editor.redo();
  await editor.expectHtml('<p>one <b>two</b></p>');
});

test('undoing a paste keeps the text typed before it', async({ editor }) => {
  await editor.open();
  await editor.copyText('pasted');
  await editor.focus();
  await editor.type('typed');
  await editor.paste();
  await expect(editor.editable).toHaveText('typedpasted');

  await editor.undo();
  await expect(editor.editable).toHaveText('typed');
});

test('a command that changes nothing adds no undo step', async({ editor }) => {
  await editor.open();
  await editor.focus();
  await editor.type('b ');
  await editor.shortcut('I');

  await editor.undo();
  await editor.expectHtml('<p>b</p>');
});

test('commands work without history', async({ editor }) => {
  await editor.open({ options: { historyLimit: 0 } });
  await editor.focus();
  await editor.type('one');
  await editor.press('Enter');
  await editor.undo();
  await editor.type('two');
  await editor.expectHtml('<p>one</p><p>two</p>');
});

test('undoing a link made while typing keeps the text', async({ editor }) => {
  await editor.open();
  await editor.focus();
  await editor.type('see www.summernote.org ');
  await expect(editor.editable.locator('a')).toHaveText('www.summernote.org');
  await editor.type('x');
  await expect(editor.editable).toHaveText(/^see www\.summernote\.org\sx$/);

  await editor.undo();
  await expect(editor.editable).toHaveText(/^see www\.summernote\.org\s*$/);
  await expect(editor.editable.locator('a')).toHaveCount(1);
  await editor.undo();
  await expect(editor.editable).toHaveText(/^see www\.summernote\.org\s*$/);
  await expect(editor.editable.locator('a')).toHaveCount(0);
  await editor.redo();
  await expect(editor.editable.locator('a')).toHaveCount(1);
});

// https://github.com/summernote/summernote/issues/1759
test('spaces around bold text keep the link module from failing', async({ editor }) => {
  await editor.open();
  await editor.focus();
  await editor.type('a ');
  await editor.shortcut('B');
  await editor.press('Space');
  await editor.type('b');
  await editor.shortcut('B');
  await editor.press('Space');
  await expect(editor.editable.locator('b')).toHaveCount(1);

  for (let i = 0; i < 6; i++) {
    await editor.press('Tab');
  }
  for (let i = 0; i < 12; i++) {
    await editor.undo();
  }
  await editor.expectHtml('<p><br></p>');
});

test('undo takes back typing, then what the site did, then typing', async({ editor, page }) => {
  await editor.open();
  await editor.focus();
  await editor.type('one');
  await page.evaluate(() => window.$('#summernote').summernote('code', '<p>set</p>'));
  await editor.focus();
  await editor.type(' two');
  await editor.expectHtml('<p>set two</p>');

  await editor.undo();
  await editor.expectHtml('<p>set</p>');
  await editor.undo();
  await editor.expectHtml('<p>one</p>');
  await editor.undo();
  await editor.expectHtml('<p><br></p>');
});

test('undo keeps what the site wrote to the page before the typing', async({ editor }) => {
  await editor.open({ html: '<p>one</p>' });
  await editor.focus();
  await editor.press('Enter');
  await editor.editable.evaluate((node) => node.insertAdjacentHTML('beforeend', '<p>site</p>'));
  await editor.type('two');
  await editor.expectHtml('<p>one</p><p>two</p><p>site</p>');

  await editor.undo();
  await editor.expectHtml('<p>one</p><p><br></p><p>site</p>');
  await editor.undo();
  await editor.expectHtml('<p>one</p><p><br></p>');
});

test('undo keeps the nodes that did not change', async({ editor, page }) => {
  await editor.open({ html: '<p>one</p><p><img alt="i"></p>' });
  await page.evaluate(() => { window.image = document.querySelector('.note-editable img'); });
  await editor.editable.locator('p').first().click();
  await editor.press('End');
  await editor.type(' two');
  await editor.undo();
  await editor.expectHtml('<p>one</p><p><img alt="i"></p>');
  expect(await page.evaluate(() => window.image.isConnected)).toBe(true);
  await editor.type('!');
  await editor.expectHtml('<p>one!</p><p><img alt="i"></p>');
});

test('undo stays in its editor', async({ editor, page }) => {
  await editor.open({ html: '<p>one</p>' });
  await page.evaluate(() => window.$('<div id="other"><p>other</p></div>').appendTo('body').summernote());
  const [first, second] = [editor.editable.nth(0), editor.editable.nth(1)];
  await first.click();
  await editor.type(' a');
  await second.click();
  await editor.type(' b');
  await page.evaluate(() => window.$('#summernote').summernote('code', '<p>set</p>'));
  await editor.type('c');

  await editor.undo();
  await expect(first).toHaveText('set');
  await expect(second).toHaveText('other');
  await editor.type('d');
  await expect(second).toHaveText('otherd');
  await first.click();
  await editor.undo();
  await expect(first).toHaveText('one a');
});

test('undo works after the editor was disabled, and starts again after reset', async({ editor, page }) => {
  const call = (...args) => page.evaluate((args) => window.$('#summernote').summernote(...args), args);
  await editor.open({ html: '<p>one</p>' });
  await editor.focus();
  await editor.type(' two');
  await call('disable');
  await call('enable');
  await editor.focus();
  await editor.undo();
  await editor.expectHtml('<p>one</p>');

  await call('reset');
  await editor.focus();
  await editor.type('three');
  await editor.undo();
  await editor.undo();
  await editor.expectHtml('<p><br></p>');
});

test('undo after the code view takes back its change only', async({ editor }) => {
  await editor.open({ html: '<p>one</p>', options: { height: 200 } });
  await editor.focus();
  await editor.type(' two');
  await editor.button('code').click();
  await editor.codable.fill('<p>source</p>');
  await editor.button('code').click();
  await editor.focus();
  await editor.type('!');

  await editor.undo();
  await editor.expectHtml('<p>source</p>');
  await editor.undo();
  await editor.expectHtml('<p>one two</p>');
  await editor.undo();
  await editor.expectHtml('<p>one</p>');
});

test('a table stays in its paragraph on a page without a doctype', async({ editor }) => {
  const html = '<p>a<table><tbody><tr><td>b</td></tr></tbody></table></p><p>c</p>';
  await editor.open({ html, isQuirky: true });
  await editor.expectHtml(html);
  await editor.page.evaluate(() => {
    const $note = window.$('#summernote');
    $note.summernote('code', '<h1>d</h1>');
    $note.summernote('undo');
  });
  await editor.expectHtml(html);

  await editor.page.evaluate((html) => {
    const $note = window.$('#summernote');
    $note.summernote('code', '');
    $note.summernote('focus');
    $note.summernote('pasteHTML', html);
  }, html);
  await expect(editor.editable.locator('p > table')).toHaveCount(1);
});

test('undo does not run what is in a noscript', async({ editor }) => {
  const html = '<p>a</p><noscript><img src="data:x" onerror="window.isRun = true"></noscript><p>b</p>';
  await editor.open({ html });
  await editor.page.evaluate(() => {
    const $note = window.$('#summernote');
    $note.summernote('code', '<h1>d</h1>');
    $note.summernote('undo');
  });
  await expect(editor.editable.locator('p')).toHaveCount(2);
  await editor.page.waitForTimeout(100);
  expect(await editor.page.evaluate(() => [
    window.isRun, document.querySelector('.note-editable noscript').childElementCount,
  ])).toEqual([undefined, 0]);
});
