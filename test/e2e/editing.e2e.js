import { test, expect } from './support/fixtures.js';

test.describe('paragraphs', () => {
  test('Enter starts a new paragraph', async({ editor }) => {
    await editor.open();
    await editor.focus();
    await editor.type('one');
    await editor.press('Enter');
    await editor.type('two');

    await editor.expectHtml('<p>one</p><p>two</p>');
  });

  test('Enter keeps the font that was chosen in an empty editor', async({ editor }) => {
    await editor.open();
    await editor.focus();
    await editor.page.evaluate(() => window.$('#summernote').summernote('fontName', 'Impact'));
    await editor.type('one');
    await editor.press('Enter');
    await editor.type('two');

    const lines = editor.editable.locator('p');
    await expect(lines).toHaveCount(2);
    await expect(lines.nth(1)).toContainText('two');
    await expect(lines.nth(1).locator('span')).toHaveCSS('font-family', 'Impact');
  });

  test('Enter splits the paragraph at the caret', async({ editor }) => {
    await editor.open();
    await editor.focus();
    await editor.type('onetwo');
    await editor.press('ArrowLeft', 'ArrowLeft', 'ArrowLeft', 'Enter');
    await editor.type('-');

    await editor.expectHtml('<p>one</p><p>-two</p>');
  });

  test.describe('scrolling after Enter', () => {
    const lines = Array.from({ length: 20 }, (_, i) => `<p>line ${i}</p>`).join('');

    async function open(editor, options) {
      await editor.open({ html: lines, options });
      // below the editor, so that the page could scroll as well
      await editor.page.evaluate(() => window.$('body').append('<div style="height: 3000px"></div>'));
      await editor.focus();
    }

    /** Put the caret into the line and scroll it to the bottom or the middle. */
    function moveTo(editor, line, offset, block) {
      return editor.editable.evaluate((node, [line, offset, block]) => {
        const p = node.children[line];
        window.getSelection().collapse(p.firstChild, offset);
        const space = node.clientHeight - p.offsetHeight;
        node.scrollTop += p.getBoundingClientRect().top - node.getBoundingClientRect().top - (block === 'end' ? space : space / 2);
      }, [line, offset, block]);
    }

    /** Where the line is in the visible part of the editor, and the scroll positions. */
    function measure(editor, line) {
      return editor.editable.evaluate((node, line) => {
        const box = node.getBoundingClientRect();
        const p = node.children[line];
        const text = document.createRange();
        text.selectNodeContents(p);
        const rect = (p.textContent ? text : p).getBoundingClientRect();
        return {
          above: box.top + node.clientTop - rect.top,
          below: rect.bottom - (box.top + node.clientTop + node.clientHeight),
          top: node.scrollTop,
          page: window.scrollY,
        };
      }, line);
    }

    for (const [name, offset] of [['in front of text', 2], ['at the end of a line', 7]]) {
      test(`shows the new line when the caret was at the bottom, ${name}`, async({ editor }) => {
        await open(editor, { height: 150 });
        await moveTo(editor, 10, offset, 'end');
        await editor.press('Enter');

        await expect(editor.editable.locator('p')).toHaveCount(21);
        const { above, below, page } = await measure(editor, 11);
        expect(below).toBeLessThanOrEqual(0);
        expect(above).toBeLessThanOrEqual(0);
        expect(page).toBe(0);
      });
    }

    test('shows the new line in a scaled editor', async({ editor }) => {
      await open(editor, { height: 150 });
      await editor.root.evaluate((node) => {
        node.style.transform = 'scale(.5)';
      });
      await editor.editable.evaluate((node) => {
        window.getSelection().collapse(node.lastChild.firstChild, 7);
        node.scrollTop = node.scrollHeight;
      });
      await editor.press('Enter');

      await expect(editor.editable.locator('p')).toHaveCount(21);
      const hidden = await editor.editable.evaluate((node) => (
        node.lastChild.getBoundingClientRect().bottom - node.getBoundingClientRect().bottom
      ));
      expect(hidden).toBeLessThanOrEqual(0);
    });

    test('stays where it is when the new line is visible', async({ editor }) => {
      await open(editor, { height: 150 });
      await moveTo(editor, 10, 2, 'middle');
      const before = await measure(editor, 10);
      await editor.press('Enter');

      await expect(editor.editable.locator('p')).toHaveCount(21);
      const after = await measure(editor, 11);
      expect(after.top).toBe(before.top);
      expect(after.page).toBe(before.page);
    });
  });
});

test.describe('shortcuts', () => {
  for (const [name, key, tag] of [['bold', 'B', 'b'], ['italic', 'I', 'i'], ['underline', 'U', 'u']]) {
    test(`${name} wraps the selection and unwraps it again`, async({ editor }) => {
      await editor.open();
      await editor.focus();
      await editor.type('one two');
      await editor.selectLeft(3);
      await editor.shortcut(key);
      await editor.expectHtml(`<p>one <${tag}>two</${tag}></p>`);

      await editor.shortcut(key);
      await editor.expectHtml('<p>one two</p>');
    });
  }

  // The keymap follows the user agent, so both can be checked on any host.
  // Playwright's Firefox changes navigator.userAgent only, not the appVersion
  // summernote looks at.
  for (const [platform, userAgent, key] of [
    ['Mac', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 'Meta+B'],
    ['PC', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)', 'Control+B'],
  ]) {
    test.describe(`on ${platform}`, () => {
      test.use({ userAgent });
      test.skip(({ browserName }) => browserName === 'firefox', 'appVersion cannot be emulated');

      test(`${key} is bold`, async({ editor }) => {
        await editor.open();
        await editor.focus();
        await editor.type('one');
        await editor.selectLeft(3);
        await editor.press(key);

        await editor.expectHtml('<p><b>one</b></p>');
      });
    });
  }
});

test.describe('lists', () => {
  test('are created from the toolbar and left by Enter on an empty item', async({ editor }) => {
    await editor.open();
    await editor.focus();
    await editor.button('unorderedlist').click();
    await editor.type('one');
    await editor.press('Enter');
    await editor.type('two');
    await editor.press('Enter', 'Enter');
    await editor.type('after');

    await editor.expectHtml('<ul><li>one</li><li>two</li></ul><p>after</p>');
  });

  test('are indented and outdented by shortcut', async({ editor }) => {
    await editor.open();
    await editor.focus();
    await editor.type('one');
    await editor.shortcut('Shift+8');
    await editor.press('Enter');
    await editor.type('two');
    await editor.shortcut('BracketRight');
    await editor.expectHtml('<ol><li>one<ol><li>two</li></ol></li></ol>');

    await editor.shortcut('BracketLeft');
    await editor.expectHtml('<ol><li>one</li><li>two</li></ol>');
  });

  test('are indented by Tab when the keymap says so', async({ editor }) => {
    const keyMap = { 'TAB': 'indent', 'SHIFT+TAB': 'outdent' };
    await editor.open({ options: { tabDisable: false, keyMap: { pc: keyMap, mac: keyMap } } });
    await editor.focus();
    await editor.button('unorderedlist').click();
    await editor.type('one');
    await editor.press('Enter');
    await editor.type('two');
    await editor.press('Tab');
    await editor.expectHtml('<ul><li>one<ul><li>two</li></ul></li></ul>');

    await editor.press('Shift+Tab');
    await editor.expectHtml('<ul><li>one</li><li>two</li></ul>');
  });
});

test.describe('Tab', () => {
  // Fields around the editor, as Tab may skip its buttons in WebKit.
  const addFields = (page) => page.evaluate(() => {
    window.$('.note-editor').before('<input id="before">').after('<input id="after">');
  });

  [
    { name: 'by default', options: {} },
    { name: 'with tabDisable', options: { tabDisable: true } },
    { name: 'with tabDisable at maxTextLength', options: { tabDisable: true, maxTextLength: 1 } },
  ].forEach(({ name, options }) => {
    test(`leaves the editor ${name}`, async({ editor, page }) => {
      // Without a toolbar and a statusbar only the fields are around it.
      await editor.open({ options: { toolbar: [], disableResizeEditor: true, ...options } });
      await addFields(page);
      await editor.focus();
      await editor.type('a');
      await editor.press('Tab');
      await expect(page.locator('#after')).toBeFocused();

      await editor.focus();
      await editor.press('Shift+Tab');
      await expect(page.locator('#before')).toBeFocused();
      await editor.expectHtml('<p>a</p>');
    });
  });

  test('inserts spaces without tabDisable', async({ editor }) => {
    await editor.open({ options: { tabDisable: false } });
    await editor.focus();
    await editor.type('a');
    await editor.press('Tab');
    await expect(editor.editable).toBeFocused();
    await expect(editor.editable).toHaveText(/^a\s{4}$/, { useInnerText: true });
  });

  test('moves between the cells of a table without tabDisable', async({ editor }) => {
    await editor.open({
      html: '<table class="table"><tbody><tr><td>a</td><td>b</td></tr></tbody></table>',
      options: { tabDisable: false },
    });
    await editor.editable.locator('td').first().click();
    await editor.press('Tab');
    await editor.type('1');
    await editor.press('Shift+Tab');
    await editor.type('2');
    await expect(editor.editable.locator('td').first()).toHaveText(/2/);
    await expect(editor.editable.locator('td').last()).toHaveText(/1/);
    await expect(editor.editable).toBeFocused();
  });
});

test('reset clears the contents and what undo would bring back', async({ editor, page }) => {
  await editor.open({ html: '<p>one</p>' });
  await editor.focus();
  await editor.type(' two');
  await page.evaluate(() => window.$('#summernote').summernote('reset'));
  await editor.expectHtml('<p><br></p>');

  await editor.focus();
  await editor.undo();
  await editor.expectHtml('<p><br></p>');
  await editor.focus();
  await editor.type('three');
  await editor.expectHtml('<p>three</p>');

  await page.evaluate(() => window.$('#summernote').summernote('destroy'));
  expect(await editor.note.innerHTML()).toBe('<p>three</p>');
});

test.describe('AutoLink', () => {
  test('links an address on Space', async({ editor }) => {
    await editor.open();
    await editor.focus();
    await editor.type('www.example.com ');

    await editor.expectHtml('<p><a href="http://www.example.com" target="_blank">www.example.com</a>&nbsp;</p>');
  });

  test('links an address on Enter and types on in the next paragraph', async({ editor }) => {
    await editor.open();
    await editor.focus();
    await editor.type('https://example.com');
    await editor.press('Enter');
    await editor.type('next');

    await editor.expectHtml(
      '<p><a href="https://example.com" target="_blank">https://example.com</a></p><p>next</p>'
    );
  });

  test('keeps the caret behind the link', async({ editor }) => {
    await editor.open();
    await editor.focus();
    await editor.type('www.example.com next');

    await expect(editor.editable).toHaveText('www.example.com next');
  });

  test('keeps the text in order and in style when typed in bold', async({ editor }) => {
    await editor.open();
    await editor.focus();
    await editor.shortcut('B');
    await editor.type('www.a.com next more');

    await expect(editor.editable).toHaveText('www.a.com next more');
    await expect(editor.editable.locator('b').last()).toHaveText('next more');
  });

  test('keeps the caret in the middle of a paragraph', async({ editor }) => {
    await editor.open({ html: '<p>before after</p>' });
    await editor.focus();
    await editor.press(...Array('after'.length).fill('ArrowLeft'));
    await editor.type('www.example.com next ');

    await expect(editor.editable).toHaveText('before www.example.com next after');
  });
});

test.describe('AutoReplace', () => {
  // `match` is a function, which open() cannot pass to the page.
  async function open(editor, html = '', delay = null) {
    await editor.open();
    await editor.page.evaluate(({ html, delay }) => {
      const words = { 'omw': 'on my way', '...': '\u2026', 'i.e.': 'that is' };
      const $note = window.$('#summernote');
      $note.summernote('destroy');
      $note.html(html).summernote({
        replace: {
          match: (word, done) => {
            if (delay === null) {
              done(words[word]);
            } else {
              setTimeout(() => done(words[word]), delay);
            }
          },
        },
      });
    }, { html, delay });
    await editor.focus();
  }

  test('works on punctuation and keeps the caret behind it', async({ editor }) => {
    await open(editor);
    for (const mark of ['.', ',', ';']) {
      await editor.type(`omw${mark} `);
    }
    await expect(editor.editable).toHaveText('on my way. on my way, on my way;');
  });

  test('keeps the caret in the middle of a paragraph', async({ editor }) => {
    await open(editor, '<p>before after</p>');
    await editor.press(...Array('after'.length).fill('ArrowLeft'));
    await editor.type('omw, next omw then ');
    await expect(editor.editable).toHaveText('before on my way, next on my way then after');
  });

  test('replaces one word after another', async({ editor }) => {
    await open(editor);
    await editor.type('omw omw omw ');
    await expect(editor.editable).toHaveText('on my way on my way on my way');
  });

  test('replaces words that contain punctuation', async({ editor }) => {
    await open(editor);
    await editor.type('... i.e. ');
    await expect(editor.editable).toHaveText('\u2026 that is');
  });

  test('takes an answer that comes later', async({ editor }) => {
    await open(editor, '', 0);
    await editor.type('omw. ');
    await expect(editor.editable).toHaveText('on my way.');
  });

  test('leaves a word alone that was corrected before the answer', async({ editor }) => {
    await open(editor);
    await editor.page.evaluate(() => {
      const $note = window.$('#summernote');
      $note.summernote('destroy');
      $note.html('').summernote({
        replace: {
          match: (word, done) => {
            window.answer = window.answer || (() => done('on my way'));
          },
        },
      });
    });
    await editor.focus();
    await editor.type('omw.');
    await editor.press('Backspace', 'Backspace');
    await editor.type('g');
    await editor.page.evaluate(() => window.answer());
    await editor.expectHtml('<p>omg</p>');
  });
});

test.describe('maxTextLength', () => {
  test('stops typing at the limit', async({ editor }) => {
    await editor.open({ options: { maxTextLength: 5 } });
    await editor.focus();
    await editor.type('abcdefg');
    await editor.expectHtml('<p>abcde</p>');

    await editor.press('Backspace');
    await editor.type('xyz');
    await editor.expectHtml('<p>abcdx</p>');
  });

  test('refuses a paste that would exceed it', async({ editor }) => {
    await editor.open({ options: { maxTextLength: 5 }, record: ['onPaste'] });
    await editor.copyText('xyz');
    await editor.focus();
    await editor.type('abc');
    await editor.paste();
    await expect.poll(async() => (await editor.calls('onPaste')).length).toBe(1);
    await editor.type('d');

    await editor.expectHtml('<p>abcd</p>');
  });
});

test('codeview shows the markup and takes the edited one back', async({ editor }) => {
  await editor.open({ html: '<p>one <b>two</b></p>' });
  await editor.button('code').click();
  await expect(editor.editable).toBeHidden();
  await expect(editor.codable).toHaveValue(/^<p>one <b>two<\/b><\/p>\s*$/);

  await expect(editor.codable).toBeFocused();
  await editor.press('ControlOrMeta+A');
  await editor.type('<p>three <i>four</i></p>');
  await editor.button('code').click();

  await expect(editor.codable).toBeHidden();
  await editor.expectHtml('<p>three <i>four</i></p>');
});

test('onChange reports the content after typing and after a command', async({ editor }) => {
  await editor.open({ record: ['onChange'] });
  const lastChange = async() => (await editor.calls('onChange')).at(-1);

  await editor.focus();
  expect(await editor.calls('onChange')).toEqual([]);
  await editor.type('ab');
  await expect.poll(lastChange).toEqual(['<p>ab</p>']);

  await editor.press('Enter');
  await expect.poll(lastChange).toEqual(['<p>ab</p><p><br></p>']);
});
