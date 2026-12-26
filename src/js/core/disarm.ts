import $ from 'jquery';

// No shorter names: "on", "once" and "only" are options of custom elements.
const HANDLER = /^on[a-z]{3,}$/;
const URL_ATTRIBUTE = /^(?:(?:xlink:)?href|src|action|formaction|data|poster|background|lowsrc|dynsrc|code|codebase)$/;
// They hold URLs if they animate the href of a link.
const ANIMATED_ATTRIBUTE = /^(?:from|to|by|values)$/;
const ANIMATION = 'animate, set, animateMotion, animateTransform';

// The only elements whose contents can turn into other elements when they are
// written as a string and parsed again.
const AMBIGUOUS = 'svg, math, noscript, style, xmp, noembed, noframes, iframe, plaintext';
// Parsed like <noscript> is where scripts run: up to the first end tag, as text.
const STAND_INS = ['noembed', 'noframes'];
const MAX_ROUNDS = 10;

// jQuery parses markup that starts with a part of a table in one of these, and
// drops what the parser moves out of the table.
const TABLE_PART = /^[^<]*(?:<(?![a-z])[^<]*)*<(?:caption|col|colgroup|t(?:body|d|foot|h|head|r))/i;
const TABLES = ['<table>', '<table><colgroup>', '<table><tbody>', '<table><tbody><tr>'];

function isScriptUrl(url: string, isDataAllowed: boolean) {
  // Browsers skip these characters in or before a scheme.
  const scheme = /^[a-z]+(?=:)/i.exec(url.replace(/[\0-\x20]/g, '')); // eslint-disable-line no-control-regex
  return !!scheme && (/^(?:java|vb)script$/i.test(scheme[0]) || (!isDataAllowed && /^data$/i.test(scheme[0])));
}

function isScriptAttribute(node: Element, name: string) {
  const { getAttribute, matches } = Element.prototype;
  const value = getAttribute.call(node, name)!;

  if (HANDLER.test(name) || name === 'srcdoc') {
    return true;
  }
  if (matches.call(node, ANIMATION) && ANIMATED_ATTRIBUTE.test(name)) {
    return value.split(';').some((url) => isScriptUrl(url, false));
  }
  // <use> copies the document of a data URL into the page.
  return URL_ATTRIBUTE.test(name) && isScriptUrl(value, !matches.call(node, 'use'));
}

/** Remove what runs a script, and return whether there was anything. */
function clean(root: ParentNode, isForbidden: (node: Element, localName: string) => boolean): boolean {
  // Not of the node: a control named "remove" hides the method of its form.
  const { getAttributeNames, remove, removeAttribute } = Element.prototype;
  let isChanged = false;

  root.querySelectorAll('*').forEach((node) => {
    const localName: string = Reflect.get(Element.prototype, 'localName', node);

    if (localName === 'script' || isForbidden(node, localName)) {
      remove.call(node);
      isChanged = true;
      return;
    }

    getAttributeNames.call(node)
      .filter((name) => isScriptAttribute(node, name))
      .forEach((name) => {
        removeAttribute.call(node, name);
        isChanged = true;
      });

    if (node instanceof HTMLTemplateElement) {
      isChanged = clean(node.content, isForbidden) || isChanged;
    }
  });

  return isChanged;
}

/**
 * Remove only what runs a script from HTML, unlike sanitize(), which keeps only
 * what is known to be harmless.
 *
 * @param markup
 * @param isForbidden - whether to remove an element for another reason
 * @return the same markup if there is nothing to remove. Otherwise it is written
 *   by the browser, and still runs nothing when it is parsed again and again.
 */
export default function disarm(
  markup: string,
  isForbidden: (node: Element, localName: string) => boolean
): string {
  const inert = new DOMParser().parseFromString('', 'text/html');
  const original = markup;
  let result = markup;

  const cleanMarkup = (html: string, isLast: boolean) => {
    // An inert document parses the contents of <noscript>, but the page does not.
    const unused = STAND_INS.find((name) => !html.toLowerCase().includes(name));
    const standIn = unused || STAND_INS[0];
    const source = (unused ? html : html.replace(new RegExp(standIn, 'gi'), 'div'))
      .replace(/(<\/?)noscript/gi, `$1${standIn}`);

    const contents = inert.createElement('div');
    let isChanged = !unused || isLast;
    try {
      // Parse like .html() does, which keeps e.g. a <tr> without a table and,
      // before jQuery 3.5, changes the markup first.
      $.parseHTML(source, inert, true).forEach((node) => contents.appendChild(node));
    } catch (e) {
      // jQuery cannot unwrap e.g. "<td></table>", and in the page it would only
      // fail after an image of it has run its handler.
      contents.innerHTML = source;
      isChanged = true;
    }

    // What is dropped would run in the page all the same.
    if (TABLE_PART.test(source)) {
      TABLES.forEach((table) => {
        const root = inert.createElement('div');
        root.innerHTML = table + $.htmlPrefilter(source);
        isChanged = clean(root, isForbidden) || isChanged;
      });
    }

    if (isLast) {
      contents.querySelectorAll(AMBIGUOUS).forEach((node) => node.remove());
    }
    isChanged = clean(contents, isForbidden) || isChanged;
    const output = contents.innerHTML.split(standIn).join('noscript');
    if (isChanged) {
      result = output;
    }
    return output;
  };

  // The page parses the result, and so do undo and the code view later. That may
  // bring back what was hidden before, so go on until parsing changes nothing.
  for (let round = 0; round < MAX_ROUNDS; round++) {
    const output = cleanMarkup(markup, false);
    if (output === markup) {
      return result;
    }
    markup = output;
  }

  if (result !== original) {
    cleanMarkup(markup, true);
  }
  return result;
}
