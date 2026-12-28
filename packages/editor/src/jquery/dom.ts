import $ from 'jquery';
import dom from '@summernote/core/dom';
import { markupOf, prettyMarkupOf } from '@summernote/core/serialize';
import { belowOf, type Offset } from '@summernote/core/geometry';
import type { EventHandler } from '../types';

/** @see markupOf */
const value = ($node: JQuery, stripLinebreaks?: boolean) => (
  $node[0] && markupOf($node[0], stripLinebreaks)
);

/** @see prettyMarkupOf */
const html = ($node: JQuery, isNewlineOnBlock?: boolean) => (
  $node[0] && prettyMarkupOf($node[0], isNewlineOnBlock)
);

/** @see belowOf. Takes what $() takes. */
const posFromPlaceholder = (placeholder: Element): Offset => belowOf($(placeholder as HTMLElement)[0]);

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
