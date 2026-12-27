import $ from 'jquery';
import disarm from './disarm';
import { createImage, readFileAsDataURL } from './async';
import { triggerEvent } from './events';
import { setHost } from '../host';
import type { Contents, Deferred, Host, Targets, Wrappable } from '../host';

// The types of jQuery want to know which kind of thing it is.
const wrap = (target: Wrappable | Targets) => $(target as HTMLElement);

const host: Host = {
  get statics() {
    return $.summernote;
  },

  wrap,

  on: (targets, types, handler) => void wrap(targets).on(types, handler),
  one: (targets, types, handler) => void wrap(targets).one(types, handler),
  delegate: (targets, types, selector, handler) => void wrap(targets).on(types, selector, handler),
  off(targets, types, handler) {
    const $targets = wrap(targets);
    if (types === undefined) {
      $targets.off();
    } else if (handler) {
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

  setContents: (element, contents: Contents) => void wrap(element).html(contents as JQuery.htmlString),
  append: (element, contents: Contents) => void wrap(element).append(contents as JQuery.htmlString),
  disarm,

  hide: (element) => void wrap(element).hide(),
  show: (element) => void wrap(element).show(),

  copy: (options) => $.extend(true, {}, options),

  deferred<T, E>(): Deferred<T, E> {
    const deferred = $.Deferred<T, E>();
    return {
      promise: deferred.promise(),
      resolve: (value) => void deferred.resolve(value as T),
      reject: (reason) => void deferred.reject(reason as E),
    };
  },
  readFileAsDataURL,
  createImage,
};

setHost(host);
