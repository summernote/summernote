import { describe, it, expect, afterEach } from 'vitest';
import $ from 'jquery';
import '/packages/summernote/src/styles/lite/summernote-lite';

describe('Tab stop of the toolbar', () => {
  let $note;

  afterEach(() => {
    $note.summernote('destroy');
    $note.remove();
  });

  it('should be on a button that is enabled, also after the code view is toggled', () => {
    $note = $('<div><p>hello</p></div>').appendTo('body');
    $note.summernote();
    const { toolbar } = $note.data('summernote').layoutInfo;
    const stops = () => toolbar.find('[tabindex="0"]').toArray();

    ['at the start', 'in the code view', 'after it'].forEach((when, idx) => {
      if (idx) {
        $note.summernote('codeview.toggle');
      }
      expect(stops().length, when).to.equal(1);
      expect(stops()[0].disabled, when).to.equal(false);
    });
  });

  it('should not be on a button that a site has hidden', () => {
    $note = $('<div><p>hello</p></div>').appendTo('body');
    $note.summernote({
      toolbar: [['own', ['hidden', 'bold']]],
      buttons: { hidden: () => $('<button type="button" class="note-btn" style="display: none">x</button>') },
    });
    const { toolbar } = $note.data('summernote').layoutInfo;
    expect(toolbar.find('[tabindex="0"]').is('.note-btn-bold')).to.equal(true);
  });

  it('should be there if the editor is made in a hidden element', () => {
    const $hidden = $('<div style="display: none"><div><p>hello</p></div></div>').appendTo('body');
    $note = $hidden.children().summernote();
    const { toolbar } = $note.data('summernote').layoutInfo;
    expect(toolbar.find('[tabindex="0"]').length).to.equal(1);
    $hidden.show();
    expect(toolbar.find('[tabindex="0"]').is(':visible')).to.equal(true);
  });
});
