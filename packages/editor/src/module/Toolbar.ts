import { discard } from '@summernote/core/contents';
import { setStyles } from '@summernote/core/css';
import { heightOf, offsetOf, outerHeightOf, widthOf } from '@summernote/core/geometry';
import { find } from '../elements';
import { getHost } from '../host';
import type Context from '../Context';
import type { EventHandler, Settings, UI } from '../types';

/** Puts a toolbar that followed the page back above the editable. */
function release($toolbar: JQuery, $editable: JQuery) {
  Array.from($toolbar).forEach((toolbar) => setStyles(toolbar, {
    position: 'relative',
    top: 0,
    width: '100%',
    zIndex: 'auto',
  }));
  Array.from($editable).forEach((editable) => setStyles(editable, {
    marginTop: '',
  }));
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

    this.$window = getHost().wrap(window) as unknown as JQuery<Window>;
    this.$document = getHost().wrap(document) as unknown as JQuery<Document>;

    this.ui = context.ui || getHost().statics.ui;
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
      Array.from(this.$toolbar).forEach((toolbar) => getHost().hide(toolbar));
    } else {
      this.context.invoke('buttons.build', this.$toolbar, this.options.toolbar);
      this.ui.toggleBtnActive(find(this.$toolbar, '.btn-fullscreen, .btn-codeview'), false);
      this.ui.updateTabStop?.(this.$toolbar);
    }

    if (this.options.toolbarContainer) {
      getHost().appendTo(this.$toolbar, this.options.toolbarContainer);
    }

    this.changeContainer(false);

    this.context.invoke('buttons.updateCurrentStyle');
    if (this.options.followingToolbar) {
      getHost().on(window, 'scroll resize', this.followScroll);
    }
  }

  destroy(): void {
    Array.from(this.$toolbar).forEach((toolbar) => discard(Array.from(toolbar.children)));

    if (this.options.followingToolbar) {
      getHost().off(window, 'scroll resize', this.followScroll);
    }
    if (this.isFollowing) {
      release(this.$toolbar, this.$editable);
    }
    if (this.options.toolbarContainer) {
      Array.from(this.$toolbar).forEach((toolbar) => toolbar.remove()); // initialize() puts it back on a reset
    }
  }

  followScroll(): false | void {
    const editor = this.$editor[0];
    const toolbar: HTMLElement | undefined = this.$toolbar[0];
    const statusbar: HTMLElement | undefined = this.$statusbar[0];
    if (editor.classList.contains('fullscreen')) {
      return false;
    }

    // A style of a site may have no such bar. NaN is never in the range below.
    const editorHeight = outerHeightOf(editor);
    const editorWidth = widthOf(editor);
    const toolbarHeight = toolbar ? heightOf(toolbar) : NaN;
    const statusbarHeight = statusbar ? heightOf(statusbar) : NaN;

    // check if the web app is currently using another static bar
    let otherBarHeight = 0;
    if (this.options.otherStaticBar) {
      const otherBar: HTMLElement | undefined = getHost().wrap(this.options.otherStaticBar)[0];
      otherBarHeight = otherBar ? outerHeightOf(otherBar) : 0;
    }

    const currentOffset = window.pageYOffset;
    const editorOffsetTop = offsetOf(editor).top;
    const editorOffsetBottom = editorOffsetTop + editorHeight;
    const activateOffset = editorOffsetTop - otherBarHeight;
    const deactivateOffsetBottom = editorOffsetBottom - otherBarHeight - toolbarHeight - statusbarHeight;

    if (!this.isFollowing &&
      (currentOffset > activateOffset) && (currentOffset < deactivateOffsetBottom - toolbarHeight)) {
      this.isFollowing = true;
      setStyles(this.$editable[0], {
        marginTop: outerHeightOf(toolbar),
      });
      setStyles(toolbar, {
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
      const [editor] = Array.from(this.$editor);
      const first = editor.firstChild;
      Array.from(this.$toolbar).forEach((toolbar) => toolbar !== first && editor.insertBefore(toolbar, first));
    } else {
      if (this.options.toolbarContainer) {
        getHost().appendTo(this.$toolbar, this.options.toolbarContainer);
      }
    }
    if (this.options.followingToolbar) {
      this.followScroll();
    }
  }

  updateFullscreen(isFullscreen: boolean): void {
    this.ui.toggleBtnActive(find(this.$toolbar, '.btn-fullscreen'), isFullscreen);

    this.changeContainer(isFullscreen);
  }

  updateCodeview(isCodeview: boolean): void {
    this.ui.toggleBtnActive(find(this.$toolbar, '.btn-codeview'), isCodeview);
    if (isCodeview) {
      this.deactivate();
    } else {
      this.activate();
    }
  }

  activate(isIncludeCodeview?: boolean): void {
    const $btn = find(this.$toolbar, isIncludeCodeview ? 'button' : 'button:not(.note-codeview-keep)');
    this.ui.toggleBtn($btn, true);
  }

  deactivate(isIncludeCodeview?: boolean): void {
    const $btn = find(this.$toolbar, isIncludeCodeview ? 'button' : 'button:not(.note-codeview-keep)');
    this.ui.toggleBtn($btn, false);
  }
}
