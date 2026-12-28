import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import $ from 'jquery';
import Context from '@summernote/editor/Context';
import LinkPopover from '@summernote/editor/module/LinkPopover';
import '/packages/summernote/src/styles/lite/summernote-lite';
import '/packages/summernote/src/styles/lite/summernote-lite.scss';

/** The number of handlers that jQuery holds for the node, also those of `summernote.*`. */
function countHandlers(node, type) {
  const events = $._data(node, 'events') || {};
  return Object.keys(events)
    .filter((key) => !type || key === type)
    .reduce((sum, key) => sum + events[key].length, 0);
}

function create(options, markup = '<div><p>hello</p></div>') {
  const $note = $(markup).appendTo('body');
  return new Context($note, $.extend({}, $.summernote.options, options));
}

function mouse(type, node, init) {
  node.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, ...init }));
}

beforeEach(() => {
  $('body').empty();
});

describe('The ui of a module', () => {
  it('should be the one of its own editor after a reset', () => {
    const context = create({ hint: [{ match: /x/, search: () => {} }] });
    const other = create();
    context.reset();
    Object.keys(context.modules).filter((name) => 'ui' in context.modules[name]).forEach((name) => {
      expect(context.modules[name].ui === context.ui, name).toBe(true);
    });
    context.destroy();
    other.destroy();
  });

  it('should be the last one for a context without a ui', () => {
    const popover = new LinkPopover({ options: $.summernote.options, layoutInfo: {} });
    expect(popover.ui).toBe($.summernote.ui);
  });
});

describe('Toolbar', () => {
  it('should update the buttons once for a key after a reset', () => {
    const context = create();
    context.reset();
    context.reset();
    const spy = vi.spyOn(context.modules.buttons, 'updateCurrentStyle');
    context.triggerEvent('keyup', $.Event('keyup'));
    expect(spy).toHaveBeenCalledTimes(1);
    context.destroy();
  });
});

describe('Toolbar in a container of the page', () => {
  it('should be there once after a reset and gone after destroy', () => {
    const $container = $('<div></div>').appendTo('body');
    const context = create({ toolbarContainer: $container });
    context.reset();
    expect($container.children('.note-toolbar')).toHaveLength(1);
    expect($container.find('.note-btn-bold')).toHaveLength(1);
    context.destroy();
    expect($container.children()).toHaveLength(0);
  });

  it('should be there again if it was in the fullscreen editor', () => {
    const $container = $('<div></div>').appendTo('body');
    const context = create({ toolbarContainer: $container });
    context.invoke('fullscreen.toggle');
    context.reset();
    expect($container.children('.note-toolbar')).toHaveLength(1);
    context.destroy();
  });
});

describe('Toolbar that follows the page', () => {
  afterEach(() => window.scrollTo(0, 0));

  it('should not stay fixed after a reset', () => {
    $('<div style="height: 500px"></div>').appendTo('body');
    const markup = `<div>${'<p>line</p>'.repeat(100)}</div>`;
    const context = create({ followingToolbar: true }, markup);
    $('<div style="height: 3000px"></div>').appendTo('body');
    const { editor, toolbar, editable } = context.layoutInfo;
    const position = toolbar.css('position');
    const { height } = toolbar[0].getBoundingClientRect();

    for (let i = 0; i < 2; i++) {
      editable.html('<p>line</p>'.repeat(100));
      window.scrollTo(0, editor.offset().top + 300);
      $(window).trigger('scroll');
      expect(toolbar.css('position')).toBe('fixed');

      context.reset(); // which leaves one line
      expect(toolbar.css('position')).toBe(position);
      expect(editable.css('margin-top')).toBe('0px');
      expect(toolbar.width()).toBeCloseTo(editor.width(), 0);
      expect(toolbar[0].getBoundingClientRect().height).toBeCloseTo(height, 0);
      window.scrollTo(0, 0);
      $(window).trigger('scroll');
      expect(toolbar.css('position')).toBe(position);
    }
    context.destroy();
  });
});

describe('Fullscreen', () => {
  const className = 'note-fullscreen-body';

  it('should be left by a reset', () => {
    const context = create({ height: 100, maxHeight: 300 });
    const { editor, editable, codable } = context.layoutInfo;
    const { height } = editable[0].style;
    context.invoke('fullscreen.toggle');
    expect(editable[0].style.height).not.toBe(height);

    context.reset();
    expect(editor.hasClass('fullscreen')).toBe(false);
    expect($('html, body').hasClass(className)).toBe(false);
    $(window).trigger('resize');
    expect(editable[0].style.height).toBe(height);
    expect(codable[0].style.height).toBe(height);
    expect(editable[0].style.maxHeight).toBe('300px');

    context.invoke('fullscreen.toggle');
    expect($('body').hasClass(className), 'body class when opened again').toBe(true);
    context.destroy();
  });

  it('should be left by a reset from the code view', () => {
    const context = create({ height: 100 });
    const { editable } = context.layoutInfo;
    const height = editable.height();
    context.invoke('codeview.activate');
    context.invoke('fullscreen.toggle');
    context.reset();
    expect(editable.height()).toBeCloseTo(height, 0);
    context.destroy();
  });

  it('should be left by destroy', () => {
    const count = countHandlers(window, 'resize');
    const context = create();
    context.invoke('fullscreen.toggle');
    context.destroy();
    expect(countHandlers(window, 'resize')).toBe(count);
    expect($('html, body').hasClass(className)).toBe(false);
  });

  it('should be kept when another editor is destroyed', () => {
    const context = create();
    const other = create();
    context.invoke('fullscreen.toggle');
    other.destroy();
    expect($('body').hasClass(className)).toBe(true);
    context.destroy();
  });
});

describe('Codeview', () => {
  let callbacks, context, $codable;

  function open(options) {
    callbacks = { onChangeCodeview: vi.fn(), onBlurCodeview: vi.fn() };
    context = create({ callbacks, ...options });
    $codable = context.layoutInfo.codable;
  }

  afterEach(() => context.destroy());

  it('should tell about a change and a blur once however often it was opened', () => {
    open();
    for (let i = 0; i < 3; i++) {
      context.invoke('codeview.activate');
      context.invoke('codeview.deactivate');
    }
    context.invoke('codeview.activate');
    callbacks.onBlurCodeview.mockClear();
    $codable.trigger('input');
    expect(callbacks.onChangeCodeview).toHaveBeenCalledTimes(1);
    $codable[0].blur();
    expect(callbacks.onBlurCodeview).toHaveBeenCalledTimes(1);
  });

  it('should tell about the blur of closing it', () => {
    open();
    for (let i = 1; i <= 2; i++) {
      context.invoke('codeview.activate');
      context.invoke('codeview.deactivate');
      expect(callbacks.onBlurCodeview).toHaveBeenCalledTimes(i);
    }
  });

  it('should close once with Escape after a reset', () => {
    open();
    context.reset();
    context.invoke('codeview.activate');
    const spy = vi.spyOn(context.modules.codeview, 'deactivate');
    $codable.trigger($.Event('keyup', { keyCode: 27 }));
    expect(spy).toHaveBeenCalledTimes(1);
    expect(countHandlers($codable[0], 'keyup')).toBe(1);
  });

  it('should tell about a change of CodeMirror once', () => {
    let handlers;
    open({
      codemirror: {
        CodeMirrorConstructor: {
          fromTextArea: (textarea) => {
            handlers = {};
            return {
              on: (type, handler) => { (handlers[type] = handlers[type] || []).push(handler); },
              getValue: () => textarea.value,
              save: () => {},
              setSize: () => {},
              toTextArea: () => {},
            };
          },
        },
      },
    });
    context.invoke('codeview.activate');
    context.invoke('codeview.deactivate');
    context.invoke('codeview.activate');
    callbacks.onBlurCodeview.mockClear();
    ['change', 'blur'].forEach((type) => handlers[type].forEach((handler) => handler()));
    expect(callbacks.onChangeCodeview).toHaveBeenCalledTimes(1);
    expect(callbacks.onBlurCodeview).toHaveBeenCalledTimes(1);
  });
});

describe('Statusbar', () => {
  const types = ['mousemove', 'touchmove', 'mouseup', 'touchend'];
  const count = () => types.map((type) => countHandlers(document, type));

  it('should keep its grip after a reset', () => {
    const context = create({ height: 100 });
    const { editable, statusbar } = context.layoutInfo;
    context.reset();
    expect(statusbar.hasClass('locked')).toBe(false);
    expect(statusbar.find('.note-icon-bar').is(':visible')).toBe(true);

    const height = editable.height();
    const { top } = statusbar[0].getBoundingClientRect();
    mouse('mousedown', statusbar[0], { clientY: top });
    mouse('mousemove', document.body, { clientY: top + 50 });
    mouse('mouseup', document.body);
    expect(editable.height()).toBeGreaterThan(height);
    context.destroy();
  });

  it('should stay locked after a reset if it cannot be resized', () => {
    const context = create({ disableResizeEditor: true });
    context.reset();
    expect(context.layoutInfo.statusbar.hasClass('locked')).toBe(true);
    context.destroy();
  });

  it('should leave no listeners on the document after a drag', () => {
    const context = create();
    const before = count();
    for (let i = 0; i < 3; i++) {
      mouse('mousedown', context.layoutInfo.statusbar[0]);
      mouse('mouseup', document.body);
    }
    expect(count()).toEqual(before);
    context.destroy();
  });

  it('should end a drag when the editor is destroyed', () => {
    const context = create();
    const before = count();
    mouse('mousedown', context.layoutInfo.statusbar[0]);
    context.destroy();
    expect(count()).toEqual(before);
  });
});

describe('Dropzone', () => {
  [false, true].forEach((disableDragAndDrop) => {
    it(`should be there once after a reset (disableDragAndDrop: ${disableDragAndDrop})`, () => {
      const context = create({ disableDragAndDrop });
      context.reset();
      context.reset();
      expect(context.layoutInfo.editor.find('.note-dropzone').length).toBe(1);
      context.destroy();
    });
  });
});

describe('Editor in air mode', () => {
  it('should tell about a context menu once after a reset', () => {
    const onContextmenu = vi.fn();
    const context = create({ airMode: true, overrideContextMenu: true, callbacks: { onContextmenu } });
    context.reset();
    mouse('contextmenu', context.layoutInfo.editable[0]);
    expect(onContextmenu).toHaveBeenCalledTimes(1);
    context.destroy();
  });
});

describe('Handle', () => {
  it('should end a drag when the editor is destroyed', () => {
    const count = () => ['mousemove', 'mouseup'].map((type) => countHandlers(document, type));
    const context = create({}, '<div><p><img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" width="50" height="50"></p></div>');
    const before = count();
    context.invoke('handle.update', context.layoutInfo.editable.find('img')[0]);
    mouse('mousedown', context.layoutInfo.editor.find('.note-control-sizing')[0]);
    expect(count()).not.toEqual(before);
    context.destroy();
    expect(count()).toEqual(before);
    mouse('mouseup', document.body);
  });
});

describe('A change that is still to be told', () => {
  let calls;

  const wait = () => new Promise((resolve) => setTimeout(resolve, 30));
  const callbacks = {
    onChange: (contents) => calls.push(contents),
    onDestroy: () => calls.push('destroyed'),
  };

  function type(context, text) {
    context.layoutInfo.editable.find('p').text(text);
    context.layoutInfo.editable[0].dispatchEvent(new InputEvent('input', { bubbles: true }));
  }

  beforeEach(() => {
    calls = [];
  });

  it('should be told before destroy', async() => {
    const context = create({ callbacks }, '<textarea>&lt;p&gt;hello&lt;/p&gt;</textarea>');
    context.code('<p>set</p>'); // from now on, the textarea ignores its HTML
    calls = [];
    type(context, 'typed');
    context.destroy();
    expect(context.$note.val(), 'value of the textarea').toBe('<p>typed</p>');
    await wait();
    expect(calls).toEqual(['<p>typed</p>', 'destroyed']);
  });

  it('should not be told again if it was before', async() => {
    const context = create({ callbacks });
    type(context, 'typed');
    await wait();
    context.destroy();
    await wait();
    expect(calls).toEqual(['<p>typed</p>', 'destroyed']);
  });

  it('should not be made up if nothing changed', async() => {
    const context = create({ callbacks });
    context.destroy();
    await wait();
    expect(calls).toEqual(['destroyed']);
  });

  it('should not come after a reset', async() => {
    const context = create({ callbacks });
    type(context, 'typed');
    context.reset();
    calls = [];
    await wait();
    expect(calls).toEqual([]);
    context.destroy();
  });
});

describe('Several resets', () => {
  let listeners;

  // jQuery adds one listener for all of its handlers, so count both
  beforeEach(() => {
    listeners = [];
    [document, window].forEach((target) => {
      const { addEventListener, removeEventListener } = target;
      const find = (type, handler, options) => listeners.findIndex((listener) => (
        listener.target === target && listener.type === type && listener.handler === handler &&
        listener.isCapture === !!(options?.capture ?? options)
      ));
      vi.spyOn(target, 'addEventListener').mockImplementation((type, handler, options) => {
        if (find(type, handler, options) < 0) {
          listeners.push({ target, type, handler, isCapture: !!(options?.capture ?? options) });
        }
        addEventListener.call(target, type, handler, options);
      });
      vi.spyOn(target, 'removeEventListener').mockImplementation((type, handler, options) => {
        const index = find(type, handler, options);
        if (index >= 0) {
          listeners.splice(index, 1);
        }
        removeEventListener.call(target, type, handler, options);
      });
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  function count($note) {
    return {
      note: countHandlers($note[0]),
      document: countHandlers(document),
      window: countHandlers(window),
      native: listeners.length,
      body: document.body.childElementCount,
    };
  }

  function countAll(context) {
    const { editor, editingArea, editable, codable, toolbar, statusbar } = context.layoutInfo;
    return {
      ...count(context.$note),
      nodes: editor.find('*').length,
      children: editor.children().length,
      area: editingArea.children().length,
      // jQuery adds handlers of its own once a focus or a blur is triggered
      handlers: [editor, editingArea, editable, codable, toolbar, statusbar].map(($node) => (
        $node.length ? countHandlers($node[0]) - countHandlers($node[0], 'focus') - countHandlers($node[0], 'blur') : 0
      )),
    };
  }

  function use(context) {
    const { statusbar } = context.layoutInfo;
    context.invoke('codeview.toggle');
    context.invoke('codeview.toggle');
    context.invoke('fullscreen.toggle');
    if (statusbar.length) {
      mouse('mousedown', statusbar[0]);
    }
  }

  const hint = [{ match: /\B@(\w*)$/, search: (keyword, callback) => callback(['a']) }];
  [
    { name: 'the defaults', options: {} },
    { name: 'a textarea', options: {}, markup: '<textarea></textarea>' },
    { name: 'air mode', options: { airMode: true, overrideContextMenu: true } },
    { name: 'more modules', options: { followingToolbar: true, placeholder: 'write', hint, dialogsInBody: true } },
    { name: 'fewer modules', options: { toolbar: [], disableResizeEditor: true, disableDragAndDrop: true } },
  ].forEach(({ name, options, markup = '<div><p><br></p></div>' }) => {
    it(`should leave nothing behind with ${name}`, () => {
      const $note = $(markup).appendTo('body');
      const start = count($note);
      const context = new Context($note, $.extend({}, $.summernote.options, options));
      const created = countAll(context);

      for (let i = 0; i < 3; i++) {
        use(context);
        context.reset();
        expect(countAll(context), `after reset ${i + 1}`).toEqual(created);
      }

      use(context);
      context.destroy();
      expect(count($note), 'after destroy').toEqual(start);
    });
  });
});

describe('A pending change that goes wrong on destroy', () => {
  const type = (context) => context.layoutInfo.editable[0].dispatchEvent(new InputEvent('input', { bubbles: true }));
  const open = ($note, callbacks) => $note.summernote({ callbacks }).data('summernote');
  let $note;

  beforeEach(() => {
    $note = $('<div><p>hello</p></div>').appendTo('body');
  });

  afterEach(() => {
    $note.data('summernote')?.destroy();
    $note.remove();
  });

  ['destroy', 'reset'].forEach((method) => {
    it(`should not keep ${method} from its work if onChange throws`, async() => {
      const errors = [];
      const onError = (event) => {
        errors.push(event.message);
        event.preventDefault();
        event.stopImmediatePropagation();
      };
      window.addEventListener('error', onError, true);
      let isThrowing = true;
      const context = open($note, {
        onChange: () => {
          if (isThrowing) {
            isThrowing = false;
            throw new Error('of the site');
          }
        },
      });
      type(context);
      if (method === 'reset') {
        // reset() empties the editor first, which is a change of its own
        context.code = () => {};
      }
      context[method]();
      await new Promise((resolve) => setTimeout(resolve, 30));
      window.removeEventListener('error', onError, true);

      expect(errors.join()).to.contain('of the site');
      expect($('.note-editor').length).to.equal(method === 'reset' ? 1 : 0);
      expect(Boolean($note.data('summernote'))).to.equal(method === 'reset');
    });
  });

  it('should destroy once if onChange destroys the editor as well', () => {
    const onDestroy = vi.fn();
    const context = open($note, { onChange: () => $note.summernote('destroy'), onDestroy });
    type(context);
    $note.summernote('destroy');

    expect(onDestroy.mock.calls.length).to.equal(1);
    expect($('.note-editor').length).to.equal(0);
  });

  it('should leave the editor alone that onChange puts in its place', () => {
    const context = open($note, {
      onChange: () => {
        $note.summernote('destroy');
        $note.summernote();
      },
    });
    type(context);
    context.destroy();

    expect($('.note-editor').length).to.equal(1);
    expect($note.data('summernote')).to.not.equal(context);
    expect($note.data('summernote')).to.be.an('object');
    expect($note.css('display')).to.equal('none');
  });
});

describe('A listener that ends the editor while it is reset', () => {
  it('should not get a new editor in the layout that is gone', () => {
    const context = create();
    context.$note.one('summernote.change', () => context.destroy());
    context.reset();
    expect(Object.keys(context.modules)).toEqual([]);
    expect($('.note-editor').length).toBe(0);
  });
});

describe('editor.destroy', () => {
  const open = (options, markup = '<textarea>&lt;p&gt;hello&lt;/p&gt;</textarea>') => (
    $(markup).appendTo('body').summernote(options)
  );
  let onDestroy;

  function expectGone($note) {
    expect($('.note-editor').length, 'editors').toBe(0);
    expect($note.data('summernote'), 'data').toBe(undefined);
    expect($note.css('display')).not.toBe('none');
    expect(onDestroy).toHaveBeenCalledTimes(1);
  }

  beforeEach(() => {
    onDestroy = vi.fn();
  });

  it('should do what destroy does', () => {
    const $note = open({ callbacks: { onDestroy } });
    const { editable } = $note.data('summernote').layoutInfo;
    editable.find('p').text('typed');
    editable[0].dispatchEvent(new InputEvent('input', { bubbles: true }));

    expect($note.summernote('editor.destroy')).toBe(undefined);
    expectGone($note);
    expect($note.val()).toBe('<p>typed</p>');
  });

  it('should do nothing once the editor is gone', () => {
    ['destroy', 'editor.destroy'].forEach((first) => {
      onDestroy.mockClear();
      const $note = open({ callbacks: { onDestroy } });
      const context = $note.data('summernote');
      context.invoke(first);
      context.invoke('editor.destroy');
      expectGone($note);

      $note.summernote();
      context.invoke('editor.destroy');
      expect($note.data('summernote'), 'a new editor of the element').toBeInstanceOf(Context);
      $note.summernote('destroy');
    });
  });

  it('should destroy an editor module of the site, also one without a destroy', () => {
    const { modules } = $.summernote.options;
    const destroy = vi.fn();
    class OwnEditor extends modules.editor {
      destroy() {
        destroy();
        super.destroy();
      }
    }
    class BareEditor extends modules.editor {}
    BareEditor.prototype.destroy = undefined;

    [OwnEditor, BareEditor].forEach((editor) => {
      onDestroy.mockClear();
      const $note = open({ modules: { ...modules, editor }, callbacks: { onDestroy } });
      $note.summernote('editor.destroy');
      expectGone($note);
    });
    expect(destroy).toHaveBeenCalledTimes(1);
  });

  [
    ['destroy', 'editor.destroy'], ['destroy', 'destroy'], ['reset', 'editor.destroy'], ['reset', 'destroy'],
  ].forEach(([method, name]) => {
    it(`should not start over if a module or a callback calls ${name} in ${method}`, () => {
      const destroy = vi.fn();
      class Plugin {
        constructor(context) {
          this.destroy = () => {
            destroy();
            context.invoke(name);
          };
        }
      }
      onDestroy.mockImplementation((context) => context.invoke(name));
      const modules = { ...$.summernote.options.modules, plugin: Plugin };
      const $note = open({ modules, callbacks: { onDestroy } });
      const context = $note.data('summernote');
      context[method]();
      expect(destroy).toHaveBeenCalledTimes(1);

      if (method === 'reset') {
        expect(onDestroy).toHaveBeenCalledTimes(1);
        expect($note.data('summernote')).toBe(context);
        context.invoke('insertText', 'new');
        expect($note.val()).toContain('new');
        onDestroy.mockClear();
        context.invoke('editor.destroy');
      }
      expectGone($note);
    });
  });

  it('should leave the method of the module as the end of that module only', () => {
    const $note = open({ callbacks: { onDestroy } });
    const context = $note.data('summernote');
    context.modules.editor.destroy();
    context.removeModule('editor');
    expect($('.note-editor').length).toBe(1);
    expect(onDestroy).not.toHaveBeenCalled();
    context.destroy();
    expectGone($note);
  });
});
