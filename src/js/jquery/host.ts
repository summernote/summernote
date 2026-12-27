import $ from 'jquery';
import disarm from './disarm';
import { createImage, readFileAsDataURL } from './async';
import { triggerEvent } from './events';
import { setHost } from '../host';
import type { Contents, Host, Targets, Wrappable } from '../host';

// The types of jQuery want to know which kind of thing it is.
const wrap = (target: Wrappable | Targets) => $(target as HTMLElement);

const host: Host = {
  get statics() {
    return $.summernote;
  },

  wrap,
  find: (targets, selector) => wrap(targets).find(selector),

  on: (targets, types, handler) => void wrap(targets).on(types, handler),
  one: (targets, types, handler) => void wrap(targets).one(types, handler),
  delegate: (targets, types, selector, handler) => void wrap(targets).on(types, selector, handler),
  off(targets, types, handler) {
    const $targets = wrap(targets);
    if (types === undefined) {
      $targets.off();
    } else if (handler !== undefined) { // `false` is one, too
      $targets.off(types, handler);
    } else {
      $targets.off(types);
    }
  },
  trigger: (targets, type) => void wrap(targets).trigger(type),
  triggerEvent: (target, name, args) => triggerEvent(wrap(target), name, args),

  getData: (element, name) => wrap(element).data(name),
  setData: (element, name, value) => void wrap(element).data(name, value as object),
  removeData: (element, name) => void wrap(element).removeData(name),

  setContents: (targets, contents: Contents) => void wrap(targets).html(contents as JQuery.htmlString),
  append: (targets, contents: Contents) => void wrap(targets).append(contents as JQuery.htmlString),
  appendTo: ($node, target) => $node.appendTo(wrap(target)),
  disarm,

  hide: (element) => void wrap(element).hide(),
  show: (element) => void wrap(element).show(),

  copy: (options) => $.extend(true, {}, options),

  deferred: () => $.Deferred(),
  readFileAsDataURL,
  createImage,
};

setHost(host);
