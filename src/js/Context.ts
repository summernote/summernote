import $ from 'jquery';
import func from './core/func';
import lists from './core/lists';
import dom from './jquery/dom';
import { triggerEvent } from './jquery/events';
import type { LayoutInfo, Memo, Module, ModuleConstructor, Settings, UI } from './types';

type Methods = Record<string, (...args: unknown[]) => unknown>;

/** The editors that are being taken apart, for good or for a reset. */
const ending = new WeakSet<Context>();

/**
 * Triggers a change that is still to come, while the modules that pass it on are
 * there. What the site does in it must not stop the work of the caller, unless
 * it destroyed the editor: then there is nothing left to do, and this is false.
 */
function endChanges(context: Context, hadEditor = !!context.modules.editor): boolean {
  try {
    context.invoke('editor.flushChange');
  } catch (error) {
    // where it would be without the hurry: in a timer
    setTimeout(() => {
      throw error;
    });
  }
  return !hadEditor || !!context.modules.editor;
}

/** One editor. Modules and plugins get it as their first argument. */
export default class Context {
  $note: JQuery;
  memos: Record<string, Memo>;
  modules: Record<string, Module>;
  layoutInfo: LayoutInfo;
  options: Settings;
  ui: UI;

  /**
   * @param {jQuery} $note
   * @param {Object} options
   */
  constructor($note: JQuery, options: Settings) {
    this.$note = $note;

    this.memos = {};
    this.modules = {};
    this.layoutInfo = {} as LayoutInfo;
    this.options = $.extend(true, {}, options);

    // init ui with options
    $.summernote.ui = $.summernote.ui_template(this.options);
    this.ui = $.summernote.ui;

    this.initialize();
  }

  /**
   * create layout and initialize modules and other resources
   */
  initialize(): this {
    this.layoutInfo = this.ui.createLayout(this.$note);
    this._initialize();
    this.$note.hide();
    return this;
  }

  /**
   * destroy modules and other resources and remove layout
   */
  destroy(): void {
    // A module or onDestroy may call this while it runs.
    if (ending.has(this) || !endChanges(this)) {
      return;
    }
    this._destroy();
    this.$note.removeData('summernote');
    this.ui.removeLayout(this.$note, this.layoutInfo);
  }

  /**
   * clear the contents, destroy modules and other resources and initialize them again
   */
  reset(): void {
    const disabled = this.isDisabled();
    const hadEditor = !!this.modules.editor;
    this.code(dom.emptyPara); // tells about a change as well
    if (!endChanges(this, hadEditor)) {
      return;
    }
    this._destroy();
    this._initialize();

    if (disabled) {
      this.disable();
    }
  }

  _initialize(): void {
    // set own id
    this.options.id = func.uniqueId(Date.now());
    // set default container for tooltips, popovers, and dialogs
    this.options.container = this.options.container || this.layoutInfo.editor;

    // add optional buttons
    const buttons = $.extend({}, this.options.buttons);
    Object.keys(buttons).forEach((key) => {
      this.memo('button.' + key, buttons[key]);
    });

    const modules = $.extend({}, this.options.modules, $.summernote.plugins || {});

    // add and initialize modules
    Object.keys(modules).forEach((key) => {
      this.module(key, modules[key], true);
    });

    Object.keys(this.modules).forEach((key) => {
      this.initializeModule(key);
    });
  }

  _destroy(): void {
    ending.add(this);
    try {
      // destroy modules with reversed order
      Object.keys(this.modules)
        .reverse()
        .forEach((key) => {
          this.removeModule(key);
        });

      Object.keys(this.memos).forEach((key) => {
        this.removeMemo(key);
      });
      // trigger custom onDestroy callback
      this.triggerEvent('destroy', this);
    } finally {
      ending.delete(this);
    }
  }

  code(html?: undefined): string;
  code(html: string): void;
  code(html?: string): string | void {
    const isActivated = this.invoke('codeview.isActivated');

    if (html === undefined) {
      this.invoke('codeview.sync');
      return isActivated ? this.layoutInfo.codable.val() as string : this.layoutInfo.editable.html();
    } else {
      if (isActivated) {
        this.invoke('codeview.sync', html);
      } else {
        // What was typed before is a step of its own, and so is this. A site that
        // answers every change with the same contents adds none.
        const isChange = this.layoutInfo.editable.html() !== html;
        if (isChange) {
          this.invoke('editor.recordChanges');
        }
        this.layoutInfo.editable.html(html);
        if (isChange) {
          this.invoke('editor.recordChanges');
        }
      }
      this.$note.val(html);
      this.triggerEvent('change', html, this.layoutInfo.editable);
    }
  }

  isDisabled(): boolean {
    return this.layoutInfo.editable.attr('contenteditable') === 'false';
  }

  enable(): void {
    this.layoutInfo.editable.attr('contenteditable', 'true');
    this.invoke('toolbar.activate', true);
    this.triggerEvent('disable', false);
    this.options.editing = true;
  }

  disable(): void {
    // close codeview if codeview is opend
    if (this.invoke('codeview.isActivated')) {
      this.invoke('codeview.deactivate');
    }
    // jQuery 4 removes the attribute for .attr(name, false), so pass a string
    this.layoutInfo.editable.attr('contenteditable', 'false');
    this.options.editing = false;
    this.invoke('toolbar.deactivate', true);

    this.triggerEvent('disable', true);
  }

  /**
   * Calls the callback `onImageUpload` for `image.upload`, and then the listeners
   * of `summernote.image.upload`, bound with jQuery or with addEventListener().
   *
   * @return {Boolean} false if a listener prevented the default
   */
  triggerEvent(namespace: string, ...args: unknown[]): boolean {
    const callback = this.options.callbacks[func.namespaceToCamel(namespace, 'on') as `on${string}`];
    if (callback) {
      callback.apply(this.$note[0], args);
    }
    return triggerEvent(this.$note, 'summernote.' + namespace, args);
  }

  initializeModule(key: string): void {
    const module = this.modules[key];
    module.shouldInitialize = module.shouldInitialize || func.ok;
    if (!module.shouldInitialize()) {
      return;
    }

    // initialize module
    if (module.initialize) {
      module.initialize();
    }

    // attach events
    if (module.events) {
      dom.attachEvents(this.$note, module.events);
    }
  }

  module(key: string): Module | undefined;
  module(key: string, ModuleClass: ModuleConstructor, withoutIntialize?: boolean): void;
  module(key: string, ModuleClass?: ModuleConstructor, withoutIntialize?: boolean): Module | undefined | void {
    if (arguments.length === 1) {
      return this.modules[key];
    }

    this.modules[key] = new (ModuleClass as new (context: Context) => Module)(this);

    if (!withoutIntialize) {
      this.initializeModule(key);
    }
  }

  removeModule(key: string): void {
    const module = this.modules[key];
    if (module.shouldInitialize!()) {
      if (module.events) {
        dom.detachEvents(this.$note, module.events);
      }

      if (module.destroy) {
        module.destroy();
      }
    }

    delete this.modules[key];
  }

  memo(key: string): Memo;
  memo(key: string, obj: Memo): void;
  memo(key: string, obj?: Memo): Memo {
    if (arguments.length === 1) {
      return this.memos[key];
    }
    this.memos[key] = obj;
  }

  removeMemo(key: string): void {
    if (this.memos[key] && this.memos[key].destroy) {
      this.memos[key].destroy();
    }

    delete this.memos[key];
  }

  /**
   * Some buttons need to change their visual style immediately once they get pressed
   */
  createInvokeHandlerAndUpdateState(namespace: string, value?: unknown): (event: JQuery.TriggeredEvent) => void {
    return (event) => {
      this.createInvokeHandler(namespace, value)(event);
      this.invoke('buttons.updateCurrentStyle');
    };
  }

  createInvokeHandler(namespace: string, value?: unknown): (event: JQuery.TriggeredEvent) => void {
    return (event) => {
      event.preventDefault();
      const $target = $(event.target);
      this.invoke(namespace, value || $target.closest('[data-value]').data('value'), $target);
    };
  }

  /**
   * Calls `module.method`. A name without a dot is a method of the context, or
   * else of the editor. Returns `undefined` if there is no such method.
   *
   * `editor.destroy` is `destroy`. The method of the module alone would leave an
   * editor on the page that no longer passes on what is typed.
   */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  invoke(namespace: string, ...args: unknown[]): any;
  invoke() {
    const namespace: string = lists.head(arguments);
    const args = lists.tail(lists.from(arguments));

    const splits = namespace.split('.');
    const hasSeparator = splits.length > 1;
    const moduleName = hasSeparator && lists.head(splits);
    const methodName = (hasSeparator ? lists.last(splits) : lists.head(splits)) as string;

    const module = this.modules[moduleName || 'editor'];
    if (module && moduleName === 'editor' && methodName === 'destroy') {
      return this.destroy();
    }
    if (!moduleName && typeof (this as unknown as Methods)[methodName] === 'function') {
      return (this as unknown as Methods)[methodName].apply(this, args);
    } else if (module && typeof module[methodName] === 'function' && module.shouldInitialize!()) {
      return module[methodName].apply(module, args);
    }
  }
}
