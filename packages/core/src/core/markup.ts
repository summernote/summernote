/** Whether the markup has a </template> that closes nothing. Nothing is loaded to find out. */
function hasStrayEnd(markup: string): boolean {
  if (!/<\/template/i.test(markup)) {
    return false;
  }
  const template = document.createElement('template');
  template.innerHTML = '<template>' + markup;
  return template.content.childNodes.length > 1;
}

/**
 * Parse markup into nodes of the page. Rows and cells stay without a table
 * around them, unlike with `innerHTML` of a <div>. Scripts do not run, not even
 * once they are in the document.
 *
 * The <template> is parsed by an element of the page. On its own, it would be
 * parsed as if scripts were disabled, and the text in a <noscript> would become
 * elements. It would not follow the quirks mode of the page either.
 */
export function parseMarkup(markup: string): DocumentFragment {
  const box = document.createElement('div');
  if (hasStrayEnd(markup)) {
    box.innerHTML = markup;
    const contents = document.createDocumentFragment();
    Array.from(box.childNodes).forEach((node) => contents.appendChild(node));
    return contents;
  }
  // The end of the markup closes it. A tag could end up in an open <textarea>.
  box.innerHTML = '<template>' + markup;
  const template = box.firstChild as HTMLTemplateElement;
  return document.importNode(template.content, true);
}

/** Create the first element of the markup, such as `dom.emptyPara`. */
export function createElementFrom(markup: string): HTMLElement {
  return parseMarkup(markup).firstElementChild as HTMLElement;
}
