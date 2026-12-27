import { test, expect, styles } from './support/fixtures.js';
import { createIme } from './support/ime.js';

const row = (...cells) => `<tr>${cells.map((cell) => `<td>${cell}</td>`).join('')}</tr>`;
const table = (...rows) => `<table class="table table-bordered"><tbody>${rows.join('')}</tbody></table>`;
const grid = `<p>top</p>${table(row('aa', 'bb', 'cc'), row('dd', 'ee', 'ff'))}<p>end</p>`;
const blank = '<br>';

const cell = (editor, text) => editor.editable.locator('td, th').filter({ hasText: text }).last();

async function center(locator) {
  const box = await locator.boundingBox();
  return [box.x + box.width / 2, box.y + box.height / 2];
}

async function drag(editor, from, to, steps = 6) {
  await editor.page.mouse.move(...await center(from));
  await editor.page.mouse.down();
  await editor.page.mouse.move(...await center(to), { steps });
  await editor.page.mouse.up();
}

const selectCells = (editor, from, to) => drag(editor, cell(editor, from), cell(editor, to));
const box = (editor) => editor.page.locator('.note-cell-selection');
const popoverButton = (editor, name) => editor.page.locator(`.note-table-popover button:has(.note-icon-${name})`);

test.describe('cell selection', () => {
  test('covers a rectangle of cells and stays out of the content', async({ editor }) => {
    await editor.open({ html: grid, record: ['onChange'] });
    await selectCells(editor, 'aa', 'ee');

    await expect(box(editor)).toHaveCount(1);
    const selected = await box(editor).boundingBox();
    const first = await cell(editor, 'aa').boundingBox();
    const last = await cell(editor, 'ee').boundingBox();
    expect(selected.x).toBeCloseTo(first.x, 0);
    expect(selected.y).toBeCloseTo(first.y, 0);
    expect(selected.x + selected.width).toBeCloseTo(last.x + last.width, 0);
    expect(selected.y + selected.height).toBeCloseTo(last.y + last.height, 0);
    expect(await editor.html()).toBe(grid);
    expect(await editor.page.evaluate(() => [window.getSelection().rangeCount, window.getSelection().isCollapsed])).toEqual([1, true]);
    expect(await editor.calls('onChange')).toEqual([]);

    await editor.press('Escape');
    await expect(box(editor)).toHaveCount(0);
    await editor.type('1');
    await expect(cell(editor, 'aa')).toHaveText('1aa');
  });

  for (const key of ['Delete', 'Backspace']) {
    test(`${key} empties the cells in one step`, async({ editor }) => {
      await editor.open({ html: grid, record: ['onChange'] });
      await selectCells(editor, 'ee', 'aa');
      await editor.press(key);

      const expected = `<p>top</p>${table(row(blank, blank, 'cc'), row(blank, blank, 'ff'))}<p>end</p>`;
      await editor.expectHtml(expected);
      expect(await editor.calls('onChange')).toEqual([[expected]]);
      await editor.undo();
      await editor.expectHtml(grid);
      await expect(box(editor)).toHaveCount(0);
    });
  }

  test('typing replaces the content and is undone with it', async({ editor }) => {
    await editor.open({ html: grid });
    await selectCells(editor, 'ee', 'aa');
    await editor.type('xy');

    await editor.expectHtml(`<p>top</p>${table(row('xy', blank, 'cc'), row(blank, blank, 'ff'))}<p>end</p>`);
    await expect(box(editor)).toHaveCount(0);
    await editor.undo();
    await editor.expectHtml(grid);
  });

  test('a space and text without a key replace the content', async({ editor }) => {
    await editor.open({ html: grid });
    await selectCells(editor, 'aa', 'bb');
    await editor.type(' x');
    await expect(cell(editor, 'x')).toHaveText(/^\sx$/, { useInnerText: true });
    await expect(editor.editable.locator('td').nth(1)).toHaveText('');
    await editor.undo();
    await editor.expectHtml(grid);

    await selectCells(editor, 'aa', 'bb');
    await editor.page.keyboard.insertText('\u{1F600}');
    await expect(editor.editable.locator('td')).toHaveText(['\u{1F600}', '', 'cc', 'dd', 'ee', 'ff']);
  });

  test('typing works at the maximum text length', async({ editor }) => {
    await editor.open({ html: grid, options: { maxTextLength: 18 } });
    await selectCells(editor, 'aa', 'bb');
    await editor.type('xy');
    await expect(editor.editable.locator('td')).toHaveText(['xy', '', 'cc', 'dd', 'ee', 'ff']);
  });

  test('composing replaces the content', async({ editor, browserName, context, page }) => {
    test.skip(browserName !== 'chromium', 'needs CDP');
    await editor.open({ html: grid });
    await selectCells(editor, 'aa', 'bb');
    const ime = await createIme(context, page);
    await ime.compose('ㅎ', '하', '한');
    await ime.commit('한');

    await editor.expectHtml(`<p>top</p>${table(row('한', blank, 'cc'), row('dd', 'ee', 'ff'))}<p>end</p>`);
    await editor.undo();
    await editor.expectHtml(grid);
  });

  test('Shift+click selects from the caret, and moves the end', async({ editor }) => {
    await editor.open({ html: grid });
    await cell(editor, 'bb').click();
    await cell(editor, 'dd').click({ modifiers: ['Shift'] });
    await expect(box(editor)).toHaveCount(1);
    await cell(editor, 'ff').click({ modifiers: ['Shift'] });
    await editor.press('Delete');
    await editor.expectHtml(`<p>top</p>${table(row('aa', blank, blank), row('dd', blank, blank))}<p>end</p>`);
  });

  test('text selection within one cell stays native', async({ editor }) => {
    await editor.open({ html: grid.replace('aa', 'some words') });
    await cell(editor, 'some').dblclick({ position: { x: 14, y: 14 } });
    expect((await editor.selectedText()).trim()).toBe('some');
    await cell(editor, 'some').click({ position: { x: 14, y: 14 } });
    await editor.press('Shift+ArrowRight');
    await expect(box(editor)).toHaveCount(0);

    // there and back again
    const [x, y] = await center(cell(editor, 'some'));
    await editor.page.mouse.move(x - 40, y);
    await editor.page.mouse.down();
    await editor.page.mouse.move(...await center(cell(editor, 'bb')), { steps: 4 });
    await expect(box(editor)).toHaveCount(1);
    await editor.page.mouse.move(x + 40, y, { steps: 4 });
    await editor.page.mouse.up();
    await expect(box(editor)).toHaveCount(0);
    expect(await editor.page.evaluate(() => {
      const { startContainer, endContainer } = window.getSelection().getRangeAt(0);
      return [startContainer.data, endContainer.data];
    })).toEqual(['some words', 'some words']);
  });

  test('a selection that leaves the table is one of text', async({ editor }) => {
    await editor.open({ html: grid });
    const [x, y] = await center(cell(editor, 'ff'));
    const para = await editor.editable.locator('p').last().boundingBox();
    await editor.page.mouse.move(x, y);
    await editor.page.mouse.down();
    await editor.page.mouse.move(para.x + 12, para.y + para.height / 2, { steps: 6 });
    await editor.page.mouse.up();
    await expect(box(editor)).toHaveCount(0);
    expect(await editor.page.evaluate(() => {
      const { startContainer, endContainer } = window.getSelection().getRangeAt(0);
      return [startContainer.data, endContainer.data];
    })).toEqual(['ff', 'end']);
  });

  test('a selection from outside of the table stays native', async({ editor }) => {
    await editor.open({ html: grid });
    await drag(editor, editor.editable.locator('p').first(), cell(editor, 'ee'));
    await expect(box(editor)).toHaveCount(0);
    expect(await editor.page.evaluate(() => window.getSelection().isCollapsed)).toBe(false);
  });

  for (const key of ['ArrowRight', 'ArrowLeft', 'End', 'Tab']) {
    test(`${key} ends it`, async({ editor }) => {
      await editor.open({ html: grid });
      await selectCells(editor, 'aa', 'ee');
      await editor.press(key);
      await expect(box(editor)).toHaveCount(0);
      await editor.expectHtml(grid);
    });
  }

  test('a click ends it', async({ editor }) => {
    await editor.open({ html: grid });
    await selectCells(editor, 'aa', 'ee');
    await cell(editor, 'ff').click();
    await expect(box(editor)).toHaveCount(0);
  });

  test('copy and cut give a table of the cells', async({ editor }) => {
    await editor.open({ html: grid });
    await editor.page.evaluate(() => {
      window.copied = [];
      ['copy', 'cut'].forEach((type) => document.addEventListener(type, (event) => {
        window.copied.push(['text/html', 'text/plain'].map((format) => event.clipboardData.getData(format)));
      }));
    });
    const expected = [table(row('bb', 'cc'), row('ee', 'ff')), 'bb\tcc\nee\tff'];

    await selectCells(editor, 'bb', 'ff');
    await editor.press('ControlOrMeta+C');
    expect(await editor.page.evaluate(() => window.copied)).toEqual([expected]);
    await expect(box(editor)).toHaveCount(1);
    await editor.press('ControlOrMeta+X');
    expect(await editor.page.evaluate(() => window.copied)).toEqual([expected, expected]);
    await editor.expectHtml(`<p>top</p>${table(row('aa', blank, blank), row('dd', blank, blank))}<p>end</p>`);

    await editor.editable.locator('p').last().click();
    await editor.press('End');
    await editor.paste();
    await expect(editor.editable.locator('table')).toHaveCount(2);
    await expect(editor.editable.locator('table').last().locator('td')).toHaveText(['bb', 'cc', 'ee', 'ff']);
  });

  test('paste from Word replaces the content', async({ editor }) => {
    await editor.open({ html: grid });
    await editor.setClipboard({ html: '<p><o:p></o:p><b>new</b></p>', text: 'new' });
    await selectCells(editor, 'aa', 'ee');
    await editor.paste();
    await editor.expectHtml(`<p>top</p>${table(row('<p><b>new</b></p>', blank, 'cc'), row(blank, blank, 'ff'))}<p>end</p>`);
    await editor.undo();
    await editor.expectHtml(grid);
  });

  test('leaves out the cell that a text selection only touches', async({ editor }) => {
    await editor.open({ html: grid });
    const cells = await editor.page.evaluate(() => {
      const [a, , c] = document.querySelectorAll('.note-editable td');
      window.getSelection().setBaseAndExtent(a.firstChild, 0, c.firstChild, 0);
      return window.$('#summernote').data('summernote').modules.cellSelection.getCells().map((cell) => cell.textContent);
    });
    expect(cells).toEqual(['aa', 'bb']);
  });

  test('paste by the site is kept', async({ editor }) => {
    await editor.open({ html: grid });
    await editor.copyText('new');
    await editor.page.evaluate(() => window.$('#summernote').data('summernote').options.callbacks.onPaste = (event) => {
      event.preventDefault();
      window.$('#summernote').summernote('insertText', 'new');
    });
    await selectCells(editor, 'aa', 'ee');
    await editor.paste();
    await expect(cell(editor, 'new')).toHaveText('newaa');
    await expect(cell(editor, 'ee')).toHaveText('ee');
  });

  test('paste replaces the content in one step', async({ editor }) => {
    await editor.open({ html: grid });
    await editor.copyText('new');
    await selectCells(editor, 'aa', 'ee');
    await editor.paste();
    await expect(editor.editable.locator('td')).toHaveText(['new', '', 'cc', '', '', 'ff']);
    await editor.page.waitForTimeout(50);
    await editor.undo();
    await editor.expectHtml(grid);
  });

  test('works from right to left', async({ editor }) => {
    await editor.open({ html: `<div dir="rtl">${grid}</div>` });
    await selectCells(editor, 'aa', 'ee');
    await editor.press('Delete');
    await expect(editor.editable.locator('td')).toHaveText(['', '', 'cc', '', '', 'ff']);
  });

  test('does nothing in a disabled editor', async({ editor }) => {
    await editor.open({ html: grid });
    await editor.page.evaluate(() => window.$('#summernote').summernote('disable'));
    await selectCells(editor, 'aa', 'ee');
    await expect(box(editor)).toHaveCount(0);
  });

  test('ends in code view, which does not show it', async({ editor }) => {
    await editor.open({ html: grid });
    await selectCells(editor, 'aa', 'ee');
    await editor.button('code').click();
    await expect(box(editor)).toHaveCount(0);
    expect(await editor.codable.inputValue()).toBe(grid);
  });

  test('ends when a row comes between its cells', async({ editor }) => {
    await editor.open({ html: grid });
    await selectCells(editor, 'aa', 'ee');
    await popoverButton(editor, 'row-below').click();
    await expect(editor.editable.locator('tr')).toHaveCount(3);
    await expect(box(editor)).toHaveCount(0);
  });

  test('belongs to one of two editors', async({ editor }) => {
    await editor.open({ html: grid });
    await editor.page.evaluate((html) => {
      window.$('<div id="second"></div>').html(html).appendTo('body').summernote();
    }, grid);
    const editables = editor.page.locator('.note-editable');
    const cells = (index) => editables.nth(index).locator('td');
    await drag(editor, cells(0).nth(0), cells(0).nth(1));
    await drag(editor, cells(1).nth(1), cells(1).nth(2));
    await expect(box(editor)).toHaveCount(1);
    await editor.press('Delete');
    await expect(cells(0)).toHaveText(['aa', 'bb', 'cc', 'dd', 'ee', 'ff']);
    await expect(cells(1)).toHaveText(['aa', '', '', 'dd', 'ee', 'ff']);
  });

  test('follows the cells when the editor scrolls', async({ editor }) => {
    await editor.open({ html: grid + '<p>x</p>'.repeat(40), options: { height: 150 } });
    await selectCells(editor, 'aa', 'bb');
    await editor.editable.evaluate((node) => { node.scrollTop = 20; });
    await expect.poll(async() => Math.abs((await box(editor).boundingBox()).y - (await cell(editor, 'aa').boundingBox()).y)).toBeLessThan(1);
    await editor.editable.evaluate((node) => { node.scrollTop = 500; });
    await expect(box(editor)).toBeHidden();
  });
});

test.describe('formatting selected cells', () => {
  test('bold is one step, and turns off only if all cells are bold', async({ editor }) => {
    await editor.open({ html: grid.replace('aa', '<b>aa</b>').replace('dd', blank), record: ['onChange'] });
    await selectCells(editor, 'aa', 'ee');
    await editor.shortcut('B');
    const expected = `<p>top</p>${table(row('<b>aa</b>', '<b>bb</b>', 'cc'), row(blank, '<b>ee</b>', 'ff'))}<p>end</p>`;
    await editor.expectHtml(expected);
    await editor.page.waitForTimeout(50);
    expect(await editor.calls('onChange')).toEqual([[expected]]);
    await expect(box(editor)).toHaveCount(1);

    await editor.shortcut('B');
    await expect(editor.editable.locator('b')).toHaveCount(0);
    await editor.undo();
    await editor.expectHtml(expected);
    await editor.undo();
    await expect(editor.editable.locator('b')).toHaveText(['aa']);
  });

  for (const [name, args, check] of [
    ['foreColor', ['#ff0000'], (node) => getComputedStyle(document.createTreeWalker(node, 4).nextNode().parentNode).color === 'rgb(255, 0, 0)'],
    ['backColor', ['#ff0000'], (node) => node.firstElementChild && getComputedStyle(node.firstElementChild).backgroundColor === 'rgb(255, 0, 0)'],
    ['fontSize', [30], (node) => getComputedStyle(document.createTreeWalker(node, 4).nextNode().parentNode).fontSize === '30px'],
    ['justifyCenter', [], (node) => getComputedStyle(document.createTreeWalker(node, 4).nextNode().parentNode).textAlign.endsWith('center')],
    ['formatH2', [], (node) => !!node.querySelector('h2')],
    ['insertUnorderedList', [], (node) => !!node.querySelector('ul > li')],
  ]) {
    test(`${name} applies to each cell and to no other`, async({ editor }) => {
      await editor.open({ html: grid });
      await selectCells(editor, 'aa', 'ee');
      await editor.page.evaluate(([name, args]) => window.$('#summernote').summernote(name, ...args), [name, args]);
      const states = await editor.editable.locator('td').evaluateAll((cells, check) => (
        // eslint-disable-next-line no-eval
        cells.map((cell) => !!window.eval(`(${check})`)(cell))
      ), check.toString());
      expect(states, await editor.html()).toEqual([true, true, false, true, true, false]);
      await expect(editor.editable.locator('td')).toHaveText(['aa', 'bb', 'cc', 'dd', 'ee', 'ff']);
      await editor.undo();
      await editor.expectHtml(grid);
    });
  }

  test('air mode offers its buttons', async({ editor }) => {
    await editor.open({ html: grid, options: { airMode: true } });
    await selectCells(editor, 'aa', 'bb');
    await editor.page.locator('.note-air-popover button:has(.note-icon-bold)').click();
    await expect(editor.editable.locator('b')).toHaveText(['aa', 'bb']);
  });
});

for (const style of Object.keys(styles)) {
  test(`${style}: the popover merges and splits cells`, async({ editor }) => {
    const html = grid.replace('</tbody>', `${row('1', '2', '3')}</tbody>`);
    await editor.open({ style, html, record: ['onChange'] });
    await cell(editor, 'aa').click();
    await expect(popoverButton(editor, 'merge-cells')).toBeDisabled();
    await expect(popoverButton(editor, 'split-cell')).toBeDisabled();

    await selectCells(editor, 'aa', 'ee');
    await expect(popoverButton(editor, 'split-cell')).toBeDisabled();
    await popoverButton(editor, 'merge-cells').click();
    const merged = '<p>top</p><table class="table table-bordered"><tbody>' +
      '<tr><td rowspan="2" colspan="2"><p>aa</p><p>bb</p><p>dd</p><p>ee</p></td><td>cc</td></tr>' +
      `<tr><td>ff</td></tr>${row('1', '2', '3')}</tbody></table><p>end</p>`;
    await editor.expectHtml(merged);
    expect(await editor.calls('onChange')).toEqual([[merged]]);
    await editor.undo();
    await editor.expectHtml(html);
    await editor.redo();
    await editor.expectHtml(merged);

    await cell(editor, 'bb').click();
    await expect(popoverButton(editor, 'merge-cells')).toBeDisabled();
    await popoverButton(editor, 'split-cell').click();
    await expect(editor.editable.locator('td')).toHaveText(['aabbddee', '', 'cc', '', '', 'ff', '1', '2', '3']);
    await editor.undo();
    await editor.expectHtml(merged);
  });
}

test.describe('leaving a table', () => {
  const only = table(row('aa', 'bb'), row('cc', 'dd'));

  for (const [key, from, expected] of [
    ['ArrowDown', 'cc', `${only}<p>x</p>`],
    ['ArrowDown', 'dd', `${only}<p>x</p>`],
    ['ArrowRight', 'dd', `${only}<p>x</p>`],
    ['ArrowUp', 'bb', `<p>x</p>${only}`],
    ['ArrowLeft', 'aa', `<p>x</p>${only}`],
  ]) {
    test(`${key} from ${from}`, async({ editor }) => {
      await editor.open({ html: only });
      await cell(editor, from).click();
      // the click was behind the two letters
      await editor.press(...(key === 'ArrowLeft' ? [key, key, key] : [key]));
      await editor.type('x');
      await editor.expectHtml(expected);
      await editor.undo();
      await editor.expectHtml(only);
    });
  }

  test('a paragraph that stays empty is removed', async({ editor }) => {
    await editor.open({ html: only, record: ['onChange'] });
    await cell(editor, 'dd').click();
    await editor.press('ArrowDown');
    await editor.expectHtml(`${only}<p><br></p>`);
    await editor.press('ArrowUp');
    await editor.expectHtml(only);
    expect(await editor.calls('onChange')).toEqual([]);
  });

  test('a click below the table', async({ editor }) => {
    await editor.open({ html: only, options: { height: 300 } });
    const area = await editor.editable.boundingBox();
    await editor.page.mouse.click(area.x + 50, area.y + area.height - 20);
    await editor.type('x');
    await editor.expectHtml(`${only}<p>x</p>`);
  });

  test('arrows move within the table and its lines first', async({ editor }) => {
    await editor.open({ html: table(row('one<br>two', 'bb'), row('cc', 'dd<br>ee')) });
    const html = await editor.html();
    await cell(editor, 'one').click({ position: { x: 14, y: 14 } });
    await editor.press('ArrowDown', 'ArrowDown');
    await editor.expectHtml(html);
    await cell(editor, 'dd').click({ position: { x: 14, y: 14 } });
    await editor.press('ArrowDown');
    await editor.expectHtml(html);
    await editor.press('ArrowDown');
    await editor.expectHtml(`${html}<p><br></p>`);
  });

  test('arrows follow the direction from right to left', async({ editor }) => {
    const rtl = only.replace('<table', '<table dir="rtl"').replace('dd', '\u05d0\u05d1');
    await editor.open({ html: rtl });
    await cell(editor, '\u05d0\u05d1').click({ position: { x: 3, y: 14 } });
    await editor.press('ArrowLeft');
    await editor.type('x');
    await expect(editor.editable.locator('p')).toHaveText(['x']);
    await expect(editor.editable.locator('table + p')).toHaveCount(1);
  });

  test('nothing is added while there is text after the table', async({ editor }) => {
    await editor.open({ html: grid });
    await cell(editor, 'ff').click();
    await editor.press('ArrowDown');
    await editor.expectHtml(grid);
    await editor.type('x');
    await expect(editor.editable.locator('p').last()).toHaveText(/x/);
  });

  test('Backspace behind a table keeps the text out of it', async({ editor }) => {
    await editor.open({ html: grid });
    await editor.editable.locator('p').last().click({ position: { x: 1, y: 8 } });
    await editor.press('Backspace');
    await editor.expectHtml(grid);
    await editor.type('x');
    await expect(cell(editor, 'ff')).toHaveText('ffx');
  });

  test('Backspace removes an empty paragraph behind a table', async({ editor }) => {
    await editor.open({ html: `${only}<p><br></p>` });
    await editor.editable.locator('p').click();
    await editor.press('Backspace');
    await editor.expectHtml(only);
    await editor.undo();
    await editor.expectHtml(`${only}<p><br></p>`);
  });
});
