import { createElementFrom } from '@summernote/core/markup';
import { getHost } from '@summernote/editor/host';
import type { DialogOptions, EventHandler } from '@summernote/editor/types';

class ModalUI {
  $modal: JQuery;
  $backdrop: JQuery;

  constructor(node: HTMLElement, options?: DialogOptions);
  constructor(node: HTMLElement /*, options */) {
    this.$modal = getHost().wrap(node);
    this.$backdrop = getHost().wrap(createElementFrom('<div class="note-modal-backdrop"></div>'));
  }

  show(): void {
    const host = getHost();
    const modal = this.$modal[0];
    const backdrop = this.$backdrop[0];

    document.body.appendChild(backdrop);
    host.show(backdrop);
    modal.classList.add('open');
    host.show(modal);
    host.trigger(modal, 'note.modal.show');
    // A selector in place of the handler removes all handlers for it, as ever.
    host.off(modal, 'click', '.close' as unknown as EventHandler);
    host.delegate(modal, 'click', '.close', this.hide.bind(this));
    host.on(modal, 'keydown', (event) => {
      if (event.which === 27) {
        event.preventDefault();
        this.hide();
      }
    });
  }

  hide(): void {
    const host = getHost();
    const modal = this.$modal[0];

    modal.classList.remove('open');
    host.hide(modal);
    host.hide(this.$backdrop[0]);
    host.trigger(modal, 'note.modal.hide');
    host.off(modal, 'keydown');
  }
}

export default ModalUI;
