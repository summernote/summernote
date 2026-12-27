import { test, expect } from './support/fixtures.js';

test('tells listeners of jQuery and of the browser once about typed text', async({ page, editor }) => {
  await editor.open({ html: '<p>hello</p>' });
  await page.evaluate(() => {
    window.heard = [];
    const note = document.querySelector('#summernote');
    window.$(note).on('summernote.change', (event, contents) => window.heard.push(['jQuery', contents]));
    note.addEventListener('summernote.change', (event) => window.heard.push(['native', event.detail[0]]));
    document.addEventListener('summernote.change', (event) => window.heard.push(['document', event.target === note]));
  });
  await editor.focus();
  await editor.type('!');
  await expect.poll(() => page.evaluate(() => window.heard)).toEqual([
    ['jQuery', '<p>hello!</p>'], ['native', '<p>hello!</p>'], ['document', true],
  ]);
});

test('tells each kind of listener whether the default was prevented', async({ page, editor }) => {
  await editor.open();
  expect(await page.evaluate(() => {
    const note = document.querySelector('#summernote');
    const context = window.$(note).data('summernote');
    const seen = [];
    let kept;
    note.addEventListener('summernote.mine', (event) => seen.push(event.defaultPrevented));
    window.$(note).on('summernote.mine', (event) => { kept = event; });
    seen.push(context.triggerEvent('mine'));
    window.$(note).one('summernote.mine', (event) => event.preventDefault());
    seen.push(context.triggerEvent('mine'));
    note.addEventListener('summernote.mine', (event) => event.preventDefault());
    seen.push(context.triggerEvent('mine'), kept.isDefaultPrevented());
    return seen;
  })).toEqual([false, true, true, false, false, false, true]);
});
