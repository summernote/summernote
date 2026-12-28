/** The jQuery plugins of Bootstrap 3, 4 and 5 that the styles use. */
interface BootstrapTooltipOptions {
  container?: string | Element | JQuery | null | false;
  placement?: 'top' | 'bottom' | 'left' | 'right';
  selector?: string;
  trigger?: string;
}

interface JQuery {
  tooltip(options: BootstrapTooltipOptions): this;
  tooltip(method: 'hide'): this;
  modal(method: 'show' | 'hide'): this;
}

/** The classes of Bootstrap 5 that the style uses. */
interface Bootstrap5Class<Instance, Options> {
  new (node: Element, options?: Options): Instance;
  getInstance(node: Element): Instance | null;
}

interface Bootstrap5 {
  Tooltip: Bootstrap5Class<{ hide(): void }, BootstrapTooltipOptions>;
  Modal: Bootstrap5Class<{ show(): void; hide(): void }, object>;
}

interface Window {
  bootstrap?: Partial<Bootstrap5>;
}
