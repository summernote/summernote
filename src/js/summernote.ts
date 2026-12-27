import $ from 'jquery';
import env from './core/env';
import lists from './core/lists';
import { nameEditable } from './jquery/accessibleName';
import Context from './Context';
import type { Settings } from './types';

$.fn.extend({
  /**
   * Summernote API
   *
   * @param {Object|String}
   * @return {this}
   */
  summernote: function(this: JQuery) {
    const type = typeof(lists.head(arguments));
    const isExternalAPICalled = type === 'string';
    const hasInitOptions = type === 'object';

    const options: Settings = $.extend({}, $.summernote.options, hasInitOptions ? lists.head(arguments) : {});

    // Update options
    options.langInfo = $.extend(true, {}, $.summernote.lang['en-US'], $.summernote.lang[options.lang]);
    options.icons = $.extend(true, {}, $.summernote.options.icons, options.icons);
    options.tooltip = options.tooltip === 'auto' ? !env.isSupportTouch : options.tooltip;

    this.each((idx, note) => {
      const $note = $(note);
      if (!$note.data('summernote')) {
        const context = new Context($note, options);
        $note.data('summernote', context);
        $note.data('summernote').triggerEvent('init', context.layoutInfo);
        // After the plugins and onInit, which may name it themselves.
        nameEditable(context.layoutInfo.editable, $note, options.langInfo.options.editor!);
      }
    });

    const $note = this.first();
    if ($note.length) {
      const context: Context = $note.data('summernote');
      if (isExternalAPICalled) {
        return context.invoke.apply(context, lists.from(arguments) as [string, ...unknown[]]);
      } else if (options.focus) {
        context.invoke('editor.focus');
      }
    }

    return this;
  },
});
