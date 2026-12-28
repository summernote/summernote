import { describe, it, expect } from 'vitest';
import range from '@summernote/core/range';

/**
 * Pastes at every caret and over many selections of small documents, and checks
 * what has to hold for all of them instead of the exact markup.
 */
describe('pasteHTML at every point', () => {
  const table = '<table><tbody><tr><td>c1</td><td>c2</td></tr></tbody></table>';
  const documents = [
    '',
    '<p><br></p>',
    '<p>a<b>bc</b>d</p>',
    '<p><b><i>ab</i>c</b></p>',
    '<p>ab</p><hr>',
    '<hr>',
    '<img>',
    '<p>a<img>b</p><iframe></iframe>',
    'ab<p>cd</p>ef',
    `<p>ab</p>${table}<p>cd</p>`,
    '<table><tbody><tr><td><br></td></tr></tbody></table>',
    '<ul>\n<li>ab</li>\n<li>cd</li>\n</ul>',
    '<ul><li>ab<ul><li>cd</li><li>ef</li></ul></li><li>gh</li></ul>',
    '<blockquote><br></blockquote>',
    '<blockquote>ab<blockquote>cd</blockquote>ef</blockquote>',
    '<h1>ab</h1><pre>cd</pre>',
    '<section>ab<p>cd</p></section>',
  ];
  const markups = ['T<b>U</b>V', '<p>X</p><hr>', '<p>X</p>\n<p>Y</p>', 'T<p>X</p>U', '<p>X</p>T<p>Y</p>', 'T<ul><li>X</li></ul>', '<p>X</p><img>'];
  const kept = 'hr, img, iframe, table';
  const blocks = 'p, div, ul, ol, table, hr, blockquote, h1, pre';

  const strip = (text) => text.replace(/\s/g, '');
  const countNested = (node) => node.querySelectorAll(blocks.replace(/\w+/g, 'p $&')).length;

  /** Paths instead of nodes, as every case starts from a new document. */
  function pointsOf(node, path = []) {
    const points = [];
    const length = node.data === undefined ? node.childNodes.length : node.data.length;
    for (let offset = 0; offset <= length; offset++) {
      points.push([path, offset]);
      const child = node.childNodes[offset];
      if (child && !/^(BR|HR|IMG|IFRAME)$/.test(child.nodeName)) {
        points.push(...pointsOf(child, [...path, offset]));
      }
    }
    return points;
  }

  function open(html) {
    const root = document.createElement('div');
    root.innerHTML = '<div class="note-editable"></div>';
    root.firstChild.innerHTML = html;
    return root;
  }

  /** @return {String[]} what is wrong after the paste */
  function check(html, markup, start, end) {
    const root = open(html);
    const editable = root.firstChild;
    const nodeAt = (path) => path.reduce((node, offset) => node.childNodes[offset], editable);
    const text = (sc, so, ec, eo) => strip(range.create(sc, so, ec, eo).toString());

    const [sc, so, ec, eo] = [nodeAt(start[0]), start[1], nodeAt(end[0]), end[1]];
    const rng = range.create(sc, so, ec, eo);
    const native = rng.nativeRange();
    const before = text(editable, 0, sc, so);
    const selected = text(sc, so, ec, eo);
    const after = text(ec, eo, editable, editable.childNodes.length);
    const outside = [...editable.querySelectorAll(kept)].filter((node) => native.collapsed || !native.intersectsNode(node));
    const nested = countNested(editable);

    const source = document.createElement('div');
    source.innerHTML = markup;
    const inserted = strip(source.textContent);
    // only blocks go in front of the selection and leave it
    const isBlockOnly = markup === '<p>X</p><hr>';

    const contents = rng.pasteHTML(markup);
    const caret = range.createFromNodeAfter(contents[contents.length - 1]);
    const problems = {
      'something is outside of the editable': root.childNodes.length !== 1,
      'wrong text': strip(editable.textContent) !== before + inserted + (isBlockOnly ? selected : '') + after,
      'a block in a paragraph': countNested(editable) > nested,
      'lost an element': outside.some((node) => !editable.contains(node) && node.nodeName !== 'TABLE') ||
        outside.some((node) => node.nodeName === 'TABLE') && !editable.querySelector('table'),
      'returned a removed node': contents.some((node) => !editable.contains(node)),
      'wrong caret': !editable.contains(caret.sc) || text(editable, 0, caret.sc, caret.so) !== before + inserted,
    };
    return Object.keys(problems).filter((name) => problems[name]).map((name) => `${name}: ${editable.innerHTML}`);
  }

  documents.forEach((html) => {
    it(`should keep everything in order in ${html || 'an empty editor'}`, () => {
      const points = pointsOf(open(html).firstChild);
      const failures = [];
      markups.forEach((markup, type) => {
        points.forEach((start, idx) => {
          // a fixed sample of the selections, which keeps this fast
          points.filter((_, last) => last === idx || (last > idx && (idx * 5 + last * 3 + type) % 11 === 0)).forEach((end) => {
            let problems;
            try {
              problems = check(html, markup, start, end);
            } catch (error) {
              problems = [error.message];
            }
            failures.push(...problems.map((problem) => `${markup} at ${JSON.stringify([start, end])}: ${problem}`));
          });
        });
      });
      expect(failures).toEqual([]);
    }, 30000);
  });

  [
    ['<hr>', [[], 0], [[], 1], 'T<p>X</p>', '<p>T</p><p>X</p>'],
    ['<img>', [[], 0], [[], 1], 'T<p>X</p>', '<p>T</p><p>X</p>'],
    ['<p>ab</p><hr>', [[], 2], [[], 2], '<p>X</p>\n<p>Y</p>', '<p>ab</p><hr><p>X</p><p>Y</p>'],
    [`<p>ab</p>${table}`, [[], 1], [[], 1], 'T<p>X</p>', `<p>ab</p><p>T</p><p>X</p>${table}`],
    ['<table><tbody><tr><td><br></td></tr></tbody></table>', [[0, 0, 0, 0], 0], [[0, 0, 0, 0], 0], '<p>P</p>\n<p>Q</p>',
      '<table><tbody><tr><td><p>P</p><p>Q</p></td></tr></tbody></table>'],
    ['<blockquote><br></blockquote>', [[0], 0], [[0], 0], '<p>P</p>\n<p>Q</p>', '<blockquote><p>P</p><p>Q</p></blockquote>'],
    ['<p>a<b>bc</b>d</p>', [[0, 0], 1], [[0, 1, 0], 2], 'T', '<p>aT<b></b>d</p>'],
    [`<p>ab</p>${table}<p>cd</p>`, [[0], 0], [[], 1], 'T', `<p>T</p>${table}<p>cd</p>`],
  ].forEach(([html, start, end, markup, expected]) => {
    it(`should paste ${markup} into ${html} from ${JSON.stringify(start)} to ${JSON.stringify(end)}`, () => {
      const root = open(html);
      const nodeAt = (path) => path.reduce((node, offset) => node.childNodes[offset], root.firstChild);
      range.create(nodeAt(start[0]), start[1], nodeAt(end[0]), end[1]).pasteHTML(markup);

      expect(root.innerHTML).toBe(`<div class="note-editable">${expected}</div>`);
    });
  });
});
