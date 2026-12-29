import { blockLength, clampSelection, isCollapsed, selectionRange } from '../doc';
import type { Editor } from '../Editor';
import type { Peer } from '../types';
import type { Renderer } from './Renderer';
import { caretRect, createElement, rangesIn } from './dom';

const DEFAULT_COLOR = '#6b7280';

let canvas: CanvasRenderingContext2D | null = null;

/**
 * Comes from other clients, so it must not be more than an opaque color. As
 * "#rrggbb", or the default.
 */
function safeColor(color: unknown): string {
  canvas = canvas || document.createElement('canvas').getContext('2d');
  if (!canvas || typeof color !== 'string' || /^currentcolor$/i.test(color) ||
    !/^(?:#[\da-f]{3,8}|[a-z]+|(?:rgb|hsl)a?\([\d\s.,%/]+\))$/i.test(color)) {
    return DEFAULT_COLOR;
  }
  // it keeps the old value if the new one is no color, and writes an opaque one in hex
  canvas.fillStyle = DEFAULT_COLOR;
  canvas.fillStyle = color;
  return /^#[\da-f]{6}$/i.test(canvas.fillStyle) ? canvas.fillStyle : DEFAULT_COLOR;
}

/** Black or white, whichever has more contrast (WCAG 2). */
function textColorOn(color: string): string {
  const [red, green, blue] = [1, 3, 5].map((at) => {
    const value = parseInt(color.slice(at, at + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue > 0.179 ? '#000' : '#fff';
}

/** The carets and selections of others, drawn over the editable and not into it. */
export class PeerLayer {
  private readonly layer: HTMLElement;
  private readonly window: Window;
  private frame = 0;
  private readonly unsubscribe: () => void;
  private readonly resizes = new ResizeObserver(() => this.update());

  constructor(private readonly editor: Editor, private readonly root: HTMLElement, private readonly renderer: Renderer, signal: AbortSignal) {
    const { ownerDocument } = root;
    const window = this.window = ownerDocument.defaultView || globalThis.window;
    this.layer = createElement(ownerDocument, 'div', 'sn-collab-peers');
    this.layer.setAttribute('aria-hidden', 'true');
    // it may be bigger than what it covers, and then a label at its top is still seen
    this.layer.style.cssText = 'position: absolute; inset: auto; left: 0; top: 0; overflow: visible; pointer-events: none;';
    this.unsubscribe = editor.store.subscribePeers(() => this.update());
    this.resizes.observe(root);
    window.addEventListener('scroll', () => this.update(), { capture: true, passive: true, signal });
    window.addEventListener('resize', () => this.update(), { signal });
    this.update();
  }

  /** Draws with the next frame. */
  update(): void {
    if (!this.frame) {
      this.frame = this.window.requestAnimationFrame(() => {
        this.frame = 0;
        this.draw();
      });
    }
  }

  destroy(): void {
    this.window.cancelAnimationFrame(this.frame);
    this.unsubscribe();
    this.resizes.disconnect();
    this.layer.remove();
  }

  private draw(): void {
    const { layer, root } = this;
    const peers = this.editor.store.getPeers().filter(({ selection }) => selection);
    if (!peers.length || !root.parentNode) {
      layer.remove();
      return;
    }
    if (root.nextSibling !== layer) {
      root.after(layer);
    }
    const origin = layer.getBoundingClientRect();
    const box = root.getBoundingClientRect();
    // what is scrolled away is not drawn
    const top = Math.max(0, box.top);
    const bottom = Math.min(this.window.innerHeight, box.bottom);
    const place = (className: string, rect: DOMRect, color: string) => {
      const from = Math.max(rect.top, box.top);
      const to = Math.min(rect.bottom, box.bottom);
      if (from > to || to < top || from > bottom || rect.right < box.left || rect.left > box.right) {
        return null;
      }
      const element = createElement(root.ownerDocument, 'div', className);
      element.style.position = 'absolute';
      element.style.left = `${rect.left - origin.left}px`;
      element.style.top = `${from - origin.top}px`;
      element.style.height = `${to - from}px`;
      element.style.backgroundColor = color;
      return element;
    };
    layer.replaceChildren(...peers.flatMap((peer) => this.drawPeer(peer, place, top, bottom)));
  }

  private drawPeer(
    { name, color, selection }: Peer,
    place: (className: string, rect: DOMRect, color: string) => HTMLElement | null,
    top: number,
    bottom: number,
  ): HTMLElement[] {
    const { elements } = this.renderer;
    const { doc } = this.editor.state;
    if (!selection) {
      return [];
    }
    const clamped = clampSelection(doc, selection);
    const drawn: HTMLElement[] = [];
    const safe = safeColor(color);
    if (!isCollapsed(clamped)) {
      const { from, to } = selectionRange(clamped);
      elements.slice(from.block, to.block + 1).forEach((element, idx) => {
        const box = element.getBoundingClientRect();
        if (box.bottom < top || box.top > bottom) {
          return;
        }
        const index = from.block + idx;
        const end = index === to.block ? to.offset : blockLength(doc.blocks[index]);
        rangesIn(element, index === from.block ? from.offset : 0, end).forEach((range) => {
          Array.from(range.getClientRects()).forEach((rect) => {
            const part = place('sn-collab-peer-selection', rect, safe);
            if (part) {
              part.style.width = `${Math.max(rect.width, 4)}px`;
              drawn.push(part);
            }
          });
        });
      });
    }
    const rect = caretRect(this.renderer.positionAt(clamped.head));
    const caret = place('sn-collab-peer-caret', rect, safe);
    if (caret) {
      if (name) {
        const label = createElement(this.root.ownerDocument, 'span', 'sn-collab-peer-label');
        label.textContent = name;
        label.style.backgroundColor = safe;
        label.style.color = textColorOn(safe);
        // towards the middle, and never wider than the room there
        const box = this.root.getBoundingClientRect();
        if (rect.left > box.left + box.width / 2) {
          label.style.left = 'auto';
          label.style.right = '0';
        }
        label.style.maxWidth = `min(12em, ${box.width / 2}px)`;
        caret.appendChild(label);
      }
      drawn.push(caret);
    }
    return drawn;
  }
}
