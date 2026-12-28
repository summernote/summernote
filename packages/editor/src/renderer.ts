import { addClass, setAttribute } from '@summernote/core/attributes';
import { parseMarkup } from '@summernote/core/markup';
import { findAll } from './elements';
import { getHost } from './host';
import type { Contents } from './host';
import type { Component, ComponentFactory, ComponentOptions } from './types';

/** Fills the new element of a component in, the first one if there are several. */
export type RenderCallback<O extends ComponentOptions> = (node: HTMLElement, options: O) => void;

class Renderer<O extends ComponentOptions> implements Component {
  markup: string;
  children: Component[];
  options: O | undefined;
  callback: RenderCallback<O> | undefined;

  constructor(markup: string, children: Component[], options?: O, callback?: RenderCallback<O>) {
    this.markup = markup;
    this.children = children;
    this.options = options;
    this.callback = callback;
  }

  render($parent?: JQuery): JQuery {
    const host = getHost();
    const nodes = Array.from(parseMarkup(this.markup).children) as HTMLElement[];
    const $node = host.wrap(nodes);

    // The host takes sets as well, and copies the contents for all but the last.
    if (this.options && this.options.contents) {
      host.setContents($node, this.options.contents as Contents);
    }

    if (this.options && this.options.className) {
      const { className } = this.options;
      nodes.forEach((node) => addClass(node, className));
    }

    if (this.options && this.options.data) {
      const { data } = this.options;
      for (const key in data) {
        nodes.forEach((node) => setAttribute(node, 'data-' + key, data[key]));
      }
    }

    if (this.options && this.options.click) {
      host.on(nodes, 'click', this.options.click);
    }

    if (this.children) {
      const containers = findAll(nodes, '.note-children-container');
      const $container = containers.length ? host.wrap(containers) : $node;
      this.children.forEach((child) => {
        child.render($container);
      });
    }

    if (this.callback) {
      this.callback(nodes[0], this.options as O);
    }

    if (this.options && this.options.callback) {
      this.options.callback($node);
    }

    if ($parent) {
      host.append($parent, $node);
    }

    return $node;
  }
}

export default {
  create: <O extends ComponentOptions = ComponentOptions>(
    markup: string,
    callback?: RenderCallback<O>
  ): ComponentFactory<O> => {
    return function() {
      const options = typeof arguments[1] === 'object' ? arguments[1] : arguments[0];
      let children: Component[] = Array.isArray(arguments[0]) ? arguments[0] : [];
      if (options && options.children) {
        children = options.children;
      }
      return new Renderer(markup, children, options, callback);
    };
  },
};
