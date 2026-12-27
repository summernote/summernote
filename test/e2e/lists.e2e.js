import { test, expect } from './support/fixtures.js';

const nested = '<ul><li>one<ul><li>two</li><li>three</li></ul></li><li>four</li></ul>';

/** Put the caret into the text, the last step with a key, as summernote notes it then. */
async function caretAt(editor, text, offset = 0) {
  await editor.focus();
  await editor.editable.evaluate((node, [text, offset]) => {
    const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
    while (walker.nextNode().data !== text);
    window.getSelection().collapse(walker.currentNode, offset || 1);
  }, [text, offset && offset - 1]);
  await editor.press(offset ? 'ArrowRight' : 'ArrowLeft');
}

async function selectText(editor, first, last) {
  await editor.focus();
  await editor.editable.evaluate((node, [first, last]) => {
    const find = (text) => {
      const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
      while (walker.nextNode().data !== text);
      return walker.currentNode;
    };
    window.getSelection().setBaseAndExtent(find(first), 0, find(last), last.length);
  }, [first, last]);
}

test.describe('Enter', () => {
  test('on an empty nested item goes up level by level', async({ editor }) => {
    await editor.open({ html: nested });
    await caretAt(editor, 'three', 5);
    await editor.press('Enter', 'Enter');
    await editor.type('new');
    await editor.expectHtml('<ul><li>one<ul><li>two</li><li>three</li></ul></li><li>new</li><li>four</li></ul>');

    await editor.press('Enter', 'Enter');
    await editor.type('after');
    await editor.expectHtml(
      '<ul><li>one<ul><li>two</li><li>three</li></ul></li><li>new</li></ul><p>after</p><ul><li>four</li></ul>'
    );
  });

  test('is one step to undo', async({ editor }) => {
    await editor.open({ html: '<ul><li>one<ul><li>two</li></ul></li></ul>' });
    await caretAt(editor, 'two', 3);
    await editor.press('Enter');
    await editor.expectHtml('<ul><li>one<ul><li>two</li><li><br></li></ul></li></ul>');
    await editor.press('Enter');
    await editor.expectHtml('<ul><li>one<ul><li>two</li></ul></li><li><br></li></ul>');
    await editor.undo();
    await editor.expectHtml('<ul><li>one<ul><li>two</li><li><br></li></ul></li></ul>');
  });
});

test.describe('Backspace', () => {
  for (const [name, html, text, expected] of [
    ['a middle item', nested, 'three', '<ul><li>one<ul><li>two-three</li></ul></li><li>four</li></ul>'],
    ['the first nested item', nested, 'two', '<ul><li>one-two<ul><li>three</li></ul></li><li>four</li></ul>'],
    ['an item behind a nested list', nested, 'four', '<ul><li>one<ul><li>two</li><li>three-four</li></ul></li></ul>'],
    ['the first item behind a paragraph', '<p>a</p><ul><li>b</li><li>c</li></ul>', 'b', '<p>a-b</p><ul><li>c</li></ul>'],
    [
      'an item with paragraphs', '<ul><li><p>a</p></li><li><p>b</p></li></ul>', 'b',
      '<ul><li><p>a-b</p></li></ul>',
    ],
    [
      'an item with a sublist', '<ul><li>a</li><li>b<ul><li>c</li></ul></li></ul>', 'b',
      '<ul><li>a-b<ul><li>c</li></ul></li></ul>',
    ],
    [
      'an item in a cell', '<table><tbody><tr><td><ul><li>a</li><li>b</li></ul></td></tr></tbody></table>', 'b',
      '<table><tbody><tr><td><ul><li>a-b</li></ul></td></tr></tbody></table>',
    ],
  ]) {
    test(`joins ${name} with the line before it`, async({ editor }) => {
      await editor.open({ html });
      await caretAt(editor, text);
      await editor.press('Backspace');
      await editor.type('-');
      await editor.expectHtml(expected);
    });
  }

  test('keeps the caret in the list when an item was emptied', async({ editor }) => {
    await editor.open({ html: '<ul><li>one</li><li>two</li><li>three</li></ul>' });
    await caretAt(editor, 'two', 3);
    await editor.press('Backspace', 'Backspace', 'Backspace', 'Backspace');
    await editor.type('-');
    await editor.expectHtml('<ul><li>one-</li><li>three</li></ul>');
  });

  test('turns an empty list into a paragraph', async({ editor }) => {
    await editor.open();
    await editor.focus();
    await editor.button('unorderedlist').click();
    await editor.press('Backspace');
    await editor.type('one');
    await editor.expectHtml('<p>one</p>');
  });

  test('is one step to undo and reports one change', async({ editor }) => {
    await editor.open({ html: nested, record: ['onChange'] });
    await caretAt(editor, 'four');
    await editor.press('Backspace');
    const joined = '<ul><li>one<ul><li>two</li><li>threefour</li></ul></li></ul>';
    await editor.expectHtml(joined);
    expect((await editor.calls('onChange')).filter(([html]) => html !== nested)).toEqual([[joined]]);

    await editor.undo();
    await editor.expectHtml(nested);
    await editor.redo();
    await editor.expectHtml(joined);
  });
});

test.describe('toolbar', () => {
  for (const [name, button, first, last, expected] of [
    ['a nested item off', 'unorderedlist', 'two', 'two', '<ul><li>one</li></ul><p>two</p><ul><li>three</li><li>four</li></ul>'],
    ['a whole nested list off', 'unorderedlist', 'one', 'four', '<p>one</p><p>two</p><p>three</p><p>four</p>'],
    ['a nested list into the other kind', 'orderedlist', 'two', 'two', nested.replace(/<ul>(<li>two.*?)<\/ul>/, '<ol>$1</ol>')],
  ]) {
    test(`turns ${name} and back with one undo`, async({ editor }) => {
      await editor.open({ html: nested });
      await selectText(editor, first, last);
      await editor.button(button).click();
      await editor.expectHtml(expected);

      await editor.undo();
      await editor.expectHtml(nested);
    });
  }

  test('makes a list of the line that a triple click selects', async({ editor }) => {
    await editor.open({ html: '<p>one</p><p>two</p>' });
    await editor.editable.locator('p').first().click({ clickCount: 3 });
    await editor.button('unorderedlist').click();
    await editor.expectHtml('<ul><li>one</li></ul><p>two</p>');
  });
});

test.describe('Tab without tabDisable', () => {
  test('nests an item at its start and moves it back', async({ editor }) => {
    await editor.open({ html: '<ul><li>one</li><li>two</li></ul>', options: { tabDisable: false } });
    await caretAt(editor, 'two');
    await editor.press('Tab');
    await editor.expectHtml('<ul><li>one<ul><li>two</li></ul></li></ul>');
    await editor.press('Shift+Tab');
    await editor.expectHtml('<ul><li>one</li><li>two</li></ul>');
  });

  test('inserts spaces elsewhere, also at the start of a styled line', async({ editor }) => {
    await editor.open({
      html: '<ul><li>one</li></ul><p>two<br><span style="color: red;">three</span></p>',
      options: { tabDisable: false },
    });
    await caretAt(editor, 'one', 3);
    await editor.press('Tab');
    await caretAt(editor, 'three');
    await editor.press('Tab');
    const tab = '&nbsp;'.repeat(4);
    await editor.expectHtml(`<ul><li>one${tab}</li></ul><p>two<br>${tab}<span style="color: red;">three</span></p>`);
  });
});
