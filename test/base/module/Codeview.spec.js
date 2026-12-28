/**
 * Codeview.spec.js
 * (c) 2015~ Summernote Team
 * summernote may be freely distributed under the MIT license./
 */
import { describe, it, expect, vi } from 'vitest';
import $ from 'jquery';
import Context from '@summernote/editor/Context';
import Codeview from '@summernote/editor/module/Codeview';
import '/packages/summernote/src/styles/lite/summernote-lite';

function loadScript(url) {
  var script = document.createElement('script');
  script.src = url;
  script.async = false;
  script.type = 'text/javascript';
  document.head.appendChild(script);

  return script;
}

function unloadScript(script) {
  document.head.removeChild(script);
}

describe('Codeview', () => {
  var options, codeview, context;

  beforeEach(() => {
    $('body').empty(); // important !
    options = $.extend({}, $.summernote.options);
    options.codeviewFilter = true;

    var $note = $('<div><p>hello</p></div>').appendTo('body');
    context = new Context($note, options);
    codeview = new Codeview(context);
  });

  it('should toggle codeview mode', () => {
    expect(codeview.isActivated()).to.be.false;
    codeview.toggle();
    expect(codeview.isActivated()).to.be.true;
    codeview.toggle();
    expect(codeview.isActivated()).to.be.false;
  });

  describe('when it is closed', () => {
    let toggled, onChange, codable, editable;
    const press = (keyCode) => codable.trigger($.Event('keyup', { keyCode }));

    beforeEach(() => {
      toggled = vi.fn();
      onChange = vi.fn();
      options.callbacks = $.extend({}, options.callbacks, { onCodeviewToggled: toggled, onChange });
      context = new Context($('<div><p>hello</p></div>').appendTo('body'), options);
      ({ codable, editable } = context.layoutInfo);
    });

    it('should tell once that Escape did it, after it is closed', () => {
      const states = [];
      toggled.mockImplementation(() => states.push(context.invoke('codeview.isActivated')));
      context.invoke('codeview.toggle');
      press(65);
      expect(states).toEqual([true]);
      press(27);
      expect(states).toEqual([true, false]);
      expect(editable.html()).toBe('<p>hello</p>');
    });

    it('should tell once that toggle did it', () => {
      context.invoke('codeview.toggle');
      context.invoke('codeview.toggle');
      expect(toggled).toHaveBeenCalledTimes(2);
    });

    it('should not be opened, or put its old source back, by Escape', () => {
      context.invoke('codeview.toggle');
      context.invoke('codeview.toggle');
      editable.html('<p>typed later</p>');
      toggled.mockClear();
      press(27);
      expect(context.invoke('codeview.isActivated')).toBe(false);
      expect(editable.html()).toBe('<p>typed later</p>');
      expect(toggled).not.toHaveBeenCalled();
    });

    it('should not tell about activate, deactivate and disable', () => {
      context.invoke('codeview.activate');
      context.invoke('codeview.deactivate');
      context.invoke('codeview.activate');
      context.disable();
      expect(toggled).not.toHaveBeenCalled();
    });

    it('should not lose the lines of a pre with prettifyHtml', () => {
      options.prettifyHtml = true;
      context = new Context($('<div></div>').appendTo('body'), options);
      ({ codable, editable } = context.layoutInfo);
      const contents = '<p>one\ntwo</p><pre>l1\nl2</pre><ul><li>a</li></ul>';
      editable.html(contents);
      for (let i = 0; i < 2; i++) {
        context.invoke('codeview.toggle');
        expect(codable.val()).toBe('<p>one\ntwo</p>\n<pre>l1\nl2</pre>\n<ul>\n<li>a</li>\n</ul>');
        context.invoke('codeview.toggle');
        expect(editable.html()).toBe(contents);
      }
      expect(onChange).not.toHaveBeenCalled();
    });
  });

  it('should show CodeMirror if available', async() => {
    await new Promise((resolve) => {
      var codemirror = loadScript('https://cdnjs.cloudflare.com/ajax/libs/codemirror/5.41.0/codemirror.js');
      codemirror.onload = function() {
        // need to reinitiate codeview
        codeview = new Codeview(context);
        expect(codeview.isActivated()).to.be.false;
        codeview.toggle();
        expect(codeview.isActivated()).to.be.true;
        expect($('.CodeMirror').length).to.be.equal(1);
        codeview.toggle();
        expect(codeview.isActivated()).to.be.false;
        expect($('.CodeMirror').length).to.be.equal(0);
        unloadScript(codemirror); delete window.CodeMirror;
        resolve();
      };
    });
  });

  it('should keep the name given to the code view', () => {
    const { codable } = context.layoutInfo;
    expect(codable.attr('aria-label')).toBe('Code View');

    codable.removeAttr('aria-label').attr('aria-labelledby', 'site');
    context.reset();
    expect(codable.attr('aria-label')).toBeUndefined();
  });

  it('should be as high as the contents, which are as high as it was after that', () => {
    const { codable, editable } = context.layoutInfo;
    editable.css({ boxSizing: 'border-box', padding: '10px', height: '150px' });
    const height = editable.height();
    context.invoke('codeview.activate');
    expect(codable.height()).toBeCloseTo(height, 1);
    context.invoke('codeview.deactivate');
    expect(editable[0].style.height).toBe('auto');

    context.options.height = 100;
    context.invoke('codeview.activate');
    codable.height(200);
    context.invoke('codeview.deactivate');
    expect(editable.height()).toBeCloseTo(200, 1);
  });

  it('should tell what is typed, also if a site triggers the event, until it is closed', () => {
    const { codable } = context.layoutInfo;
    const onChange = vi.fn();
    const onBlur = vi.fn();
    context.options.callbacks = { onChangeCodeview: onChange, onBlurCodeview: onBlur };
    context.invoke('codeview.activate');
    codable.val('<p>a</p>\r\n<p>b</p>').trigger('input').trigger('blur');
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange.mock.calls[0][0]).toBe('<p>a</p>\n<p>b</p>');
    expect(onChange.mock.calls[0][1]).toBe(codable);
    expect(onBlur.mock.calls[0][0]).toBe('<p>a</p>\n<p>b</p>');
    context.invoke('codeview.deactivate');
    onChange.mockClear();
    codable.trigger('input');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('should keep the editor of CodeMirror for sites and hand contents to it', () => {
    let value = '';
    const setSize = vi.fn();
    const cmEditor = {
      getDoc: () => ({ setValue: (html) => { value = html; } }),
      getValue: () => value, on() {}, save() {}, setSize, toTextArea() {},
    };
    options.codemirror = { CodeMirrorConstructor: { fromTextArea: () => cmEditor } };
    context = new Context($('<div></div>').appendTo('body'), options);
    const { codable, editable } = context.layoutInfo;
    const height = editable.outerHeight();
    context.invoke('codeview.activate');
    expect(codable.data('cmEditor')).toBe(cmEditor);
    expect(setSize).toHaveBeenCalledWith(null, height);
    context.code('<p>new</p>');
    expect(value).toBe('<p>new</p>');
    context.invoke('codeview.deactivate');
    expect(editable.html()).toBe('<p>new</p>');
  });

  it('should give the input of CodeMirror the name of the code view', () => {
    const $input = $('<textarea></textarea>');
    options.codemirror = {
      CodeMirrorConstructor: {
        fromTextArea: () => ({
          getInputField: () => $input[0], getValue: () => '', on() {}, save() {}, setSize() {}, toTextArea() {},
        }),
      },
    };
    context = new Context($('<div></div>').appendTo('body'), options);
    context.layoutInfo.codable.attr('aria-label', 'Source');

    context.invoke('codeview.activate');
    expect($input.attr('aria-label')).toBe('Source');

    // As the option screenReaderLabel does.
    $input.attr('aria-label', 'CodeMirror');
    context.invoke('codeview.toggle');
    context.invoke('codeview.toggle');
    expect($input.attr('aria-label')).toBe('CodeMirror');
  });

  it('should purify malicious codes', () => {
    expect(codeview.purify('<script>alert("summernote");</script>')).to.equalsIgnoreCase('alert("summernote");');
    expect(
      codeview.purify(
        '<iframe frameborder="0" src="//www.youtube.com/embed/CXgsA98krxA" width="640" height="360" class="note-video-clip"></iframe>',
      ),
    ).to.equalsIgnoreCase(
      '<iframe frameborder="0" src="//www.youtube.com/embed/CXgsA98krxA" width="640" height="360" class="note-video-clip"></iframe>',
    );
    expect(
      codeview.purify(
        '<iframe frameborder="0" src="//wwwXyoutube.com/embed/CXgsA98krxA" width="640" height="360" class="note-video-clip">',
      ),
    ).to.equalsIgnoreCase('');
    expect(
      codeview.purify(
        '<iframe frameborder="0" src="//www.fake-youtube.com/embed/CXgsA98krxA" width="640" height="360" class="note-video-clip">',
      ),
    ).to.equalsIgnoreCase('');
    expect(
      codeview.purify(
        '<iframe frameborder="0" src="//www.youtube.com/embed/CXgsA98krxA" width="640" height="360" class="note-video-clip"  src  =  "//www.fake-youtube.com/embed/CXgsA98krxA"/>',
      ),
    ).to.equalsIgnoreCase('');
  });

  it('should purify can be customized', () => {
    codeview.options = options;
    codeview.options.codeviewIframeFilter = false;
    expect(
      codeview.purify(
        '<iframe frameborder="0" src="//www.fake-youtube.com/embed/CXgsA98krxA" width="640" height="360" class="note-video-clip">',
      ),
    ).toEqual(
      '<iframe frameborder="0" src="//www.fake-youtube.com/embed/CXgsA98krxA" width="640" height="360" class="note-video-clip">',
    );
    codeview.options = options;
    codeview.options.codeviewFilterRegex = /\d+/;
    expect(codeview.purify('<script>alert("summernote");</script>')).to.equalsIgnoreCase(
      '<script>alert("summernote");</script>',
    );
    expect(codeview.purify('<span>Tel: 012345678</span>')).to.equalsIgnoreCase('<span>Tel: </span>');
  });

  describe('with contents that run scripts', () => {
    const RUN = 'window.executed=true';
    const IMG = `<img src="data:image/png," onerror="${RUN}">`;

    // jQuery 3 parses markup that starts with a table tag inside of a table, and
    // drops what does not belong there. jQuery 4 leaves the parsing to the
    // browser, which keeps the image, and then has to disarm it as well.
    const isJQuery3 = $.fn.jquery.startsWith('3.');

    // name: [source, contents after the switch back]
    const payloads = {
      'event handler': [`<p id="a">b${IMG}</p>`, '<p id="a">b<img src="data:image/png,"></p>'],
      'event handler in capitals': [`<IMG SRC="data:image/png," ONERROR="${RUN}">`, '<img src="data:image/png,">'],
      'event handler after a slash': [`<img/src="data:image/png,"/onerror=${RUN}>`, '<img src="data:image/png,">'],
      'details': [`<details open ontoggle="${RUN}">a</details>`, '<details open="">a</details>'],
      'autofocus': [`<x-y tabindex="1" autofocus onfocus="${RUN}">a</x-y>`, '<x-y tabindex="1" autofocus="">a</x-y>'],
      'table row': [`<tr><td onclick="${RUN}">a</td></tr>`, '<tr><td>a</td></tr>'],
      'table cell that jQuery cannot parse': [
        `<td></table>${IMG}`,
        isJQuery3 ? '<img src="data:image/png,">' : '<td><img src="data:image/png,"></td>',
      ],
      'image that jQuery drops from a table': [
        `<tr>${IMG}<td>a</td></tr>`,
        isJQuery3 ? '<tr><td>a</td></tr>' : '<tr><td>a</td></tr><img src="data:image/png,">',
      ],
      'form that hides its properties': [
        `<form onclick="${RUN}"><input name="attributes"><input name="getAttributeNames"><input name="localName"></form>`,
        '<form><input name="attributes"><input name="getAttributeNames"><input name="localName"></form>',
      ],
      'script in a script': [`a<scr<script>ipt>${RUN}</scr</script>ipt>`, 'a'],
      'script in an svg': [`<svg><scr<script>ipt>${RUN}</scr</script>ipt></svg>`, '<svg></svg>'],
      'object in an object': [`a<obj<object>ect data="data:text/html,"></obj</object>ect>`, 'a'],
      'iframe in an iframe': [`a<ifr<iframe>ame srcdoc="${IMG.replace(/"/g, "'")}"></iframe>`, null],
      'iframe on two lines': [`a<iframe\nsrc="javascript:parent.${RUN}"></iframe>`, 'a'],
      'iframe with a document on two lines': [`a<iframe\nsrcdoc="<b onclick=1>"></iframe>`, 'a<iframe></iframe>'],
      'iframe that names a trusted one': [
        `a<iframe\nsrc='https://example.com/?src="//vine.co/a'></iframe>`, 'a',
      ],
      'iframe with a trusted source elsewhere': [`<iframe title='src="//vine.co/a"' onload="${RUN}"></iframe>`, null],
      'svg': [`<svg onload="${RUN}"></svg>`, '<svg></svg>'],
      'svg link': [`<svg><a xlink:href="javascript:${RUN}">a</a></svg>`, '<svg><a>a</a></svg>'],
      'svg animate': [
        `<svg><a><animate attributeName="href" values="#a;javascript:${RUN}"></animate></a></svg>`,
        '<svg><a><animate attributeName="href"></animate></a></svg>',
      ],
      'svg set': [
        `<svg><a><set attributeName="xlink:href" to=" javascript:${RUN}"></set></a></svg>`,
        '<svg><a><set attributeName="xlink:href"></set></a></svg>',
      ],
      'svg use': ['<svg><use href="data:image/svg+xml,<svg id=a></svg>#a"></use></svg>', '<svg><use></use></svg>'],
      'math link': [`<math href="javascript:${RUN}"></math>`, '<math></math>'],
      'javascript url': [`<a class="b" href="javascript:${RUN}">a</a>`, '<a class="b">a</a>'],
      'javascript url in disguise': [`<a href=" &#1;JaVa&#9;scr&#10;ipt&colon;${RUN}">a</a>`, '<a>a</a>'],
      'vbscript url': ['<a href="vbscript:msgbox(1)">a</a>', '<a>a</a>'],
      'form urls': [
        `<form action="javascript:${RUN}"><button formaction="javascript:${RUN}">a</button></form>`,
        '<form><button>a</button></form>',
      ],
      'template': [`<template><b onclick="${RUN}">a</b></template>`, '<template><b>a</b></template>'],
      'noscript': [`<noscript><p title="</noscript>${IMG.replace(/"/g, "'")}"></noscript>`, null],
      'noscript that an attribute closes': [
        `<noscript><svg </noscript><noembed><a title="</noembed>${IMG.replace(/"/g, "'")}">`, null,
      ],
      'mutation of an svg': [
        `<svg></p><noembed><a title="</noembed>${IMG.replace(/"/g, "'")}"></noembed></svg>`, null,
      ],
      'mutation of math': [
        `<form><math><mtext></form><form><mglyph><noembed></math>${IMG}</noembed></mglyph></form>`, null,
      ],
      'mutation of math that hides a comment': [
        '<math><mtext><table><mglyph><xmp><!--</xmp><img title="--&gt;' +
          `&lt;img src='data:image/png,' onerror='${RUN}'&gt;">`, null,
      ],
    };

    const X = '<img src="data:image/png," onerror="window.executed=true">';

    // They run only once they are parsed in another place, or again.
    const mutations = {
      'form in a form': '<x-a><form><math></x-a><![CDATA[><img src=x onerror=X=1>]]>',
      'form in math': `<math><mtext><form><mglyph><xmp></math>${X}</xmp></mglyph></form></mtext></math>`,
      'table in a paragraph': `<math><mtext><p><table></table><mglyph><xmp></math>${X}</xmp></mglyph></p></mtext></math>`,
      'table in a paragraph with a noscript':
        `<math><mtext><p><table></table><mglyph><noscript></math>${X}</noscript></mglyph></p></mtext></math>`,
      'many rounds': '</p><form><desc><a><mtext></form>'.repeat(12) +
        `<font size=1><a><math><mtext><form><mglyph><xmp></math>${X}</xmp>`,
      'link that is removed later':
        `<math><mtext><a href="#">link<mglyph><xmp></math>${X}</xmp></mglyph></a></mtext></math>`,
      'escaped image in an attribute':
        '<svg><xmp><a title="&lt;/xmp&gt;&lt;img src=x onerror=X=1&gt;"></a></xmp></svg>',
    };

    const harmless = {
      'attributes': '<p id="a" class="b" style="color:red" data-c=\'{"d": 1}\' DIR=ltr>e</P>',
      'text': 'a & b &amp; c &nbsp;&copy; "d" < 5 > 4',
      'javascript in text': '<p title="javascript: the good parts">onclick="a()" javascript:b()</p>',
      'void tags and whitespace': '<br/><hr />\n\t<img src=a.png alt>  <input disabled>\n',
      'unclosed tags': '<ul><li>a<li>b</ul><p>c<p>d',
      'preformatted': '<pre>\n\n  a\n</pre>',
      'bare table row': '<tr><td>a</td></tr>',
      'table without a body': '<table><tr><td>a</table>',
      'form': '<form action="/a" method=post><input name=attributes value="1"><select><option selected>b</select></form>',
      'media': '<video controls poster="a.png"><source src="data:video/mp4;base64,AA=="></video><audio src=a.mp3></audio>',
      'custom element': '<x-y on="a" once only-b @click="c">d</x-y>',
      'comments': '<!-- a --><p>b</p><!--[if mso]><i>c</i><![endif]-->',
      'links': '<a href="mailto:a@example.com">a</a><a href=/b?c=1&d=2>b</a><a download href="data:text/csv,a">c</a>',
      'svg': '<svg viewBox="0 0 1 1"><path d="M0 0"/><use xlink:href="#a"/><animate attributeName="r" values="1;2"/></svg>',
      'trusted iframe': '<iframe src="https://www.youtube.com/embed/a?b=1&c=2" allowfullscreen></iframe>',
      'lazy iframe': '<iframe data-src="https://www.youtube.com/embed/a"></iframe>',
      'template': '<template><b>a</b></template>',
      'noscript': '<noscript><p>a<IMG src="data:image/png,?a&b"/></noscript><p>b</p>',
      'trusted iframe next to code': '<iframe src="//vine.co/a?b&c"></iframe><pre>&lt;img onerror="a()"&gt;</pre>',
      'placeholder links': '<a href="javascript:void(0)">a</a><a href=javascript:;>b</a><a href="javascript:">c</a>',
      'icon': '<svg viewBox="0 0 1 1"><defs><g id="a"><path d="M0 0"/></g></defs><use href="#a"/><text>a &lt; b</text></svg>',
      'formula': '<math><mfrac><mi>a</mi><mtext>b <b>c</b></mtext></mfrac></math>',
      'diagram': '<svg><foreignObject width="1" height="1"><div class="a"><p>b<br>c</p></div></foreignObject></svg>',
    };

    beforeEach(() => {
      delete window.executed;
    });

    function switchBack(source) {
      context.invoke('codeview.activate');
      context.layoutInfo.codable.val(source);
      context.invoke('codeview.deactivate');
      return context.layoutInfo.editable;
    }

    async function expectNotExecuted() {
      const $editable = context.layoutInfo.editable;
      $editable.off('submit').on('submit', false); // it would leave the page
      $editable.find('*').trigger('focus').trigger('click');
      await new Promise((resolve) => setTimeout(resolve, 20));
      expect(window.executed).toBeUndefined();
      expect($editable.find('[onerror], [onload], [onclick], [srcdoc], script, object')).toHaveLength(0);
    }

    Object.keys(payloads).forEach((name) => {
      it(`should disarm: ${name}`, async() => {
        const [source, expected] = payloads[name];
        const $editable = switchBack(source);
        await expectNotExecuted();
        if (expected !== null) {
          expect($editable.html()).toBe(expected);
        }

        // Undo and pasteHTML parse it as a string.
        $editable.html(codeview.purify(source));
        await expectNotExecuted();
        $editable.html($editable.html());
        await expectNotExecuted();
      });
    });

    Object.keys(mutations).forEach((name) => {
      it(`should disarm in every place: ${name}`, () => {
        const contents = codeview.purify(mutations[name]);
        const quirks = new DOMParser().parseFromString('', 'text/html');
        const standards = new DOMParser().parseFromString('<!DOCTYPE html>', 'text/html');

        [quirks, standards].forEach((doc) => ['div', 'form'].forEach((parent) => {
          const root = doc.body.appendChild(doc.createElement(parent)).appendChild(doc.createElement('div'));
          root.innerHTML = contents;
          for (let i = 0; i < 20; i++) {
            expect(root.querySelector('[onerror]')).toBeNull();
            root.innerHTML = root.innerHTML; // eslint-disable-line no-self-assign
            root.querySelectorAll('a').forEach((node) => i === 10 && node.replaceWith(...node.childNodes));
          }
        }));
      });
    });

    it('should not touch the names of old elements in text next to what it removes', () => {
      const text = '<code>&lt;noembed&gt;</code> <code>&lt;noframes&gt;</code><a href="https://noembed.com/">a</a><!-- noscript -->';
      expect(codeview.purify(`${text}<noscript>b</noscript>${IMG}`))
        .toBe(`${text}<noscript>b</noscript><img src="data:image/png,">`);
    });

    it('should keep the line breaks of a pre and what is next to it', () => {
      const pre = `<pre>${'\n'.repeat(12)}a</pre><iframe src="//www.youtube.com/a"></iframe><svg><path d="M0 0"></path></svg>`;
      expect(codeview.purify(`${pre}<b onclick="a()">b</b>`)).toBe(`${pre}<b>b</b>`);
    });

    it('should disarm what an old version of jQuery makes of an attribute', () => {
      const { htmlPrefilter } = $;
      $.htmlPrefilter = (html) => html.replace(/<(([a-z][^/\0>\x20\t\r\n\f]*)[^>]*)\/>/gi, '<$1></$2>');
      const $div = $('<div>').html(codeview.purify(`<b title='<x" title="/>${IMG.replace(/"/g, '')}>'>a</b>${IMG}`));
      $.htmlPrefilter = htmlPrefilter;
      expect($div.find('[onerror]')).toHaveLength(0);
      expect($div.text()).toBe('a');
    });

    it('should keep what a custom regex keeps, and the text of what it removes', () => {
      codeview.options = $.extend({}, options, { codeviewFilterRegex: /<\/?(?:script[^>]*|span)>/gi });
      expect(codeview.purify(`<span class="k">keep</span>${IMG}`))
        .toBe('<span class="k">keep<img src="data:image/png,"></span>'); // without the end tag
      expect(codeview.purify('<sp<span>an>keep</sp</span>an>')).toBe('keep');
    });

    it('should paste nothing if nothing is left', () => {
      context.invoke('editor.pasteHTML', '<iframe\nsrc="//example.com/a"></iframe>');
      expect(context.layoutInfo.editable.html()).toBe('<p>hello</p>');
    });

    Object.keys(harmless).forEach((name) => {
      it(`should keep: ${name}`, () => {
        const source = harmless[name];
        expect(codeview.purify(source)).toBe(source);
        const expected = $('<div>').html(source).html();
        expect(switchBack(source).html()).toBe(expected);
      });
    });

    it('should keep a noscript next to what it removes', () => {
      const noscript = '<noscript class="a" @b=""><p>c<IMG src="data:image/png,?a&b"/></noscript><!-- <noscript> -->';
      const $editable = switchBack(noscript + IMG);
      expect($editable.html()).toBe(`${noscript}<img src="data:image/png,">`);
      expect($editable.find('noscript *')).toHaveLength(0);
      expect(codeview.purify(noscript + IMG)).toBe(`${noscript}<img src="data:image/png,">`);
    });

    it('should keep other iframes without the iframe filter, but not their scripts', () => {
      codeview.options = $.extend({}, options, { codeviewIframeFilter: false });
      expect(codeview.purify('<iframe src="//example.com/a" srcdoc="<script>" onload="a()"></iframe>'))
        .toBe('<iframe src="//example.com/a"></iframe>');
      expect(codeview.purify('<iframe src="javascript:a()"></iframe>')).toBe('<iframe></iframe>');
    });

    it('should keep everything without the filter', () => {
      codeview.options = $.extend({}, options, { codeviewFilter: false });
      expect(codeview.purify(IMG)).toBe(IMG);
    });

    it('should keep everything but the matches of a regex that allows scripts', () => {
      codeview.options = $.extend({}, options, { codeviewFilterRegex: /<\/?object[^>]*>/gi });
      expect(codeview.purify(`<object></object><script>a()</script>${IMG}`)).toBe(`<script>a()</script>${IMG}`);
    });

    it('should keep the inline scripts of a regex that removes only external ones', () => {
      codeview.options = $.extend({}, options, { codeviewFilterRegex: /<script\b[^>]*\bsrc\s*=[^>]*>[\s\S]*?<\/script>/gi });
      expect(codeview.purify('<script src="a.js"></script><script>a()</script>')).toBe('<script>a()</script>');
    });

    it('should filter with a regex that removes whole scripts', () => {
      codeview.options = $.extend({}, options, { codeviewFilterRegex: /<script[\s\S]*?<\/script>/gi });
      expect(codeview.purify(`<style>a{}</style><script>a()</script><b onclick="a()">b</b>`)).toBe('<style>a{}</style><b>b</b>');
    });
  });
});
