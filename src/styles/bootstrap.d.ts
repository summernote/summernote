/** The jQuery plugins of Bootstrap 3, 4 and 5 that the styles use. */
interface BootstrapTooltipOptions {
  container?: string | Element | JQuery | null;
  placement?: 'top' | 'bottom' | 'left' | 'right';
  selector?: string;
  trigger?: string;
}

interface JQuery {
  tooltip(options: BootstrapTooltipOptions): this;
  tooltip(method: 'hide'): this;
  modal(method: 'show' | 'hide'): this;
}
