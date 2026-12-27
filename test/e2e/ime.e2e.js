import { test, expect } from './support/fixtures.js';
import { createIme } from './support/ime.js';

// summernote has no composition handling of its own. These describe what holds
// anyway for Hangul, where every syllable is composed from several key presses.
test.skip(({ browserName }) => browserName !== 'chromium', 'the IME is driven over CDP');

test('composed Hangul ends up intact', async({ editor, page, context }) => {
  await editor.open({ record: ['onChange'] });
  const ime = await createIme(context, page);
  await editor.focus();

  await ime.compose('ㅎ', '하', '한');
  await editor.expectHtml('<p>한</p>');
  await ime.commit('한');
  // The final consonant moves on to the next syllable: 간 + ㅏ is 가 + 나.
  await ime.compose('ㄱ', '가', '간');
  await ime.commit('가');
  await ime.compose('나');
  await ime.commit('나');
  await editor.press('Enter');
  await ime.compose('ㄷ', '다');
  await ime.commit('다');

  await editor.expectHtml('<p>한가나</p><p>다</p>');
  await expect.poll(async() => (await editor.calls('onChange')).at(-1)).toEqual(['<p>한가나</p><p>다</p>']);
});

test('composition in the middle of formatted text stays in place', async({ editor, page, context }) => {
  await editor.open();
  const ime = await createIme(context, page);
  await editor.focus();
  await editor.shortcut('B');
  await editor.type('ab');
  await editor.press('ArrowLeft');
  await ime.compose('ㄱ', '그', '글');
  await ime.commit('글');

  await editor.expectHtml('<p><b>a글b</b></p>');
});

test('undo and redo take composed words as a whole', async({ editor, page, context }) => {
  await editor.open();
  const ime = await createIme(context, page);
  await editor.focus();
  await ime.compose('ㅎ', '하', '한');
  await ime.commit('한');
  await editor.press('Space');
  await ime.compose('ㄱ', '그', '글');
  await ime.commit('글');
  await expect(editor.editable).toHaveText('한 글');

  await editor.undo();
  await expect(editor.editable).toHaveText('한');
  await editor.redo();
  await expect(editor.editable).toHaveText('한 글');

  await ime.compose('ㅈ', '자');
  await ime.commit('자');
  await expect(editor.editable).toHaveText('한 글자');
});

test('undo during a composition drops only the composing word', async({ editor, page, context }) => {
  await editor.open();
  const ime = await createIme(context, page);
  await editor.focus();
  await editor.type('a');
  await editor.press('Enter');
  await ime.compose('ㅎ', '하');
  await editor.undo();
  await editor.expectHtml('<p>a</p><p><br></p>');

  await ime.compose('ㄱ', '그');
  await ime.commit('그');
  await editor.expectHtml('<p>a</p><p>그</p>');
});

test('maxTextLength holds for composed text', async({ editor, page, context }) => {
  await editor.open({ options: { maxTextLength: 3 } });
  const ime = await createIme(context, page);
  await editor.focus();
  await editor.type('ab');
  await ime.compose('ㅎ', '하', '한');
  await ime.commit('한');
  await editor.expectHtml('<p>ab한</p>');

  await ime.compose('ㄱ', '그', '글');
  await ime.commit('글');
  await editor.expectHtml('<p>ab한</p>');
});

test('undo takes back a composed word but not what the site wrote before it', async({ editor, page, context }) => {
  await editor.open({ html: '<p>a</p>' });
  const ime = await createIme(context, page);
  await editor.focus();
  await editor.press('Enter');
  await editor.editable.evaluate((node) => node.insertAdjacentHTML('beforeend', '<p>site</p>'));
  await ime.compose('ㅎ', '하', '한');
  await ime.commit('한');
  await editor.expectHtml('<p>a</p><p>한</p><p>site</p>');

  await editor.undo();
  await editor.expectHtml('<p>a</p><p><br></p><p>site</p>');
  await editor.redo();
  await editor.expectHtml('<p>a</p><p>한</p><p>site</p>');
});
