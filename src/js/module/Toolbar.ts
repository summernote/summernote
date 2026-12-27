import $ from 'jquery';
import type Context from '../Context';
import type { EventHandler, Settings, UI } from '../types';

/** Puts a toolbar that followed the page back above the editable. */
function release($toolbar: JQuery, $editable: JQuery) {
  $toolbar.css({
    position: 'relative',
    top: 0,
    width: '100%',
    zIndex: 'auto',
  });
  $editable.css({
    marginTop: '',
  });
}

export default class Toolbar {
  context: Context;
  $window: JQuery<Window>;
  $document: JQuery<Document>;
  ui: UI;
  $note: JQuery;
  $editor: JQuery;
  $toolbar: JQuery;
  $editable: JQuery;
  $statusbar: JQuery;
  options: Settings;
  isFollowing: boolean;
  events: Record<string, EventHandler>;

  constructor(context: Context) {
    this.context = context;

    this.$window = $(window);
    this.$document = $(document);

    this.ui = context.ui || $.summernote.ui;
    this.$note = context.layoutInfo.note;
    this.$editor = context.layoutInfo.editor;
    this.$toolbar = context.layoutInfo.toolbar;
    this.$editable = context.layoutInfo.editable;
    this.$statusbar = context.layoutInfo.statusbar;
    this.options = context.options;

    this.isFollowing = false;
    this.followScroll = this.followScroll.bind(this);
    this.events = {
      'summernote.keyup summernote.mouseup summernote.change': () => {
        this.context.invoke('buttons.updateCurrentStyle');
      },
    };
  }

  shouldInitialize(): boolean {
    return !this.options.airMode;
  }

  initialize(): void {
    this.options.toolbar = this.options.toolbar || [];

    if (!this.options.toolbar.length) {
      this.$toolbar.hide();
    } else {
      this.context.invoke('buttons.build', this.$toolbar, this.options.toolbar);
      this.ui.toggleBtnActive(this.$toolbar.find('.btn-fullscreen, .btn-codeview'), false);
      this.ui.updateTabStop?.(this.$toolbar);
    }

    if (this.options.toolbarContainer) {
      this.$toolbar.appendTo(this.options.toolbarContainer);
    }

    this.changeContainer(false);

    this.context.invoke('buttons.updateCurrentStyle');
    if (this.options.followingToolbar) {
      this.$window.on('scroll resize', this.followScroll);
    }
  }

  destroy(): void {
    this.$toolbar.children().remove();

    if (this.options.followingToolbar) {
      this.$window.off('scroll resize', this.followScroll);
    }
    if (this.isFollowing) {
      release(this.$toolbar, this.$editable);
    }
    if (this.options.toolbarContainer) {
      this.$toolbar.detach(); // initialize() puts it back on a reset
    }
  }

  followScroll(): false | void {
    if (this.$editor.hasClass('fullscreen')) {
      return false;
    }

    const editorHeight = this.$editor.outerHeight()!;
    const editorWidth = this.$editor.width()!;
    const toolbarHeight = this.$toolbar.height()!;
    const statusbarHeight = this.$statusbar.height()!;

    // check if the web app is currently using another static bar
    let otherBarHeight = 0;
    if (this.options.otherStaticBar) {
      otherBarHeight = $(this.options.otherStaticBar as JQuery).outerHeight() || 0;
    }

    const currentOffset = this.$document.scrollTop()!;
    const editorOffsetTop = this.$editor.offset()!.top;
    const editorOffsetBottom = editorOffsetTop + editorHeight;
    const activateOffset = editorOffsetTop - otherBarHeight;
    const deactivateOffsetBottom = editorOffsetBottom - otherBarHeight - toolbarHeight - statusbarHeight;

    if (!this.isFollowing &&
      (currentOffset > activateOffset) && (currentOffset < deactivateOffsetBottom - toolbarHeight)) {
      this.isFollowing = true;
      this.$editable.css({
        marginTop: this.$toolbar.outerHeight()!,
      });
      this.$toolbar.css({
        position: 'fixed',
        top: otherBarHeight,
        width: editorWidth,
        zIndex: 1000,
      });
    } else if (this.isFollowing &&
      ((currentOffset < activateOffset) || (currentOffset > deactivateOffsetBottom))) {
      this.isFollowing = false;
      release(this.$toolbar, this.$editable);
    }
  }

  changeContainer(isFullscreen: boolean): void {
    if (isFullscreen) {
      this.$toolbar.prependTo(this.$editor);
    } else {
      if (this.options.toolbarContainer) {
        this.$toolbar.appendTo(this.options.toolbarContainer);
      }
    }
    if (this.options.followingToolbar) {
      this.followScroll();
    }
  }

  updateFullscreen(isFullscreen: boolean): void {
    this.ui.toggleBtnActive(this.$toolbar.find('.btn-fullscreen'), isFullscreen);

    this.changeContainer(isFullscreen);
  }

  updateCodeview(isCodeview: boolean): void {
    this.ui.toggleBtnActive(this.$toolbar.find('.btn-codeview'), isCodeview);
    if (isCodeview) {
      this.deactivate();
    } else {
      this.activate();
    }
  }

  activate(isIncludeCodeview?: boolean): void {
    let $btn = this.$toolbar.find('button');
    if (!isIncludeCodeview) {
      $btn = $btn.not('.note-codeview-keep');
    }
    this.ui.toggleBtn($btn, true);
  }

  deactivate(isIncludeCodeview?: boolean): void {
    let $btn = this.$toolbar.find('button');
    if (!isIncludeCodeview) {
      $btn = $btn.not('.note-codeview-keep');
    }
    this.ui.toggleBtn($btn, false);
  }
}
