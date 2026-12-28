import { offsetOf, setHeight } from '@summernote/core/geometry';
import { getHost } from '../host';
import type Context from '../Context';
import type { Settings } from '../types';

const EDITABLE_PADDING = 24;

export default class Statusbar {
  $document: JQuery<Document>;
  $statusbar: JQuery;
  $editable: JQuery;
  $codable: JQuery;
  options: Settings;
  /** Removes the listeners of the drag that is under way. */
  endDrag?: () => void;

  constructor(context: Context) {
    this.$document = getHost().wrap(document) as unknown as JQuery<Document>;
    this.$statusbar = context.layoutInfo.statusbar;
    this.$editable = context.layoutInfo.editable;
    this.$codable = context.layoutInfo.codable;
    this.options = context.options;
  }

  initialize() {
    if (this.options.airMode || this.options.disableResizeEditor) {
      this.destroy();
      return;
    }

    this.$statusbar[0]?.classList.remove('locked');
    getHost().on(this.$statusbar, 'mousedown touchstart', (event) => {
      event.preventDefault();
      event.stopPropagation();
      this.endDrag?.();

      const editableTop = offsetOf(this.$editable[0]).top - window.scrollY;
      const editableCodeTop = offsetOf(this.$codable[0]).top - window.scrollY;

      const onStatusbarMove = (event: JQuery.TriggeredEvent) => {
        let originalEvent = (event.type == 'mousemove') ? event as JQuery.MouseMoveEvent : (event.originalEvent as TouchEvent).touches[0];
        let height = originalEvent.clientY - (editableTop + EDITABLE_PADDING);
        let heightCode = originalEvent.clientY - (editableCodeTop + EDITABLE_PADDING);

        height = (this.options.minHeight! > 0) ? Math.max(height, this.options.minHeight!) : height;
        height = (this.options.maxHeight! > 0) ? Math.min(height, this.options.maxHeight!) : height;
        heightCode = (this.options.minHeight! > 0) ? Math.max(heightCode, this.options.minHeight!) : heightCode;
        heightCode = (this.options.maxHeight! > 0) ? Math.min(heightCode, this.options.maxHeight!) : heightCode;


        setHeight(this.$editable[0], height);
        setHeight(this.$codable[0], heightCode);
      };

      const endDrag = () => {
        getHost().off(this.$document, 'mousemove touchmove', onStatusbarMove);
        getHost().off(this.$document, 'mouseup touchend', endDrag);
        this.endDrag = undefined;
      };
      this.endDrag = endDrag;
      getHost().on(this.$document, 'mousemove touchmove', onStatusbarMove);
      getHost().on(this.$document, 'mouseup touchend', endDrag);
    });
  }

  destroy() {
    this.endDrag?.();
    getHost().off(this.$statusbar);
    this.$statusbar[0]?.classList.add('locked');
  }
}
