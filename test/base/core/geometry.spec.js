import { afterEach, describe, it, expect } from 'vitest';
import $ from 'jquery';
import * as geometry from '@summernote/core/geometry';
import { hide, show } from '@summernote/core/css';

const content = '<div style="width: 900px; height: 900px"></div>';
const cases = {
  'a block': '<div style="width: 80px; height: 30.5px; padding: 3px 4px; border: 2px solid; margin: 5px 6px"></div>',
  'a border box': '<div style="box-sizing: border-box; width: 80px; height: 30.5px; padding: 3px 4px; border: 2px solid; margin: 5px"></div>',
  'a block without a size': '<div style="padding: 3px; border: 1px solid">text</div>',
  'a scrolling block': `<div style="overflow: scroll; width: 80px; height: 60px; padding: 3px; border: 1px solid">${content}</div>`,
  'a scrolling border box': `<div style="overflow: scroll; box-sizing: border-box; width: 80px; height: 60px; padding: 3px; border: 1px solid">${content}</div>`,
  'an inline element': '<span style="padding: 3px; border: 1px solid">text</span>',
  'a transformed block': '<div style="width: 80px; height: 30px; transform: scale(2)"></div>',
  'a hidden block': '<div style="display: none; width: 80px; padding: 3px; border: 1px solid">text</div>',
  'a hidden block in percent': '<div style="display: none; width: 50%; height: 20px"></div>',
  'a block without height': '<div></div>',
};

describe('base:core.geometry', () => {
  afterEach(() => {
    $('body').empty();
  });

  const create = (markup, isHiddenInside) => {
    const $box = $('<div style="position: relative; width: 400px; padding-top: 7px"></div>').appendTo('body');
    return $(markup).appendTo(isHiddenInside ? $box.hide() : $box);
  };

  describe.each(Object.entries(cases))('%s', (name, markup) => {
    it.each([[false], [true]])('should be measured like jQuery does (in a hidden parent: %s)', (isHiddenInside) => {
      const $node = create(markup, isHiddenInside);
      const before = $node[0].style.cssText;
      expect({
        width: geometry.widthOf($node[0]),
        height: geometry.heightOf($node[0]),
        innerHeight: geometry.innerHeightOf($node[0]),
        outerWidth: geometry.outerWidthOf($node[0]),
        outerHeight: geometry.outerHeightOf($node[0]),
        withMargin: geometry.outerHeightOf($node[0], true),
        offset: geometry.offsetOf($node[0]),
        isVisible: geometry.isVisible($node[0]),
      }).toEqual({
        width: $node.width(),
        height: $node.height(),
        innerHeight: $node.innerHeight(),
        outerWidth: $node.outerWidth(),
        outerHeight: $node.outerHeight(),
        withMargin: $node.outerHeight(true),
        offset: $node.offset(),
        isVisible: $node.is(':visible'),
      });
      expect($node[0].style.cssText).toBe(before);
    });

    it.each([[50], ['50'], ['50px'], [2], ['50%'], ['4em'], ['auto'], [''], [0],
      ['+=30'], ['-=5'], ['-=5000'], ['12e1'], ['1e2px'],
      ['+=1e1'], ['-=1e1px'], ['+=-5'], ['-=+5'], ['+=5.']])('should be resized to %o like jQuery does', (value) => {
      if (name === 'an inline element' && value === '50%') {
        return; // has no width: jQuery writes 42%, which means nothing
      }
      const $expected = create(markup);
      [['setWidth', 'width'], ['setHeight', 'height'], ['setOuterWidth', 'outerWidth'], ['setOuterHeight', 'outerHeight']]
        .forEach(([set, method]) => {
          const [node, $wanted] = [create(markup)[0], $expected.clone().appendTo($expected.parent())];
          geometry[set](node, value);
          $wanted[method](value);
          expect(node.outerHTML, method).toBe($wanted[0].outerHTML);
        });
    });
  });

  it('should be resized by other units', () => {
    const $node = $('<div style="font-size: 20px; width: 80px; padding: 3px"></div>').appendTo('body');
    geometry.setWidth($node[0], '+=2em');
    expect($node.width()).toBeCloseTo(120, 1);
    geometry.setOuterWidth($node[0], '-=1em');
    expect($node.outerWidth()).toBeCloseTo(100, 1);
  });

  it('should measure a detached element like jQuery does', () => {
    const $node = $('<p style="width: 50px; height: 20px"></p>');
    expect(geometry.widthOf($node[0])).toBe($node.width());
    expect(geometry.heightOf($node[0])).toBe($node.height());
    expect(geometry.offsetOf($node[0])).toEqual($node.offset());
  });

  it.each([
    ['<div></div>'], ['<div style="display: flex"></div>'], ['<div style="display: none"></div>'], ['<span></span>'],
    ['<div class="hidden-by-css"></div>'], ['<span class="hidden-by-css"></span>'], ['<div class="hidden-by-css" style="display: grid"></div>'],
  ])('should hide and show %s like jQuery does', (markup) => {
    $('<style>.hidden-by-css { display: none }</style>').appendTo('body');
    const [$node, $expected] = [$(markup).appendTo('body'), $(markup).appendTo('body')];
    const display = () => expect($node[0].style.display).toBe($expected[0].style.display);
    show($node[0]);
    $expected.show();
    display();
    [hide, hide, show, show].forEach((change) => {
      change($node[0]);
      $expected[change.name]();
      display();
    });
  });
});
