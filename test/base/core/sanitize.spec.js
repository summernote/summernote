import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import $ from 'jquery';
import sanitize from '@summernote/core/sanitize';

const RUN = 'window.executed=true';

// name: markup
const payloads = {
  'event handler': `<img src="data:image/png," onerror="${RUN}">`,
  'event handler in capitals': `<IMG SRC="data:image/png," ONERROR="${RUN}">`,
  'event handler after a slash': `<img/src="data:image/png,"/onerror=${RUN}>`,
  'event handler on an unknown element': `<x-y onclick="${RUN}" tabindex="1">a</x-y>`,
  'event handler on the body': `<body onload="${RUN}">a</body>`,
  'autofocus': `<b contenteditable autofocus onfocus="${RUN}">a</b>`,
  'details': `<details open ontoggle="${RUN}">a</details>`,
  'animation': `<b style="animation: x 1s" onanimationstart="${RUN}">a</b>`,
  'script': `<script>${RUN}</script>`,
  'script in a script': `<scr<script></script>ipt>${RUN}</script>`,
  'iframe with srcdoc': `<iframe srcdoc="<script>parent.${RUN}</script>"></iframe>`,
  'iframe with a javascript url': `<iframe src="javascript:parent.${RUN}"></iframe>`,
  'frameset': `<frameset onload="${RUN}"><frame src="javascript:parent.${RUN}"></frameset>`,
  'object': `<object data="data:text/html,<script>${RUN}</script>"></object>`,
  'embed': `<embed src="data:text/html,<script>${RUN}</script>">`,
  'base': '<base href="https://example.com/"><a href="a">a</a>',
  'meta': `<meta http-equiv="refresh" content="0;url=javascript:${RUN}">`,
  'link': '<link rel="stylesheet" href="https://example.com/a.css">',
  'style': '<style>* { display: none }</style>',
  'media': `<video src="data:image/png," poster="javascript:${RUN}" onerror="${RUN}"><source onerror="${RUN}"></video>`,
  'form': `<form action="javascript:${RUN}"><button formaction="javascript:${RUN}">a</button></form>`,
  'form that hides its properties': `<form onclick="${RUN}"><input name="attributes"><input name="childNodes">` +
    `<img name="replaceWith" src="data:image/png," onerror="${RUN}"></form>`,
  'control outside of the form that it hides a property of': `<button form="f" name="replaceWith">a</button>` +
    `<button form="f" name="childNodes">b</button><form id="f" onclick="${RUN}">c</form>`,
  'svg': `<svg onload="${RUN}"><script>${RUN}</script></svg>`,
  'svg link': `<svg><a xlink:href="javascript:${RUN}"><text>a</text></a></svg>`,
  'svg animate': `<svg><a><animate attributeName="href" values="javascript:${RUN}"/><text>a</text></a></svg>`,
  'svg use': '<svg><use href="data:image/svg+xml,<svg id=a></svg>#a"/></svg>',
  'math link': `<math href="javascript:${RUN}"><mtext>a</mtext></math>`,
  'template': `<template><img src="data:image/png," onerror="${RUN}"></template>`,
  'comment': `<!--><img src="data:image/png," onerror="${RUN}">-->`,
  'mutation of noscript': `<noscript><p title="</noscript><img src='data:image/png,' onerror=${RUN}>"></noscript>`,
  'mutation of svg style': `<svg></p><style><a title="</style><img src='data:image/png,' onerror=${RUN}>"></style></svg>`,
  'mutation of math': '<form><math><mtext></form><form><mglyph><style></math>' +
    `<img src="data:image/png," onerror="${RUN}"></style></mglyph></form>`,
  'mutation of an unclosed title': `<title><p title="</title><img src='data:image/png,' onerror=${RUN}>">`,
  'javascript url': `<a href="javascript:${RUN}">a</a>`,
  'javascript url in capitals': `<a href="JaVaScRiPt:${RUN}">a</a>`,
  'javascript url after a space': `<a href=" \n javascript:${RUN}">a</a>`,
  'javascript url after a control character': `<a href="&#1;&#31;javascript:${RUN}">a</a>`,
  'javascript url with a tab and line breaks': `<a href="java&#9;scr&#10;ipt&#13;:${RUN}">a</a>`,
  'javascript url in entities': `<a href="&#x6a;avascript&colon;${RUN}">a</a>`,
  'vbscript url': '<a href="vbscript:msgbox(1)">a</a>',
  'data url': `<a href="data:text/html,<script>${RUN}</script>">a</a>`,
  'blob url': '<a href="blob:http://localhost/1">a</a>',
  'data url of an image': `<img src="data:text/html,<script>${RUN}</script>">`,
  'invalid url': '<a href="http://[">a</a>',
  'url in the wrong place': `<table background="javascript:${RUN}"><tr><td href="javascript:${RUN}">a</td></tr></table>`,
  'customized element': '<p is="x-y">a</p>',
  'names that shadow globals': '<a id="config" name="config" href="https://example.com/">a</a>',
  'attributes for the scripts of a page': '<a data-bs-toggle="tooltip" data-bs-html="true" title="<b>">a</a>',
};

// name: markup, which is expected as it is unless there is a second item
const harmless = {
  'text': 'a &lt;b&gt; &amp; c',
  'formatting': '<b>a</b><i>b</i><u>c</u><s>d</s><strong>e</strong><em>f</em><sub>g</sub><sup>h</sup><code>i</code>',
  'blocks': '<h1>a</h1><p>b<br>c</p><blockquote>d</blockquote><pre>e\n  f</pre><hr>',
  'lists': '<ul><li>a</li></ul><ol start="3" type="a"><li>b</li></ol>',
  'styles': '<p class="lead" style="text-align: center;"><span style="font-family: &quot;Arial&quot;; color: red;">a</span></p>',
  'font': '<font color="#ff0000" face="Arial" size="4">a</font>',
  'language': '<p dir="rtl" lang="ar">a</p>',
  'table': '<table border="1" class="table"><caption>a</caption><colgroup><col width="10"></colgroup><thead><tr>' +
    '<th scope="col">b</th></tr></thead><tbody><tr><td colspan="2" rowspan="1" valign="top">c</td></tr></tbody></table>',
  'link': '<a href="https://example.com/?a=1&amp;b=2#c" target="_blank" title="d" rel="noopener">a</a>',
  'link without access to the opener': [
    '<a href="https://example.com/" target="_blank" rel="opener">a</a>',
    '<a href="https://example.com/" target="_blank" rel="noopener">a</a>',
  ],
  'link to a named window': [
    '<a href="https://example.com/" target="popup" rel="opener">a</a>',
    '<a href="https://example.com/" target="popup" rel="noopener">a</a>',
  ],
  'other links': '<a href="mailto:a@example.com">a</a><a href="tel:+123">b</a><a href="/c">c</a><a href="#d">d</a>',
  'image': '<img src="https://example.com/a.png" alt="a" width="1" height="2" style="float: left;">',
  'embedded image': '<img src="data:image/png;base64,iVBORw0KGgo=">',
  'figure': '<figure><img src="/a.png"><figcaption>a</figcaption></figure>',
  'dragged selection': [
    '<html>\r\n<head><meta charset="utf-8"><style>p { color: red }</style></head>\r\n<body>\r\n' +
      '<!--StartFragment--><p>a</p><!--EndFragment-->\r\n</body>\r\n</html>',
    '<p>a</p>',
  ],
  'unknown elements': ['<o:p>a <b>b</b></o:p><form><label>c</label></form>', 'a <b>b</b>c'],
};

describe('sanitize', () => {
  let $container;

  beforeEach(() => {
    delete window.executed;
    $container = $('<div></div>').appendTo('body');
  });

  afterEach(() => {
    $container.remove();
  });

  /** The opposite of an allowlist, to not repeat the code under test */
  function findDangers(node) {
    const dangers = [];
    $(node).find('*').each((idx, el) => {
      if (el.namespaceURI !== 'http://www.w3.org/1999/xhtml' || /^(?:script|style|i?frame|object|embed|base|meta|link|form|input|button|template|noscript|title|video|source|details)$|-/.test(el.localName)) {
        dangers.push(el.localName);
      }
      Array.from(el.attributes).forEach(({ name, value }) => {
        const isUrl = /^(?:href|src)$/.test(name);
        const { protocol } = $('<a>').attr('href', value)[0];
        if (/^on|^data-|:|^(?:id|name|is|action|formaction|srcdoc|background|poster|autofocus|contenteditable)$/.test(name) ||
            (isUrl && !/^https?:$/.test(protocol) && !(el.localName === 'img' && protocol === 'data:' && !/html/.test(value)))) {
          dangers.push(`${name}="${value}"`);
        }
      });
    });
    return dangers;
  }

  Object.keys(payloads).forEach((name) => {
    it(`should disarm: ${name}`, async() => {
      const contents = sanitize(payloads[name]);
      const markup = contents.innerHTML;
      expect(findDangers(contents)).toEqual([]);

      // Undo and the code view parse the contents again.
      $container.html(markup);
      expect(findDangers($container)).toEqual([]);
      expect($container.html(), 'it does not change when it is parsed again').toBe(markup);

      $container.append(...contents.childNodes);
      $container.find('*').trigger('focus').trigger('click');
      await new Promise((resolve) => setTimeout(resolve, 20));
      expect(window.executed).toBeUndefined();
    });
  });

  Object.keys(harmless).forEach((name) => {
    it(`should keep: ${name}`, () => {
      const [markup, expected = markup] = [].concat(harmless[name]);
      expect(sanitize(markup).innerHTML).toBe(expected);
    });
  });
});
