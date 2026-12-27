import $ from 'jquery';

/**
 * The keyboard in the toolbar, after the toolbar and the menu button patterns of
 * WAI-ARIA. Bootstrap handles some of the keys in its dropdowns as well, and
 * Bootstrap 5 does so before the event gets here.
 */
const TOGGLE = '[data-toggle="dropdown"], [data-bs-toggle="dropdown"]';
const MENU = '.note-dropdown-menu, .dropdown-menu';
const STEPS: Record<string, number> = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 };

const buttonsOf = ($toolbar: JQuery) => $toolbar.find('button, .note-btn').filter((idx, node) => !$(node).closest(MENU).length);
const enabled = ($nodes: JQuery) => $nodes.not(':disabled, .disabled');
const isOpen = ($toggle: JQuery) => $toggle.attr('aria-expanded') === 'true';

function setTabStop($toolbar: JQuery, button: Element | undefined): void {
  buttonsOf($toolbar).each((idx, node) => {
    node.tabIndex = node === button ? 0 : -1;
  });
}

/** Lets Tab reach one button of the toolbar, the one that had the focus last. */
export function updateTabStop($toolbar: JQuery): void {
  const $buttons = enabled(buttonsOf($toolbar));
  setTabStop($toolbar, $buttons.filter('[tabindex="0"]')[0] || $buttons[0]);
}

/** Moves the focus to another node of the list by an arrow, Home or End. */
function move($nodes: JQuery, current: Element, key: string): boolean {
  const nodes = enabled($nodes).filter(':visible').toArray();
  let idx = { Home: 0, End: nodes.length - 1 }[key];

  if (key in STEPS) {
    const isFlipped = /Left|Right/.test(key) && $(current).css('direction') === 'rtl';
    idx = nodes.indexOf(current as HTMLElement) + (isFlipped ? -STEPS[key] : STEPS[key]);
  }
  if (idx === undefined || !nodes.length) {
    return false;
  }
  nodes[(idx + nodes.length) % nodes.length].focus();
  return true;
}

const itemsOf = ($menu: JQuery) => $menu.find('a, button');

function enter($toggle: JQuery): void {
  if (!isOpen($toggle)) {
    $toggle[0].click();
  }
  move(itemsOf($toggle.nextAll(MENU).first()), $toggle[0], 'Home');
}

function leave($toggle: JQuery): void {
  if (isOpen($toggle)) {
    $toggle[0].click();
  }
  $toggle.trigger('focus');
}

/** Returns whether the key did something. */
function handleKey($toolbar: JQuery, $target: JQuery, key: string): boolean {
  const $menu = $target.closest(MENU);

  if ($menu.length) {
    const $toggle = $menu.prevAll(TOGGLE).first();
    if (key === 'Escape' || key === 'Tab') {
      leave($toggle);
      return key === 'Escape'; // Tab goes on from the button
    }
    if (key === 'Enter' || key === ' ') {
      $target[0].click();
      // The palettes stay open for the mouse. Without it, there is no way back
      // to one from the text, which has the focus after a pick.
      if (isOpen($toggle) && !$menu[0].contains(document.activeElement)) {
        $toggle[0].click();
      }
      return true;
    }
    return move(itemsOf($menu), $target[0], key);
  }

  if ($target.is(TOGGLE)) {
    if (key === 'ArrowDown' || (!isOpen($target) && (key === 'Enter' || key === ' '))) {
      enter($target);
      return true;
    }
    if (isOpen($target) && /Escape|Left|Right|Home|End/.test(key)) {
      leave($target);
      return key === 'Escape' || move(buttonsOf($toolbar), $target[0], key);
    }
  }
  return !/Up|Down/.test(key) && move(buttonsOf($toolbar), $target[0], key);
}

export function addKeyboard($toolbar: JQuery): void {
  $toolbar.on('focusin', (event) => {
    if (buttonsOf($toolbar).is(event.target)) {
      setTabStop($toolbar, event.target);
    }
  }).on('keydown', (event) => {
    const $target = $(event.target);
    if ($target.is('a, button, .note-btn') && !(event.ctrlKey || event.altKey || event.metaKey) &&
      handleKey($toolbar, $target, event.key!)) {
      event.preventDefault();
      event.stopPropagation();
    }
  }).on('keyup', TOGGLE, (event) => {
    // Bootstrap 5 opened the dropdown, but only knows how to enter lists.
    const $toggle = $(event.currentTarget);
    if (event.key === 'ArrowDown' && isOpen($toggle)) {
      enter($toggle);
    }
  });
}
