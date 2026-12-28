import { getStyle, setStyle, setStyles } from '@summernote/core/css';
import func from '@summernote/core/func';
import { offsetOf, outerWidthOf } from '@summernote/core/geometry';
import { getHost } from '@summernote/editor/host';
import type { Settings } from '@summernote/editor/types';

export interface DropdownUIOptions {
  container?: Settings['container'];
  /** The element that the dropdown must fit in, the container by default. */
  target?: Settings['container'];
}

/** Closes the dropdown of each button group. */
function close(groups: Element[]): void {
  groups.forEach((group) => {
    group.classList.remove('open');
    Array.from(group.children).filter((child) => child.hasAttribute('aria-expanded')).forEach((button) => {
      button.classList.remove('active');
      button.setAttribute('aria-expanded', 'false');
    });
  });
}

const openGroups = () => Array.from(document.querySelectorAll('.note-btn-group.open'));

class DropdownUI {
  $button: JQuery;
  options: DropdownUIOptions;

  constructor(node: HTMLElement, options: DropdownUIOptions) {
    this.$button = getHost().wrap(node);
    this.options = func.merge<unknown>({
      target: options.container,
    }, { ...options }) as DropdownUIOptions;
    this.setEvent();
  }

  setEvent(): void {
    getHost().on(this.$button[0], 'click', (e) => {
      this.toggle();
      e.stopImmediatePropagation();
    });
  }

  clear(): void {
    close(openGroups());
  }

  show(): void {
    const button = this.$button[0];
    button.classList.add('active');
    button.setAttribute('aria-expanded', 'true');
    button.parentElement?.classList.add('open');

    const dropdown = button.nextElementSibling as HTMLElement;
    const offset = offsetOf(dropdown);
    const width = outerWidthOf(dropdown);
    const windowWidth = document.documentElement.clientWidth;
    const target = getHost().wrap(this.options.target)[0];
    // without a target, nothing is larger than NaN
    const targetMarginRight = target ? parseFloat(getStyle(target, 'margin-right')) : NaN;

    if (offset.left + width > windowWidth - targetMarginRight) {
      setStyle(dropdown, 'margin-left', windowWidth - targetMarginRight - (offset.left + width));
    } else {
      setStyle(dropdown, 'margin-left', '');
    }

    // Open above the button if the dropdown fits only there.
    setStyles(dropdown, { top: '', bottom: '' });
    const { bottom, height } = dropdown.getBoundingClientRect();
    if (bottom > window.innerHeight && button.getBoundingClientRect().top > height) {
      setStyles(dropdown, { top: 'auto', bottom: '100%' });
    }
  }

  hide(): void {
    const group = this.$button[0].parentElement;
    close(group ? [group] : []);
  }

  toggle(): void {
    const isOpened = !!this.$button[0].parentElement?.classList.contains('open');

    this.clear();

    if (isOpened) {
      this.hide();
    } else {
      this.show();
    }
  }
}

/** Closes the dropdowns by a click elsewhere, or that dropdown by a click in it. */
export function closeOnOutsideClick(): void {
  getHost().on(document, 'click.note-dropdown-menu', (e) => {
    // the target is the document itself if a site triggers the event there
    const menu = (e.target as Partial<Element>).closest?.('.note-dropdown-menu');
    const group = menu?.parentElement;
    close(menu ? (group ? [group] : []) : openGroups());
  });
}

export default DropdownUI;
