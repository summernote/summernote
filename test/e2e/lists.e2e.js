import { test } from './support/fixtures.js';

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
