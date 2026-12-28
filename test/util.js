import range from '@summernote/core/range';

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

/** Remove the marks from the text and return the points where they were. */
function takeMarks(root, mark) {
  const points = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let node = walker.nextNode();
  while (node) {
    const offset = node.data.indexOf(mark);
    if (offset < 0) {
      node = walker.nextNode();
    } else {
      node.deleteData(offset, 1);
      if (node.length) {
        points.push([node, offset]);
      } else {
        const parent = node.parentNode;
        const next = walker.nextNode();
        points.push([parent, Array.from(parent.childNodes).indexOf(node)]);
        node.remove();
        node = next;
      }
    }
  }
  return points;
}

/** select from the first | to the second one in the contents, or put the caret at the only one */
function selectMarks(root) {
  const [start, end = start] = takeMarks(root, '|');
  range.create(...start, ...end).select();
}

/** the contents with a | at the start and the end of the selection */
function markSelection(root) {
  const { startContainer, startOffset, endContainer, endOffset, collapsed } = document.getSelection().getRangeAt(0);
  const mark = (node, offset) => {
    const range = document.createRange();
    range.setStart(node, offset);
    range.insertNode(document.createTextNode('|'));
  };
  if (!collapsed) {
    mark(endContainer, endOffset);
  }
  mark(startContainer, startOffset);
  return root.innerHTML;
}

export {
  dispatchKey,
  markSelection,
  nextTick,
  select,
  selectMarks,
};
