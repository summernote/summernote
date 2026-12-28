import $ from 'jquery';
import disarmFor from '@summernote/core/disarm';
import type { IsForbidden, MarkupParser } from '@summernote/core/disarm';

export { isScriptAllowed } from '@summernote/core/disarm';

/**
 * What .html() of jQuery does to markup. Before 1.12 and 2.2 that has no name:
 * <i/> becomes <i></i>. Here without its expression, which is slow for open tags.
 */
function prefilter(markup: string): string {
  if ($.htmlPrefilter) {
    return $.htmlPrefilter(markup);
  }
  const parts = markup.split('>');
  return parts.map((part, idx) => {
    const tag = idx < parts.length - 1 && part.slice(-1) === '/' &&
      /<(?!area|br|col|embed|hr|img|input|link|meta|param)([\w:-]+)/i.exec(part);
    return tag ? `${part.slice(0, -1)}></${tag[1]}` : part;
  }).join('>');
}

// The code view shows its contents with .html(), and sites do so with what they
// saved, so the check has to read them in the same way.
const parser: MarkupParser = {
  prefilter,
  // keeps e.g. a <tr> without a table
  parse: (markup, inert) => $.parseHTML(markup, inert, true),
};

/** Remove what runs a script when .html() gets the markup. */
export default function disarm(markup: string, isForbidden: IsForbidden): string {
  return disarmFor(markup, isForbidden, parser);
}
