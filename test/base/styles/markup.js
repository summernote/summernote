import { describe, it, expect, vi } from 'vitest';
import $ from 'jquery';

/** One line for each tag, and the attributes in alphabetical order. */
function format(node, indent = '') {
  if (node.nodeType !== Node.ELEMENT_NODE) {
    const text = node.nodeType === Node.TEXT_NODE ? node.data.trim() : `<!--${node.data}-->`;
    return text && `${indent}${text}\n`;
  }
  const name = node.localName;
  const attributes = Array.from(node.attributes, (attr) => ` ${attr.name}="${attr.value}"`).sort().join('');
  const children = Array.from(node.childNodes, (child) => format(child, indent + '  ')).join('');
  return `${indent}<${name}${attributes}>\n${children}`;
}

const markupOf = ($nodes) => $nodes.toArray().map((node) => format(node)).join('');

/**
 * Keep the markup of every component of a style, which sites select and style.
 * Update the snapshots only for a change that is meant.
 */
export default function describeMarkup(name) {
  describe(`Markup of ${name}`, () => {
    let ui, options, lang;

    beforeEach(() => {
      $('body').empty(); // important !
      $('<div id="note"></div>').appendTo('body').summernote({ lang: 'en-US' });
      ui = $.summernote.ui;
      options = ui.options;
      lang = options.langInfo;
    });

    /** Render the components, each under its title. */
    function expectMarkup(components) {
      expect('\n' + Object.entries(components).map(([title, component]) => (
        `# ${title}\n${markupOf(component.render ? component.render() : component)}`
      )).join('\n')).toMatchSnapshot();
    }

    it('should have the same components', () => {
      expect(Object.keys(ui).sort()).toMatchSnapshot();
    });

    it('should render the layout', () => {
      const names = ['editor', 'toolbar', 'editingArea', 'codable', 'editable', 'statusbar', 'airEditor', 'airEditable', 'buttonGroup'];
      expectMarkup(Object.fromEntries(names.map((name) => [name, ui[name]({ className: 'custom' })])));
    });

    it('should render buttons', () => {
      const contents = ui.icon('note-icon-bold');
      expectMarkup({
        plain: ui.button({ contents }),
        tooltip: ui.button({ contents, tooltip: 'Bold', className: 'custom' }),
        toggle: ui.button({ contents, data: { toggle: 'dropdown' }, className: 'dropdown-toggle' }),
        'toggle with tooltip': ui.button({ contents, tooltip: 'Bold', data: { toggle: 'dropdown' } }),
        codeviewButton: ui.button({ contents, codeviewButton: true }),
        codeviewKeepButton: ui.button({ contents, codeviewKeepButton: true, data: { event: 'bold' } }),
        children: ui.button([ui.buttonGroup()], { contents }),
      });
    });

    it('should render states of a button', () => {
      const $button = () => ui.button({ contents: 'B' }).render();
      const states = { disabled: $button(), enabled: $button(), active: $button(), inactive: $button() };
      ui.toggleBtn(states.disabled, false);
      ui.toggleBtn(states.enabled, true);
      ui.toggleBtnActive(states.active, true);
      ui.toggleBtnActive(states.inactive, false);
      expectMarkup(states);
    });

    it.each(['dropdown', 'dropdownCheck'])('should render %s', (name) => {
      const base = { title: 'Title', checkClassName: 'note-icon-menu-check' };
      const items = ['a', { value: 'b', title: 'B', option: 'o' }, { title: 'none' }];
      const template = (item) => `<b>${item.title || item}</b>`;
      expectMarkup({
        texts: ui[name]({ ...base, items: ['a', 'b'], className: 'custom' }),
        objects: ui[name]({ ...base, items, template }),
        markup: ui[name]({ ...base, items: '<div>items</div>' }),
        codeviewKeepButton: ui[name]({ ...base, items: [], codeviewKeepButton: true }),
        children: ui[name]([ui.buttonGroup()], base),
      });
    });

    it('should render palettes', () => {
      const palette = { colors: [['#000000', '#FFFFFF'], ['#FF0000']], colorsName: [['Black', 'White'], ['Red']], eventName: 'foreColor', container: 'body' };
      expectMarkup({ tooltip: ui.palette({ ...palette, tooltip: true }), 'no tooltip': ui.palette({ ...palette, tooltip: false }) });
    });

    it('should render dialogs', () => {
      expectMarkup({
        full: ui.dialog({ title: 'Title', body: '<p>body</p>', footer: '<button>OK</button>', className: 'custom', lang: { modal: { close: 'Fermer' } } }),
        fade: ui.dialog({ body: 'body', fade: true }),
      });
    });

    it('should render popovers', () => {
      expectMarkup({
        plain: ui.popover({}),
        top: ui.popover({ direction: 'top', className: 'custom' }),
        hint: ui.popover({ direction: '', hideArrow: true }),
        children: ui.popover([ui.buttonGroup()], {}),
      });
    });

    it('should render checkboxes', () => {
      expectMarkup({
        plain: ui.checkbox({}),
        checked: ui.checkbox({ id: 'id', text: 'Text', checked: true, className: 'custom' }),
      });
    });

    it('should render icons', () => {
      expect([
        ui.icon('note-icon-bold'),
        ui.icon('note-icon-caret', 'span'),
        ui.icon('<svg></svg>'),
        ui.dropdownButtonContents('contents', options),
      ]).toMatchSnapshot();
    });

    it.each([{ airMode: false }, { airMode: true }])('should render an editor with %o', (option) => {
      $('#note').summernote('destroy');
      const buttons = [
        ['style', ['style', 'style.h1']],
        ['font', ['bold', 'clear', 'fontname', 'fontsize', 'fontsizeunit']],
        ['color', ['color', 'forecolor']],
        ['para', ['ul', 'paragraph', 'height']],
        ['insert', ['table', 'link', 'fullscreen', 'codeview']],
      ];
      $('#note').summernote({
        ...option,
        lang: 'en-US',
        shortcuts: false, // which depend on the system
        fontNames: ['Font'], fontNamesIgnoreCheck: ['Font'], addDefaultFonts: false,
        fontSizes: ['8'], lineHeights: ['1.0'], styleTags: ['p', { tag: 'h1', title: 'Title', className: 'title', value: 'h1' }],
        colors: [['#000000']], colorsName: [['Black']],
        toolbar: buttons,
        popover: { ...options.popover, air: buttons },
      });
      const { id } = $('#note').data('summernote').options;
      const $nodes = $('.note-editor, .note-air-popover');
      $nodes.find('.note-modal, .note-popover').remove(); // rendered by the tests above
      $nodes.find('[class^="note-current-font"]').removeAttr('style').text('CURRENT');
      expect('\n' + markupOf($nodes).replaceAll(id, 'ID')).toMatchSnapshot();
    });

    if (name === 'lite') {
      it('should render the helpers for plugins', () => {
        const option = { title: 'Title', tooltip: 'Tooltip', className: 'custom', items: ['a', { value: 'b' }], template: (item) => item.value || item, lang };
        const color = { ...option, colors: [['#112233']], itemClick: vi.fn() };
        const dialog = { id: 'ID', lang, imageLimitation: '<small>1 MB</small>' };
        expectMarkup({
          dropdownButton: ui.dropdownButton(option),
          dropdownCheckButton: ui.dropdownCheckButton({ ...option, checkClassName: 'check' }),
          paragraphDropdownButton: ui.paragraphDropdownButton({ ...option, items: [[ui.button({ contents: 'L' })], [ui.button({ contents: 'O' })]] }),
          tableDropdownButton: ui.tableDropdownButton({ ...option, col: 10, row: 8 }),
          colorDropdownButton: ui.colorDropdownButton(color),
          'colorDropdownButton fore': ui.colorDropdownButton(color, 'fore'),
          'colorDropdownButton back': ui.colorDropdownButton(color, 'back'),
          videoDialog: ui.videoDialog(dialog),
          imageDialog: ui.imageDialog({ ...dialog, fade: true }),
          linkDialog: ui.linkDialog(dialog),
          'linkDialog without target': ui.linkDialog({ ...dialog, disableLinkTarget: true }),
        });
      });
    }
  });
}
