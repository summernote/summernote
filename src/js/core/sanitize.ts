import dom from './dom';

// What untrusted HTML may keep. Everything else is removed, so that a new way
// to run a script does not have to be known here.
const ALLOWED_TAGS = new Set([
  'a', 'abbr', 'address', 'article', 'aside', 'b', 'bdi', 'bdo', 'big', 'blockquote', 'br', 'caption', 'center',
  'cite', 'code', 'col', 'colgroup', 'dd', 'del', 'dfn', 'div', 'dl', 'dt', 'em', 'figcaption', 'figure', 'font',
  'footer', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'header', 'hr', 'i', 'img', 'ins', 'kbd', 'li', 'main', 'mark',
  'nav', 'ol', 'p', 'pre', 'q', 's', 'samp', 'section', 'small', 'span', 'strike', 'strong', 'sub', 'sup', 'table',
  'tbody', 'td', 'tfoot', 'th', 'thead', 'time', 'tr', 'tt', 'u', 'ul', 'var', 'wbr',
]);

// No id or name: they would shadow the globals of the page. No data-*: scripts
// of the page may act on them, as those of Bootstrap do. No rel: "opener" hands
// the page to the target of the link.
const ALLOWED_ATTRIBUTES = new Set([
  'align', 'alt', 'bgcolor', 'border', 'cellpadding', 'cellspacing', 'class', 'color', 'colspan', 'datetime', 'dir',
  'face', 'height', 'lang', 'nowrap', 'reversed', 'rowspan', 'scope', 'size', 'span', 'start', 'style',
  'target', 'title', 'type', 'valign', 'value', 'width',
]);

// The only attributes that hold a URL
const ALLOWED_URLS: Record<string, Record<string, RegExp>> = {
  a: { href: /^(?:https?|ftp|mailto|tel|sms|xmpp):/i },
  img: { src: /^(?:https?:|blob:|data:image\/)/i },
};

// Their contents are not text to read. Other elements that are not allowed,
// e.g. <form> or <o:p>, leave their children behind.
const REMOVED_WITH_CONTENTS = [
  'applet', 'audio', 'canvas', 'embed', 'iframe', 'input', 'math', 'noembed', 'noframes', 'noscript', 'object',
  'script', 'select', 'style', 'svg', 'template', 'textarea', 'title', 'video', 'xml', 'xmp',
].join(',');

function isAllowedUrl(url: string, pattern: RegExp) {
  try {
    // Let the browser skip the spaces and control characters it ignores in a
    // scheme. The base only makes a relative URL valid.
    return pattern.test(new URL(url, 'http://localhost/').href);
  } catch (e) {
    return false;
  }
}

function isAllowedAttribute(tagName: string, { name, value }: Attr) {
  const pattern = (ALLOWED_URLS[tagName] || {})[name];
  return pattern ? isAllowedUrl(value, pattern) : ALLOWED_ATTRIBUTES.has(name);
}

/**
 * Parse HTML of an unknown origin and keep only what cannot run a script.
 *
 * Insert the returned nodes themselves. Editing them as a string and parsing it
 * again may bring back what was removed.
 *
 * @param markup
 * @param prepare - gets the contents before anything is removed, such as an id
 *   that a selector looks for
 * @return contents, in a document that runs and loads nothing
 */
export default function sanitize(markup: string, prepare?: (body: HTMLElement) => void): HTMLElement {
  // Take the body before it has contents: `document.body` may be a <form> or an
  // <img> with that name afterwards.
  const { body } = new DOMParser().parseFromString('', 'text/html');
  body.innerHTML = markup;
  if (prepare) {
    prepare(body);
  }

  // Controls outside of a form can hide its properties as well.
  body.querySelectorAll('[form]').forEach((node) => node.removeAttribute('form'));

  body.querySelectorAll(REMOVED_WITH_CONTENTS).forEach((node) => node.remove());

  // Children first: a control named "attributes" hides the property of its form.
  Array.from(body.querySelectorAll('*')).reverse().forEach((node) => {
    // An element stays the custom one that "is" names after that is removed.
    if (!ALLOWED_TAGS.has(node.localName) || node.hasAttribute('is')) {
      node.replaceWith(...node.childNodes);
      return;
    }
    Array.from(node.attributes)
      .filter((attribute) => !isAllowedAttribute(node.localName, attribute))
      .forEach((attribute) => node.removeAttributeNode(attribute));
    if (node.hasAttribute('target')) {
      node.setAttribute('rel', 'noopener'); // implied for _blank only
    }
  });

  // e.g. the <!--StartFragment--> of a dragged selection
  const walker = document.createTreeWalker(body, NodeFilter.SHOW_COMMENT);
  const comments: Comment[] = [];
  while (walker.nextNode()) {
    comments.push(walker.currentNode as Comment);
  }
  comments.forEach((node) => node.remove());

  // the line breaks around that selection
  (['firstChild', 'lastChild'] as const).forEach((edge) => {
    while (dom.isText(body[edge]) && !body[edge].data.trim()) {
      body[edge].remove();
    }
  });

  return body;
}
