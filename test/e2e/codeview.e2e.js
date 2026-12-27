import { test, expect } from './support/fixtures.js';

const RUN = 'window.executed=true';

/** Write the source in the code view and switch back. */
async function edit(editor, source) {
  await editor.open({ html: '<p>text</p>', options: { height: 200 } });
  await editor.button('code').click();
  await editor.codable.fill(source);
  await editor.button('code').click();
  await expect(editor.root).not.toHaveClass(/codeview/);
}

/** An image fails to load, and so runs its handler, before this one does. */
function isExecuted(page) {
  return page.evaluate(async() => {
    await new Promise((resolve) => window.$('<img>').on('error', resolve).attr('src', 'data:image/png,').appendTo('body'));
    return !!window.executed;
  });
}

const payloads = {
  'an image': `<img src="data:image/png," onerror="${RUN}">`,
  'an svg': `<svg onload="${RUN}"></svg>`,
  'details': `<details open ontoggle="${RUN}">a</details>`,
  'a frame with a document': `<iframe srcdoc="<img src='data:image/png,' onerror='parent.${RUN}'>" title='src="//vine.co/a"'\n></iframe>`,
  'a script in parts': `<scr<script>ipt>${RUN}</scr</script>ipt>`,
  'a noscript': `<noscript><p title="</noscript><img src='data:image/png,' onerror=${RUN}>"></noscript>`,
};

Object.keys(payloads).forEach((name) => {
  test(`switches back from the code view without running ${name}`, async({ editor, page }) => {
    await edit(editor, `<p>before</p>${payloads[name]}<p>after</p>`);

    await expect(editor.editable).toContainText('before');
    await expect(editor.editable).toContainText('after');
    expect(await isExecuted(page)).toBe(false);
  });
});

test('switches back from the code view with a link that does nothing', async({ editor, page }) => {
  await edit(editor, `<p><a href="java&#10;script:${RUN}">link</a></p>`);

  await editor.editable.locator('a').evaluate((node) => node.click());
  expect(await isExecuted(page)).toBe(false);
  await editor.expectHtml('<p><a>link</a></p>');
});

test('switches back from the code view with harmless contents as they are', async({ editor }) => {
  const source = '<form id="a" data-b="1"><!-- c --><input name="attributes"><x-y class="d" style="color: red">e</x-y></form>';
  await edit(editor, source);
  await editor.expectHtml(source);
});

test('undoes pasted html in a form without running what the form reveals', async({ editor, page }) => {
  await editor.open({ html: '<p>text</p>', options: { height: 200 } });
  await page.evaluate((run) => {
    const $note = window.$('#summernote');
    $note.summernote('destroy');
    $note.wrap('<form></form>').summernote();
    $note.summernote('focus');
    $note.summernote('pasteHTML', '<math><mtext><form><mglyph><xmp></math>' +
      `<img src="data:image/png," onerror="${run}"></xmp></mglyph></form></mtext></math>`);
    for (let i = 0; i < 3; i++) {
      $note.summernote('undo');
      $note.summernote('redo');
    }
  }, RUN);
  expect(await isExecuted(page)).toBe(false);
});

const record = ['onCodeviewToggled', 'onBlurCodeview', 'onChangeCodeview', 'onChange'];
const count = async(editor, name) => (await editor.calls(name)).length;

const closings = {
  'the button': (editor) => editor.button('code').click(),
  'Escape': (editor) => editor.press('Escape'),
};

Object.keys(closings).forEach((name) => {
  test(`tells once about closing the code view with ${name}, however often it was opened`, async({ editor }) => {
    await editor.open({ html: '<p>text</p>', options: { height: 200 }, record });
    for (let i = 1; i <= 3; i++) {
      await editor.button('code').click();
      await expect(editor.codable).toBeFocused();
      expect(await count(editor, 'onCodeviewToggled')).toBe(2 * i - 1);
      await editor.type(' ');
      expect(await count(editor, 'onChangeCodeview')).toBe(i);

      await closings[name](editor);
      await expect(editor.root).not.toHaveClass(/codeview/);
      expect(await count(editor, 'onCodeviewToggled')).toBe(2 * i);
      expect(await count(editor, 'onBlurCodeview')).toBe(i);
    }
  });
});

test('tells once that the code view lost the focus, and not again when it is closed', async({ editor, page }) => {
  await editor.open({ html: '<p>text</p>', options: { height: 200 }, record });
  await editor.button('code').click();
  await expect(editor.codable).toBeFocused();
  await page.evaluate(() => window.$('<input id="other">').appendTo('body').trigger('focus'));
  expect(await count(editor, 'onBlurCodeview')).toBe(1);
  await page.evaluate(() => window.$('#summernote').summernote('codeview.toggle'));
  expect(await count(editor, 'onBlurCodeview')).toBe(1);
});

test('keeps the lines of a pre in the code view with prettifyHtml', async({ editor }) => {
  const html = '<p>one\ntwo</p><pre><code>l1\nl2</code></pre><ul><li>a</li></ul>';
  await editor.open({ html, options: { height: 200, prettifyHtml: true }, record });
  await editor.button('code').click();
  await expect(editor.codable).toHaveValue('<p>one\ntwo</p>\n<pre><code>l1\nl2</code></pre>\n<ul>\n<li>a</li>\n</ul>');
  await editor.button('code').click();
  await editor.expectHtml(html);
  expect(await count(editor, 'onChange')).toBe(0);
});
