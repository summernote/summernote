import { describe, it, expect, vi } from 'vitest';
import { select } from '/test/util';
import $ from 'jquery';

/**
 * describe what every style should provide
 *
 * A style overwrites the global `$.summernote`. Vitest runs each spec file in its own iframe,
 * so test only one style in a file.
 *
 * @param {String} name - $.summernote.interface
 * @param {Object} classNames - classes specific to the style: { editor, toolbar, button, dialog }
 */
export default function describeStyle(name, classNames) {
  describe(`Style ${name}`, () => {
    let $container, $note;

    beforeEach(() => {
      $('body').empty(); // important !
      $container = $('<div></div>').appendTo('body');
      $note = $('<div class="note"><p>hello</p></div>').appendTo($container);
    });

    function regionsOf($editor) {
      return $editor.children('.note-toolbar, .note-editing-area, .note-statusbar').toArray()
        .map((node) => node.className.match(/note-(toolbar|editing-area|statusbar)/)[1]);
    }

    it('should be the only loaded style', () => {
      expect($.summernote.interface).toBe(name);
    });

    it('should create the layout', () => {
      $note.summernote();

      const $editor = $note.next('.note-editor');
      expect($editor, 'editor next to the note').toHaveLength(1);
      expect($note.is(':visible'), 'note is visible').toBe(false);
      expect(regionsOf($editor)).toEqual(['toolbar', 'editing-area', 'statusbar']);
      expect($editor.find('.note-editable').attr('contenteditable')).toBe('true');
      expect($editor.find('.note-editable').html()).toBe('<p>hello</p>');
      expect($editor.find('.note-codable')).toHaveLength(1);
      expect($editor[0].className).toContain(classNames.editor);
      expect($editor.find('.note-toolbar')[0].className).toContain(classNames.toolbar);
    });

    it('should create the layout for toolbarPosition and airMode', () => {
      $note.summernote({ toolbarPosition: 'bottom' });
      expect(regionsOf($note.next())).toEqual(['editing-area', 'toolbar', 'statusbar']);
      $note.summernote('destroy');

      $note.summernote({ airMode: true });
      expect($note.next().hasClass('note-airframe'), 'editor is airframe').toBe(true);
      expect(regionsOf($note.next())).toEqual(['editing-area']);
    });

    it('should name the editing area and the code view', () => {
      [{}, { airMode: true }].forEach((options) => {
        $note.attr('aria-label', 'Body').summernote(options);
        const $editor = $note.next();
        expect($editor.find('.note-editable').attr('aria-label')).toBe('Body');
        expect($editor.find('.note-codable').attr('aria-label')).toBe('Code View');
        $note.summernote('destroy');
      });
    });

    it('should name the toolbar buttons without tooltips', () => {
      $note.summernote({ tooltip: false });
      const $button = $note.next().find('.note-btn-bold');
      expect($button.attr('aria-label')).toMatch(/^Bold/);
      expect($button.attr('title')).toBeUndefined();
    });

    it('should run a command by the toolbar button', () => {
      $note.summernote();
      const $editor = $note.next();
      const textNode = $editor.find('.note-editable p')[0].firstChild;
      $editor.find('.note-editable').trigger('focus');
      select(textNode, 0, textNode, 5);

      const $button = $editor.find('.note-btn-bold');
      expect($button, 'bold button').toHaveLength(1);
      expect($button[0].className).toContain(classNames.button);
      $button.trigger('click');
      expect($note.summernote('code')).toBe('<p><b>hello</b></p>');
    });

    it('should show and hide the dialog', async() => {
      const onDialogShown = vi.fn();
      $note.summernote({ callbacks: { onDialogShown } });
      const $dialog = $note.next().find('.note-image-input').closest('.note-modal');
      expect($dialog, 'image dialog').toHaveLength(1);
      expect($dialog.find(classNames.dialog), 'dialog content').toHaveLength(1);
      expect($dialog.is(':visible'), 'dialog is visible').toBe(false);

      $note.summernote('imageDialog.show');
      await vi.waitFor(() => expect(onDialogShown).toHaveBeenCalledTimes(1));
      expect($dialog.is(':visible'), 'dialog is visible').toBe(true);

      $dialog.find('.modal-header button, .close').first().trigger('click');
      await vi.waitFor(() => expect($dialog.is(':visible'), 'dialog is visible').toBe(false));
    });

    it('should label the items of dropdownCheck with their value', () => {
      $note.summernote();
      const items = ['a', { value: 'b', title: 'B' }];
      const $menu = $.summernote.ui.dropdownCheck({
        items, checkClassName: 'check', template: (item) => item.title || item,
      }).render();
      expect($menu.find('[aria-label]').toArray().map((node) => node.getAttribute('aria-label'))).toEqual(['a', 'b']);
    });

    it('should keep a button enabled in codeview by either option', () => {
      $note.summernote();
      const isKept = (options) => $.summernote.ui.button(options).render().hasClass('note-codeview-keep');
      expect(isKept({ codeviewButton: true }), 'codeviewButton').toBe(true);
      expect(isKept({ codeviewKeepButton: true }), 'codeviewKeepButton').toBe(true);
      expect(isKept({})).toBe(false);
    });

    it('should create a button with children', () => {
      $note.summernote();
      const { ui } = $.summernote;
      const child = () => ui.buttonGroup({ className: 'child' });
      expect(ui.button([child()]).render().find('.child'), 'children').toHaveLength(1);

      const $button = ui.button([child()], { className: 'named', contents: '<i></i>' }).render();
      expect($button.hasClass('named')).toBe(true);
      expect($button.children('i'), 'contents').toHaveLength(1);
      expect($button.find('.child'), 'children next to contents').toHaveLength(1);
    });

    describe('tooltip of a color', () => {
      const TOOLTIP = '.tooltip, .note-tooltip';

      function hover($node) {
        $node[0].dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
      }

      function pick($input, color) {
        $input.val(color).trigger('change');
      }

      it('should show the name', async() => {
        $note.summernote();
        hover($note.next().find('.note-color-btn[data-value="#FF0000"]').first());
        await vi.waitFor(() => expect($(TOOLTIP).text().trim()).toBe('Red'));
      });

      it('should not show without the option', async() => {
        $note.summernote({ tooltip: false });
        hover($note.next().find('.note-color-btn').first());
        await new Promise((resolve) => setTimeout(resolve, 50));
        expect($(TOOLTIP)).toHaveLength(0);
      });

      it('should follow a custom color', async() => {
        $note.summernote();
        const $chip = $note.next().find('.note-holder-custom .note-color-btn').first();
        const $input = $note.next().find('input[type=color]').first();
        for (const color of ['#112233', '#445566']) {
          pick($input, color);
          hover($chip);
          await vi.waitFor(() => expect($(TOOLTIP).last().text().trim()).toBe(color));
          $chip[0].dispatchEvent(new MouseEvent('mouseout', { bubbles: true }));
          await vi.waitFor(() => expect($(TOOLTIP)).toHaveLength(0));
        }
      });
    });

    it('should draw the arrow of a popover', () => {
      $note.summernote();
      const $popover = $('.note-link-popover').css('display', 'block');
      const $arrow = $popover.children().first();
      const colors = [null, '::before', '::after'].map((pseudo) => {
        const { content, borderBottomColor, borderBottomWidth } = getComputedStyle($arrow[0], pseudo);
        return (!pseudo || content !== 'none') && parseFloat(borderBottomWidth) > 0 ? borderBottomColor : 'none';
      });
      expect(colors.some((color) => color !== 'none' && !/, 0\)$/.test(color)), colors.join()).toBe(true);
    });

    it('should restore the DOM by destroy', () => {
      $note.summernote();
      $note.summernote('code', '<p>changed</p>');
      $note.summernote('destroy');

      expect($container.children().toArray()).toEqual([$note[0]]);
      expect($note.is(':visible'), 'note is visible').toBe(true);
      expect($note.html()).toBe('<p>changed</p>');
      expect($note.data('summernote')).toBeUndefined();
      expect($('.note-editor, .note-modal, .note-popover')).toHaveLength(0);
    });
  });
}
