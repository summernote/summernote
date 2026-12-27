import $ from 'jquery';
import dom from '../core/dom';
import { isParagraphName } from '../core/blocks';
import type { EventHandler } from '../types';

/**
 * @param [stripLinebreaks] - default: false
 */
function value($node: JQuery, stripLinebreaks?: boolean): string {
  const val = dom.isTextarea($node[0]) ? $node.val() as string : $node.html();
  if (stripLinebreaks) {
    return val.replace(/[\n\r]/g, '');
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
    const regexTag = /<(\/?)(\b(?!!)[^>\s]*)(.*?)(\s*\/?>)/g;
    markup = markup.replace(regexTag, function(match, endSlash: string, name: string) {
      name = name.toUpperCase();
      const isEndOfInlineContainer = (/^TD|^TH/.test(name) || isParagraphName(name)) &&
                                   !!endSlash;
      const isBlockNode = /^BLOCKQUOTE|^TABLE|^TBODY|^TR|^HR|^UL|^OL/.test(name);

      return match + ((isEndOfInlineContainer || isBlockNode) ? '\n' : '');
    });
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
