import type { CodeviewFilterOptions } from './types';

// No shorter names: "on", "once" and "only" are options of custom elements.
const HANDLER = /^on[a-z]{3,}$/;
const URL_ATTRIBUTE = /^(?:(?:xlink:)?href|src|action|formaction|data|poster|background|lowsrc|dynsrc|code|codebase)$/;
const PLACEHOLDER = /^javascript:(?:void\(0\))?;?$/i;
// They hold URLs if they animate the href of a link.
const ANIMATION = /^(?:animate(?:motion|transform)?|set)$/;
const ANIMATED_ATTRIBUTE = /^(?:from|to|by|values)$/;

// Their contents are text in one place and elements in another, e.g. in an svg.
const RAW_NAMES = 'iframe|noembed|noframes|noscript|plaintext|script|style|textarea|title|xmp';
const RAW = new RegExp(`^(?:${RAW_NAMES})$`);
// An <iframe> without contents is harmless.
const RAW_TAG = new RegExp(`<(?!iframe(?:\\s[^<>]*)?></iframe>)(?:${RAW_NAMES})(?![^\\s/>])`, 'i');

// Not text to read, unlike the contents of other elements that are not allowed.
const REMOVED_WITH_CONTENTS = new RegExp(`^(?:${RAW_NAMES}|applet|embed|frame|frameset|object|svg|math|template)$`);

// How the parser reads a tag, wherever it is
const TAG_NAME = /<([a-z][^\t\n\f\r />]*)/gi;
const ATTRIBUTE = /[\t\n\f\r /]*([^\t\n\f\r />][^\t\n\f\r />=]*)(?:[\t\n\f\r ]*=[\t\n\f\r ]*(?:"([^"]*)"|'([^']*)'|([^\t\n\f\r >"'][^\t\n\f\r >]*)))?/y;

// of elements whose contents are text, in each other
const MAX_DEPTH = 10;

/** What reads the markup in the end. A check that reads it in another way misses scripts. */
export interface MarkupParser {
  /** What it does to the markup before the browser parses that. */
  prefilter(markup: string): string;
  /** Parse without the prefilter. The document is one where nothing runs. */
  parse(markup: string, inert: Document): Node[];
}

/** Whether to remove an element for another reason, given its start tag */
export type IsForbidden = (name: string, src: string | undefined, tag: string) => boolean;

function decode(text: string) {
  if (!text.includes('&')) {
    return text;
  }
  const textarea = document.createElement('textarea');
  textarea.innerHTML = text.replace(/</g, '&lt;');
  return textarea.value;
}

function isScriptUrl(url: string, isDataAllowed: boolean) {
  // Browsers skip these characters in or before a scheme.
  const scheme = /^[a-z]+(?=:)/i.exec(url.replace(/[\0-\x20]/g, '')); // eslint-disable-line no-control-regex
  return !!scheme && (/^(?:java|vb)script$/i.test(scheme[0]) || (!isDataAllowed && /^data$/i.test(scheme[0])));
}

function isScriptAttribute(tagName: string, name: string, value: string) {
  if (HANDLER.test(name) || name === 'srcdoc') {
    return true;
  }
  if (ANIMATION.test(tagName) && ANIMATED_ATTRIBUTE.test(name)) {
    return value.split(';').some((url) => isScriptUrl(url, false));
  }
  // <use> copies the document of a data URL into the page.
  return URL_ATTRIBUTE.test(name) && isScriptUrl(value, tagName !== 'use') &&
    !(tagName === 'a' && name === 'href' && PLACEHOLDER.test(value));
}

/** Whether a site turned the filter off, or lets scripts through with its own regex. */
export function isScriptAllowed({ codeviewFilter, codeviewFilterRegex }: CodeviewFilterOptions): boolean {
  return !codeviewFilter || ['<script src="a.js"></script>', '<script>a()</script>']
    .some((script) => /<script/i.test(script.replace(codeviewFilterRegex, '')));
}

/** Whether the filter of the code view would remove the URL from a link. */
export function isForbiddenLink(url: unknown, options: CodeviewFilterOptions): boolean {
  return isScriptAttribute('a', 'href', String(url)) && !isScriptAllowed(options);
}

/**
 * Whether no "<" of the markup starts a tag that runs a script, even one in an
 * attribute, a comment or text. So it does not matter how a parser gets there.
 */
function isHarmless(markup: string, isForbidden: IsForbidden) {
  // Tags without an end overlap. Do not read the same characters again and again.
  let budget = markup.length * 4 + 10000;

  // a copy, as a RegExp keeps its position; matchAll() is missing in Safari 12
  const tagNames = new RegExp(TAG_NAME.source, TAG_NAME.flags);
  let match: RegExpExecArray | null;
  while ((match = tagNames.exec(markup))) {
    const tagName = match[1].toLowerCase();
    let src: string | undefined;
    let attribute: RegExpExecArray | null;

    ATTRIBUTE.lastIndex = match.index + match[0].length;
    let end = ATTRIBUTE.lastIndex;
    while ((attribute = ATTRIBUTE.exec(markup))) {
      budget -= attribute[0].length;
      if (budget < 0) {
        return false;
      }
      end = ATTRIBUTE.lastIndex;
      const name = attribute[1].toLowerCase();
      const value = decode(attribute[2] ?? attribute[3] ?? attribute[4] ?? '');
      if (isScriptAttribute(tagName, name, value)) {
        return false;
      }
      src = name === 'src' ? src ?? value : src;
    }
    if (/^(?:script|plaintext)$/.test(tagName) || isForbidden(tagName, src, markup.slice(match.index, end) + '>')) {
      return false;
    }
  }
  return true;
}

/** Whether that is still so after other parsers have read and written it. */
function isStable(markup: string, isForbidden: IsForbidden, { prefilter }: MarkupParser) {
  const markups = [markup, prefilter(markup)];
  if (RAW_TAG.test(markup)) {
    // Not every browser escapes the "<" of an attribute.
    markups.push(...markups.map(decode));
  }
  return Array.from(new Set(markups)).every((item) => isHarmless(item, isForbidden));
}

function forEachElement(root: ParentNode, callback: (node: Element, name: string) => void) {
  root.querySelectorAll('*').forEach((node) => {
    // Not of the node: a control with that name hides the property of its form.
    callback(node, Reflect.get(Element.prototype, 'localName', node).toLowerCase());
    if (node instanceof HTMLTemplateElement) {
      forEachElement(node.content, callback);
    }
  });
}

function parse(markup: string, parser: MarkupParser) {
  // <table> closes a <p>, but only in a page with a doctype.
  const doctype = document.compatMode === 'BackCompat' ? '' : '<!DOCTYPE html>';
  const inert = new DOMParser().parseFromString(doctype, 'text/html');
  const contents = inert.createElement('div');
  try {
    parser.parse(markup, inert).forEach((node) => contents.appendChild(node));
  } catch (e) {
    // jQuery cannot unwrap e.g. "<td></table>"
    contents.innerHTML = markup;
  }
  return contents;
}

/** An attribute that is not in the markup, so that nothing can pretend to have it */
function createMarker(markup: string): string {
  const marker = 'data-note-' + Math.random().toString(36).slice(2);
  return markup.toLowerCase().includes(marker) ? createMarker(markup) : marker;
}

/** Turn the stand-ins with the marker back into <noscript>. */
function write(contents: HTMLElement, marker: string) {
  const { getAttributeNames, removeAttribute } = Element.prototype;
  const copy = contents.cloneNode(true) as HTMLElement;
  forEachElement(copy, (node, tagName) => {
    if (tagName === 'noembed' && getAttributeNames.call(node)[0] === marker) {
      node.append(marker); // to tell its end tag
    } else {
      removeAttribute.call(node, marker); // of e.g. <b <noscript>
    }
  });
  return copy.innerHTML
    .split(`<noembed ${marker}=""`).join('<noscript')
    .split(`${marker}</noembed>`).join('</noscript>')
    .split(`noembed ${marker}`).join('noscript');
}

function clean(contents: HTMLElement, isForbidden: IsForbidden, parser: MarkupParser, depth: number) {
  const { getAttribute, getAttributeNames, remove, removeAttribute, replaceWith } = Element.prototype;
  const { cloneNode } = Node.prototype;

  forEachElement(contents, (node, tagName) => {
    const tag = (cloneNode.call(node, false) as Element).outerHTML.replace(/<\/[^<]*$/, '');
    const src = getAttribute.call(node, 'src') ?? undefined;
    if (/^(?:script|plaintext)$/.test(tagName) || isForbidden(tagName, src, tag)) {
      if (REMOVED_WITH_CONTENTS.test(tagName)) {
        remove.call(node);
      } else {
        replaceWith.call(node, ...Array.from(Reflect.get(Node.prototype, 'childNodes', node) as NodeList));
      }
    } else if (RAW.test(tagName) && !node.firstElementChild && node.textContent!.includes('<')) {
      node.textContent = depth < MAX_DEPTH ? disarm(node.textContent!, isForbidden, parser, depth + 1) : '';
    } else if (/^(?:pre|listing)$/.test(tagName) && /^\n/.test(node.textContent!)) {
      node.prepend('\n'); // The parser skips the first one.
    }

    getAttributeNames.call(node)
      .filter((name) => isScriptAttribute(tagName, name, getAttribute.call(node, name)!))
      .forEach((name) => removeAttribute.call(node, name));
  });
}

function removeMarkupInRaw(contents: HTMLElement) {
  forEachElement(contents, (node, tagName) => {
    if (RAW.test(tagName) && decode(node.innerHTML).includes('<')) {
      node.remove();
    }
  });
}

/** Remove what looks like a tag in attributes and comments as well. */
function removeMarkupInData(contents: HTMLElement) {
  const { getAttribute, getAttributeNames, removeAttribute } = Element.prototype;
  const removeComments = (root: Node) => {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_COMMENT);
    const comments: Comment[] = [];
    while (walker.nextNode()) {
      comments.push(walker.currentNode as Comment);
    }
    comments.forEach((comment) => comment.remove());
  };

  removeComments(contents);
  forEachElement(contents, (node) => {
    if (node instanceof HTMLTemplateElement) {
      removeComments(node.content);
    }
    getAttributeNames.call(node)
      .filter((name) => getAttribute.call(node, name)!.includes('<'))
      .forEach((name) => removeAttribute.call(node, name));
  });
}

/**
 * Remove only what runs a script from HTML, unlike sanitize(), which keeps only
 * what is known to be harmless.
 *
 * The result is parsed again in places that are not known here: in a form, by
 * undo, or on another page. There the same tags can end up in other elements, and
 * text can become tags. So this checks all that could be a tag, not only what is
 * one here.
 *
 * @param parser - what renders the result here
 * @return the same markup if it is harmless, or else what is left of it, written
 *   by the browser
 */
export default function disarm(markup: string, isForbidden: IsForbidden, parser: MarkupParser, depth = 0): string {
  if (isStable(markup, isForbidden, parser)) {
    return markup;
  }

  // <noembed> is parsed everywhere like <noscript> is where scripts run.
  const marker = createMarker(markup);
  const contents = parse(markup.replace(/<(\/?)noscript(?![^\s/>])/gi, `<$1noembed ${marker}`), parser);
  clean(contents, isForbidden, parser, depth);
  let result = write(contents, marker);

  if (!isStable(result, isForbidden, parser)) {
    // Without these, every parser finds the same tags.
    removeMarkupInRaw(contents);
    result = write(contents, marker);
  }

  // What is left can only be in an attribute, a comment or a text. It could get
  // out by an element whose contents are text, or by the prefilter.
  const filtered = parser.prefilter(result);
  if (
    (RAW_TAG.test(result) && !isHarmless(result, isForbidden)) ||
    (filtered !== result && !isHarmless(filtered, isForbidden))
  ) {
    removeMarkupInRaw(contents);
    removeMarkupInData(contents);
    result = write(contents, marker);
  }
  return result;
}
