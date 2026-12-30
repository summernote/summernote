/**
 * Buttons.spec.js
 * (c) 2015~ Summernote Team
 * summernote may be freely distributed under the MIT license./
 */

import { describe, it, expect, beforeEach, assert } from 'vitest';
import { nextTick } from '/test/util';
import $ from 'jquery';
import env from '@summernote/core/env';
import range from '@summernote/core/range';
import Context from '@summernote/editor/Context';
import '/packages/summernote/src/styles/lite/summernote-lite';

describe('Buttons', () => {
  var context, $toolbar, $editable;

  beforeEach(() => {
    $('body').empty(); // important !
    var $note = $('<div><p>hello</p></div>').appendTo('body');

    var options = $.extend({}, $.summernote.options);
    options.toolbar = [
      ['font1', ['style', 'clear']],
      ['font2', ['bold', 'underline', 'italic', 'superscript', 'subscript', 'strikethrough']],
      ['font3', ['fontname', 'fontsize']],
      ['color', ['color', 'forecolor', 'backcolor']],
      ['para', ['ul', 'ol', 'paragraph']],
      ['table', ['table']],
      ['insert', ['link', 'picture', 'video']],
      ['view', ['fullscreen', 'codeview', 'help']],
    ];
    context = new Context($note, options);
    context.initialize();

    $toolbar = context.layoutInfo.toolbar;
    $editable = context.layoutInfo.editable;

    // Select the first paragraph
    range.createFromNode($editable.find('p')[0]).normalize().select();

    // [workaround]
    //  - IE8~11 can't create range in headless mode
    if (env.isMSIE) {
      this.skip();
    }
  });

  describe('without tooltips', () => {
    it('should name the font buttons with their value', () => {
      $('body').empty();
      const $note = $('<div><p style="font-family: Arial; font-size: 20px">hello</p></div>').appendTo('body');
      context = new Context($note, $.extend({}, $.summernote.options, {
        langInfo: $.summernote.lang['en-US'],
        tooltip: false,
        toolbar: [['font', ['fontname', 'fontsize', 'fontsizeunit']]],
        fontNamesIgnoreCheck: ['Arial'],
      }));
      const $buttons = context.layoutInfo.toolbar.find('button');
      expect($buttons.toArray().every((node) => node.getAttribute('aria-label'))).toBe(true);

      range.createFromNode(context.layoutInfo.editable.find('p')[0].firstChild).normalize().select();
      context.invoke('editor.setLastRange');
      context.invoke('buttons.updateCurrentStyle');
      expect($buttons.toArray().map((node) => node.getAttribute('aria-label')))
        .toEqual(['Font Family Arial', 'Font Size 20', 'Font Size Unit px']);
    });

    it('should leave a visible text as the name', () => {
      const buttons = context.modules.buttons;
      buttons.options.tooltip = false;
      const $button = buttons.button({ contents: '<span>100%</span>', tooltip: 'Resize full' }).render();
      expect($button.attr('aria-label')).toBeUndefined();
    });
  });

  describe('color pickers', () => {
    it('should be named', () => {
      const names = $toolbar.find('.note-color-all input[type=color]').toArray().map((node) => node.getAttribute('aria-label'));
      expect(names).toEqual(['Background Color', 'Text Color']);
    });
  });

  describe('bold button', () => {
    it('should execute bold command when it is clicked', async() => {
      $toolbar.find('.note-btn-bold').trigger('click');
      await nextTick();
      expect($editable.html()).to.equalsIgnoreCase('<p><b>hello</b></p>');
    });
  });

  describe('bold button state updated', () => {
    it('should look toggled immediately when clicked', async() => {
      var $button = $toolbar.find('.note-btn-bold');
      assert.isTrue($button.length === 1);
      assert.isFalse($button.hasClass('active'));
      $button.trigger('click');
      await nextTick();
      expect($button.hasClass('active')).to.be.true;
    });
  });

  describe('italic button', () => {
    it('should execute italic command when it is clicked', async() => {
      $toolbar.find('.note-btn-italic').trigger('click');
      await nextTick();
      expect($editable.html()).to.equalsIgnoreCase('<p><i>hello</i></p>');
    });
  });

  describe('italic button state updated', () => {
    it('should look toggled immediately when clicked', async() => {
      var $button = $toolbar.find('.note-btn-italic');
      assert.isTrue($button.length === 1);
      assert.isFalse($button.hasClass('active'));
      $button.trigger('click');
      await nextTick();
      expect($button.hasClass('active')).to.be.true;
    });
  });

  describe('underline button', () => {
    it('should execute underline command when it is clicked', async() => {
      $toolbar.find('.note-btn-underline').trigger('click');
      await nextTick();
      expect($editable.html()).to.equalsIgnoreCase('<p><u>hello</u></p>');
    });
  });

  describe('underline button state updated', () => {
    it('should look toggled immediately when clicked', async() => {
      var $button = $toolbar.find('.note-btn-underline');
      assert.isTrue($button.length === 1);
      assert.isFalse($button.hasClass('active'));
      $button.trigger('click');
      await nextTick();
      expect($button.hasClass('active')).to.be.true;
    });
  });

  describe('superscript button', () => {
    it('should execute superscript command when it is clicked', async() => {
      $toolbar.find('.note-btn-superscript').trigger('click');
      await nextTick();
      expect($editable.html()).to.equalsIgnoreCase('<p><sup>hello</sup></p>');
    });
  });

  describe('superscript button state updated', () => {
    it('should look toggled immediately when clicked', async() => {
      var $button = $toolbar.find('.note-btn-superscript');
      assert.isTrue($button.length === 1);
      assert.isFalse($button.hasClass('active'));
      $button.trigger('click');
      await nextTick();
      expect($button.hasClass('active')).to.be.true;
    });
  });

  describe('subscript button', () => {
    it('should execute subscript command when it is clicked', async() => {
      $toolbar.find('.note-btn-subscript').trigger('click');
      await nextTick();
      expect($editable.html()).to.equalsIgnoreCase('<p><sub>hello</sub></p>');
    });
  });

  describe('subscript button state updated', () => {
    it('should look toggled immediately when clicked', async() => {
      var $button = $toolbar.find('.note-btn-subscript');
      assert.isTrue($button.length === 1);
      assert.isFalse($button.hasClass('active'));
      $button.trigger('click');
      await nextTick();
      expect($button.hasClass('active')).to.be.true;
    });
  });

  describe('strikethrough button', () => {
    it('should execute strikethrough command when it is clicked', async() => {
      $toolbar.find('.note-btn-strikethrough').trigger('click');
      await nextTick();
      expect($editable.html()).to.equalsIgnoreCase('<p><strike>hello</strike></p>');
    });
  });

  describe('strikethrough button state updated', () => {
    it('should look toggled immediately when clicked', async() => {
      var $button = $toolbar.find('.note-btn-strikethrough');
      assert.isTrue($button.length === 1);
      assert.isFalse($button.hasClass('active'));
      $button.trigger('click');
      await nextTick();
      expect($button.hasClass('active')).to.be.true;
    });
  });

  describe('clear button state not updated when clicked', () => {
    it('should never look toggled when clicked', async() => {
      var $button = $toolbar.find('i.note-icon-eraser').parent();
      assert.isTrue($button.length === 1);
      assert.isFalse($button.hasClass('active'));
      $button.trigger('click');
      await nextTick();
      expect($button.hasClass('active')).to.be.false;
    });
  });

  /* Below test cannot be passed under Firefox
  describe('font family button', () => {
    it('should select the right font family name in the dropdown list when it is clicked', async () => {
      var $li = $toolbar.find('.dropdown-fontname a[data-value="Comic Sans MS"]');
      var $span = $toolbar.find('span.note-current-fontname');
      assert.isTrue($li.length === 1);
      assert.isTrue($span.text() !== 'Comic Sans MS');
      $li.click();
      await nextTick();
      expect($span.text()).toEqual('Comic Sans MS');
    });
  });
  */

  describe('font family button', () => {
    it('should change font family (Courier New) when it is clicked', async() => {
      var $li = $toolbar.find('.dropdown-fontname a[data-value="Courier New"]');
      var $span = $toolbar.find('span.note-current-fontname');
      assert.isTrue($li.length === 1);
      assert.isTrue($span.text() !== 'Courier New');
      $li.trigger('click');
      await nextTick();
      expect($editable.find('p').children().first()).to.be.equalsStyle('"Courier New"', 'font-family');
    });
    it('should change font family (Arial) when it is clicked', async() => {
      var $li = $toolbar.find('.dropdown-fontname a[data-value="Arial"]');
      var $span = $toolbar.find('span.note-current-fontname');
      assert.isTrue($li.length === 1);
      assert.isTrue($span.text() !== 'Arial');
      $li.trigger('click');
      await nextTick();
      expect($editable.find('p').children().first()).to.be.equalsStyle('"Arial"', 'font-family');
    });
    it('should change font family (Helvetica) when it is clicked', async() => {
      var $li = $toolbar.find('.dropdown-fontname a[data-value="Helvetica"]');
      var $span = $toolbar.find('span.note-current-fontname');
      assert.isTrue($li.length === 1);
      assert.isTrue($span.text() !== 'Helvetica');
      $li.trigger('click');
      await nextTick();
      expect($editable.find('p').children().first()).to.be.equalsStyle('"Helvetica"', 'font-family');
    });
  });

  describe('recent color button in all color button', () => {
    it('should execute color command when it is clicked', async() => {
      $toolbar.find('.note-color-all').find('.note-current-color-button').trigger('click');
      await nextTick();
      expect($editable.find('p').children().first()).to.be.equalsStyle('#FFFF00', 'background-color');
    });
  });

  describe('recent color of an icon that is markup', () => {
    const YELLOW = 'rgb(255, 255, 0)';
    const BLACK = 'rgb(0, 0, 0)';
    const TRANSPARENT = 'rgba(0, 0, 0, 0)';

    const create = (font) => {
      $('body').empty();
      const $note = $('<div><p>hello</p></div>').appendTo('body');
      const { options } = $.summernote;
      context = new Context($note, $.extend({}, options, {
        langInfo: $.summernote.lang['en-US'],
        toolbar: [['color', ['color', 'forecolor', 'backcolor']]],
        icons: { ...options.icons, font },
      }));
      return context.layoutInfo.toolbar;
    };

    it.each([
      ['all', YELLOW, BLACK],
      ['fore', TRANSPARENT, BLACK],
      ['back', YELLOW, TRANSPARENT],
    ])('should show on an SVG in the button of %s', (name, backColor, foreColor) => {
      const $group = create('<svg class="site" viewBox="0 0 9 9"><path fill="currentColor" d="M0 0h9v9z"/></svg>')
        .find(`.note-color-${name}`);
      const $button = $group.find('.note-current-color-button');
      const colors = () => [
        getComputedStyle($button.find('svg')[0]).backgroundColor,
        getComputedStyle($button.find('path')[0]).fill,
      ];
      expect($button.text()).toBe('');
      expect($button.find('svg').attr('class')).toBe('site note-recent-color');
      expect(colors()).toEqual([backColor, foreColor]);

      $group.find('.note-holder .note-color-btn[data-value="#FF0000"]').trigger('click');
      const red = 'rgb(255, 0, 0)';
      expect(colors()).toEqual([name === 'fore' ? backColor : red, name === 'back' ? foreColor : red]);
    });

    it('should not need an icon', () => {
      [null, ''].forEach((font) => {
        expect(create(font).find('.note-current-color-button').length).toBe(3);
      });
    });

    it('should leave the markup of a class name as it was', () => {
      const $button = create('fa fa-font').find('.note-color-fore .note-current-color-button');
      expect($button.html()).toBe('<i class="fa fa-font note-recent-color" style="color: rgb(0, 0, 0);"></i>');
    });
  });

  describe('fore color button in all color button', () => {
    it('should execute fore color command when it is clicked', async() => {
      var $button = $toolbar.find('.note-color-all .note-holder').find('.note-color-btn[data-event=foreColor]').eq(10);
      $button.trigger('click');
      await nextTick();
      expect($editable.find('p').children().first()).to.be.equalsStyle($button.data('value'), 'color');
    });
  });

  describe('back color button in all color button', () => {
    it('should execute back color command when it is clicked', async() => {
      var $button = $toolbar.find('.note-color-all .note-holder').find('.note-color-btn[data-event=backColor]').eq(10);
      $button.trigger('click');
      await nextTick();
      expect($editable.find('p').children().first()).to.be.equalsStyle($button.data('value'), 'background-color');
    });
  });

  describe('color button in fore color button', () => {
    it('should execute fore color command when it is clicked', async() => {
      var $button = $toolbar.find('.note-color-fore').find('.note-color-btn[data-event=foreColor]').eq(4);
      $button.trigger('click');
      await nextTick();
      expect($editable.find('p').children().first()).to.be.equalsStyle($button.data('value'), 'color');
    });
  });

  describe('back color button in back color button', () => {
    it('should execute back color command when it is clicked', async() => {
      var $button = $toolbar.find('.note-color-back').find('.note-color-btn[data-event=backColor]').eq(20);
      $button.trigger('click');
      await nextTick();
      expect($editable.find('p').children().first()).to.be.equalsStyle($button.data('value'), 'background-color');
    });
  });

  describe('font size button', () => {
    it('should update font size button value when changing font size', async() => {
      var $fontSizeDropdown = $toolbar.find('.dropdown-fontsize');
      var $fontSizeButton = $fontSizeDropdown.siblings('button');
      var $fontSizeList = $fontSizeDropdown.find('a');
      var selectedSize = '36';

      // click on dropdown button
      $fontSizeButton.trigger('click');
      // select a font size
      $fontSizeList.filter('[data-value="' + selectedSize + '"]').trigger('click');

      await nextTick();
      expect($fontSizeButton.text().trim()).to.equal(selectedSize);
    });

    [
      ['10.5pt', '10.5', ['10.5']],
      ['1.25vw', '1.25', ['1.25']],
      ['0.8vw', '0.8', ['0.8']],
      ['2em', '2', ['2.0']],
      ['1.1em', '1.1', []],
    ].forEach(([fontSize, shown, checked]) => {
      it(`should show and check the size of ${fontSize}`, () => {
        $('body').empty();
        const $note = $(`<div><p><span style="font-size: ${fontSize}">hello</span></p></div>`).appendTo('body');
        context = new Context($note, $.extend({}, $.summernote.options, {
          toolbar: [['font', ['fontsize']]],
          fontSizes: ['0.8', '1', '1.25', '2.0', '10', '10.5'],
        }));
        const text = context.layoutInfo.editable.find('span')[0].firstChild;
        context.invoke('editor.setLastRange', range.create(text, 1, text, 1).select());
        context.invoke('buttons.updateCurrentStyle');

        const $font = context.layoutInfo.toolbar;
        expect($font.find('.note-current-fontsize').text()).toBe(shown);
        expect($font.find('.dropdown-fontsize a.checked').toArray().map((node) => node.getAttribute('data-value'))).toEqual(checked);
      });
    });
  });

  describe('tooltip with missing container', () => {
    it('should not crash when container is not provided', () => {
      $('body').empty();
      var $note = $('<div><p>test</p></div>').appendTo('body');

      // Create context with undefined container
      var options = $.extend({}, $.summernote.options);
      options.container = undefined;
      options.toolbar = [['font', ['bold']]];

      // This should not throw an error
      expect(() => {
        var ctx = new Context($note, options);
        ctx.initialize();
      }).to.not.throw();
    });

    it('should warn to console when container does not exist', () => {
      $('body').empty();
      var $note = $('<div><p>test</p></div>').appendTo('body');

      var warnCalls = [];
      var originalWarn = console.warn;
      console.warn = function(...args) {
        warnCalls.push(args);
      };

      try {
        var options = $.extend({}, $.summernote.options);
        options.container = '#non-existent-container';
        options.toolbar = [['font', ['bold']]];

        var ctx = new Context($note, options);
        ctx.initialize();

        // Should have warned about missing container
        expect(warnCalls.some(call =>
          call[0] && call[0].includes('Tooltip container not found')
        )).to.be.true;
      } finally {
        console.warn = originalWarn;
      }
    });

    it('should initialize tooltips when container exists', () => {
      $('body').empty();
      var $note = $('<div id="test-container"><p>test</p></div>').appendTo('body');

      var options = $.extend({}, $.summernote.options);
      options.container = '#test-container';
      options.toolbar = [['font', ['bold']]];

      var ctx = new Context($note, options);
      ctx.initialize();

      var $button = ctx.layoutInfo.toolbar.find('.note-btn-bold');

      // Should have tooltip data attached
      expect($button.data('_lite_tooltip')).to.exist;
    });
  });
  describe('paragraph buttons at the top level of the toolbar', () => {
    var buttons = ['justifyLeft', 'justifyCenter', 'justifyRight', 'justifyFull', 'outdent', 'indent'];

    function create() {
      $('body').empty();
      var $note = $('<div><p>hello</p></div>').appendTo('body');
      var options = $.extend({}, $.summernote.options);
      options.toolbar = [['para', buttons]];
      var ctx = new Context($note, options);
      ctx.initialize();
      return ctx;
    }

    it('should initialize without throwing', () => {
      expect(create).to.not.throw();
    });

    it('should render one button for each in the toolbar', () => {
      var ctx = create();
      expect(ctx.layoutInfo.toolbar.find('.note-btn').length).to.equal(buttons.length);
    });

    it('should center the paragraph when the center button is clicked', async() => {
      var ctx = create();
      var $editable = ctx.layoutInfo.editable;
      range.createFromNode($editable.find('p')[0]).normalize().select();

      ctx.layoutInfo.toolbar.find('.note-btn').eq(1).trigger('click');
      await nextTick();
      expect($editable.find('p').css('text-align')).to.equal('center');
    });
  });

  describe('current line height', () => {
    it('should check the entry 2.0 for 2, and one with a unit', () => {
      const $note = $('<div><p>hello</p></div>').appendTo('body');
      context = new Context($note, $.extend({}, $.summernote.options, {
        toolbar: [['para', ['height']]],
        lineHeights: ['1.0', '2.0', '30px'],
      }));
      const $p = context.layoutInfo.editable.find('p');
      ['2', '30px'].forEach((lineHeight, idx) => {
        $p.css('line-height', '')[0].style.lineHeight = lineHeight;
        context.invoke('editor.setLastRange', range.createFromNode($p[0]).normalize().select());
        context.invoke('buttons.updateCurrentStyle');
        expect(context.layoutInfo.toolbar.find('.dropdown-line-height a.checked').toArray().map((node) => node.getAttribute('data-value')))
          .to.deep.equal([['2.0', '30px'][idx]]);
      });
    });
  });

  describe('current font name', () => {
    it('should clear an installed font outside the list when addDefaultFonts is false', () => {
      const $note = $('<div><p>hello</p></div>').appendTo('body');
      const ctx = new Context($note, $.extend({}, $.summernote.options, {
        toolbar: [['font', ['fontname']]],
        addDefaultFonts: false,
        fontNames: ['Arial'],
        fontNamesIgnoreCheck: ['Arial', 'arial', 'Roboto'],
      }));
      const { editable, toolbar } = ctx.layoutInfo;
      const $name = toolbar.find('.note-current-fontname');
      const show = (fonts) => {
        editable.css('font-family', fonts);
        ctx.invoke('editor.setLastRange', range.createFromNode(editable.find('p')[0]).normalize().select());
        ctx.invoke('buttons.updateCurrentStyle');
      };

      show('Arial');
      expect($name.text()).to.equal('Arial');
      show('arial');
      expect($name.text()).to.equal('Arial');
      expect($name[0].style.fontFamily).to.equal('Arial');
      expect(toolbar.find('.dropdown-fontname a.checked').attr('data-value')).to.equal('Arial');
      show('Roboto, Arial');
      expect($name.text()).to.equal('');
      expect($name[0].style.fontFamily).to.equal('');
      expect(toolbar.find('.dropdown-fontname a.checked')).to.have.length(0);
    });

    it('should not keep the previous font if none of the selection is installed', () => {
      const $name = $toolbar.find('.note-current-fontname');
      const buttons = context.modules.buttons;
      buttons.isFontInstalled = (name) => name === 'Arial';
      const show = (fonts) => {
        $editable.find('p').css('font-family', fonts);
        range.createFromNode($editable.find('p')[0]).normalize().select();
        buttons.updateCurrentStyle();
      };

      show('Arial');
      expect($name.text()).to.equal('Arial');
      show('Missing');
      expect($name.text()).to.equal('');
      expect($name[0].style.fontFamily).to.equal('');
    });
  });

  describe('style buttons of object styleTags', () => {
    function create(styleTags, buttons, extra) {
      $('body').empty();
      const $note = $('<div><p>hello</p></div>').appendTo('body');
      const ctx = new Context($note, $.extend({}, $.summernote.options, {
        styleTags,
        toolbar: [['style', buttons]],
      }, extra));
      range.createFromNode(ctx.layoutInfo.editable.find('p')[0]).normalize().select();
      return ctx;
    }
    const blockquote = { title: 'Quote', tag: 'blockquote', className: 'blockquote', value: 'blockquote' };

    it('should apply the tag with its class', () => {
      const ctx = create(['p', blockquote], ['style.blockquote']);
      const $button = ctx.layoutInfo.toolbar.find('.note-btn-style-blockquote');
      expect($button.text()).to.equal('BLOCKQUOTE');

      $button.find('div').trigger('click');
      expect(ctx.layoutInfo.editable.find('blockquote.blockquote').text()).to.equal('hello');
    });

    it('should not replace the button of a plain tag or of the options', () => {
      const lead = { title: 'Lead', tag: 'p', className: 'lead', value: 'p' };
      const ctx = create(['p', lead, blockquote], ['style.p', 'style.blockquote'], {
        buttons: { 'style.blockquote': () => $('<button class="own">') },
      });
      const $toolbar = ctx.layoutInfo.toolbar;
      expect($toolbar.find('.own')).toHaveLength(1);

      $toolbar.find('.note-btn-style-p div').trigger('click');
      expect(ctx.layoutInfo.editable.find('.lead')).toHaveLength(0);
    });
  });

  describe('custom colors', () => {
    it('should add the chip and open the picker of its own editor', () => {
      const other = new Context($('<div><p>other</p></div>').appendTo('body'), $.extend({}, $.summernote.options, {
        toolbar: [['color', ['color']]],
      }));
      const $menu = other.layoutInfo.toolbar.find('.note-color-all');
      const $picker = $menu.find('[id^=backColorPicker]').val('#123456');
      const opened = [];
      $('input[type=color]').on('click', (event) => {
        event.preventDefault();
        opened.push(event.target);
      });

      $menu.find('.note-color-select[data-event=openPalette]').first().trigger('click');
      expect(opened).toEqual([$picker[0]]);
      const $chips = $menu.find('[id^=backColorPalette] .note-color-btn');
      expect($chips).toHaveLength(8);
      expect($chips.eq(0).attr('data-value')).toBe('#123456');
      expect($chips.eq(0).attr('aria-label')).toBe('#123456');
      expect($chips.eq(1).attr('data-value')).toBe('#FFFFFF');
      expect($toolbar.find('[data-value="#123456"]')).toHaveLength(0);

      $picker.val('#abcdef').trigger('change');
      expect($chips.eq(0).attr('data-value')).toBe('#ABCDEF');
      expect($menu.find('.note-current-color-button').attr('data-backColor')).toBe('#ABCDEF');
      expect($menu.find('.note-recent-color')[0].style.backgroundColor).toBe('rgb(171, 205, 239)');
      other.destroy();
    });

    it('should ignore a click next to the colors', () => {
      const $button = $toolbar.find('.note-color-all .note-current-color-button');
      const before = $button.attr('data-backColor');
      $toolbar.find('.note-color-all .note-palette-title').first().trigger('click');
      expect($button.attr('data-backColor')).toBe(before);
    });
  });

  describe('table picker', () => {
    it('should insert a table of the size under the mouse', () => {
      const $catcher = $toolbar.find('.note-dimension-picker-mousecatcher');
      context.invoke('editor.setLastRange');
      $catcher.trigger($.Event('mousemove', { offsetX: 70, offsetY: 30 }));
      expect($toolbar.find('.note-dimension-display').text()).toBe('4 x 2');
      expect($toolbar.find('.note-dimension-picker-highlighted')[0].style.width).toBe('4em');
      expect($toolbar.find('.note-dimension-picker-unhighlighted')[0].style.width).toBe('5em');
      expect($catcher.data('value')).toBe('4x2');

      $catcher.trigger('mouseup');
      expect($editable.find('tr')).toHaveLength(2);
      expect($editable.find('td')).toHaveLength(8);
    });
  });

  describe('build', () => {
    it('should take buttons of any kind', () => {
      const memos = {
        markup: '<b>1</b>',
        element: $('<b>2</b>')[0],
        object: $('<b>3</b>'),
        array: () => [$('<b>4</b>'), $('<b>5</b>')[0]],
        nothing: () => undefined,
      };
      Object.keys(memos).forEach((key) => context.memo('button.' + key, memos[key]));
      const $box = $('<div>');
      context.invoke('buttons.build', $box, [['mine', Object.keys(memos)], ['missing'], 'markup']);

      expect($box.children().toArray().map((node) => [node.className.split(' ').pop(), node.textContent]))
        .toEqual([['note-mine', '12345'], ['note-missing', ''], ['note-markup', '1']]);
    });
  });

  describe('button states', () => {
    it('should be handed to the ui as jQuery objects, also empty ones', () => {
      const calls = [];
      const { buttons } = context.modules;
      buttons.ui = { toggleBtnActive: ($btn, state) => calls.push([$btn instanceof $, $btn.length, state]) };
      buttons.updateBtnStates($toolbar, { '.note-btn-bold': () => true, '.missing': () => false });
      expect(calls).toEqual([[true, 1, true], [true, 0, false]]);
    });
  });

  describe('what plugins may pass', () => {
    it('should take several class names of a style as an array', () => {
      const $note = $('<div><p>text</p></div>').appendTo('body');
      const context = new Context($note, $.extend({}, $.summernote.options, {
        styleTags: [{ tag: 'h2', title: 'Title', value: 'h2', className: ['aa', 'bb'] }],
        toolbar: [['style', ['style.h2']]],
      }));
      context.invoke('editor.focus');
      context.layoutInfo.toolbar.find('button').trigger('click');
      expect(context.layoutInfo.editable.find('h2').attr('class')).toBe('aa bb');
      context.destroy();
    });

    it('should show nothing for null', () => {
      const $value = $('<span>old</span>');
      const context = new Context($('<div></div>').appendTo('body'), $.summernote.options);
      context.invoke('buttons.showCurrent', $value, 'name', null);
      expect($value.text()).toBe('');
      context.destroy();
    });
  });
});
