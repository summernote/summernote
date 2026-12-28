import { getStyle } from '@summernote/core/css';
import { isVisible } from '@summernote/core/geometry';
import { getHost } from '@summernote/editor/host';
import { findAll } from '@summernote/editor/elements';

/**
 * The keyboard in the toolbar, after the toolbar and the menu button patterns of
 * WAI-ARIA. Bootstrap handles some of the keys in its dropdowns as well.
 */
const TOGGLE = '[data-toggle="dropdown"], [data-bs-toggle="dropdown"]';
const MENU = '.note-dropdown-menu, .dropdown-menu';
const STEPS: Record<string, number> = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 };

const buttonsOf = (...toolbars: Element[]) => findAll(toolbars, 'button, .note-btn')
  .filter((node) => !node.closest(MENU));
const enabled = (nodes: HTMLElement[]) => nodes.filter((node) => !node.matches(':disabled, .disabled'));
const isOpen = (toggle: Element | null) => toggle?.getAttribute('aria-expanded') === 'true';

/** The next element that matches, or the previous one. */
function siblingOf(node: Element, selector: string, side: 'nextElementSibling' | 'previousElementSibling'): HTMLElement | null {
  let sibling = node[side];
  while (sibling && !sibling.matches(selector)) {
    sibling = sibling[side];
  }
  return sibling as HTMLElement | null;
}

function setTabStop(buttons: HTMLElement[], button: Element | undefined): void {
  buttons.forEach((node) => {
    node.tabIndex = node === button ? 0 : -1;
  });
}

/** Lets Tab reach one button of the toolbar, the one that had the focus last. */
export function updateTabStop(toolbars: Element[]): void {
  const all = buttonsOf(...toolbars);
  const usable = enabled(all);
  const visible = usable.filter(isVisible);
  // none is if the whole editor is hidden for now
  const buttons = visible.length ? visible : usable;
  setTabStop(all, buttons.find((node) => node.getAttribute('tabindex') === '0') || buttons[0]);
}

/** Moves the focus to another node of the list by an arrow, Home or End. */
function move(candidates: HTMLElement[], current: HTMLElement, key: string): boolean {
  const nodes = enabled(candidates).filter(isVisible);
  let idx = { Home: 0, End: nodes.length - 1 }[key];

  if (key in STEPS) {
    const isFlipped = /Left|Right/.test(key) && getStyle(current, 'direction') === 'rtl';
    idx = nodes.indexOf(current) + (isFlipped ? -STEPS[key] : STEPS[key]);
  }
  if (idx === undefined || !nodes.length) {
    return false;
  }
  nodes[(idx + nodes.length) % nodes.length].focus();
  return true;
}

const itemsOf = (menu: Element | null) => menu ? Array.from(menu.querySelectorAll<HTMLElement>('a, button')) : [];

function enter(toggle: HTMLElement): void {
  if (!isOpen(toggle)) {
    toggle.click();
  }
  move(itemsOf(siblingOf(toggle, MENU, 'nextElementSibling')), toggle, 'Home');
}

function leave(toggle: HTMLElement | null): void {
  if (isOpen(toggle)) {
    toggle!.click();
  }
  getHost().trigger(toggle, 'focus');
}

/** Returns whether the key did something. */
function handleKey(toolbar: Element, target: HTMLElement, key: string): boolean {
  const menu = target.closest(MENU);

  if (menu) {
    const toggle = siblingOf(menu, TOGGLE, 'previousElementSibling');
    if (key === 'Escape' || key === 'Tab') {
      leave(toggle);
      return key === 'Escape'; // Tab goes on from the button
    }
    if (key === 'Enter' || key === ' ') {
      target.click();
      // The palettes stay open for the mouse. Without it, there is no way back
      // to one from the text, which has the focus after a pick.
      if (isOpen(toggle) && !menu.contains(document.activeElement)) {
        toggle!.click();
      }
      return true;
    }
    return move(itemsOf(menu), target, key);
  }

  if (target.matches(TOGGLE)) {
    if (key === 'ArrowDown' || (!isOpen(target) && (key === 'Enter' || key === ' '))) {
      enter(target);
      return true;
    }
    if (isOpen(target) && /Escape|Left|Right|Home|End/.test(key)) {
      leave(target);
      return key === 'Escape' || move(buttonsOf(toolbar), target, key);
    }
  }
  return !/Up|Down/.test(key) && move(buttonsOf(toolbar), target, key);
}

function handleEvent(toolbar: Element, event: KeyboardEvent | JQuery.KeyDownEvent): boolean {
  const target = event.target as HTMLElement;
  const isHandled = target.matches('a, button, .note-btn') && !(event.ctrlKey || event.altKey || event.metaKey) &&
    handleKey(toolbar, target, event.key!);
  if (isHandled) {
    event.preventDefault();
  }
  return isHandled;
}

export function addKeyboard(toolbar: HTMLElement): void {
  getHost().on(toolbar, 'focusin', (event) => {
    const buttons = buttonsOf(toolbar);
    if (buttons.includes(event.target)) {
      setTabStop(buttons, event.target);
    }
  });
  getHost().on(toolbar, 'keydown', (event) => {
    if (handleEvent(toolbar, event)) {
      event.stopPropagation();
    }
  });
}

function takeArrow(event: KeyboardEvent): void {
  // the target can be the document or the window, which have no closest()
  const dropdown = (event.target as Partial<Element>).closest?.(`${MENU}, ${TOGGLE}`);
  const toolbar = dropdown?.closest('.note-toolbar');
  if (toolbar && /^Arrow(Up|Down)$/.test(event.key) && handleEvent(toolbar, event)) {
    event.stopImmediatePropagation();
  }
}

/**
 * Bootstrap 5 takes the arrows of its dropdowns while the event is on its way
 * down from the document, but moves only in lists. The window is before that.
 * It keeps one listener, however often this is called.
 */
export function precedeBootstrap(): void {
  window.addEventListener('keydown', takeArrow, true);
}
