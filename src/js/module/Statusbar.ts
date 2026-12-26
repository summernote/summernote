import $ from 'jquery';
import type Context from '../Context';
import type { Settings } from '../types';

const EDITABLE_PADDING = 24;

export default class Statusbar {
  $document: JQuery<Document>;
  $statusbar: JQuery;
  $editable: JQuery;
  $codable: JQuery;
  options: Settings;

  constructor(context: Context) {
    this.$document = $(document);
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

    this.$statusbar.on('mousedown touchstart', (event) => {
      event.preventDefault();
      event.stopPropagation();

      const editableTop = this.$editable.offset()!.top - this.$document.scrollTop()!;
      const editableCodeTop = this.$codable.offset()!.top - this.$document.scrollTop()!;

      const onStatusbarMove = (event: JQuery.TriggeredEvent) => {
        let originalEvent = (event.type == 'mousemove') ? event as JQuery.MouseMoveEvent : (event.originalEvent as TouchEvent).touches[0];
        let height = originalEvent.clientY - (editableTop + EDITABLE_PADDING);
        let heightCode = originalEvent.clientY - (editableCodeTop + EDITABLE_PADDING);

        height = (this.options.minHeight! > 0) ? Math.max(height, this.options.minHeight!) : height;
        height = (this.options.maxHeight! > 0) ? Math.min(height, this.options.maxHeight!) : height;
        heightCode = (this.options.minHeight! > 0) ? Math.max(heightCode, this.options.minHeight!) : heightCode;
        heightCode = (this.options.maxHeight! > 0) ? Math.min(heightCode, this.options.maxHeight!) : heightCode;


        this.$editable.height(height);
        this.$codable.height(heightCode);
      };

      this.$document.on('mousemove touchmove', onStatusbarMove).one('mouseup touchend', () => {
        this.$document.off('mousemove touchmove', onStatusbarMove);
      });
    });
  }

  destroy() {
    this.$statusbar.off();
    this.$statusbar.addClass('locked');
  }
}
