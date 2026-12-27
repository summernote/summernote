import { test, expect } from './support/fixtures.js';
import { createIme } from './support/ime.js';
import { formatCases, formatWithCSSCases, runFormatCase, textOfFormatCase } from '../support/format-cases.js';

const toolbar = [['font', ['bold', 'italic', 'underline', 'strikethrough', 'fontname', 'fontsize', 'color']], ['insert', ['link']]];
const FILLER = '\ufeff';

/** Select from a character of the text to another one, whatever the elements. */
function select(editor, start, end) {
  return editor.editable.evaluate((root, [start, end]) => {
    const find = (offset, isEnd) => {
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        const { length } = walker.currentNode;
        if (offset < length || (isEnd && offset === length)) {
          return [walker.currentNode, offset];
        }
        offset -= length;
      }
    };
    root.focus();
    window.getSelection().setBaseAndExtent(...find(start), ...find(end, end > start));
  }, [start, end]);
}

async function pick(editor, type, value) {
  await editor.toolbar.locator(`button:has(.note-current-${type})`).click();
  await editor.toolbar.locator(`.dropdown-${type} [data-value="${value}"]`).click();
}

for (const [name, styleWithCSS, cases] of [
  ['tags', false, formatCases],
  ['styles', true, formatWithCSSCases],
]) {
  test(`writes the same ${name} in every browser`, async({ editor }) => {
    await editor.open({ options: { styleWithCSS } });
    const results = await editor.page.evaluate(([source, cases]) => {
      const run = window.eval(`(${source})`);
      const { modules } = window.$('#summernote').data('summernote');
      const root = document.querySelector('.note-editable');
      return cases.map((args) => run(modules.editor, root, args));
    }, [runFormatCase.toString(), cases]);

    results.forEach(({ html, text }, idx) => {
      const [command, value, before, after] = cases[idx];
      expect.soft(html, `${command}(${value}) on ${before}`).toBe(after);
      expect.soft(text, `selected by ${command}(${value}) on ${before}`).toBe(textOfFormatCase(cases[idx]));
    });
  });
}

test('the shortcut and the button do the same, with one change event', async({ editor }) => {
  const html = '<h2>ab</h2><p>cd</p>';
  const bold = '<h2><b>ab</b></h2><p><b>cd</b></p>';
  await editor.open({ html, options: { toolbar }, record: ['onChange'] });
  const count = async() => (await editor.calls('onChange')).length;

  await select(editor, 0, 4);
  await editor.shortcut('B');
  await editor.expectHtml(bold);
  await expect.poll(count).toBe(1);
  await expect(editor.button('bold')).toHaveClass(/active/);

  await editor.button('bold').click();
  await editor.expectHtml(html);
  await expect.poll(count).toBe(2);
  await expect(editor.button('bold')).not.toHaveClass(/active/);

  await editor.button('bold').click();
  await editor.expectHtml(bold);
  await editor.undo();
  await editor.expectHtml(html);
});

test('the button shows a format only if all of the selection has it', async({ editor }) => {
  await editor.open({ html: '<p><b>ab</b>cd</p>', options: { toolbar } });
  await select(editor, 0, 2);
  await editor.press('Shift');
  await expect(editor.button('bold')).toHaveClass(/active/);
  await editor.press('Shift+ArrowRight');
  await expect(editor.button('bold')).not.toHaveClass(/active/);
});

test('a format is kept for the text typed next', async({ editor }) => {
  await editor.open({ options: { toolbar } });
  await editor.focus();
  await editor.type('a');
  await editor.shortcut('B');
  await editor.button('italic').click();
  await expect(editor.button('bold')).toHaveClass(/active/);
  await editor.type('b');
  await editor.shortcut('B');
  await editor.type('c');
  await expect(editor.editable.locator('b')).toHaveText('b');
  await expect(editor.editable.locator('i').first()).toHaveText(/^bc?$/);
  await expect(editor.editable).toHaveText('abc');
});

test('Hangul is composed in bold', async({ editor, page, context, browserName }) => {
  test.skip(browserName !== 'chromium', 'the IME is driven over CDP');
  const ime = await createIme(context, page);
  await editor.open({ options: { toolbar } });
  await editor.focus();
  await editor.type('a');
  await editor.shortcut('B');
  await ime.compose('ㅎ', '하', '한');
  await ime.commit('한');
  await ime.compose('ㄱ', '그', '글');
  await ime.commit('글');
  await editor.expectHtml('<p>a<b>한글</b></p>');
});

test('the menu of the browser still formats', async({ editor }) => {
  await editor.open({ html: '<p>ab</p>', options: { toolbar }, record: ['onChange'] });
  await select(editor, 0, 2);
  await editor.page.evaluate(() => document.execCommand('bold'));
  await expect(editor.editable.locator('b, span')).toHaveText('ab');
  await expect.poll(async() => (await editor.calls('onChange')).length).toBe(1);
});

test('a font keeps the formats that wait for the next text', async({ editor, browserName }) => {
  await editor.open({ options: { toolbar } });
  await editor.focus();
  await editor.type('ab');
  await editor.shortcut('B');
  await editor.page.evaluate(() => window.$('#summernote').summernote('foreColor', '#ff0000'));
  await pick(editor, 'fontsize', '24');
  await editor.type('cd');

  expect(await editor.html()).not.toContain(FILLER);
  expect(await editor.html()).toMatch(/^<p>ab</);
  const style = await editor.page.evaluate(() => {
    const { color, fontSize, fontWeight } = getComputedStyle(window.getSelection().anchorNode.parentNode);
    return { color, fontSize, isBold: fontWeight >= 700 };
  });
  expect(style, browserName).toEqual({ color: 'rgb(255, 0, 0)', fontSize: '24px', isBold: true });
});

/** Sizes from a style sheet, as those of Bootstrap, are what browsers write into the contents. */
const sheet = { content: 'p { font-size: 16px; } h2 { font-size: 30px; }' };

for (const [name, html, caret, key, after] of [
  ['a paragraph to a heading', '<h2>ab</h2><p>cd</p>', [2, 2], 'Backspace', '<h2>abcd</h2>'],
  ['a heading to a paragraph', '<p>ab</p><h2>cd</h2>', [2, 2], 'Backspace', '<p>abcd</p>'],
  ['the rest of a selection', '<h2>ab</h2><p>cd</p>', [1, 3], 'Delete', '<h2>ad</h2>'],
  ['the rest of a selection that is typed over', '<h2>ab</h2><p>cd</p>', [1, 3], 'x', '<h2>axd</h2>'],
]) {
  test(`joining ${name} adds no styles (#4807)`, async({ editor }) => {
    await editor.open({ html });
    await editor.page.addStyleTag(sheet);
    await select(editor, ...caret);
    await editor.press(key);
    await editor.expectHtml(after);
    await editor.type('y');
    await editor.expectHtml(after.replace(/ab|ax?/, '$&y'));
  });
}

test('joining keeps the styles of the contents', async({ editor, browserName }) => {
  test.skip(browserName === 'firefox', 'it drops what is not of the first text');
  await editor.open({ html: '<h2>ab</h2><p style="color: red;">c<span style="font-size: 40px;">d</span></p>' });
  await editor.page.addStyleTag(sheet);
  await select(editor, 2, 2);
  await editor.press('Backspace');
  await expect(editor.editable).toHaveText('abcd');
  expect(await editor.html()).toContain('<span style="color: red;">c</span>');
  await expect(editor.editable.locator('span').last()).toHaveCSS('font-size', '40px');
});
