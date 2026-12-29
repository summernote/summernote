import { describe, expect, it } from 'vitest';
import { blockText } from '@summernote/collab/doc';
import { fromHTML, fromText, sliceDoc, toHTML, toText } from '@summernote/collab/html';
import { basicSchema, Schema } from '@summernote/collab/schema';

const run = (text, marks = {}) => ({ text, marks });
const block = (type, attrs, ...inlines) => ({
  type,
  attrs,
  inlines: inlines.map((inline) => typeof inline === 'string' ? run(inline) : inline),
});
const p = (...inlines) => block('paragraph', {}, ...inlines);
const h = (level, ...inlines) => block('heading', { level }, ...inlines);
const li = (level, text, kind = 'bullet') => block('listItem', { kind, level: String(level) }, ...(text ? [text] : []));

const bold = { bold: 'true' };
const read = (html, schema = basicSchema) => fromHTML(schema, html).blocks;
const write = (...blocks) => toHTML(basicSchema, { blocks });
const texts = (html, schema) => read(html, schema).map(blockText);

const article = new Schema({
  name: 'article',
  version: 1,
  firstBlock: 'title',
  defaultBlock: 'paragraph',
  blocks: {
    title: { tag: 'h1', marks: [] },
    paragraph: { tag: 'p' },
    quote: { tag: 'blockquote' },
    code: { tag: 'pre', marks: [] },
    constructor: { tag: 'aside' },
  },
  marks: {
    strong: { tag: 'b' },
    constructor: { tag: 'mark' },
  },
});

describe('collab html', () => {
  describe('toHTML', () => {
    it('should escape text and values', () => {
      expect(write(p('<b> & "x"', run('l', { link: '/?a="><script>&b' }))))
        .toBe('<p>&lt;b&gt; &amp; &quot;x&quot;<a href="/?a=&quot;&gt;&lt;script&gt;&amp;b">l</a></p>');
    });

    it('should nest marks in the order of the schema', () => {
      expect(write(p(run('a', { italic: 'true', bold: 'true' }), run('b', bold), run('c', { italic: 'true' }))))
        .toBe('<p><strong><em>a</em>b</strong><em>c</em></p>');
    });

    it('should write line breaks and empty blocks so that they are visible', () => {
      expect(write(p('a\nb'), p('c\n'), p())).toBe('<p>a<br>b</p><p>c<br><br></p><p><br></p>');
    });

    it('should nest lists', () => {
      expect(write(li(0, 'a'), li(1, 'b', 'ordered'), li(1, 'c', 'ordered'), li(1, 'd'), li(0, 'e'), p('f'), li(0, 'g'))).toBe(
        '<ul><li>a<ol><li>b</li><li>c</li></ol><ul><li>d</li></ul></li><li>e</li></ul><p>f</p><ul><li>g</li></ul>'
      );
    });

    it('should write levels without an item', () => {
      const blocks = [li(1, 'a', 'ordered'), li(0, 'b', 'ordered')];
      expect(write(...blocks)).toBe('<ul><li style="list-style-type: none"><ol><li>a</li></ol></li></ul><ol><li>b</li></ol>');
      expect(read(write(...blocks))).toEqual(blocks);
    });

    it('should not write what the schema does not know', () => {
      expect(write(block('script', {}, run('x', { link: 'javascript:alert(1)', blink: 'true' })), block('heading', { level: '1><' }, 'y')))
        .toBe('<p>x</p><h1>y</h1>');
    });

    it('should not make a title of the first block of a part', () => {
      expect(toHTML(article, { blocks: [p('a')] })).toBe('<p>a</p>');
    });
  });

  describe('fromHTML', () => {
    it('should run and load nothing', async() => {
      window.isHacked = false;
      const doc = read('<img src="x" onerror="isHacked = true"><script>isHacked = true</script><p onclick="x">a</p>' +
        '<svg onload="isHacked = true"><text>t</text></svg><a href="java\nscript:alert(1)">b</a>');
      await new Promise((resolve) => setTimeout(resolve, 100));
      expect(window.isHacked).toBe(false);
      expect(doc).toEqual([p('a'), p('b')]);
      delete window.isHacked;
    });

    it('should drop what is not text', () => {
      expect(texts('<html><head><title>t</title><style>s</style></head><body><!-- c --><template>x</template><p>a</p></body></html>'))
        .toEqual(['a']);
      expect(read('')).toEqual([p()]);
      expect(read(' \n <p> </p>')).toEqual([p()]);
    });

    it('should read forms whose controls hide properties', () => {
      expect(texts('<form><button name="childNodes">a</button><img name="matches"><output id="localName">b</output>' +
        '<fieldset name="getAttribute">c</fieldset><input name="style"></form>')).toEqual(['ab', 'c']);
    });

    it('should use the rules of the schema', () => {
      expect(read('<h2>a</h2><h6>b</h6><div>c</div>')).toEqual([h('2', 'a'), h('3', 'b'), p('c')]);
      expect(read('<b>a</b><strong>b</strong><ins>c</ins><a href="/x">d</a><a>e</a>'))
        .toEqual([p(run('ab', bold), run('c', { underline: 'true' }), run('d', { link: '/x' }), 'e')]);
      expect(read('<h1><b>a</b></h1>')).toEqual([h('1', 'a')]);
    });

    it('should keep the text of unknown elements', () => {
      expect(texts('a<section>b<article>c</article>d</section>e<x-y>f</x-y>')).toEqual(['a', 'b', 'c', 'd', 'ef']);
      expect(texts('<div><div><p>a</p></div></div><hr>b')).toEqual(['a', 'b']);
    });

    it('should follow the first block and names that objects have', () => {
      const doc = read('<h1>a</h1><h1>b</h1><aside><mark>c</mark></aside>', article);
      expect(doc.map(({ type }) => type)).toEqual(['title', 'paragraph', 'constructor']);
      expect(doc[2].inlines).toEqual([run('c', { constructor: 'true' })]);
      expect(toHTML(article, { blocks: doc })).toBe('<h1>a</h1><p>b</p><aside><mark>c</mark></aside>');
      expect(read('<p>a</p><p>b</p>', article).map(({ type }) => type)).toEqual(['title', 'paragraph']);
    });

    it('should keep a quote around its paragraphs', () => {
      expect(read('<h1>t</h1><blockquote><p>a</p><p>b</p></blockquote>', article).map(({ type }) => type))
        .toEqual(['title', 'quote', 'quote']);
    });

    it('should read lists', () => {
      const blocks = [li(0, 'a'), li(1, 'b', 'ordered'), li(0, 'c')];
      expect(read('<ul>\n<li>a\n<ol><li>b</li></ol>\n</li>\n<li>c</li>\n</ul>')).toEqual(blocks);
      expect(read('<ul><li><p>a</p></li><ol><li><p>b</p></li></ol><li>c</li></ul>')).toEqual(blocks);
      expect(read('<li>a</li>')).toEqual([li(0, 'a')]);
      expect(read('<ul><li></li><li><br></li></ul>')).toEqual([li(0, ''), li(0, '')]);
      expect(read('<ul><li>a<ul><li>b</li></ul>c</li></ul>')).toEqual([li(0, 'a'), li(1, 'b'), li(0, 'c')]);
      expect(read('<ul><li>'.repeat(10) + 'a').pop()).toEqual(li(7, 'a'));
      expect(texts('<ul><li>a</li><li>b</li></ul>', article)).toEqual(['a', 'b']);
    });

    it('should keep the blocks of an item in the item', () => {
      expect(read('<ul><li><p>a<br></p><p><br></p><h1>b</h1></li></ul>')).toEqual([li(0, 'a\n\nb')]);
    });

    it('should read line breaks', () => {
      expect(read('<p>a <br> b<br></p><p><br></p><p>c<br><br></p>')).toEqual([p('a\nb'), p(), p('c\n')]);
      expect(texts('<p>a</p><br><p>b</p><br class="Apple-interchange-newline">')).toEqual(['a', '', 'b']);
    });

    it('should collapse white space', () => {
      expect(read('<p>\n  a \n\t b <b> c</b> </p>\n<p>d\u00a0 e</p>')).toEqual([p('a b ', run('c', bold)), p('d\u00a0 e')]);
      expect(texts('<pre>\n a\n\tb  c\n</pre>')).toEqual([' a\n\tb  c']);
      expect(texts('<p><span style="white-space: pre-wrap">a  </span>b</p>')).toEqual(['a  b']);
      expect(texts('<pre><span style="white-space: normal">a  b</span></pre>')).toEqual(['a b']);
    });

    it('should read styles', () => {
      expect(read('<b style="font-weight:normal" id="docs-internal-guid-1"><p><span style="font-weight:700">a</span>' +
        '<span style="font-weight:400;font-style:italic">b</span><span style="text-decoration:underline">c</span></p></b>'))
        .toEqual([p(run('a', bold), run('b', { italic: 'true' }), run('c', { underline: 'true' }))]);
      expect(read('<p style="font-weight:bold">a<span style="font-weight:normal">b</span></p>')).toEqual([p(run('a', bold), 'b')]);
      expect(read('<u>a<span style="text-decoration:none">b</span></u><u style="text-decoration:none">c</u>'))
        .toEqual([p(run('ab', { underline: 'true' }), 'c')]);
      expect(read('<h1>t</h1><p style="font-weight:bold">a</p>', article)[1].inlines).toEqual([run('a')]);
    });

    it('should read a row of a table as a block', () => {
      expect(texts('<table>\n<tr>\n<th>a</th>\n<th> b </th></tr><tr><td><p>c</p><p>d</p></td><td></td><td>e</td></tr>' +
        '<tr><td></td><td></td></tr></table>')).toEqual(['a\tb', 'c d\t\te']);
      expect(read('<table><tr><td><h1>a</h1><ul><li>b</li></ul></td></tr></table>')).toEqual([h('1', 'a'), li(0, 'b')]);
    });

    it('should keep white space that toHTML wrote', () => {
      const blocks = [p(' a  b '), p('\n\ta \n'), li(0, '  '), p('a', run(' ', bold), 'b')];
      expect(read(write(...blocks))).toEqual(blocks);
    });
  });

  describe('attributes', () => {
    const schema = new Schema({
      name: 'attrs',
      version: 1,
      defaultBlock: 'paragraph',
      blocks: {
        paragraph: {
          tag: 'p',
          attrs: { align: { default: 'left', validate: (value) => /^(?:left|right)$/.test(value) }, note: { default: '' } },
          parse: [{ match: 'p', attrs: (node) => ({ align: node.style.textAlign || 'left' }) }],
        },
        heading: { ...basicSchema.spec.blocks.heading, marks: [] },
        box: { tag: ({ kind }) => kind === 'note' ? 'aside' : 'section', attrs: { kind: { default: 'plain' } } },
        item: {
          tag: 'div',
          isListItem: true,
          attrs: { ...basicSchema.spec.blocks.listItem.attrs, isDone: { default: 'false' } },
        },
      },
      marks: { color: { tag: 'span', validate: (value) => /^#\d+$/.test(value) } },
    });

    it('should write those that the element does not tell, and read them', () => {
      const blocks = [
        block('paragraph', { align: 'right', note: '"<' }, run('a', { color: '#1' }), 'b'),
        block('paragraph', { align: 'left', note: '' }, 'c'),
        block('heading', { level: '2' }, 'd'),
        block('box', { kind: 'note' }, 'e'),
        block('item', { kind: 'ordered', level: '1', isDone: 'true' }, 'f'),
      ];
      const html = toHTML(schema, { blocks });
      expect(html).toBe('<p data-align="right" data-note="&quot;&lt;"><span data-color="#1">a</span>b</p><p>c</p><h2>d</h2>' +
        '<aside data-kind="note">e</aside><ul><li style="list-style-type: none"><ol><li data-isDone="true">f</li></ol></li></ul>');
      expect(read(html, schema)).toEqual(blocks);
    });

    it('should use the rule if a value is not valid', () => {
      expect(read('<p style="text-align: right" data-align="x">a <span data-color="red">b</span><span>c</span></p>', schema))
        .toEqual([block('paragraph', { align: 'right', note: '' }, 'a bc')]);
      expect(read('<ul><li data-level="5" data-kind="ordered">a</li></ul>')).toEqual([li(0, 'a')]);
    });
  });

  it('should read a part of a document without a first block', () => {
    const readPart = (html) => fromHTML(article, html, { isFragment: true }).blocks;
    expect(readPart('<p>a<b>b</b></p>')).toEqual([p('a', run('b', { strong: 'true' }))]);
    expect(readPart('<h1>a</h1>')).toEqual([p('a')]);
    expect(readPart(' <p></p>')).toEqual([]);
    expect(readPart('<p><br></p>')).toEqual([p()]);
    expect(fromText(article, 'a\nb', { isFragment: true }).blocks).toEqual([p('a'), p('b')]);
    expect(fromText(article, '', { isFragment: true }).blocks).toEqual([]);
  });

  it('should convert text', () => {
    const doc = fromText(basicSchema, 'a\r\n\n b');
    expect(doc.blocks).toEqual([p('a'), p(), p(' b')]);
    expect(toText(doc)).toBe('a\n\n b');
    expect(fromText(article, 'a\nb').blocks.map(({ type }) => type)).toEqual(['title', 'paragraph']);
  });

  it('should slice a document', () => {
    const doc = { blocks: [h('1', 'abc'), p('d', run('ef', bold)), li(0, 'ghi')] };
    const slice = (anchor, head) => sliceDoc(doc, {
      anchor: { block: anchor[0], offset: anchor[1] },
      head: { block: head[0], offset: head[1] },
    }).blocks;
    expect(slice([2, 1], [0, 2])).toEqual([h('1', 'c'), doc.blocks[1], li(0, 'g')]);
    expect(slice([1, 0], [1, 2])).toEqual([p('d', run('e', bold))]);
    expect(slice([1, 1], [1, 1])).toEqual([p()]);
  });
});
