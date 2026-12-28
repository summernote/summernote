import { afterEach, describe, it, expect } from 'vitest';
import $ from 'jquery';
import { dispatchKey, markSelection, selectMarks } from '/test/util';
import { customCases, otherCases, partCases, parts, pasteCases, sectionCases, sections } from '/test/support/block-cases';
import Context from '@summernote/editor/Context';
import dom from '@summernote/editor/jquery/dom';
import { BLOCK_SELECTOR } from '@summernote/core/blocks';
import '/packages/summernote/src/styles/lite/summernote-lite';

describe('base:core.blocks', () => {
  const contexts = [];
  const createContext = () => {
    const context = new Context($('<div></div>').appendTo('body'), $.summernote.options);
    contexts.push(context);
    return context;
  };

  afterEach(() => {
    contexts.splice(0).forEach((context) => context.destroy());
    $('body').empty();
  });

  function kindsOf(node) {
    return ['isPara', 'isInline', 'isBodyContainer', 'isVoid', 'isList'].filter((name) => dom[name](node)).join(' ');
  }

  it.each([
    ['isPara', 'div h1 h2 h3 h4 h5 h6 li listing p plaintext pre'],
    ['isBodyContainer', 'address article aside blockquote caption center dd details dialog dt fieldset figcaption figure ' +
      'footer form header hgroup legend main nav search section summary td th'],
    ['', 'col colgroup data dir dl menu table tbody tfoot thead tr'],
    ['isInline', 'a abbr b bdi bdo big canvas cite code del dfn em font i ins kbd label link map mark meta meter object output ' +
      'param q s samp script select slot small span strike strong style sub sup svg template textarea time tt u var wbr'],
    ['isInline isVoid', 'audio br button embed iframe img input picture progress video'],
    ['isVoid', 'hr'],
    ['isList', 'ol ul'],
  ])('should be %s: %s', (kinds, names) => {
    names.split(' ').forEach((name) => {
      expect(`${name}: ${kindsOf(document.createElement(name))}`).toBe(`${name}: ${kinds}`);
    });
  });

  it.each([
    ['isPara', 'p-a pro-duct product-card div-a li-item h1-title portal'],
    ['isInline', 'x-card tab-panel section-a figure-a my-p unknown'],
    ['isInline isVoid', 'video-box button-a br-a'],
    ['isVoid', 'hr-a'],
    ['isList', 'ul-a ol-a'],
  ])('should keep unknown elements as %s: %s', (kinds, names) => {
    names.split(' ').forEach((name) => {
      const node = document.createElement(name);
      const expected = kinds === 'isVoid' ? 'isInline isVoid' : kinds;
      expect(`${name}: ${kindsOf(node)}`).toBe(`${name}: ${expected}`);
    });
  });

  it('should not take the parts of a drawing or a formula for paragraphs', () => {
    $('<div><svg><path></path><line></line><pattern></pattern></svg><math><mi>p</mi></math></div>').find('*').each((idx, node) => {
      expect(`${node.nodeName}: ${kindsOf(node)}`).toBe(`${node.nodeName}: isInline`);
    });
  });

  it('should know the same blocks everywhere', () => {
    BLOCK_SELECTOR.split(',').forEach((name) => {
      expect(dom.isBlock(document.createElement(name)), name).toBe(true);
    });
  });

  it('should not break the lines of the source at a picture', () => {
    const markup = '<p>a<picture><img></picture>b<progress></progress>c</p><p>d</p>';
    expect(dom.html($('<div></div>').html(markup), true)).toBe('<p>a<picture><img></picture>b<progress></progress>c</p>\n<p>d</p>');
  });

  describe('commands', () => {
    const named = (name, cases) => cases.map((item) => (
      JSON.parse(JSON.stringify(item).replace(/(<\/?)E(?=[ >])/g, `$1${name}`))
    ));

    it.each([
      ...sections.flatMap((name) => named(name, sectionCases.concat(pasteCases))),
      ...parts.flatMap((name) => named(name, partCases.concat(pasteCases))),
      ...otherCases,
      ...customCases,
    ])('should do %j in %s', ([command, ...args], contents, expected) => {
      const context = createContext();
      const editable = context.layoutInfo.editable[0];
      editable.innerHTML = contents;
      editable.focus();
      selectMarks(editable);
      context.invoke('editor.setLastRange', $.summernote.range.create(editable));
      context.invoke(`editor.${command}`, ...args);
      expect(markSelection(editable)).toBe(expected);
    });

    it.each([
      ['<p>|<br></p>', '<section><p>new|</p></section>'],
      ['<p>a</p><section><p>|<br></p></section>', '<p>a</p><section><section><p>new|</p></section></section>'],
      ['<section>|<br></section>', '<section><section><p>new|</p></section></section>'],
      ['<p>a|b</p>', '<p>a</p><section><p>new|</p></section><p>b</p>'],
    ])('should paste a section in %s', (contents, expected) => {
      const context = createContext();
      const editable = context.layoutInfo.editable[0];
      editable.innerHTML = contents;
      selectMarks(editable);
      context.invoke('editor.setLastRange', $.summernote.range.create(editable));
      context.invoke('editor.pasteContents', $('<div><section><p>new</p></section></div>')[0]);
      expect(markSelection(editable)).toBe(expected);
    });

    it('should go back from a section to the table before it', () => {
      const context = createContext();
      const editable = context.layoutInfo.editable[0];
      editable.innerHTML = '<table><tbody><tr><td>a</td></tr></tbody></table><section>|one</section>';
      editable.focus();
      selectMarks(editable);
      context.invoke('editor.setLastRange', $.summernote.range.create(editable));
      expect(dispatchKey(editable, 'keydown', 8).defaultPrevented).toBe(true);
      expect(markSelection(editable)).toBe('<table><tbody><tr><td>a|</td></tr></tbody></table><section>one</section>');
    });

    describe('Enter at a caret between elements', () => {
      const enter = (contents, node, offset) => {
        const context = createContext();
        const editable = context.layoutInfo.editable[0];
        editable.innerHTML = contents;
        editable.focus();
        let container = editable;
        node.forEach((idx) => (container = container.childNodes[idx]));
        getSelection().collapse(container, offset);
        context.invoke('editor.setLastRange', $.summernote.range.create(editable));
        expect(dispatchKey(editable, 'keydown', 13).defaultPrevented).toBe(true);
        return markSelection(editable);
      };

      it.each([
        ['<div><section>x</section></div>', [0], 0, '<div><section><p><br></p><p>|x</p></section></div>'],
        ['<div><section>x</section></div>', [0], 1, '<div><section><p>x</p><p>|<br></p></section></div>'],
        ['<ul><li><section>x</section></li></ul>', [0, 0], 0, '<ul><li><section><p><br></p><p>|x</p></section></li></ul>'],
        ['<dl><div><dt>x</dt></div></dl>', [0, 0], 0, '<dl><div><dt><p><br></p><p>|x</p></dt></div></dl>'],
        ['<div><table><tbody><tr><td>x</td></tr></tbody></table></div>', [0], 0,
          '<div><br></div><div>|<table><tbody><tr><td>x</td></tr></tbody></table></div>'],
      ])('should do with %s from %j, %i', (contents, node, offset, expected) => {
        expect(enter(contents, node, offset)).toBe(expected);
      });

      const spaced = '<table> <tbody> <tr> <td>a</td> <td>b</td> </tr> <tr> <td>c</td> </tr> </tbody> </table>';
      const split = (text, result) => spaced.replace(`<td>${text}</td>`, `<td>${result}</td>`);
      it.each([
        [[0], 0, 'a', '<p><br></p><p>|a</p>'],
        [[0, 1], 1, 'a', '<p><br></p><p>|a</p>'],
        [[0, 1, 1], 0, 'a', '<p><br></p><p>|a</p>'],
        [[0, 1, 1, 0], 1, 'a', '<p><br></p><p>|a</p>'],
        [[0, 1, 1, 2], 1, 'b', '<p><br></p><p>|b</p>'],
        [[0, 1, 1, 4], 1, 'b', '<p>b</p><p>|<br></p>'],
        [[0, 1, 3], 0, 'c', '<p><br></p><p>|c</p>'],
        [[0, 1, 4], 1, 'c', '<p>c</p><p>|<br></p>'],
        [[0], 3, 'c', '<p>c</p><p>|<br></p>'],
      ])('should go from the blanks of a table at %j, %i to %s', (node, offset, text, result) => {
        expect(enter(spaced, node, offset)).toBe(split(text, result));
        expect(enter(`<div>${spaced}</div>`, [0, ...node], offset)).toBe(`<div>${split(text, result)}</div>`);
      });

      it('should go from the blanks of a list to an item', () => {
        expect(enter('<ul> <li>a</li> <li>b</li> </ul>', [0, 2], 1)).toBe('<ul> <li>a</li> <li><br></li><li>|b</li> </ul>');
      });

      it('should go to the end of the last item, not into the list in it', () => {
        expect(enter('<ul><li>a<ul><li>b</li></ul>c</li> </ul>', [0, 1], 1))
          .toBe('<ul><li>a<ul><li>b</li></ul>c</li><li>|<br></li> </ul>');
      });

      it('should stay in an item when its list has only blanks before the caret', () => {
        expect(enter('<ul><li> <ul> <li>c</li></ul></li></ul>', [0, 0], 0)).toBe('<ul><li><br></li><li>| <ul> <li>c</li></ul></li></ul>');
      });

      it('should go to the cell after the caret without blanks', () => {
        expect(enter('<table><tbody><tr><td>a</td></tr><tr><td>b</td></tr></tbody></table>', [0, 0, 1], 0))
          .toBe('<table><tbody><tr><td>a</td></tr><tr><td><p><br></p><p>|b</p></td></tr></tbody></table>');
      });
    });

    // <p><section> is two paragraphs with a section between them once it is parsed again
    it('should write markup that stays the same when it is loaded again', () => {
      const all = named('section', sectionCases).concat(named('figure', partCases), named('section', pasteCases), otherCases);
      all.map(([, , expected]) => expected.replace(/\|/g, '')).forEach((markup) => {
        expect($('<div></div>').html(markup).html()).toBe(markup);
      });
    });
  });
});
