/**
 * Compose text the way a Hangul input method does. Playwright's keyboard has
 * no IME, so this drives Chromium's own IME entry points over CDP, together
 * with the keyCode 229 key events that come with every composing key.
 * Chromium only.
 */
export async function createIme(context, page) {
  const cdp = await context.newCDPSession(page);
  const composingKey = (type) => cdp.send('Input.dispatchKeyEvent', {
    type,
    key: 'Process',
    windowsVirtualKeyCode: 229,
  });

  return {
    /** Show each step in turn as the composing text, one key press each. */
    async compose(...steps) {
      for (const text of steps) {
        await composingKey('rawKeyDown');
        await cdp.send('Input.imeSetComposition', {
          text,
          selectionStart: text.length,
          selectionEnd: text.length,
        });
        await composingKey('keyUp');
      }
    },

    /** End the composition with the given text. */
    async commit(text) {
      await cdp.send('Input.insertText', { text });
    },
  };
}
