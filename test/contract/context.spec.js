import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { select } from '/test/util';
import $ from 'jquery';
import '/packages/summernote/src/styles/lite/summernote-lite';
import { expectJQuery, expectJQueryEvent } from './util';

describe('Plugins and their context', () => {
  let $note;

  beforeEach(() => {
    $('body').empty();
    $note = $('<div><p>hello</p></div>').appendTo('body');
  });

  afterEach(() => {
    $note.summernote('destroy');
    delete $.summernote.plugins.probe;
  });

  it('$().summernote() should return its jQuery object and keep the context', () => {
    const $second = $('<div></div>').appendTo('body');
    const $both = $note.add($second);
    expect($both.summernote()).toBe($both);
    expect($both.summernote({})).toBe($both);
    expect($second.next().hasClass('note-editor')).toBe(true);
    expect($second.data('summernote')).not.toBe($note.data('summernote'));
    $second.summernote('destroy');

    const context = $note.data('summernote');
    expectJQuery(context.$note, [$note[0]]);
    expect(context.layoutInfo.note[0]).toBe($note[0]);
    expect($note.summernote('code')).toBe('<p>hello</p>');
    expect($note.summernote('module', 'editor')).toBe(context.modules.editor);

    const $none = $();
    expect($none.summernote()).toBe($none);
  });

  it.each([
    ['a function', (Base) => function(context) {
      Base.call(this, context);
    }],
    ['a class', (Base) => class {
      constructor(context) {
        Base.call(this, context);
      }
    }],
  ])('should run a plugin that is %s', (name, define) => {
    const log = [];
    const Plugin = define(function(context) {
      log.push('construct');
      this.context = context;
      this.events = {
        'summernote.init': function(...args) {
          log.push('init');
          expect(this).toBe($note[0]);
          expectJQueryEvent(args[0]);
          expect(args[1]).toBe(context.layoutInfo);
        },
        'summernote.change summernote.disable': (...args) => log.push(args.slice(1)),
      };
      this.initialize = () => log.push('initialize');
      this.destroy = () => log.push('destroy');
      this.add = (a, b) => a + b;
    });
    $.summernote.plugins.probe = Plugin;
    $note.summernote();

    const context = $note.data('summernote');
    const plugin = context.modules.probe;
    expect(plugin).toBeInstanceOf(Plugin);
    expect(plugin.context).toBe(context);
    expect(log).toEqual(['construct', 'initialize', 'init']);
    expect($note.summernote('probe.add', 1, 2)).toBe(3);
    expect(context.invoke('probe.add', 1, 2)).toBe(3);

    log.length = 0;
    $note.summernote('code', '<p>new</p>');
    $note.summernote('disable');
    expect(log[0][0]).toBe('<p>new</p>');
    expectJQuery(log[0][1], [context.layoutInfo.editable[0]]);
    expect(log.at(-1)).toEqual([true]);

    log.length = 0;
    $note.summernote('destroy');
    expect(log).toEqual(['destroy']);
    context.triggerEvent('disable', false);
    expect(log, 'after destroy').toEqual(['destroy']);
  });

  it('should keep the handlers of a site when a plugin with `false` as a handler goes', () => {
    const onMine = vi.fn();
    $.summernote.plugins.probe = function() {
      this.events = { 'summernote.mine': false };
    };
    $note.summernote();
    $note.on('summernote.mine', onMine);
    $note.summernote('reset');
    $note.trigger('summernote.mine');
    expect(onMine).toHaveBeenCalledTimes(1);
  });

  it('should leave out a plugin that does not want to run', () => {
    const initialize = vi.fn();
    const onInit = vi.fn();
    $.summernote.plugins.probe = function() {
      this.shouldInitialize = () => false;
      this.initialize = initialize;
      this.events = { 'summernote.init': onInit };
      this.run = () => 'ran';
    };
    $note.summernote();
    expect(initialize).not.toHaveBeenCalled();
    expect(onInit).not.toHaveBeenCalled();
    expect($note.summernote('probe.run')).toBeUndefined();
  });

  it('should give a plugin jQuery objects in layoutInfo when it is constructed', () => {
    $.summernote.plugins.probe = function(context) {
      Object.values(context.layoutInfo).forEach(($part) => expectJQuery($part));
      context.layoutInfo.editor.data('probe', 'found').addClass('probed');
    };
    $note.summernote();
    expect($note.next().data('probe')).toBe('found');
    expect($note.next().hasClass('probed')).toBe(true);
  });

  it.each([
    ['a function that returns a jQuery object', () => () => $('<button class="mine">').on('click', onClick)],
    ['a function that returns an element', () => () => $('<button class="mine">').on('click', onClick)[0]],
    ['a jQuery object', () => $('<button class="mine">').on('click', onClick)],
    ['a function that returns markup', () => () => '<button class="mine"></button>', true],
  ])('should build a button from a memo that is %s', (name, create, isMarkup) => {
    onClick.mockClear();
    const memo = create();
    const button = typeof memo === 'function' ? vi.fn(memo) : memo;
    $.summernote.plugins.probe = function(context) {
      context.memo('button.mine', button);
      expect(context.memo('button.mine')).toBe(button);
    };
    $note.summernote({ toolbar: [['group', ['mine', 'bold']]] });

    const $button = $note.next().find('.note-toolbar .note-group > .mine');
    expect($button).toHaveLength(1);
    expect($button.next().hasClass('note-btn-bold')).toBe(true);
    if (typeof memo === 'function') {
      expect(button).toHaveBeenCalledExactlyOnceWith($note.data('summernote'));
    }
    $button[0].click();
    expect(onClick).toHaveBeenCalledTimes(isMarkup ? 0 : 1);
  });

  it('should build buttons from the option', () => {
    const mine = vi.fn(() => $.summernote.ui.button({ className: 'mine' }).render());
    $note.summernote({ buttons: { mine }, toolbar: [['group', ['mine']]] });
    expect(mine).toHaveBeenCalledExactlyOnceWith($note.data('summernote'));
    expect($note.next().find('.note-toolbar .mine')).toHaveLength(1);
  });

  it('should destroy a memo and answer for what is missing', () => {
    $note.summernote();
    const context = $note.data('summernote');
    const memo = { destroy: vi.fn() };
    context.memo('mine', memo);
    context.removeMemo('mine');
    expect(memo.destroy).toHaveBeenCalledTimes(1);
    expect(context.memo('mine')).toBeUndefined();
    expect(context.memo('help.bold')).toBeTypeOf('string');
  });

  it('createInvokeHandler should work for any target', () => {
    const run = vi.fn();
    $.summernote.plugins.probe = function() {
      this.run = run;
    };
    $note.summernote();
    const context = $note.data('summernote');
    const text = $('<b data-value="6">text</b>').appendTo('body')[0].firstChild;
    [document, window, text].forEach((target) => {
      context.createInvokeHandler('probe.run', 'given')($.Event('mine', { target }));
      expect(run.mock.lastCall[0]).toBe('given');
      expectJQuery(run.mock.lastCall[1], [target]);
    });
    context.createInvokeHandler('probe.run')($.Event('mine', { target: text }));
    expect(run.mock.lastCall[0]).toBe(6);
    context.createInvokeHandler('probe.run')($.Event('mine', { target: document }));
    expect(run.mock.lastCall[0]).toBeUndefined();
  });

  it('createInvokeHandler should pass the value and the jQuery target', () => {
    const run = vi.fn();
    $.summernote.plugins.probe = function() {
      this.run = run;
    };
    $note.summernote();
    const context = $note.data('summernote');
    const $button = $('<button data-value="5"><i></i></button>').appendTo('body');
    const icon = $button.children()[0];

    const event = new MouseEvent('click', { bubbles: true, cancelable: true });
    $button.on('click', context.createInvokeHandler('probe.run'));
    icon.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(run.mock.lastCall).toHaveLength(2);
    expect(run.mock.lastCall[0]).toBe(5);
    expectJQuery(run.mock.lastCall[1], [icon]);

    $button.off().on('click', context.createInvokeHandlerAndUpdateState('probe.run', 'given'));
    icon.click();
    expect(run.mock.lastCall[0]).toBe('given');
    expectJQuery(run.mock.lastCall[1], [icon]);
  });

  it.each([
    ['a selector', ($box) => '#' + $box[0].id],
    ['an element', ($box) => $box[0]],
    ['a jQuery object', ($box) => $box],
  ])('should take %s for the containers in the options', (name, from) => {
    const $container = $('<div id="container"></div>').appendTo('body');
    const $toolbar = $('<div id="toolbar"></div>').appendTo('body');
    $note.summernote({ container: from($container), toolbarContainer: from($toolbar) });
    expect($toolbar.children('.note-toolbar')).toHaveLength(1);
    expect($container.find('.note-popover').length).toBeGreaterThan(0);
    expect($container.find('.note-modal').length).toBeGreaterThan(0);
  });

  it('should give modules by name what jQuery users pass around', () => {
    $note.summernote();
    const { modules } = $note.data('summernote');
    expectJQuery(modules.editor.$editable, [$note.next().find('.note-editable')[0]]);
    expectJQuery(modules.editor.$note, [$note[0]]);
    expectJQuery(modules.imageDialog.$dialog);
    expectJQuery(modules.linkPopover.$popover);
    select(modules.editor.$editable.find('p')[0].firstChild, 0);
    expect($note.summernote('createRange').sc).toBe(modules.editor.$editable.find('p')[0].firstChild);
  });
});

const onClick = vi.fn();
