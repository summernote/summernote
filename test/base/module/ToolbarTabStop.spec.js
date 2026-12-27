import { describe, it, expect, afterEach } from 'vitest';
import $ from 'jquery';
import '@/styles/lite/summernote-lite';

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
});
