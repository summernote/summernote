import { describe, it, expect, afterEach } from 'vitest';
import $ from 'jquery';
import '/packages/summernote/src/styles/bs5/summernote-bs5';

// Bootstrap triggers an event with jQuery and then natively. Here without the
// rest of it, whose animations would only make the test slow.
describe('The events of a dialog in Bootstrap 5', () => {
  const $dialog = $('<div class="modal"></div>');
  const trigger = (type) => {
    $dialog.trigger($.Event(type));
    $dialog[0].dispatchEvent(new Event(type, { bubbles: true }));
  };

  afterEach(() => $dialog.off());

  it('should not end what a handler starts anew', () => {
    const { ui_template: template } = $.summernote;
    const ui = template($.summernote.options);
    const calls = [];
    ui.onDialogHidden($dialog, () => {
      calls.push('first');
      ui.onDialogHidden($dialog, () => calls.push('second'));
    });

    trigger('hidden.bs.modal');
    expect(calls).to.deep.equal(['first']);
    trigger('hidden.bs.modal');
    expect(calls).to.deep.equal(['first', 'second']);
    trigger('hidden.bs.modal');
    expect(calls).to.deep.equal(['first', 'second']);
  });
});
