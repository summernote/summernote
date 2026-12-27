import dom from '../core/dom';
import { markupOf, prettyMarkupOf } from '../core/serialize';
import { belowOf, type Offset } from '../core/geometry';
import type { EventHandler } from '../types';

/** @see markupOf */
const value = ($node: JQuery, stripLinebreaks?: boolean) => markupOf($node[0], stripLinebreaks);

/** @see prettyMarkupOf */
const html = ($node: JQuery, isNewlineOnBlock?: boolean) => prettyMarkupOf($node[0], isNewlineOnBlock);

/** @see belowOf. Takes a jQuery object as well. */
const posFromPlaceholder = (placeholder: Element): Offset => (
  belowOf(('nodeType' in placeholder ? placeholder : (placeholder as JQuery)[0]) as HTMLElement)
);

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
