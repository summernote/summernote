import $ from 'jquery';
import '@/js/settings';
import renderer from '@/js/renderer';
import type {
  ButtonOptions,
  CheckboxOptions,
  Component,
  ComponentOptions,
  DialogOptions,
  DropdownOptions,
  EventHandler,
  LangInfo,
  PaletteOptions,
  PopoverOptions,
  Settings,
  UI,
} from '@/js/types';

import './summernote-lite.scss';
import TooltipUI from './js/TooltipUI';
import DropdownUI from './js/DropdownUI';
import ModalUI from './js/ModalUI';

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

const editor = renderer.create('<div class="note-editor note-frame"></div>');
const toolbar = renderer.create('<div class="note-toolbar" role="toolbar"></div>');
const editingArea = renderer.create('<div class="note-editing-area"></div>');
const codable = renderer.create('<textarea class="note-codable" aria-multiline="true"></textarea>');
const editable = renderer.create(
  '<div class="note-editable" contentEditable="true" role="textbox" aria-multiline="true"></div>',
);
const statusbar = renderer.create(
  [
    '<output class="note-status-output" role="status" aria-live="polite"></output>',
    '<div class="note-statusbar" role="status">',
    '<div class="note-resizebar" aria-label="Resize">',
    '<div class="note-icon-bar"></div>',
    '<div class="note-icon-bar"></div>',
    '<div class="note-icon-bar"></div>',
    '</div>',
    '</div>',
  ].join(''),
);

const airEditor = renderer.create('<div class="note-editor note-airframe"></div>');
const airEditable = renderer.create(
  [
    '<div class="note-editable" contentEditable="true" role="textbox" aria-multiline="true"></div>',
    '<output class="note-status-output" role="status" aria-live="polite"></output>',
  ].join(''),
);

const buttonGroup = renderer.create('<div class="note-btn-group"></div>');
const button = renderer.create<ButtonOptions>(
  '<button type="button" class="note-btn" tabindex="-1"></button>',
  function($node, options) {
    // set button type
    if (options && options.tooltip) {
      const container = options.container;
      $node.attr({
        'aria-label': options.tooltip,
      });
      if (container && $(container as JQuery).length) {
        $node
          .data(
            '_lite_tooltip',
            new TooltipUI($node, {
              title: options.tooltip,
              container: container,
            }),
          )
          .on('click', (e) => {
            $(e.currentTarget).data('_lite_tooltip').hide();
          });
      } else {
        console.warn('Summernote: Tooltip container not found, please set the container property for the Summernote Config, skipping tooltip initialization');
      }
    }
    if (options && options.data && options.data.toggle === 'dropdown') {
      $node.data(
        '_lite_dropdown',
        new DropdownUI($node, {
          container: options.container,
        }),
      );
    }

    if (options && (options.codeviewButton || options.codeviewKeepButton)) {
      $node.addClass('note-codeview-keep');
    }
  },
);

const dropdown = renderer.create<DropdownOptions>('<div class="note-dropdown-menu" role="list"></div>', function($node, options) {
  const markup = Array.isArray(options.items)
    ? options.items.map(function(item) {
      const value = typeof item === 'string' ? item : item.value || '';
      const content = options.template ? options.template(item) : item;
      const option = typeof item === 'object' ? item.option : undefined;
      const $temp = $(
        '<a class="note-dropdown-item" href="#" data-value="' +
            value +
            (option !== undefined ? '" data-option="' + option : '') +
            '" role="listitem" aria-label="' +
            value +
            '"></a>',
      );

      $temp.html(content).data('item', item);

      return $temp;
    })
    : options.items;

  $node.html(markup as JQuery.htmlString).attr({ 'aria-label': options.title });

  $node.on('click', '> .note-dropdown-item', function(e) {
    const $a = $(this);

    const item = $a.data('item');
    const value = $a.data('value');

    if (item.click) {
      item.click($a);
    } else if (options.itemClick) {
      options.itemClick(e, item, value);
    }
  });
  if (options && options.codeviewKeepButton) {
    $node.addClass('note-codeview-keep');
  }
});

const dropdownCheck = renderer.create<DropdownOptions>(
  '<div class="note-dropdown-menu note-check" role="list"></div>',
  function($node, options) {
    const markup = Array.isArray(options.items)
      ? options.items.map(function(item) {
        const value = typeof item === 'string' ? item : item.value || '';
        const content = options.template ? options.template(item) : item;

        const $temp = $(
          '<a class="note-dropdown-item" href="#" data-value="' +
              value +
              '" role="listitem" aria-label="' +
              value +
              '"></a>',
        );
        $temp.html([icon(options.checkClassName!), ' ', content] as unknown as string).data('item', item);
        return $temp;
      })
      : options.items;

    $node.html(markup as JQuery.htmlString).attr({ 'aria-label': options.title });

    $node.on('click', '> .note-dropdown-item', function(e) {
      const $a = $(this);

      const item = $a.data('item');
      const value = $a.data('value');

      if (item.click) {
        item.click($a);
      } else if (options.itemClick) {
        options.itemClick(e, item, value);
      }
    });
    if (options && options.codeviewKeepButton) {
      $node.addClass('note-codeview-keep');
    }
  },
);

const dropdownButtonContents = function(contents: string, options: Settings) {
  return contents + ' ' + icon(options.icons.caret, 'span');
};

const dropdownButton = function(opt: ListButtonOptions, callback?: ComponentOptions['callback']) {
  return buttonGroup(
    [
      button({
        className: 'dropdown-toggle',
        contents: opt.title + ' ' + icon('note-icon-caret'),
        tooltip: opt.tooltip,
        container: opt.container,
        data: {
          toggle: 'dropdown',
        },
      }),
      dropdown({
        className: opt.className,
        items: opt.items,
        template: opt.template,
        itemClick: opt.itemClick,
      }),
    ],
    { callback: callback },
  ).render();
};

const dropdownCheckButton = function(opt: CheckButtonOptions, callback?: ComponentOptions['callback']) {
  return buttonGroup(
    [
      button({
        className: 'dropdown-toggle',
        contents: opt.title + ' ' + icon('note-icon-caret'),
        tooltip: opt.tooltip,
        container: opt.container,
        data: {
          toggle: 'dropdown',
        },
      }),
      dropdownCheck({
        className: opt.className,
        checkClassName: opt.checkClassName,
        items: opt.items,
        template: opt.template,
        itemClick: opt.itemClick,
      }),
    ],
    { callback: callback },
  ).render();
};

const paragraphDropdownButton = function(opt: ParagraphButtonOptions) {
  return buttonGroup([
    button({
      className: 'dropdown-toggle',
      contents: opt.title + ' ' + icon('note-icon-caret'),
      tooltip: opt.tooltip,
      container: opt.container,
      data: {
        toggle: 'dropdown',
      },
    }),
    dropdown([
      buttonGroup({
        className: 'note-align',
        children: opt.items[0],
      }),
      buttonGroup({
        className: 'note-list',
        children: opt.items[1],
      }),
    ]),
  ]).render();
};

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

const tableDropdownButton = function(opt: TableButtonOptions) {
  return buttonGroup(
    [
      button({
        className: 'dropdown-toggle',
        contents: opt.title + ' ' + icon('note-icon-caret'),
        tooltip: opt.tooltip,
        container: opt.container,
        data: {
          toggle: 'dropdown',
        },
      }),
      dropdown({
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
    ],
    {
      callback: function($node) {
        const $catcher = $node.find('.note-dimension-picker-mousecatcher');
        $catcher
          .css({
            width: opt.col + 'em',
            height: opt.row + 'em',
          })
          .on('mouseup', opt.itemClick)
          .on('mousemove', function(e) {
            tableMoveHandler(e, opt.col, opt.row);
          });
      },
    },
  ).render();
};

const palette = renderer.create<PaletteOptions>('<div class="note-color-palette"></div>', function($node, options) {
  const contents: string[] = [];
  for (let row = 0, rowSize = options.colors.length; row < rowSize; row++) {
    const eventName = options.eventName;
    const colors = options.colors[row];
    const colorsName = options.colorsName[row];
    const buttons: string[] = [];
    for (let col = 0, colSize = colors.length; col < colSize; col++) {
      const color = colors[col];
      const colorName = colorsName[col];
      buttons.push(
        [
          '<button type="button" class="note-btn note-color-btn"',
          'style="background-color:',
          color,
          '" ',
          'data-event="',
          eventName,
          '" ',
          'data-value="',
          color,
          '" ',
          'data-title="',
          colorName,
          '" ',
          'aria-label="',
          colorName,
          '" ',
          'data-toggle="button" tabindex="-1"></button>',
        ].join(''),
      );
    }
    contents.push('<div class="note-color-row">' + buttons.join('') + '</div>');
  }
  $node.html(contents.join(''));

  if (options.tooltip === false) {
    return;
  }
  $node.find('.note-color-btn').each(function() {
    if (options.container && $(options.container as JQuery).length) {
      $(this).data(
        '_lite_tooltip',
        new TooltipUI($(this), {
          container: options.container,
        }),
      );
    } else {
      console.warn('Summernote: Tooltip container not found, skipping tooltip initialization for color buttons');
    }
  });
});

const colorDropdownButton = function(opt: ColorButtonOptions, type?: string) {
  return buttonGroup({
    className: 'note-color',
    children: [
      button({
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
      button({
        className: 'dropdown-toggle',
        contents: icon('note-icon-caret'),
        tooltip: opt.lang.color.more,
        container: opt.container,
        data: {
          toggle: 'dropdown',
        },
      }),
      dropdown({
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
              palette({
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

const dialog = renderer.create<DialogOptions>(
  '<div class="note-modal" aria-hidden="false" tabindex="-1" role="dialog"></div>',
  function($node, options) {
    if (options.fade) {
      $node.addClass('fade');
    }
    $node.attr({
      'aria-label': options.title,
    });
    const closeLabel = options.lang?.modal?.close ?? 'Close';
    $node.html(
      [
        '<div class="note-modal-content">',
        options.title
          ? '<div class="note-modal-header"><button type="button" class="close" aria-label="' + closeLabel + '"><i class="note-icon-close" aria-hidden="true"></i></button><h4 class="note-modal-title">' +
            options.title +
            '</h4></div>'
          : '',
        '<div class="note-modal-body">' + options.body + '</div>',
        options.footer ? '<div class="note-modal-footer">' + options.footer + '</div>' : '',
        '</div>',
      ].join(''),
    );

    $node.data('modal', new ModalUI($node, options));
  },
);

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

  return dialog({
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

  return dialog({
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

  return dialog({
    className: 'link-dialog',
    title: opt.lang.link.insert,
    fade: opt.fade,
    body: body,
    footer: footer,
    lang: opt.lang,
  }).render();
};

const popover = renderer.create<PopoverOptions>(
  [
    '<div class="note-popover bottom">',
    '<div class="note-popover-arrow"></div>',
    '<div class="popover-content note-children-container"></div>',
    '</div>',
  ].join(''),
  function($node, options) {
    const direction = typeof options.direction !== 'undefined' ? options.direction : 'bottom';

    $node.addClass(direction).hide();

    if (options.hideArrow) {
      $node.find('.note-popover-arrow').hide();
    }
  },
);

const checkbox = renderer.create<CheckboxOptions>('<div class="checkbox"></div>', function($node, options) {
  $node.html(
    [
      '<label' + (options.id ? ' for="note-' + options.id + '"' : '') + '>',
      '<input role="checkbox" type="checkbox"' + (options.id ? ' id="note-' + options.id + '"' : ''),
      options.checked ? ' checked' : '',
      ' aria-checked="' + (options.checked ? 'true' : 'false') + '"/>',
      options.text ? options.text : '',
      '</label>',
    ].join(''),
  );
});

const icon = function(iconClassName: string, tagName?: string): string {
  if (iconClassName.match(/^</)) {
    return iconClassName;
  }
  tagName = tagName || 'i';
  return '<' + tagName + ' class="' + iconClassName + '"></' + tagName + '>';
};

const ui = function(editorOptions: Settings): UI {
  const withContainer = <O extends { container?: Settings['container'] }>(options: O): O => ({
    ...options,
    container: options.container || editorOptions.container,
  });

  return {
    editor: editor,
    toolbar: toolbar,
    editingArea: editingArea,
    codable: codable,
    editable: editable,
    statusbar: statusbar,
    airEditor: airEditor,
    airEditable: airEditable,
    buttonGroup: buttonGroup,
    button: ($node: Component[] | ButtonOptions, options?: ButtonOptions) => {
      return Array.isArray($node)
        ? button($node, withContainer(options || {}))
        : button(withContainer($node));
    },
    dropdown: dropdown,
    dropdownCheck: dropdownCheck,
    dropdownButton: (opt: ListButtonOptions, callback?: ComponentOptions['callback']) => dropdownButton(withContainer(opt), callback),
    dropdownButtonContents: dropdownButtonContents,
    dropdownCheckButton: (opt: CheckButtonOptions, callback?: ComponentOptions['callback']) => dropdownCheckButton(withContainer(opt), callback),
    paragraphDropdownButton: (opt: ParagraphButtonOptions) => paragraphDropdownButton(withContainer(opt)),
    tableDropdownButton: (opt: TableButtonOptions) => tableDropdownButton(withContainer(opt)),
    colorDropdownButton: (opt: ColorButtonOptions, type?: string) => colorDropdownButton(withContainer(opt), type),
    palette: palette,
    dialog: dialog,
    videoDialog: videoDialog,
    imageDialog: imageDialog,
    linkDialog: linkDialog,
    popover: popover,
    checkbox: checkbox,
    icon: icon,
    options: editorOptions,

    toggleBtn: function($btn, isEnable) {
      $btn.toggleClass('disabled', !isEnable);
      $btn.attr('disabled', !isEnable as unknown as string);
    },

    toggleBtnActive: function($btn, isActive) {
      $btn.toggleClass('active', isActive);
    },

    check: function($dom: JQuery, value: string) {
      $dom.find('.checked').removeClass('checked');
      $dom.find('[data-value="' + value + '"]').addClass('checked');
    },

    onDialogShown: function($dialog, handler) {
      $dialog.one('note.modal.show', handler);
    },

    onDialogHidden: function($dialog, handler) {
      $dialog.one('note.modal.hide', handler);
    },

    showDialog: function($dialog) {
      $dialog.data('modal').show();
    },

    hideDialog: function($dialog) {
      $dialog.data('modal').hide();
    },

    /**
     * get popover content area
     *
     * @param $popover
     * @returns {*}
     */
    getPopoverContent: function($popover: JQuery) {
      return $popover.find('.popover-content,.note-popover-content');
    },

    /**
     * get dialog's body area
     *
     * @param $dialog
     * @returns {*}
     */
    getDialogBody: function($dialog: JQuery) {
      return $dialog.find('.note-modal-body');
    },

    createLayout: function($note) {
      const $editor = (
        editorOptions.airMode
          ? airEditor([editingArea([codable(), airEditable()])])
          : editorOptions.toolbarPosition === 'bottom'
            ? editor([editingArea([codable(), editable()]), toolbar(), statusbar()])
            : editor([toolbar(), editingArea([codable(), editable()]), statusbar()])
      ).render();

      $editor.insertAfter($note);

      return {
        note: $note,
        editor: $editor,
        toolbar: $editor.find('.note-toolbar'),
        editingArea: $editor.find('.note-editing-area'),
        editable: $editor.find('.note-editable'),
        codable: $editor.find('.note-codable'),
        statusbar: $editor.find('.note-statusbar'),
      };
    },

    removeLayout: function($note, layoutInfo) {
      $note.html(layoutInfo.editable.html());
      layoutInfo.editor.remove();
      $note.off('summernote'); // remove summernote custom event
      $note.show();
    },
  };
};

$.summernote = $.extend($.summernote, {
  ui_template: ui,
  interface: 'lite',
});
