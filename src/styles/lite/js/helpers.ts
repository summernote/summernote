import $ from 'jquery';
import type {
  Component,
  ComponentOptions,
  DropdownOptions,
  EventHandler,
  LangInfo,
  Settings,
  UI,
} from '@/js/types';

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
  const $picker = $(event.target.parentNode); // target is mousecatcher
  const $dimensionDisplay = $picker.next();
  const $catcher = $picker.find('.note-dimension-picker-mousecatcher');
  const $highlighted = $picker.find('.note-dimension-picker-highlighted');
  const $unhighlighted = $picker.find('.note-dimension-picker-unhighlighted');

  let posOffset;
  // HTML5 with jQuery - e.offsetX is undefined in Firefox
  if (event.offsetX === undefined) {
    const posCatcher = $(event.target).offset()!;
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

  $highlighted.css({ width: dim.c + 'em', height: dim.r + 'em' });
  $catcher.data('value', dim.c + 'x' + dim.r);

  if (dim.c > 3 && dim.c < col) {
    $unhighlighted.css({ width: dim.c + 1 + 'em' });
  }

  if (dim.r > 3 && dim.r < row) {
    $unhighlighted.css({ height: dim.r + 1 + 'em' });
  }

  $dimensionDisplay.html(dim.c + ' x ' + dim.r);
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
        $node.find('.note-dimension-picker-mousecatcher')
          .css({ width: opt.col + 'em', height: opt.row + 'em' })
          .on('mouseup', opt.itemClick)
          .on('mousemove', (e) => tableMoveHandler(e, opt.col, opt.row));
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
            const $recentColor = $button.find('.note-recent-color');

            if (type !== 'fore') {
              $recentColor.css('background-color', '#FFFF00');
              $button.attr('data-backColor', '#FFFF00');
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
            $dropdown.find('.note-holder').each(function() {
              const $holder = $(this);
              $holder.append(
                ui.palette({
                  colors: opt.colors,
                  colorsName: opt.colors,
                  eventName: $holder.data('event'),
                  container: opt.container,
                }).render(),
              );
            });

            $dropdown.find('#html5bcp').attr('aria-label', opt.lang.color.background);
            $dropdown.find('#html5fcp').attr('aria-label', opt.lang.color.foreground);

            if (type === 'fore') {
              $dropdown.find('.btn-background-color').hide();
              $dropdown.css({ 'min-width': '210px' });
            } else if (type === 'back') {
              $dropdown.find('.btn-foreground-color').hide();
              $dropdown.css({ 'min-width': '210px' });
            }
          },
          click: function(event) {
            const $button = $(event.target);
            const eventName = $button.data('event');
            let value = $button.data('value');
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
              const $color = $button.closest('.note-color').find('.note-recent-color');
              const $currentButton = $button.closest('.note-color').find('.note-current-color-button');

              $color.css(key, value);
              $currentButton.attr('data-' + eventName, value);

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
      $dom.find('.checked').removeClass('checked').attr('aria-checked', 'false');
      $dom.find('[data-value="' + value + '"]').addClass('checked').attr('aria-checked', 'true');
    },

    /** Get the content area of a popover. */
    getPopoverContent: ($popover: JQuery) => $popover.find('.popover-content,.note-popover-content'),

    /** Get the body area of a dialog. */
    getDialogBody: ($dialog: JQuery) => $dialog.find('.note-modal-body'),
  };
}
