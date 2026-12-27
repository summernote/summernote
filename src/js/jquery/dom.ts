import $ from 'jquery';
import dom from '../core/dom';
import { BLOCK_SELECTOR, isParagraphName } from '../core/blocks';
import type { EventHandler } from '../types';

// Written so that long values and tags without an end are read in one go.
const ATTRIBUTES = /(?=[\s/>])[^'"<>]*(?:(?:"[^"]*"|'[^']*')[^'"<>]*)*>/.source;
// Their contents, and those of comments, are not markup.
const RAW_TAGS = 'iframe|noembed|noframes|noscript|plaintext|script|style|textarea|title|xmp';
const regexMarkup = new RegExp(
  `<!--[\\s\\S]*?(?:-->|$)|<(${RAW_TAGS})${ATTRIBUTES}[\\s\\S]*?(?:</\\1${ATTRIBUTES}|$)|<(/?)([a-z][^\\s/<>]*)${ATTRIBUTES}`,
  'gi',
);

const blockNames = BLOCK_SELECTOR.toUpperCase().split(',');

/** Whether a line break next to a tag of that name is not seen. */
const isLineEdge = (name: string) => name === 'BR' || blockNames.includes(name) || isParagraphName(name);

/**
 * Changes the tags and the text of markup, except where a line break is content:
 * in a <pre>, a comment, an attribute or an element whose contents are not markup.
 *
 * @param onTag - gets the name in upper case
 * @param onText - gets whether the text starts and ends at the edge of a line
 */
function mapMarkup(
  markup: string,
  onTag: (tag: string, name: string, isEnd: boolean) => string,
  onText: (text: string, isAtStart: boolean, isAtEnd: boolean) => string,
): string {
  let result = '';
  let index = 0;
  let preDepth = 0;
  let isAtStart = true;

  const addText = (end: number, isAtEnd: boolean) => {
    const text = markup.slice(index, end);
    result += preDepth ? text : onText(text, isAtStart, isAtEnd);
  };

  // a copy, as a RegExp keeps its position; matchAll() is missing in Safari 12
  const regex = new RegExp(regexMarkup.source, regexMarkup.flags);
  let match: RegExpExecArray | null;
  while ((match = regex.exec(markup))) {
    const [source, , endSlash] = match;
    const name = (match[3] || '').toUpperCase();
    const isEdge = isLineEdge(name);

    addText(match.index, isEdge);
    if (name === 'PRE' || name === 'LISTING') {
      preDepth = Math.max(0, preDepth + (endSlash ? -1 : 1));
    }
    result += name && !preDepth ? onTag(source, name, !!endSlash) : source;
    index = match.index + source.length;
    isAtStart = isEdge;
  }
  addText(markup.length, true);

  return result;
}

const removeLinebreaks = (text: string) => text.replace(/[\n\r]/g, '');

/**
 * Removes the line breaks around blocks, such as those that html() adds, and
 * keeps the others: they separate words or are content.
 */
export function stripBlockLinebreaks(markup: string): string {
  return mapMarkup(markup, (tag) => tag, (text, isAtStart, isAtEnd) => {
    text = isAtStart ? text.replace(/^[ \t\n\r\f]+/, removeLinebreaks) : text;
    return isAtEnd ? text.replace(/(^|[^ \t\n\r\f])[ \t\n\r\f]+$/, removeLinebreaks) : text;
  });
}

/**
 * @param [stripLinebreaks] - default: false. It removes all of them, also those
 *   of a <pre>. See stripBlockLinebreaks().
 */
function value($node: JQuery, stripLinebreaks?: boolean): string {
  const val = dom.isTextarea($node[0]) ? $node.val() as string : $node.html();
  if (stripLinebreaks) {
    return removeLinebreaks(val);
  }
  return val;
}

/**
 * @method html
 *
 * get the HTML contents of node
 */
function html($node: JQuery, isNewlineOnBlock?: boolean): string {
  let markup = value($node);

  if (isNewlineOnBlock) {
    markup = mapMarkup(markup, (tag, name, isEnd) => {
      const isEndOfInlineContainer = (/^(?:TD|TH|THEAD)$/.test(name) || isParagraphName(name)) && isEnd;
      const isBlockNode = /^(?:BLOCKQUOTE|TABLE|TBODY|TR|HR|UL|OL)$/.test(name);

      return tag + ((isEndOfInlineContainer || isBlockNode) ? '\n' : '');
    }, (text) => text);
    markup = markup.trim();
  }

  return markup;
}

function posFromPlaceholder(placeholder: Element): { left: number; top: number } {
  const $placeholder = $(placeholder);
  const pos = $placeholder.offset()!;
  const height = $placeholder.outerHeight(true)!; // include margin

  return {
    left: pos.left,
    top: pos.top + height,
  };
}

function attachEvents($node: JQuery, events: Record<string, EventHandler>) {
  Object.keys(events).forEach(function(key) {
    $node.on(key, events[key]);
  });
}

function detachEvents($node: JQuery, events: Record<string, EventHandler>) {
  Object.keys(events).forEach(function(key) {
    $node.off(key, events[key]);
  });
}

/**
 * `$.summernote.dom`: the helpers of the core with those that take jQuery objects.
 *
 * They are added to the same object, not to a copy of it, because sites change
 * it, for example to get another `emptyPara`, and the core has to notice.
 */
export default Object.assign(dom, {
  html,
  value,
  posFromPlaceholder,
  attachEvents,
  detachEvents,
});
