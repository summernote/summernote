/**
 * Parse markup into nodes of the page. Rows and cells stay without a table
 * around them, unlike with `innerHTML` of a <div>. Scripts do not run, not even
 * once they are in the document.
 */
export function parseMarkup(markup: string): DocumentFragment {
  const template = document.createElement('template');
  template.innerHTML = markup;
  return document.importNode(template.content, true);
}

/** Create the first element of the markup, such as `dom.emptyPara`. */
export function createElementFrom(markup: string): HTMLElement {
  return parseMarkup(markup).firstElementChild as HTMLElement;
}
