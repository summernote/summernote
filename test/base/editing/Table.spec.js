/**
 * Table.spec.js
 * (c) 2015~ Summernote Team
 * summernote may be freely distributed under the MIT license./
 */
import { describe, it, expect } from 'vitest';
import $ from 'jquery';
import range from '@summernote/core/range';
import Table from '@summernote/core/editing/Table';

describe('base:editing.Table', () => {
  var table = new Table();
  describe('tab', () => {
    it('should move between the cells only when the table has a head', () => {
      const $cont = $('<div class="note-editable"><table><tbody><tr><td>a</td></tr></tbody><thead><tr><th>b</th></tr></thead></table></div>');
      $cont.appendTo('body');
      const td = $cont.find('td')[0];
      const th = $cont.find('th')[0];

      table.tab(range.create(td.firstChild, 0));
      expect(document.getSelection().anchorNode).toBe(th);

      table.tab(range.create(th.firstChild, 0), true);
      expect(document.getSelection().anchorNode).toBe(td);
      $cont.remove();
    });
  });

  describe('tableWorker', () => {
    it('should create simple 1x1 table', () => {
      var resultTable = table.createTable(1, 1);
      expect(1).to.deep.equal(resultTable.rows.length);
      expect(1).to.deep.equal(resultTable.rows[0].cells.length);
    });

    it.each([
      [' table  striped table ', 'table striped'], [['table', 'striped'], 'table striped'], [() => 'table striped', 'table striped'],
    ])('should give the table the class names %j', (tableClassName, expected) => {
      expect(table.createTable(2, 1, { tableClassName }).outerHTML)
        .toBe(`<table class="${expected}"><tbody><tr><td><br></td><td><br></td></tr></tbody></table>`);
    });

    it('should delete simple 1x1 table', () => {
      var $cont = $('<div class="note-editable"><table><tr><td>content</td></tr></table></div>');
      var $cell = $cont.find('td');
      var rng = range.create($cell[0].firstChild, 1);
      table.deleteTable(rng);
      expect('').to.deep.equal($cont.html());
    });

    it('should copy attributes as they are, not as markup', () => {
      const attributes = {
        style: 'font-family: "Times New Roman";',
        title: `'><img src="data:image/png," onerror="alert(1)"> &amp; "`,
      };
      const add = {
        row: (rng) => table.addRow(rng, 'bottom'),
        column: (rng) => table.addCol(rng, 'right'),
      };

      Object.keys(add).forEach((name) => {
        const $cont = $('<div class="note-editable"><table><tr><td>content</td></tr></table></div>');
        const $cell = $cont.find('td').attr(attributes);
        add[name](range.create($cell[0].firstChild, 1));

        const $added = $cont.find('td').last();
        expect($cont.find('td'), name).toHaveLength(2);
        expect($added.attr('title'), name).toBe(attributes.title);
        expect($added.attr('style'), name).toBe(attributes.style);
        expect($cont.find('img'), name).toHaveLength(0);
      });
    });

    it('should add simple row to table on top', () => {
      var $cont = $('<div class="note-editable"><table><tr><td>content</td></tr></table></div>');
      var $cell = $cont.find('td');
      var rng = range.create($cell[0].firstChild, 1);
      table.addRow(rng, 'top');
      expect('<table><tbody><tr><td><br></td></tr><tr><td>content</td></tr></tbody></table>').to.equalsIgnoreCase(
        $cont.html(),
      );
    });

    it('should add simple row to table on bottom', () => {
      var $cont = $('<div class="note-editable"><table><tr><td>content</td></tr></table></div>');
      var $cell = $cont.find('td');
      var rng = range.create($cell[0].firstChild, 1);
      table.addRow(rng, 'bottom');
      expect('<table><tbody><tr><td>content</td></tr><tr><td><br></td></tr></tbody></table>').to.equalsIgnoreCase(
        $cont.html(),
      );
    });

    it('should add simple row to table on top between two rows', () => {
      var htmlContent =
        '<div class="note-editable"><table><tr><td>content1</td></tr><tr><td id="td2">content2</td></tr></table></div>';
      var $cont = $(htmlContent);
      var $cell = $cont.find('#td2');
      var rng = range.create($cell[0].firstChild, 1);
      table.addRow(rng, 'top');
      var resultTable = $('<table><tbody><tr><td>content1</td></tr></tbody></table>');
      $(resultTable).append('<tr><td><br/></td></tr>');
      $(resultTable).append('<tr><td id="td2">content2</td></tr>');
      var expectedResult = '<table>' + $(resultTable).html() + '</table>';
      expect(expectedResult).to.equalsIgnoreCase($cont.html());
    });

    it('should add simple row to table on bottom between two rows', () => {
      var baseTable = $('<table><tbody><tr><td id="td1">content1</td></tr></tbody></table>');
      $(baseTable).append('<tr><td id="td2">content2</td></tr>');
      var htmlContent = '<div class="note-editable"><table>' + $(baseTable).html() + '</table></div>';
      var $cont = $(htmlContent);
      var $cell = $cont.find('#td1');
      var rng = range.create($cell[0].firstChild, 1);
      table.addRow(rng, 'bottom');

      var resultTable = $('<table><tbody><tr><td id="td1">content1</td></tr></tbody></table>');
      $(resultTable).append('<tr><td><br/></td></tr>');
      $(resultTable).append('<tr><td id="td2">content2</td></tr>');
      var expectedResult = '<table>' + $(resultTable).html() + '</table>';

      expect(expectedResult).to.equalsIgnoreCase($cont.html());
    });

    it('should add simple col to table on left between two cols', () => {
      var baseTable = $('<table><tbody></tbody></table>');
      var baseTr = '<tr><td id="td1">content1</td><td id="td2">content2</td></tr>';
      baseTable.append(baseTr);
      var htmlContent = '<div class="note-editable"><table>' + $(baseTable).html() + '</table></div>';
      var $cont = $(htmlContent);
      var $cell = $cont.find('#td2');
      var rng = range.create($cell[0].firstChild, 1);
      table.addCol(rng, 'left');

      var resultTable = $('<table><tbody></tbody></table>');
      $(resultTable).append('<tr><td id="td1">content1</td><td><br/></td><td id="td2">content2</td></tr>');
      var expectedResult = '<table>' + $(resultTable).html() + '</table>';

      expect(expectedResult).to.equalsIgnoreCase($cont.html());
    });

    it('should add simple col to table on right between two cols', () => {
      var baseTable = $('<table><tbody></tbody></table>');
      var baseTr = '<tr><td id="td1">content1</td><td id="td2">content2</td></tr>';
      baseTable.append(baseTr);
      var htmlContent = '<div class="note-editable"><table>' + $(baseTable).html() + '</table></div>';
      var $cont = $(htmlContent);
      var $cell = $cont.find('#td1');
      var rng = range.create($cell[0].firstChild, 1);
      table.addCol(rng, 'right');

      var resultTable = $('<table><tbody></tbody></table>');
      $(resultTable).append('<tr><td id="td1">content1</td><td><br/></td><td id="td2">content2</td></tr>');
      var expectedResult = '<table>' + $(resultTable).html() + '</table>';

      expect(expectedResult).to.equalsIgnoreCase($cont.html());
    });

    it('should delete row to table between two other rows', () => {
      var baseTable = $('<table><tbody></tbody></table>');
      var baseTr = '<tr><td id="td1">content1</td></tr>';
      baseTr += '<td id="td2">content2</td></tr>';
      baseTr += '<td id="td3">content3</td></tr>';
      baseTable.append(baseTr);
      var htmlContent = '<div class="note-editable"><table>' + $(baseTable).html() + '</table></div>';
      var $cont = $(htmlContent);
      var $cell = $cont.find('#td2');
      var rng = range.create($cell[0].firstChild, 1);
      table.deleteRow(rng);

      var resultTable = $('<table><tbody></tbody></table>');
      $(resultTable).append('<tr><td id="td1">content1</td></tr><tr><td id="td3">content3</td></tr>');
      var expectedResult = '<table>' + $(resultTable).html() + '</table>';

      expect(expectedResult).to.equalsIgnoreCase($cont.html());
    });

    it('should delete col to table between two other cols', () => {
      var baseTable = $('<table><tbody></tbody></table>');
      var baseTr = '<tr><td id="td1">content1</td><td id="td2">content2</td><td id="td3">content3</td></tr>';
      baseTable.append(baseTr);
      var htmlContent = '<div class="note-editable"><table>' + $(baseTable).html() + '</table></div>';
      var $cont = $(htmlContent);
      var $cell = $cont.find('#td2');
      var rng = range.create($cell[0].firstChild, 1);
      table.deleteCol(rng);

      var resultTable = $('<table><tbody></tbody></table>');
      $(resultTable).append('<tr><td id="td1">content1</td><td id="td3">content3</td></tr>');
      var expectedResult = '<table>' + $(resultTable).html() + '</table>';

      expect(expectedResult).to.equalsIgnoreCase($cont.html());
    });

    it('should delete first col to table with colspan in column with colspan', () => {
      var baseTable = $('<table><tbody></tbody></table> ');
      var baseTr1 = '<tr><td colspan="2" id="tr1td1">Col1-Span</td><td id="tr1td2">Col2</td></tr>';
      var baseTr2 = '<tr><td id="tr2td1">Col1</td><td id="tr2td2">Col2</td><td id="tr2td3">Col3</td></tr>';
      baseTable.append(baseTr1);
      baseTable.append(baseTr2);
      var htmlContent = '<div class="note-editable"><table>' + $(baseTable).html() + '</table></div>';
      var $cont = $(htmlContent);

      var $cell = $cont.find('#tr1td1');
      var rng = range.create($cell[0].firstChild, 1);
      table.deleteCol(rng);

      var resultTable = $('<table><tbody></tbody></table> ');
      var resultTr1 = '<tr><td id="tr1td1"></td><td id="tr1td2">Col2</td></tr>';
      var resultTr2 = '<tr><td id="tr2td2">Col2</td><td id="tr2td3">Col3</td></tr>';
      resultTable.append(resultTr1);
      resultTable.append(resultTr2);
      var expectedResult = '<table>' + $(resultTable).html() + '</table>';

      expect(expectedResult).to.equalsIgnoreCase($cont.html());
    });

    it('should delete second col to table with colspan in column', () => {
      var baseTable = $('<table><tbody></tbody></table> ');
      var baseTr1 = '<tr><td colspan="2" id="tr1td1">Col1-Span</td><td id="tr1td2">Col2</td></tr>';
      var baseTr2 = '<tr><td id="tr2td1">Col1</td><td id="tr2td2">Col2</td><td id="tr2td3">Col3</td></tr>';
      baseTable.append(baseTr1);
      baseTable.append(baseTr2);
      var htmlContent = '<div class="note-editable"><table>' + $(baseTable).html() + '</table></div>';
      var $cont = $(htmlContent);

      var $cell = $cont.find('#tr2td2');
      var rng = range.create($cell[0].firstChild, 1);
      table.deleteCol(rng);

      var resultTable = $('<table><tbody></tbody></table> ');
      var resultTr1 = '<tr><td id="tr1td1">Col1-Span</td><td id="tr1td2">Col2</td></tr>';
      var resultTr2 = '<tr><td id="tr2td1">Col1</td><td id="tr2td3">Col3</td></tr>';
      resultTable.append(resultTr1);
      resultTable.append(resultTr2);
      var expectedResult = '<table>' + $(resultTable).html() + '</table>';

      expect(expectedResult).to.equalsIgnoreCase($cont.html());
    });

    it('should delete second col to table with colspan in 3 columns', () => {
      var baseTable = $('<table><tbody></tbody></table> ');
      var baseTr1 = '<tr><td colspan="3" id="tr1td1">Col1-Span</td><td id="tr1td4">Col4</td></tr>';
      var baseTr2 =
        '<tr><td id="tr2td1">Col1</td><td id="tr2td2">Col2</td><td id="tr2td3">Col3</td><td id="tr2td4">Col4</td></tr>';
      baseTable.append(baseTr1);
      baseTable.append(baseTr2);
      var htmlContent = '<div class="note-editable"><table>' + $(baseTable).html() + '</table></div>';
      var $cont = $(htmlContent);

      var $cell = $cont.find('#tr2td2');
      var rng = range.create($cell[0].firstChild, 1);
      table.deleteCol(rng);

      var resultTable = $('<table><tbody></tbody></table> ');
      var resultTr1 = '<tr><td colspan="2" id="tr1td1">Col1-Span</td><td id="tr1td4">Col4</td></tr>';
      var resultTr2 = '<tr><td id="tr2td1">Col1</td><td id="tr2td3">Col3</td><td id="tr2td4">Col4</td></tr>';
      resultTable.append(resultTr1);
      resultTable.append(resultTr2);
      var expectedResult = '<table>' + $(resultTable).html() + '</table>';

      expect(expectedResult).to.equalsIgnoreCase($cont.html());
    });

    it('should delete first row to table with rowspan in line with rowspan', () => {
      var baseTable = $('<table><tbody></tbody></table>');
      var baseTr1 = '<tr><td class="test" rowspan="2" id="tr1td1">Row1-Span</td><td id="tr1td2">Col2</td></tr>';
      var baseTr2 = '<tr><td id="tr2td2">Col2</td></tr>';
      var baseTr3 = '<tr><td id="tr3td1">Col1</td><td id="tr3td2">Col2</td></tr>';
      baseTable.append(baseTr1);
      baseTable.append(baseTr2);
      baseTable.append(baseTr3);
      var htmlContent = '<div class="note-editable"><table>' + $(baseTable).html() + '</table></div>';
      var $cont = $(htmlContent);

      var $cell = $cont.find('#tr1td1');
      var rng = range.create($cell[0].firstChild, 1);
      table.deleteRow(rng);

      var resultTable = $('<table><tbody></tbody></table> ');
      var resultTr1AndTr2 = '<tr><td class="test" id="tr1td1"></td><td id="tr2td2">Col2</td></tr>';
      var resultTr3 = '<tr><td id="tr3td1">Col1</td><td id="tr3td2">Col2</td></tr>';
      resultTable.append(resultTr1AndTr2);
      resultTable.append(resultTr3);
      var expectedResult = '<table>' + $(resultTable).html() + '</table>';

      expect(expectedResult).to.equalsIgnoreCase($cont.html());
    });

    it('should delete second row to table with rowspan in line without rowspan', () => {
      var baseTable = $('<table><tbody></tbody></table>');
      var baseTr1 = '<tr><td rowspan="3" id="tr1td1">Row1-Span</td><td id="tr1td2">Col2</td></tr>';
      var baseTr2 = '<tr><td id="tr2td2">Col2</td></tr>';
      var baseTr3 = '<tr><td id="tr3td2">Col2</td></tr>';
      var baseTr4 = '<tr><td id="tr4td1">Col1</td><td id="tr4td2">Col2</td></tr>';
      baseTable.append(baseTr1);
      baseTable.append(baseTr2);
      baseTable.append(baseTr3);
      baseTable.append(baseTr4);
      var htmlContent = '<div class="note-editable"><table>' + $(baseTable).html() + '</table></div>';
      var $cont = $(htmlContent);

      var $cell = $cont.find('#tr2td2');
      var rng = range.create($cell[0].firstChild, 1);
      table.deleteRow(rng);

      var resultTable = $('<table><tbody></tbody></table>');
      var resultTr1 = '<tr><td rowspan="2" id="tr1td1">Row1-Span</td><td id="tr1td2">Col2</td></tr>';
      var resultTr3 = '<tr><td id="tr3td2">Col2</td></tr>';
      var resultTr4 = '<tr><td id="tr4td1">Col1</td><td id="tr4td2">Col2</td></tr>';
      resultTable.append(resultTr1);
      resultTable.append(resultTr3);
      resultTable.append(resultTr4);
      var expectedResult = '<table>' + $(resultTable).html() + '</table>';

      expect(expectedResult).to.equalsIgnoreCase($cont.html());
    });

    it('should delete second col to table with rowspan in 2 rows', () => {
      var baseTable = $('<table><tbody></tbody></table> ');
      var baseTr1 = '<tr><td rowspan="2" id="tr1td1">Col1-Span</td><td id="tr1td2">Col2</td></tr>';
      var baseTr2 = '<tr><td id="tr2td2">Col2</td></tr>';
      var baseTr3 = '<tr><td id="tr3td1">Col1</td><td id="tr3td2">Col2</td></tr>';
      baseTable.append(baseTr1);
      baseTable.append(baseTr2);
      baseTable.append(baseTr3);
      var htmlContent = '<div class="note-editable"><table>' + $(baseTable).html() + '</table></div>';
      var $cont = $(htmlContent);

      var $cell = $cont.find('#tr1td2');
      var rng = range.create($cell[0].firstChild, 1);
      table.deleteCol(rng);

      var resultTable = $('<table><tbody></tbody></table> ');
      var resultTr1 = '<tr><td rowspan="2" id="tr1td1">Col1-Span</td></tr>';
      var resultTr2 = '<tr></tr>';
      var resultTr3 = '<tr><td id="tr3td1">Col1</td></tr>';
      resultTable.append(resultTr1);
      resultTable.append(resultTr2);
      resultTable.append(resultTr3);
      var expectedResult = '<table>' + $(resultTable).html() + '</table>';

      expect(expectedResult).to.equalsIgnoreCase($cont.html());
    });

    it('should delete second col to table with rowspan in 2 rows on second row', () => {
      var baseTable = $('<table><tbody></tbody></table> ');
      var baseTr1 = '<tr><td rowspan="2" id="tr1td1">Col1-Span</td><td id="tr1td2">Col2</td></tr>';
      var baseTr2 = '<tr><td id="tr2td2">Col2</td></tr>';
      var baseTr3 = '<tr><td id="tr3td1">Col1</td><td id="tr3td2">Col2</td></tr>';
      baseTable.append(baseTr1);
      baseTable.append(baseTr2);
      baseTable.append(baseTr3);
      var htmlContent = '<div class="note-editable"><table>' + $(baseTable).html() + '</table></div>';
      var $cont = $(htmlContent);

      var $cell = $cont.find('#tr2td2');
      var rng = range.create($cell[0].firstChild, 1);
      table.deleteCol(rng);

      var resultTable = $('<table><tbody></tbody></table> ');
      var resultTr1 = '<tr><td rowspan="2" id="tr1td1">Col1-Span</td></tr>';
      var resultTr2 = '<tr></tr>';
      var resultTr3 = '<tr><td id="tr3td1">Col1</td></tr>';
      resultTable.append(resultTr1);
      resultTable.append(resultTr2);
      resultTable.append(resultTr3);
      var expectedResult = '<table>' + $(resultTable).html() + '</table>';

      expect(expectedResult).to.equalsIgnoreCase($cont.html());
    });

    it('should add row on bottom rowspan cell.', () => {
      var baseTable = $('<table><tbody></tbody></table> ');
      var baseTr1 = '<tr><td rowspan="2" id="tr1td1">Col1-Span</td><td id="tr1td2">Col2</td></tr>';
      var baseTr2 = '<tr><td id="tr2td2">Col2</td></tr>';
      var baseTr3 = '<tr><td id="tr3td1">Col1</td><td id="tr3td2">Col2</td></tr>';
      baseTable.append(baseTr1);
      baseTable.append(baseTr2);
      baseTable.append(baseTr3);
      var htmlContent = '<div class="note-editable"><table>' + $(baseTable).html() + '</table></div>';
      var $cont = $(htmlContent);

      var $cell = $cont.find('#tr2td2');
      var rng = range.create($cell[0].firstChild, 1);
      table.addRow(rng);

      var resultTable = $('<table><tbody></tbody></table> ');
      var resultTr1 = '<tr><td rowspan="3" id="tr1td1">Col1-Span</td><td id="tr1td2">Col2</td></tr>';
      var resultTr2 = '<tr><td id="tr2td2">Col2</td></tr>';
      var resultTr3 = '<tr><td><br></td></tr>';
      var resultTr4 = '<tr><td id="tr3td1">Col1</td><td id="tr3td2">Col2</td></tr>';
      resultTable.append(resultTr1);
      resultTable.append(resultTr2);
      resultTable.append(resultTr3);
      resultTable.append(resultTr4);
      var expectedResult = '<table>' + $(resultTable).html() + '</table>';

      expect(expectedResult).to.equalsIgnoreCase($cont.html());
    });

    it('should add row on bottom colspan cell.', () => {
      var baseTable = $('<table><tbody></tbody></table> ');
      var baseTr1 = '<tr><td colspan="2" id="tr1td1">Col1-Span</td></tr>';
      var baseTr2 = '<tr><td id="tr2td1">Col1</td><td id="tr2td2">Col2</td></tr>';
      var baseTr3 = '<tr><td id="tr3td1">Col1</td><td id="tr3td2">Col2</td></tr>';
      baseTable.append(baseTr1);
      baseTable.append(baseTr2);
      baseTable.append(baseTr3);
      var htmlContent = '<div class="note-editable"><table>' + $(baseTable).html() + '</table></div>';
      var $cont = $(htmlContent);

      var $cell = $cont.find('#tr1td1');
      var rng = range.create($cell[0].firstChild, 1);
      table.addRow(rng, 'bottom');

      var resultTable = $('<table><tbody></tbody></table> ');
      var resultTr1 = '<tr><td colspan="2" id="tr1td1">Col1-Span</td></tr>';
      var resultTr2 = '<tr><td colspan="2"><br></td></tr>';
      var resultTr3 = '<tr><td id="tr2td1">Col1</td><td id="tr2td2">Col2</td></tr>';
      var resultTr4 = '<tr><td id="tr3td1">Col1</td><td id="tr3td2">Col2</td></tr>';
      resultTable.append(resultTr1);
      resultTable.append(resultTr2);
      resultTable.append(resultTr3);
      resultTable.append(resultTr4);
      var expectedResult = '<table>' + $(resultTable).html() + '</table>';

      expect(expectedResult).to.equalsIgnoreCase($cont.html());
    });

    it('should add row above rowspan cell.', () => {
      var baseTable = $('<table><tbody></tbody></table> ');
      var baseTr1 = '<tr><td rowspan="2" id="tr1td1">Col1-Span</td><td id="tr1td2">Col2</td></tr>';
      var baseTr2 = '<tr><td id="tr2td2">Col1</td></tr>';
      var baseTr3 = '<tr><td id="tr3td1">Col1</td><td id="tr3td2">Col2</td></tr>';
      baseTable.append(baseTr1);
      baseTable.append(baseTr2);
      baseTable.append(baseTr3);
      var htmlContent = '<div class="note-editable"><table>' + $(baseTable).html() + '</table></div>';
      var $cont = $(htmlContent);

      var $cell = $cont.find('#tr1td1');
      var rng = range.create($cell[0].firstChild, 1);
      table.addRow(rng, 'top');

      var resultTable = $('<table><tbody></tbody></table> ');
      var resultTr1 = '<tr><td><br></td><td><br></td></tr>';
      var resultTr2 = '<tr><td rowspan="2" id="tr1td1">Col1-Span</td><td id="tr1td2">Col2</td></tr>';
      var resultTr3 = '<tr><td id="tr2td2">Col1</td></tr>';
      var resultTr4 = '<tr><td id="tr3td1">Col1</td><td id="tr3td2">Col2</td></tr>';
      resultTable.append(resultTr1);
      resultTable.append(resultTr2);
      resultTable.append(resultTr3);
      resultTable.append(resultTr4);
      var expectedResult = '<table>' + $(resultTable).html() + '</table>';

      expect(expectedResult).to.equalsIgnoreCase($cont.html());
    });

    it('should add row on bottom rowspan cell and with aditional column.', () => {
      var baseTable = $('<table><tbody></tbody></table> ');
      var baseTr1 = '<tr><td rowspan="2" id="tr1td1">Col1-Span</td><td id="tr1td2">Col2</td></tr>';
      var baseTr2 = '<tr><td id="tr2td2">Col1</td></tr>';
      baseTable.append(baseTr1);
      baseTable.append(baseTr2);
      var htmlContent = '<div class="note-editable"><table>' + $(baseTable).html() + '</table></div>';
      var $cont = $(htmlContent);

      var $cell = $cont.find('#tr1td1');
      var rng = range.create($cell[0].firstChild, 1);
      table.addRow(rng, 'bottom');

      var resultTable = $('<table><tbody></tbody></table> ');
      var resultTr1 = '<tr><td rowspan="3" id="tr1td1">Col1-Span</td><td id="tr1td2">Col2</td></tr>';
      var resultTr2 = '<tr><td id="tr2td2">Col1</td></tr>';
      var resultTr3 = '<tr><td><br></td></tr>';
      resultTable.append(resultTr1);
      resultTable.append(resultTr2);
      resultTable.append(resultTr3);
      var expectedResult = '<table>' + $(resultTable).html() + '</table>';

      expect(expectedResult).to.equalsIgnoreCase($cont.html());
    });

    it('should add column on right having rowspan cell and with aditional column.', () => {
      var baseTable = $('<table><tbody></tbody></table> ');
      var baseTr1 = '<tr><td rowspan="2" id="tr1td1">Col1-Span</td><td id="tr1td2">Col2</td></tr>';
      var baseTr2 = '<tr><td id="tr2td2">Col1</td></tr>';
      baseTable.append(baseTr1);
      baseTable.append(baseTr2);
      var htmlContent = '<div class="note-editable"><table>' + $(baseTable).html() + '</table></div>';
      var $cont = $(htmlContent);

      var $cell = $cont.find('#tr1td2');
      var rng = range.create($cell[0].firstChild, 1);
      table.addCol(rng, 'right');

      var resultTable = $('<table><tbody></tbody></table> ');
      var resultTr1 = '<tr><td rowspan="2" id="tr1td1">Col1-Span</td><td id="tr1td2">Col2</td><td><br></td></tr>';
      var resultTr2 = '<tr><td id="tr2td2">Col1</td><td><br></td></tr>';
      resultTable.append(resultTr1);
      resultTable.append(resultTr2);
      var expectedResult = '<table>' + $(resultTable).html() + '</table>';

      expect(expectedResult).to.equalsIgnoreCase($cont.html());
    });

    it('should add column on right having rowspan cell and with aditional column with focus on rowspan column.', () => {
      var baseTable = $('<table><tbody></tbody></table> ');
      var baseTr1 = '<tr><td rowspan="2" id="tr1td1">Col1-Span</td><td id="tr1td2">Col2</td></tr>';
      var baseTr2 = '<tr><td id="tr2td2">Col1</td></tr>';
      baseTable.append(baseTr1);
      baseTable.append(baseTr2);
      var htmlContent = '<div class="note-editable"><table>' + $(baseTable).html() + '</table></div>';
      var $cont = $(htmlContent);

      var $cell = $cont.find('#tr1td1');
      var rng = range.create($cell[0].firstChild, 1);
      table.addCol(rng, 'right');

      var resultTable = $('<table><tbody></tbody></table> ');
      var resultTr1 =
        '<tr><td rowspan="2" id="tr1td1">Col1-Span</td><td rowspan="2"><br></td><td id="tr1td2">Col2</td></tr>';
      var resultTr2 = '<tr><td id="tr2td2">Col1</td></tr>';
      resultTable.append(resultTr1);
      resultTable.append(resultTr2);
      var expectedResult = '<table>' + $(resultTable).html() + '</table>';

      expect(expectedResult).to.equalsIgnoreCase($cont.html());
    });

    it('should remove column after colspan column.', () => {
      var baseTable = $('<table><tbody></tbody></table> ');
      var baseTr1 =
        '<tr><td id="tr1td1">Col1</td><td colspan="2" id="tr1td2">Col2-Span</td><td id="tr1td4">Col4</td></tr>';
      var baseTr2 =
        '<tr><td id="tr2td1">Col1</td><td id="tr2td2">Col2</td><td id="tr2td3">Col3</td><td id="tr2td4">Col4</td></tr>';
      baseTable.append(baseTr1);
      baseTable.append(baseTr2);
      var htmlContent = '<div class="note-editable"><table>' + $(baseTable).html() + '</table></div>';
      var $cont = $(htmlContent);

      var $cell = $cont.find('#tr1td4');
      var rng = range.create($cell[0].firstChild, 1);
      table.deleteCol(rng);

      var resultTable = $('<table><tbody></tbody></table> ');
      var resultTr1 = '<tr><td id="tr1td1">Col1</td><td colspan="2" id="tr1td2">Col2-Span</td></tr>';
      var resultTr2 = '<tr><td id="tr2td1">Col1</td><td id="tr2td2">Col2</td><td id="tr2td3">Col3</td></tr>';
      resultTable.append(resultTr1);
      resultTable.append(resultTr2);
      var expectedResult = '<table>' + $(resultTable).html() + '</table>';

      expect(expectedResult).to.equalsIgnoreCase($cont.html());
    });

    it('should remove column before colspan column.', () => {
      var baseTable = $('<table><tbody></tbody></table> ');
      var baseTr1 = '<tr><td id="tr1td1">TR1TD1</td><td id="tr1td2" colspan="2">TR1TD2-COLSPAN</td>';
      baseTr1 += '<td id="tr1td4">TR1TD4</td></tr>';
      var baseTr2 = '<tr><td id="tr2td1">TR2TD1</td><td id="tr2td2">TR2TD2</td><td id="tr2td3">TR2TD3</td>';
      baseTr2 += '<td id="tr2td4">TR2TD4</td></tr>';
      baseTable.append(baseTr1);
      baseTable.append(baseTr2);
      var htmlContent = '<div class="note-editable"><table>' + $(baseTable).html() + '</table></div>';
      var $cont = $(htmlContent);

      var $cell = $cont.find('#tr1td1');
      var rng = range.create($cell[0].firstChild, 1);
      table.deleteCol(rng);

      var resultTable = $('<table><tbody></tbody></table> ');
      var resultTr1 = '<tr><td id="tr1td2" colspan="2">TR1TD2-COLSPAN</td>';
      resultTr1 += '<td id="tr1td4">TR1TD4</td></tr>';
      var resultTr2 = '<tr><td id="tr2td2">TR2TD2</td><td id="tr2td3">TR2TD3</td><td id="tr2td4">TR2TD4</td></tr>';
      resultTable.append(resultTr1);
      resultTable.append(resultTr2);
      var expectedResult = '<table>' + $(resultTable).html() + '</table>';

      expect(expectedResult).to.equalsIgnoreCase($cont.html());
    });

    it('should add column before colspan column.', () => {
      var baseTable = $('<table><tbody></tbody></table> ');
      var baseTr1 = '<tr><td id="tr1td1">TR1TD1</td><td id="tr1td2">TR1TD2</td></tr>';
      var baseTr2 = '<tr><td id="tr2td1" colspan="2">TR2TD1</td></tr>';
      baseTable.append(baseTr1);
      baseTable.append(baseTr2);
      var htmlContent = '<div class="note-editable"><table>' + $(baseTable).html() + '</table></div>';
      var $cont = $(htmlContent);

      var $cell = $cont.find('#tr1td1');
      var rng = range.create($cell[0].firstChild, 1);
      table.addCol(rng, 'right');

      var resultTable = $('<table><tbody></tbody></table> ');
      var resultTr1 = '<tr><td id="tr1td1">TR1TD1</td><td><br></td><td id="tr1td2">TR1TD2</td></tr>';
      var resultTr2 = '<tr><td id="tr2td1" colspan="3">TR2TD1</td></tr>';
      resultTable.append(resultTr1);
      resultTable.append(resultTr2);
      var expectedResult = '<table>' + $(resultTable).html() + '</table>';

      expect(expectedResult).to.equalsIgnoreCase($cont.html());
    });
  });

  describe('merged cells', () => {
    const operations = {
      'addRow top': (rng) => table.addRow(rng, 'top'),
      'addRow bottom': (rng) => table.addRow(rng, 'bottom'),
      'addCol left': (rng) => table.addCol(rng, 'left'),
      'addCol right': (rng) => table.addCol(rng, 'right'),
      'deleteRow': (rng) => table.deleteRow(rng),
      'deleteCol': (rng) => table.deleteCol(rng),
    };

    // Runs an operation with the cursor in the cell that has this text.
    const run = (html, name, text) => {
      const $cont = $('<div class="note-editable"></div>').html(`<table><tbody>${html}</tbody></table>`);
      const cell = $cont.find('td').filter((_, td) => td.textContent === text)[0];
      operations[name](range.create(cell.firstChild, 0));
      return $cont.find('tbody').html();
    };

    it('should keep the text of a merged cell when its first row is deleted from another cell', () => {
      expect(run('<tr><td rowspan="2">a</td><td>b</td></tr><tr><td>c</td></tr>', 'deleteRow', 'b'))
        .toBe('<tr><td>a</td><td>c</td></tr>');
      expect(run('<tr><td>a</td><td rowspan="3">b</td><td rowspan="2">c</td></tr><tr><td>d</td></tr><tr><td>e</td><td>f</td></tr>', 'deleteRow', 'a'))
        .toBe('<tr><td>d</td><td rowspan="2">b</td><td>c</td></tr><tr><td>e</td><td>f</td></tr>');
      expect(run('<tr><td rowspan="2" colspan="2">a</td><td>b</td></tr><tr><td>c</td></tr>', 'deleteRow', 'b'))
        .toBe('<tr><td colspan="2">a</td><td>c</td></tr>');
    });

    it('should keep the text of a merged cell when one of its columns is deleted from another cell', () => {
      expect(run('<tr><td colspan="2">a</td></tr><tr><td>b</td><td>c</td></tr>', 'deleteCol', 'b'))
        .toBe('<tr><td>a</td></tr><tr><td>c</td></tr>');
    });

    it('should extend a merged cell when a row or column is added inside of it', () => {
      expect(run('<tr><td rowspan="2">a</td><td>b</td></tr><tr><td>c</td></tr>', 'addRow top', 'c'))
        .toBe('<tr><td rowspan="3">a</td><td>b</td></tr><tr><td><br></td></tr><tr><td>c</td></tr>');
      expect(run('<tr><td colspan="2">a</td></tr><tr><td>b</td><td>c</td></tr>', 'addCol left', 'c'))
        .toBe('<tr><td colspan="3">a</td></tr><tr><td>b</td><td><br></td><td>c</td></tr>');
    });

    it('should add a row below a merged cell like its last row', () => {
      expect(run('<tr><td rowspan="2">a</td><td>b</td></tr><tr><td rowspan="2">c</td></tr><tr><td>d</td></tr>', 'addRow bottom', 'a'))
        .toBe('<tr><td rowspan="3">a</td><td>b</td></tr><tr><td rowspan="3">c</td></tr><tr></tr><tr><td>d</td></tr>');
    });

    it('should not merge a column added to the left of a merged cell', () => {
      expect(run('<tr><td colspan="2">a</td></tr><tr><td>b</td><td>c</td></tr>', 'addCol left', 'a'))
        .toBe('<tr><td><br></td><td colspan="2">a</td></tr><tr><td><br></td><td>b</td><td>c</td></tr>');
    });

    it('should not let a merged cell reach into the next part of the table', () => {
      const $cont = $('<div class="note-editable"><table>' +
        '<thead><tr><th rowspan="2">a</th><th>b</th></tr></thead>' +
        '<tbody><tr><td>c</td><td>d</td></tr></tbody></table></div>');
      table.addCol(range.create($cont.find('td')[1].firstChild, 0), 'left');
      expect($cont.find('tbody').html()).toBe('<tr><td>c</td><td><br></td><td>d</td></tr>');
      expect($cont.find('thead th, thead td')).toHaveLength(3);
      expect($cont.find('thead td').next().text()).toBe('b');
    });

    it('should keep a rowspan of 0, which reaches to the last row', () => {
      const html = '<tr><td rowspan="0">a</td><td>b</td></tr><tr><td>c</td></tr>';
      expect(run(html, 'addRow bottom', 'c'))
        .toBe('<tr><td rowspan="0">a</td><td>b</td></tr><tr><td>c</td></tr><tr><td><br></td></tr>');
      expect(run(html, 'deleteRow', 'b')).toBe('<tr><td rowspan="0">a</td><td>c</td></tr>');
    });

    // Every way to divide a table of this size into merged cells, as lists of
    // [row, column, rowspan, colspan].
    const divide = (rows, cols, cells = []) => {
      const isFree = (r, c) => !cells.some(([row, col, rowSpan, colSpan]) =>
        r >= row && r < row + rowSpan && c >= col && c < col + colSpan);
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          if (isFree(r, c)) {
            const found = [];
            for (let colSpan = 1; c + colSpan <= cols && isFree(r, c + colSpan - 1); colSpan++) {
              for (let rowSpan = 1; r + rowSpan <= rows; rowSpan++) {
                found.push(...divide(rows, cols, [...cells, [r, c, rowSpan, colSpan]]));
              }
            }
            return found;
          }
        }
      }
      return [cells];
    };

    const toHtml = (rows, cells) => Array.from({ length: rows }, (_, r) =>
      `<tr>${cells.map(([row, , rowSpan, colSpan], i) =>
        row === r ? `<td rowspan="${rowSpan}" colspan="${colSpan}">${i}</td>` : '').join('')}</tr>`).join('');

    // The cell texts at each position, or null when the cells leave a gap,
    // overlap or reach out of the table.
    const layout = (tbody) => {
      const grid = Array.from(tbody.rows, () => []);
      let isBroken = false;
      Array.from(tbody.rows).forEach((tr, r) => Array.from(tr.cells).forEach((td) => {
        let col = 0;
        while (grid[r][col] !== undefined) {
          col++;
        }
        for (let y = r; y < r + td.rowSpan; y++) {
          for (let x = col; x < col + td.colSpan; x++) {
            if (!grid[y] || grid[y][x] !== undefined) {
              isBroken = true;
            } else {
              grid[y][x] = td.textContent;
            }
          }
        }
      }));
      const isEven = grid.every((row) => row.length === grid[0].length && !Array.from(row).includes(undefined));
      return isBroken || !isEven ? null : grid;
    };

    it.each(Object.keys(operations))('should keep the grid and the other cells of any table: %s', (name) => {
      const isRow = name.includes('Row');
      const change = name.startsWith('add') ? 1 : -1;
      const failures = [];

      for (let rows = 1; rows <= 3; rows++) {
        for (let cols = 1; cols <= 3; cols++) {
          divide(rows, cols).forEach((cells) => cells.forEach(([row, col], cursor) => {
            const before = toHtml(rows, cells);
            const tbody = $(`<table><tbody>${before}</tbody></table>`).find('tbody')[0];
            const td = $(tbody).find('td')[cursor];
            operations[name](range.create(td.firstChild, 0));

            const grid = layout(tbody);
            const height = rows + (isRow ? change : 0);
            const width = height && cols + (isRow ? 0 : change);
            const lost = cells.map((_, i) => i).filter((i) => {
              const [r, c, rowSpan, colSpan] = cells[i];
              // the selected cell is emptied, others go when nothing of them is left
              const isDeleted = change < 0 && (i === cursor ||
                (isRow ? r === row && rowSpan === 1 : c === col && colSpan === 1));
              return !isDeleted && $(tbody).find('td').filter((__, el) => el.textContent === String(i)).length !== 1;
            });
            if (!grid || grid.length !== height || (grid[0] || []).length !== width || lost.length) {
              failures.push(`cursor ${cursor}: ${before} => ${tbody.innerHTML}`);
            }
          }));
        }
      }

      expect(failures.slice(0, 3), `${failures.length} broken tables`).toEqual([]);
    });
  });

  it('should copy the attributes of the row except its id to a new row', () => {
    ['top', 'bottom'].forEach((position) => {
      const $cont = $('<div class="note-editable"><table><tbody>' +
        '<tr id="r" class="odd" style="color: red;"><td>a</td></tr></tbody></table></div>');
      table.addRow(range.create($cont.find('td')[0].firstChild, 0), position);

      const $added = $cont.find('tr').not('#r');
      expect($added, position).toHaveLength(1);
      expect($added[0].outerHTML, position).toBe('<tr class="odd" style="color: red;"><td><br></td></tr>');
    });
  });

  describe('cells', () => {
    const create = (rows) => $(`<div class="note-editable"><table>${rows}</table></div>`)[0];
    const find = ($cont, text) => $($cont).find('td,th').filter((i, cell) => cell.textContent === text)[0];
    const texts = (cells) => cells.map((cell) => cell.textContent).join('');
    const html = (cont) => cont.querySelector('table').innerHTML;
    const grid = '<tbody><tr><td>a</td><td>b</td><td>c</td></tr><tr><td>d</td><td>e</td><td>f</td></tr><tr><td>g</td><td>h</td><td>i</td></tr></tbody>';

    it.each([
      ['a', 'e', 'abde'],
      ['e', 'a', 'abde'],
      ['c', 'd', 'abcdef'],
      ['b', 'b', 'b'],
    ])('finds the rectangle from %s to %s', (from, to, expected) => {
      const cont = create(grid);
      expect(texts(table.findCells(find(cont, from), find(cont, to)))).toBe(expected);
    });

    it('extends the rectangle to whole merged cells', () => {
      const cont = create('<tr><td>a</td><td colspan="2">b</td></tr><tr><td rowspan="2">c</td><td>d</td><td>e</td></tr><tr><td>f</td><td>g</td></tr>');
      expect(texts(table.findCells(find(cont, 'a'), find(cont, 'd')))).toBe('abcdefg');
      expect(texts(table.findCells(find(cont, 'd'), find(cont, 'g')))).toBe('defg');
    });

    it('finds cells of the innermost table around both nodes', () => {
      const cont = create('<tr><td>a</td><td><p>x</p><table><tr><td>n</td><td>m</td></tr></table></td></tr>');
      expect(texts(table.findCells(find(cont, 'n'), find(cont, 'm')))).toBe('nm');
      expect(texts(table.findCells(find(cont, 'n'), find(cont, 'a')))).toBe('axnm');
      expect(table.findCells(find(cont, 'n'), $(cont).find('p')[0])).toHaveLength(1);
      expect(table.findCells(cont, find(cont, 'a'))).toEqual([]);
    });

    const merge = (rows, from, to) => {
      const cont = create(rows);
      const cells = table.findCells(find(cont, from), find(cont, to));
      expect(table.canMerge(cells)).toBe(true);
      table.mergeCells(cells);
      return html(cont);
    };

    it.each([
      ['a rectangle', grid, 'a', 'e',
        '<tbody><tr><td rowspan="2" colspan="2"><p>a</p><p>b</p><p>d</p><p>e</p></td><td>c</td></tr><tr><td>f</td></tr><tr><td>g</td><td>h</td><td>i</td></tr></tbody>'],
      ['blank cells', '<tbody><tr><td><br></td><td>b</td></tr><tr><td>&nbsp;</td><td><p><br></p></td></tr><tr><td>1</td><td>2</td></tr></tbody>', '', 'b',
        '<tbody><tr><td colspan="2">b</td></tr><tr><td>&nbsp;</td><td><p><br></p></td></tr><tr><td>1</td><td>2</td></tr></tbody>'],
      ['blocks next to text', '<tbody><tr><td>a<b>b</b><ul><li>c</li></ul> </td><td><p>d</p><p><br></p></td></tr><tr><td>1</td><td>2</td></tr></tbody>', 'abc ', 'd',
        '<tbody><tr><td colspan="2"><p>a<b>b</b></p><ul><li>c</li></ul> <p>d</p></td></tr><tr><td>1</td><td>2</td></tr></tbody>'],
      ['whole rows', '<tbody><tr><td>a</td><td>b</td></tr><tr><td>c</td><td>d</td></tr><tr><td>1</td><td>2</td></tr></tbody>', 'a', 'd',
        '<tbody><tr><td colspan="2"><p>a</p><p>b</p><p>c</p><p>d</p></td></tr><tr><td>1</td><td>2</td></tr></tbody>'],
      ['a whole table', grid, 'a', 'i',
        `<tbody><tr><td>${[...'abcdefghi'].map((text) => `<p>${text}</p>`).join('')}</td></tr></tbody>`],
      ['next to a merged cell', '<tbody><tr><td rowspan="2">a</td><td>b</td></tr><tr><td>c</td></tr><tr><td>d</td><td>e</td></tr></tbody>', 'b', 'c',
        '<tbody><tr><td>a</td><td><p>b</p><p>c</p></td></tr><tr><td>d</td><td>e</td></tr></tbody>'],
      ['rows of a different length', '<tbody><tr><td>a</td></tr><tr><td>b</td><td>c</td></tr></tbody>', 'a', 'b',
        '<tbody><tr><td rowspan="2"><p>a</p><p>b</p></td></tr><tr><td>c</td></tr></tbody>'],
    ])('merges %s', (name, rows, from, to, expected) => {
      expect(merge(rows, from, to)).toBe(expected);
    });

    it('does not merge a thead with a tbody, or a single cell', () => {
      const cont = create('<thead><tr><th>a</th></tr></thead><tbody><tr><td>b</td></tr></tbody>');
      expect(table.canMerge(table.findCells(find(cont, 'a'), find(cont, 'b')))).toBe(false);
      expect(table.canMerge([find(cont, 'a')])).toBe(false);
    });

    it.each([
      ['rows and columns', '<tbody><tr><td rowspan="2" colspan="2" class="x" id="y">a</td><td>b</td></tr><tr><td>c</td></tr><tr><td>1</td><td>2</td><td>3</td></tr></tbody>',
        '<tbody><tr><td class="x" id="y">a</td><td class="x"><br></td><td>b</td></tr><tr><td class="x"><br></td><td class="x"><br></td><td>c</td></tr><tr><td>1</td><td>2</td><td>3</td></tr></tbody>'],
      ['a header cell', '<thead><tr><th colspan="2">a</th></tr></thead><tbody><tr><td>1</td><td>2</td></tr></tbody>',
        '<thead><tr><th>a</th><th><br></th></tr></thead><tbody><tr><td>1</td><td>2</td></tr></tbody>'],
      ['a cell in the middle', '<tbody><tr><td>1</td><td rowspan="0">a</td><td>2</td></tr><tr><td>3</td><td>4</td></tr></tbody>',
        '<tbody><tr><td>1</td><td>a</td><td>2</td></tr><tr><td>3</td><td><br></td><td>4</td></tr></tbody>'],
      ['a colspan beyond the table', '<tbody><tr><td colspan="100">a</td></tr><tr><td>1</td><td>2</td></tr></tbody>',
        '<tbody><tr><td>a</td><td><br></td></tr><tr><td>1</td><td>2</td></tr></tbody>'],
    ])('splits %s', (name, rows, expected) => {
      const cont = create(rows);
      expect(table.canSplit(find(cont, 'a'))).toBe(true);
      table.splitCell(find(cont, 'a'));
      expect(html(cont)).toBe(expected);
      expect(table.canSplit(find(cont, 'a'))).toBe(false);
    });

    it('does not split a cell whose span ends with its section', () => {
      const cont = create('<tbody><tr><td rowspan="3">a</td></tr></tbody><tfoot><tr><td>b</td></tr></tfoot>');
      expect(table.canSplit(find(cont, 'a'))).toBe(false);
    });

    it('copies cells as a table', () => {
      const cont = create('<caption>t</caption><thead><tr><th>a</th><th>b</th></tr></thead><tbody class="x"><tr><td rowspan="2">c</td><td>d</td></tr><tr><td>e</td></tr></tbody>');
      $(cont).find('table').attr({ id: 'i', class: 'table' });
      expect(table.copyCells(table.findCells(find(cont, 'a'), find(cont, 'c'))).outerHTML)
        .toBe('<table class="table"><thead><tr><th>a</th></tr></thead><tbody class="x"><tr><td>c</td></tr></tbody></table>');
      expect(html(cont)).toContain('<caption>');
    });
  });

  it('should keep a meter when cells are merged', () => {
    const $table = $('<table><tbody><tr><td><meter value="1"></meter></td><td>a</td></tr></tbody></table>');
    const cell = new Table().mergeCells($table.find('td').toArray());
    expect(cell.querySelector('meter')).not.toBe(null);
  });
});
