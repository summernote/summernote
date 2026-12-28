/**
 * bs5-events.spec.js
 * (c) 2015~ Summernote Team
 * summernote may be freely distributed under the MIT license./
 */

import { describe, it, expect, vi } from 'vitest';
import './global-jquery';
import 'bootstrap/dist/css/bootstrap.css';
import * as bootstrap from 'bootstrap';
import $ from 'jquery';
import '/packages/summernote/src/styles/bs5/summernote-bs5';

window.bootstrap = bootstrap;

describe.each([
  ['through jQuery', false],
  ['without jQuery', true],
])('Events of a Bootstrap 5 dialog %s', (title, noJQuery) => {
  beforeEach(() => {
    $('body').empty();
    document.body.toggleAttribute('data-bs-no-jquery', noJQuery);
  });

  afterEach(() => {
    $(document).off('.site');
    document.body.removeAttribute('data-bs-no-jquery');
  });

  it('should run each handler once, before those of the page', async() => {
    const calls = [];
    $('<div></div>').appendTo('body').summernote();
    const { ui } = $.summernote;
    const $dialog = ui.dialog({ title: 'title', body: 'body' }).render().appendTo('body');
    for (const event of ['shown', 'hidden']) {
      $(document).on(`${event}.bs.modal.site`, () => calls.push(`page ${event}`));
    }
    const page = (event) => noJQuery ? [] : [`page ${event}`];
    ui.onDialogShown($dialog, (event) => calls.push(`${event.type} ${event instanceof $.Event}`));
    ui.onDialogHidden($dialog, (event) => calls.push(`${event.type} ${event instanceof $.Event}`));

    const first = [expect.stringMatching(/^shown.* true$/), ...page('shown')];
    const second = [expect.stringMatching(/^hidden.* true$/), ...page('hidden')];
    ui.showDialog($dialog);
    await vi.waitFor(() => expect(calls).toEqual(first));
    ui.hideDialog($dialog);
    await vi.waitFor(() => expect(calls).toEqual([...first, ...second]));

    // no handler is left for the next time
    ui.showDialog($dialog);
    await vi.waitFor(() => expect($dialog.hasClass('show')).toBe(true));
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(calls).toEqual([...first, ...second, ...page('shown')]);
    ui.hideDialog($dialog);
  });

  it('should let the page fill the link dialog in', async() => {
    const onDialogShown = vi.fn();
    const $note = $('<div><p>hello</p></div>').appendTo('body').summernote({ callbacks: { onDialogShown } });
    const fill = vi.fn(() => $('.link-dialog .note-link-url').val('https://example.com'));
    if (noJQuery) {
      document.addEventListener('shown.bs.modal', fill, { once: true });
    } else {
      $(document).on('shown.bs.modal.site', '.link-dialog', fill);
    }
    $note.summernote('linkDialog.show');
    await vi.waitFor(() => expect(fill).toHaveBeenCalledTimes(1));
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(onDialogShown).toHaveBeenCalledTimes(1);
    expect(onDialogShown.mock.invocationCallOrder[0]).toBeLessThan(fill.mock.invocationCallOrder[0]);
    expect($('.link-dialog .note-link-url').val()).toBe('https://example.com');
    $note.summernote('destroy');
  });
});
