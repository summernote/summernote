import { getStyle, setStyle } from '@summernote/core/css';
import { heightOf, outerHeightOf } from '@summernote/core/geometry';
import { getHost } from '../host';
import type Context from '../Context';

/** The computed height, of a hidden element as if it was shown. */
function computedHeightOf(element: HTMLElement): string {
  const height = getStyle(element, 'height');
  if (/^[\d.]+%$/.test(height) && !element.parentElement?.getClientRects().length) {
    return height; // there is nothing to measure
  }
  const isBorderBox = getStyle(element, 'box-sizing') === 'border-box';
  return `${isBorderBox ? outerHeightOf(element) : heightOf(element)}px`;
}

/** Without a value, the height stays. The window may also be smaller than the toolbar. */
function setCssHeight(element: HTMLElement | undefined, value: number | string | null | undefined): void {
  if (element && value !== null && value !== undefined) {
    setStyle(element, 'height', value);
  }
}

export default class Fullscreen {
  context: Context;
  $editor: JQuery;
  $toolbar: JQuery;
  $editable: JQuery;
  $codable: JQuery;
  $window: JQuery<Window>;
  $scrollbar: JQuery;
  scrollbarClassName: string;
  onResize: () => void;

  constructor(context: Context) {
    this.context = context;

    this.$editor = context.layoutInfo.editor;
    this.$toolbar = context.layoutInfo.toolbar;
    this.$editable = context.layoutInfo.editable;
    this.$codable = context.layoutInfo.codable;

    this.$window = getHost().wrap(window) as unknown as JQuery<Window>;
    this.$scrollbar = getHost().wrap('html, body');
    this.scrollbarClassName = 'note-fullscreen-body';

    this.onResize = () => {
      // Without a toolbar, as in the air mode, the height stays.
      const toolbar = this.$toolbar[0] as HTMLElement | undefined;
      this.resizeTo({
        h: toolbar ? document.documentElement.clientHeight - outerHeightOf(toolbar) : NaN,
      });
    };
  }

  resizeTo(size: { h: number | string }) {
    const codable = this.$codable[0] as HTMLElement | undefined;
    setCssHeight(this.$editable[0], size.h);
    setCssHeight(codable, size.h);
    const cmEditor = codable && getHost().getData(codable, 'cmEditor');
    if (cmEditor) {
      cmEditor.setSize(null, size.h);
    }
  }

  /**
   * toggle fullscreen
   */
  toggle() {
    const editable = this.$editable[0];
    this.$editor[0].classList.toggle('fullscreen');
    const isFullscreen = this.isFullscreen();
    Array.from(this.$scrollbar as ArrayLike<HTMLElement>).forEach((element) => {
      element.classList.toggle(this.scrollbarClassName, isFullscreen);
    });
    if (isFullscreen) {
      getHost().setData(editable, 'orgHeight', editable.style.height || computedHeightOf(editable));
      getHost().setData(editable, 'orgMaxHeight', editable.style.maxHeight);
      editable.style.maxHeight = '';
      getHost().on(this.$window, 'resize', this.onResize);
      getHost().trigger(this.$window, 'resize');
    } else {
      getHost().off(this.$window, 'resize', this.onResize);
      this.resizeTo({ h: getHost().getData(editable, 'orgHeight') });
      // missing if a site set the class of the editor
      const maxHeight = getHost().getData(editable, 'orgMaxHeight');
      if (maxHeight !== undefined && maxHeight !== null) {
        setStyle(editable, 'maxHeight', maxHeight);
      }
    }

    this.context.invoke('toolbar.updateFullscreen', isFullscreen);
  }

  isFullscreen(): boolean {
    return this.$editor[0].classList.contains('fullscreen');
  }

  destroy() {
    if (this.isFullscreen()) {
      this.toggle();
    }
  }
}
