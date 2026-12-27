/** Returns whether the element has a name of its own, as a plugin or the site may give it. */
export function isNamed($node: JQuery): boolean {
  return ['aria-label', 'aria-labelledby', 'title'].some((name) => $node.attr(name)?.trim());
}

/** Returns the text of the labels, without the fields and editors that they wrap. */
function labelText(note: HTMLElement): string {
  // Only form fields have labels.
  const labels = Array.from((note as HTMLTextAreaElement).labels || []);
  return labels.map((label) => {
    const walker = document.createTreeWalker(label, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, (node) => (
      node instanceof Element && node.matches('textarea, input, select, button, script, style, .note-editor, [aria-hidden="true"]')
        ? NodeFilter.FILTER_REJECT
        : NodeFilter.FILTER_ACCEPT
    ));
    let text = '';
    while (walker.nextNode()) {
      text += walker.currentNode.nodeValue || '';
    }
    return text;
  }).join(' ').replace(/\s+/g, ' ').trim();
}

/**
 * Gives the editing area the name of the element it stands in for. The labels
 * are copied as text, so that they need no id and a site can still replace the
 * name with an `aria-label`, which `aria-labelledby` would win over.
 */
export function nameEditable($editable: JQuery, $note: JQuery, defaultName: string): void {
  if (isNamed($editable)) {
    return;
  }

  $editable.attr('aria-label', $note.attr('aria-label') || labelText($note[0]) || defaultName);

  const labelledby = $note.attr('aria-labelledby');
  if (labelledby) {
    $editable.attr('aria-labelledby', labelledby);
  }
}
