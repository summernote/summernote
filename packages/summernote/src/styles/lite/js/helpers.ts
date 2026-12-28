import { hide, setStyle, setStyles } from '@summernote/core/css';
import { offsetOf } from '@summernote/core/geometry';
import { find, findAll } from '@summernote/editor/elements';
import { getHost } from '@summernote/editor/host';
import { setAttribute } from '@summernote/core/attributes';
import type {
  Component,
  ComponentOptions,
  DropdownOptions,
  EventHandler,
  LangInfo,
  Settings,
  UI,
} from '@summernote/editor/types';

/** What the buttons with a dropdown have in common. */
interface DropdownButtonOptions {
  title: string;
  tooltip?: string;
  container?: Settings['container'];
}

interface ListButtonOptions extends DropdownButtonOptions,
  Pick<DropdownOptions, 'className' | 'items' | 'template' | 'itemClick'> {}

interface CheckButtonOptions extends ListButtonOptions {
  checkClassName: string;
}

interface ParagraphButtonOptions extends DropdownButtonOptions {
  /** The buttons to align, then those for lists. */
  items: [Component[], Component[]];
}

interface TableButtonOptions extends DropdownButtonOptions {
  /** The size of the largest table. */
  col: number;
  row: number;
  itemClick: EventHandler;
}

interface ColorButtonOptions {
  title: string;
  container?: Settings['container'];
  lang: LangInfo;
  colors: string[][];
  currentClick?: EventHandler;
  itemClick: (eventName: string, value: string) => void;
}

interface DialogHelperOptions {
  id: string;
  lang: LangInfo;
  fade?: boolean;
}

interface ImageDialogOptions extends DialogHelperOptions {
  /** Markup that tells the largest file size. */
  imageLimitation: string;
}

interface LinkDialogOptions extends DialogHelperOptions {
  disableLinkTarget?: boolean;
}

const tableMoveHandler = function(event: JQuery.MouseMoveEvent, col: number, row: number) {
  const PX_PER_EM = 18;
  const picker = event.target.parentNode as Element; // target is mousecatcher
  const highlighted = findAll([picker], '.note-dimension-picker-highlighted');
  const unhighlighted = findAll([picker], '.note-dimension-picker-unhighlighted');

  let posOffset;
  // HTML5 with jQuery - e.offsetX is undefined in Firefox
  if (event.offsetX === undefined) {
    const posCatcher = offsetOf(event.target);
    posOffset = {
      x: event.pageX - posCatcher.left,
      y: event.pageY - posCatcher.top,
    };
  } else {
    posOffset = {
      x: event.offsetX,
      y: event.offsetY,
    };
  }

  const dim = {
    c: Math.ceil(posOffset.x / PX_PER_EM) || 1,
    r: Math.ceil(posOffset.y / PX_PER_EM) || 1,
  };

  highlighted.forEach((node) => setStyles(node, { width: dim.c + 'em', height: dim.r + 'em' }));
  findAll([picker], '.note-dimension-picker-mousecatcher').forEach((catcher) => {
    getHost().setData(catcher, 'value', dim.c + 'x' + dim.r);
  });

  if (dim.c > 3 && dim.c < col) {
    unhighlighted.forEach((node) => setStyle(node, 'width', dim.c + 1 + 'em'));
  }

  if (dim.r > 3 && dim.r < row) {
    unhighlighted.forEach((node) => setStyle(node, 'height', dim.r + 1 + 'em'));
  }

  const dimensionDisplay = picker.nextElementSibling;
  if (dimensionDisplay) {
    dimensionDisplay.textContent = dim.c + ' x ' + dim.r;
  }
};

/** Ready-made components that only lite offers to plugins. */
export default function createHelpers(ui: UI) {
  const toggle = (opt: DropdownButtonOptions, contents = opt.title + ' ' + ui.icon('note-icon-caret')) => ui.button({
    className: 'dropdown-toggle',
    contents,
    tooltip: opt.tooltip,
    container: opt.container,
    data: {
      toggle: 'dropdown',
    },
  });

  const dropdownButton = function(opt: ListButtonOptions, callback?: ComponentOptions['callback']) {
    const { className, items, template, itemClick } = opt;
    return ui.buttonGroup([toggle(opt), ui.dropdown({ className, items, template, itemClick })], { callback }).render();
  };

  const dropdownCheckButton = function(opt: CheckButtonOptions, callback?: ComponentOptions['callback']) {
    const { className, checkClassName, items, template, itemClick } = opt;
    return ui.buttonGroup([
      toggle(opt),
      ui.dropdownCheck({ className, checkClassName, items, template, itemClick }),
    ], { callback }).render();
  };

  const paragraphDropdownButton = function(opt: ParagraphButtonOptions) {
    return ui.buttonGroup([
      toggle(opt),
      ui.dropdown([
        ui.buttonGroup({ className: 'note-align', children: opt.items[0] }),
        ui.buttonGroup({ className: 'note-list', children: opt.items[1] }),
      ]),
    ]).render();
  };

  const tableDropdownButton = function(opt: TableButtonOptions) {
    return ui.buttonGroup([
      toggle(opt),
      ui.dropdown({
        className: 'note-table',
        items: [
          '<div class="note-dimension-picker">',
          '<div class="note-dimension-picker-mousecatcher" data-event="insertTable" data-value="1x1"></div>',
          '<div class="note-dimension-picker-highlighted"></div>',
          '<div class="note-dimension-picker-unhighlighted"></div>',
          '</div>',
          '<div class="note-dimension-display">1 x 1</div>',
        ].join(''),
      }),
    ], {
      callback: function($node) {
        const catcher = findAll($node, '.note-dimension-picker-mousecatcher');
        catcher.forEach((node) => setStyles(node, { width: opt.col + 'em', height: opt.row + 'em' }));
        getHost().on(catcher, 'mouseup', opt.itemClick);
        getHost().on(catcher, 'mousemove', (e) => tableMoveHandler(e, opt.col, opt.row));
      },
    }).render();
  };

  const colorDropdownButton = function(opt: ColorButtonOptions, type?: string) {
    return ui.buttonGroup({
      className: 'note-color',
      children: [
        ui.button({
          className: 'note-current-color-button',
          contents: opt.title,
          tooltip: opt.lang.color.recent,
          container: opt.container,
          click: opt.currentClick,
          callback: function($button) {
            if (type !== 'fore') {
              findAll($button, '.note-recent-color').forEach((node) => setStyle(node, 'background-color', '#FFFF00'));
              $button[0].setAttribute('data-backColor', '#FFFF00');
            }
          },
        }),
        toggle({ ...opt, tooltip: opt.lang.color.more }, ui.icon('note-icon-caret')),
        ui.dropdown({
          items: [
            '<div>',
            '<div class="note-btn-group btn-background-color">',
            '<div class="note-palette-title">' + opt.lang.color.background + '</div>',
            '<div>',
            '<button type="button" class="note-color-reset note-btn note-btn-block" data-event="backColor" data-value="transparent">',
            opt.lang.color.transparent,
            '</button>',
            '</div>',
            '<div class="note-holder" data-event="backColor"></div>',
            '<div class="btn-sm">',
            '<input type="color" id="html5bcp" class="note-btn btn-default" value="#21104A" style="width:100%;" data-value="cp">',
            '<button type="button" class="note-color-reset btn" data-event="backColor" data-value="cpbackColor">',
            opt.lang.color.cpSelect,
            '</button>',
            '</div>',
            '</div>',
            '<div class="note-btn-group btn-foreground-color">',
            '<div class="note-palette-title">' + opt.lang.color.foreground + '</div>',
            '<div>',
            '<button type="button" class="note-color-reset note-btn note-btn-block" data-event="removeFormat" data-value="foreColor">',
            opt.lang.color.resetToDefault,
            '</button>',
            '</div>',
            '<div class="note-holder" data-event="foreColor"></div>',
            '<div class="btn-sm">',
            '<input type="color" id="html5fcp" class="note-btn btn-default" value="#21104A" style="width:100%;" data-value="cp">',
            '<button type="button" class="note-color-reset btn" data-event="foreColor" data-value="cpforeColor">',
            opt.lang.color.cpSelect,
            '</button>',
            '</div>',
            '</div>',
            '</div>',
          ].join(''),
          callback: function($dropdown) {
            findAll($dropdown, '.note-holder').forEach((holder) => {
              getHost().append(
                holder,
                ui.palette({
                  colors: opt.colors,
                  colorsName: opt.colors,
                  eventName: getHost().getData(holder, 'event'),
                  container: opt.container,
                }).render(),
              );
            });

            findAll($dropdown, '#html5bcp').forEach((node) => setAttribute(node, 'aria-label', opt.lang.color.background));
            findAll($dropdown, '#html5fcp').forEach((node) => setAttribute(node, 'aria-label', opt.lang.color.foreground));

            if (type === 'fore') {
              findAll($dropdown, '.btn-background-color').forEach(hide);
              setStyle($dropdown[0], 'min-width', '210px');
            } else if (type === 'back') {
              findAll($dropdown, '.btn-foreground-color').forEach(hide);
              setStyle($dropdown[0], 'min-width', '210px');
            }
          },
          click: function(event) {
            const button = event.target as HTMLElement;
            const eventName = getHost().getData(button, 'event');
            let value = getHost().getData(button, 'value');
            const foreinput = (document.getElementById('html5fcp') as HTMLInputElement).value;
            const backinput = (document.getElementById('html5bcp') as HTMLInputElement).value;
            if (value === 'cp') {
              event.stopPropagation();
            } else if (value === 'cpbackColor') {
              value = backinput;
            } else if (value === 'cpforeColor') {
              value = foreinput;
            }

            if (eventName && value) {
              const key = eventName === 'backColor' ? 'background-color' : 'color';
              const group = button.closest('.note-color');

              if (group) {
                findAll([group], '.note-recent-color').forEach((node) => setStyle(node, key, value));
                findAll([group], '.note-current-color-button').forEach((node) => setAttribute(node, 'data-' + eventName, value));
              }

              if (type === 'fore') {
                opt.itemClick('foreColor', value);
              } else if (type === 'back') {
                opt.itemClick('backColor', value);
              } else {
                opt.itemClick(eventName, value);
              }
            }
          },
        }),
      ],
    }).render();
  };

  const videoDialog = function(opt: DialogHelperOptions) {
    const body =
      '<div class="note-form-group">' +
      '<label for="note-dialog-video-url-' +
      opt.id +
      '" class="note-form-label">' +
      opt.lang.video.url +
      ' <small class="text-muted">' +
      opt.lang.video.providers +
      '</small></label>' +
      '<input id="note-dialog-video-url-' +
      opt.id +
      '" class="note-video-url note-input" type="text"/>' +
      '</div>';
    const footer = [
      '<button type="button" href="#" class="note-btn note-btn-primary note-video-btn disabled" disabled>',
      opt.lang.video.insert,
      '</button>',
    ].join('');

    return ui.dialog({
      title: opt.lang.video.insert,
      fade: opt.fade,
      body: body,
      footer: footer,
      lang: opt.lang,
    }).render();
  };

  const imageDialog = function(opt: ImageDialogOptions) {
    const body =
      '<div class="note-form-group note-group-select-from-files">' +
      '<label for="note-dialog-image-file-' +
      opt.id +
      '" class="note-form-label">' +
      opt.lang.image.selectFromFiles +
      '</label>' +
      '<input id="note-dialog-image-file-' +
      opt.id +
      '" class="note-note-image-input note-input" type="file" name="files" accept="image/*" multiple="multiple"/>' +
      opt.imageLimitation +
      '</div>' +
      '<div class="note-form-group">' +
      '<label for="note-dialog-image-url-' +
      opt.id +
      '" class="note-form-label">' +
      opt.lang.image.url +
      '</label>' +
      '<input id="note-dialog-image-url-' +
      opt.id +
      '" class="note-image-url note-input" type="text"/>' +
      '</div>';
    const footer = [
      '<button href="#" type="button" class="note-btn note-btn-primary note-btn-large note-image-btn disabled" disabled>',
      opt.lang.image.insert,
      '</button>',
    ].join('');

    return ui.dialog({
      title: opt.lang.image.insert,
      fade: opt.fade,
      body: body,
      footer: footer,
      lang: opt.lang,
    }).render();
  };

  const linkDialog = function(opt: LinkDialogOptions) {
    const body =
      '<div class="note-form-group">' +
      '<label for="note-dialog-link-txt-' +
      opt.id +
      '" class="note-form-label">' +
      opt.lang.link.textToDisplay +
      '</label>' +
      '<input id="note-dialog-link-txt-' +
      opt.id +
      '" class="note-link-text note-input" type="text"/>' +
      '</div>' +
      '<div class="note-form-group">' +
      '<label for="note-dialog-link-url-' +
      opt.id +
      '" class="note-form-label">' +
      opt.lang.link.url +
      '</label>' +
      '<input id="note-dialog-link-url-' +
      opt.id +
      '" class="note-link-url note-input" type="text" value="http://"/>' +
      '</div>' +
      (!opt.disableLinkTarget
        ? '<div class="checkbox"><label for="note-dialog-link-nw-' +
          opt.id +
          '"><input id="note-dialog-link-nw-' +
          opt.id +
          '" type="checkbox" checked> ' +
          opt.lang.link.openInNewWindow +
          '</label></div>'
        : '');
    const footer = [
      '<button href="#" type="button" class="note-btn note-btn-primary note-link-btn disabled" disabled>',
      opt.lang.link.insert,
      '</button>',
    ].join('');

    return ui.dialog({
      className: 'link-dialog',
      title: opt.lang.link.insert,
      fade: opt.fade,
      body: body,
      footer: footer,
      lang: opt.lang,
    }).render();
  };

  return {
    dropdownButton,
    dropdownCheckButton,
    paragraphDropdownButton,
    tableDropdownButton,
    colorDropdownButton,
    videoDialog,
    imageDialog,
    linkDialog,

    check: function($dom: JQuery, value: string) {
      findAll($dom, '.checked').forEach((item) => {
        item.classList.remove('checked');
        item.setAttribute('aria-checked', 'false');
      });
      findAll($dom, '[data-value="' + value + '"]').forEach((item) => {
        item.classList.add('checked');
        item.setAttribute('aria-checked', 'true');
      });
    },

    /** Get the content area of a popover. */
    getPopoverContent: ($popover: JQuery) => find($popover, '.popover-content,.note-popover-content'),

    /** Get the body area of a dialog. */
    getDialogBody: ($dialog: JQuery) => find($dialog, '.note-modal-body'),
  };
}
