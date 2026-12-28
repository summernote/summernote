import { discard } from '@summernote/core/contents';
import { setStyles } from '@summernote/core/css';
import func from '@summernote/core/func';
import { offsetOf, outerHeightOf, outerWidthOf } from '@summernote/core/geometry';
import { createElementFrom } from '@summernote/core/markup';
import { getHost } from '@summernote/editor/host';
import { addClass } from '@summernote/core/attributes';
import type { Settings } from '@summernote/editor/types';

export interface TooltipUIOptions {
  container: NonNullable<Settings['container']>;
  title?: string;
  /** The element that the tooltip is put in, the container by default. */
  target?: NonNullable<Settings['container']>;
  /** Any of `hover`, `focus` and `click`, separated by spaces, or `manual`. */
  trigger?: string;
  placement?: 'top' | 'bottom' | 'left' | 'right';
}

class TooltipUI {
  $node: JQuery;
  $tooltip: JQuery;
  options: Required<TooltipUIOptions>;

  constructor(node: HTMLElement, options: TooltipUIOptions) {
    const host = getHost();
    this.$node = host.wrap(node);
    this.options = func.merge<unknown>({
      title: '',
      target: options.container,
      trigger: 'hover focus',
      placement: 'bottom',
    }, { ...options }) as unknown as Required<TooltipUIOptions>;

    // create tooltip node
    this.$tooltip = host.wrap(createElementFrom([
      '<div class="note-tooltip">',
        '<div class="note-tooltip-arrow"></div>',
        '<div class="note-tooltip-content"></div>',
      '</div>',
    ].join('')));

    // define event
    if (this.options.trigger !== 'manual') {
      const showCallback = this.show.bind(this);
      const hideCallback = this.hide.bind(this);
      const toggleCallback = this.toggle.bind(this);

      this.options.trigger.split(' ').forEach(function(eventName) {
        if (eventName === 'hover') {
          host.off(node, 'mouseenter mouseleave');
          host.on(node, 'mouseenter', showCallback);
          host.on(node, 'mouseleave', hideCallback);
        } else if (eventName === 'click') {
          host.on(node, 'click', toggleCallback);
        } else if (eventName === 'focus') {
          host.on(node, 'focus', showCallback);
          host.on(node, 'blur', hideCallback);
        }
      });
    }
  }

  show(): void {
    const host = getHost();
    const node = this.$node[0];
    const $target = host.wrap(this.options.target);
    const offset = offsetOf(node);
    const targetOffset = offsetOf($target[0]);
    offset.top -= targetOffset.top;
    offset.left -= targetOffset.left;

    const tooltip = this.$tooltip[0];
    const title = this.options.title || node.getAttribute('title') || node.getAttribute('data-title') || host.getData(node, 'title');
    const placement = this.options.placement || host.getData(node, 'placement');

    addClass(tooltip, placement);
    if (title !== undefined) {
      tooltip.querySelector('.note-tooltip-content')!.textContent = title;
    }
    // The host takes a set as well, and puts copies in all but the last.
    host.append($target, tooltip);

    const nodeWidth = outerWidthOf(node);
    const nodeHeight = outerHeightOf(node);
    const tooltipWidth = outerWidthOf(tooltip);
    const tooltipHeight = outerHeightOf(tooltip);

    if (placement === 'bottom') {
      setStyles(tooltip, {
        top: offset.top + nodeHeight,
        left: offset.left + (nodeWidth / 2 - tooltipWidth / 2),
      });
    } else if (placement === 'top') {
      setStyles(tooltip, {
        top: offset.top - tooltipHeight,
        left: offset.left + (nodeWidth / 2 - tooltipWidth / 2),
      });
    } else if (placement === 'left') {
      setStyles(tooltip, {
        top: offset.top + (nodeHeight / 2 - tooltipHeight / 2),
        left: offset.left - tooltipWidth,
      });
    } else if (placement === 'right') {
      setStyles(tooltip, {
        top: offset.top + (nodeHeight / 2 - tooltipHeight / 2),
        left: offset.left + nodeWidth,
      });
    }

    tooltip.classList.add('in');
  }

  hide(): void {
    this.$tooltip[0].classList.remove('in');
    setTimeout(() => {
      discard([this.$tooltip[0]]);
    }, 200);
  }

  toggle(): void {
    if (this.$tooltip[0].classList.contains('in')) {
      this.hide();
    } else {
      this.show();
    }
  }
}

export default TooltipUI;
