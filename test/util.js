import range from '@/js/core/range';

function nextTick() {
  return new Promise(resolve => setTimeout(resolve, 0));
}

/**
 * dispatch a native keyboard event
 *
 * @param {Element} node
 * @param {String} type - keydown or keyup
 * @param {Number} keyCode
 * @param {Object} [init] - modifiers (e.g. { ctrlKey: true })
 * @return {KeyboardEvent} dispatched event, to check defaultPrevented
 */
function dispatchKey(node, type, keyCode, init) {
  const event = new KeyboardEvent(type, { bubbles: true, cancelable: true, keyCode, ...init });
  node.dispatchEvent(event);
  return event;
}

/**
 * select from the offset of the start node to the offset of the end node
 * or put the caret if the end is omitted
 */
function select(sc, so, ec = sc, eo = so) {
  range.create(sc, so, ec, eo).select();
}

export {
  dispatchKey,
  nextTick,
  select,
};
