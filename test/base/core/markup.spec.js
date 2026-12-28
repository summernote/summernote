import { afterEach, describe, it, expect } from 'vitest';
import $ from 'jquery';
import { createElementFrom, parseMarkup } from '@summernote/core/markup';
import range from '@summernote/core/range';

describe('base:core.markup', () => {
  const htmlOf = (fragment) => {
    const box = document.createElement('div');
    box.append(fragment);
    return box.innerHTML;
  };

  afterEach(() => {
    $('body').empty();
    delete window.isRun;
  });

  // .html() of jQuery is what parsed it before
  it.each([
    '',
    'text',
    ' a <b>b</b> <!--c--> ',
    '<p>a</p>text<p>b</p>',
    '<p>a<div>b</div></p>',
    '<tr><td>a</td></tr><tr><td>b</td></tr>',
    '<tbody><tr><td>a</td></tr></tbody>',
    '<td>a</td><td>b</td>',
    '<th>a</th>',
    '<caption>a</caption>',
    '<colgroup><col></colgroup>',
    '<col>',
    '<li>a</li><li>b</li>',
    '<option>a</option>',
    '<table><tr><td>a</table>',
    '<p>a</p><tr><td>b</td></tr>',
    '<x-a>a</x-a><svg><path d="M0 0"/></svg>',
    '<style>b { color: red }</style><b>a</b>',
    '<template><tr><td>a</td></tr></template>',
    '<b>a<p>b</b>c</p>&lt;&nbsp;&amp;',
    '<p>a</p><noscript><p>b</noscript><p>c</p>',
    '<noscript><p title="</noscript><img alt=a>"></noscript>b',
    '</template>a</template><b>b</b>',
    '<p>a</template>b',
    '<p>a</template><p>b</p><img alt="a">',
    '<template>a</template></template><p>b</p>',
    '<tr><td><template><p>a</p></template></td></tr>',
    '<textarea>a',
    '<!--a',
    '<b>a',
  ])('should parse %s like jQuery', (markup) => {
    expect(htmlOf(parseMarkup(markup))).toBe($('<div></div>').html(markup).html());
  });

  it('should create nodes of the page', () => {
    const element = createElementFrom(' <p class="a"><br></p>');
    expect(element.ownerDocument).toBe(document);
    expect(element.outerHTML).toBe('<p class="a"><br></p>');
  });

  it('should not run what is in a <noscript>', async() => {
    const editable = $('<div class="note-editable"><p>a</p></div>').appendTo('body')[0];
    range.create(editable.firstChild.firstChild, 1).pasteHTML('<noscript><img src="data:x" onerror="window.isRun = true"></noscript>b');
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(editable.querySelector('noscript').childNodes).toHaveLength(1);
    expect(window.isRun).toBe(undefined);
  });

  it('should not run scripts', () => {
    const editable = $('<div class="note-editable"><p>a</p></div>').appendTo('body')[0];
    range.create(editable.firstChild.firstChild, 1).pasteHTML('<script>window.isRun = true</script>b');
    expect(editable.querySelector('script')).not.toBe(null);
    expect(window.isRun).toBe(undefined);
  });
});
