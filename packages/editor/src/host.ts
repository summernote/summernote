import type { IsForbidden } from '@summernote/core/disarm';
import type { EventHandler, SummernoteStatic } from './types';

/** What a site can give for elements: a selector, an element, a jQuery object. */
export type Wrappable = string | EventTarget | ArrayLike<EventTarget> | JQuery | null | undefined;

/** One target or several, such as the elements of a jQuery object. */
export type Targets = EventTarget | ArrayLike<EventTarget> | null | undefined;

/** Markup, nodes, or what holds them, as sites and plugins hand them over. */
export type Contents = string | number | Node | ArrayLike<Node | string | JQuery> | JQuery | null | undefined;

/**
 * What the editor needs from the library that sites talk to it with. It is only
 * for what they can notice; everything else works on the DOM.
 *
 * `jquery/host.ts` is the one there is. The editor does not import it, but gets
 * it with setHost(), so that nothing below the entry files depends on jQuery.
 */
export interface Host {
  /** `$.summernote`, which sites change. */
  readonly statics: SummernoteStatic;

  /** The object that sites get for elements, or the elements that they mean by a selector. */
  wrap(target: Wrappable): JQuery;

  /** The descendants for a selector of a site, which may have what only its library knows. */
  find(targets: Targets, selector: string): JQuery;

  /**
   * Listeners that also hear what sites trigger, such as `$(editable).trigger('input')`.
   * They get events of jQuery. `types` can have several, with namespaces.
   */
  on(targets: Targets, types: string, handler: EventHandler): void;
  /** Runs once for each type and target. */
  one(targets: Targets, types: string, handler: EventHandler): void;
  /** For the descendants that match the selector, with them as `this`. */
  delegate(targets: Targets, types: string, selector: string, handler: EventHandler): void;
  /** Without types, removes all listeners, also those of sites. */
  off(targets: Targets, types?: string, handler?: EventHandler): void;
  /** Triggers an event for the listeners of sites, with what the browser does for it. */
  trigger(targets: Targets, type: string): void;
  /** See jquery/events.ts. */
  triggerEvent(target: Element, name: string, args: unknown[]): boolean;

  /** Data that sites can read, or set with a `data-*` attribute: "5" is a number there. */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  getData(element: Element, name: string): any;
  setData(element: Element, name: string, value: unknown): void;
  removeData(element: Element, name: string): void;

  /** Contents that sites and plugins gave. Scripts in them run if the element is in the page. */
  setContents(targets: Targets, contents: Contents): void;
  /** Moves the contents to the end. If there are several targets, all but the last get a copy. */
  append(targets: Targets, contents: Contents): void;
  /** The same for elements. Returns all that is there now, with the copies. */
  appendTo($node: JQuery, target: Wrappable): JQuery;
  /** Removes what runs scripts when setContents() gets the markup. See jquery/disarm.ts. */
  disarm(markup: string, isForbidden: IsForbidden): string;

  /** Hides or shows an element of the site, which may do the same. */
  hide(element: Element): void;
  show(element: Element): void;

  /** Copies the options of a site, with the objects in them. */
  copy<T extends object>(options: T): T;

  deferred<T>(): JQuery.Deferred<T>;
  readFileAsDataURL(file: Blob): JQuery.Promise<string, ProgressEvent<FileReader>>;
  createImage(url: string, param?: unknown): JQuery.Promise<JQuery, JQuery>;
}

let current: Host | undefined;

/** Set by the entry file before an editor can be created. */
export function setHost(host: Host): void {
  current = host;
}

/** The host. A function, as modules are loaded before it is set. */
export function getHost(): Host {
  if (!current) {
    throw new Error('Summernote: setHost() has to be called first');
  }
  return current;
}
