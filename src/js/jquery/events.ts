import $ from 'jquery';

/**
 * Triggers one event for the listeners of both kinds, first for those of jQuery.
 *
 * Nobody gets it twice: to jQuery it is an event `summernote` in the namespace
 * `change`, and it listens to `summernote`, so it does not see the native event
 * `summernote.change`. Its own events never reach addEventListener().
 *
 * @param {jQuery} $node
 * @param {String} name - such as `summernote.change`
 * @param {Array} args - after the event to jQuery, in `event.detail` to the others
 * @return {Boolean} false if a listener prevented the default, like dispatchEvent()
 */
export function triggerEvent($node: JQuery, name: string, args: unknown[]): boolean {
  const event = $.Event(name);
  $node.trigger(event, args);

  const native = new CustomEvent(name, { bubbles: true, cancelable: true, detail: args });
  if (event.isDefaultPrevented()) {
    native.preventDefault();
  }
  // It has been told to jQuery, but a handler may have kept the event.
  if (!$node[0].dispatchEvent(native)) {
    event.preventDefault();
  }
  return !native.defaultPrevented;
}
