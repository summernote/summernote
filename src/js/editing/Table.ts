import $ from 'jquery';
import dom from '../core/dom';
import range from '../core/range';
import lists from '../core/lists';
import type { WrappedRange } from '../core/range';
import type { Settings } from '../types';

interface VirtualCell {
  baseCell: HTMLTableCellElement;
  isRowSpan: boolean;
  isColSpan: boolean;
  /** Whether this position is in the first row of the cell. */
  isFirstRow: boolean;
  /** Whether this position is in the first column of the cell. */
  isFirstCol: boolean;
}

interface ActionCell {
  baseCell: HTMLTableCellElement;
  action: ResultAction;
  /** The cell of the next row that comes after baseCell when it moves there. */
  nextRowCell?: HTMLTableCellElement;
}

interface TableResultActionConstructor {
  new (
    startPoint: HTMLTableCellElement | null,
    where: Where,
    action: RequestAction,
    domTable: HTMLTableElement
  ): { getActionList(): ActionCell[] };
  where: { Row: 0; Column: 1 };
  requestAction: { Add: 0; Delete: 1 };
  resultAction: { Ignore: 0; SubtractSpanCount: 1; RemoveCell: 2; AddCell: 3; SumSpanCount: 4 };
}

type Where = TableResultActionConstructor['where'][keyof TableResultActionConstructor['where']];
type RequestAction = TableResultActionConstructor['requestAction'][keyof TableResultActionConstructor['requestAction']];
type ResultAction = TableResultActionConstructor['resultAction'][keyof TableResultActionConstructor['resultAction']];

/** Set how many rows or columns a cell covers. */
function setSpan(cell: HTMLTableCellElement, name: 'rowSpan' | 'colSpan', count: number) {
  if (count > 1) {
    cell.setAttribute(name, String(count));
  } else {
    cell.removeAttribute(name);
  }
}

/**
 * @class Create a virtual table to create what actions to do in change.
 * @param {object} startPoint Cell selected to apply change.
 * @param {enum} where  Where change will be applied Row or Col. Use enum: TableResultAction.where
 * @param {enum} action Action to be applied. Use enum: TableResultAction.requestAction
 * @param {object} domTable Dom element of table to make changes.
 */
const TableResultAction = function(
  this: InstanceType<TableResultActionConstructor>,
  startPoint: HTMLTableCellElement | null,
  where: Where,
  action: RequestAction,
  domTable: HTMLTableElement
) {
  const _startPoint = { 'colPos': 0, 'rowPos': 0 };
  const _virtualTable: VirtualCell[][] = [];
  const _actionCellList: ActionCell[] = [];

  /// ///////////////////////////////////////////
  // Private functions
  /// ///////////////////////////////////////////

  /**
   * Add a cell to every position it covers.
   *
   * @param {object} row Row of the cell.
   * @param {object} cell Cell to add.
   */
  function addCellInfoToVirtual(row: HTMLTableRowElement, cell: HTMLTableCellElement) {
    const rowIndex = row.rowIndex;
    let colIndex = 0;
    while (_virtualTable[rowIndex][colIndex]) {
      colIndex++;
    }
    if (cell === startPoint) {
      _startPoint.rowPos = rowIndex;
      _startPoint.colPos = colIndex;
    }

    // a rowspan of 0 reaches to the end of the thead, tbody or tfoot, and no span goes beyond it
    const rowEnd = rowIndex + (cell.rowSpan || Infinity);
    for (let r = rowIndex; r < rowEnd && domTable.rows[r]?.parentNode === row.parentNode; r++) {
      for (let c = colIndex; c < colIndex + cell.colSpan; c++) {
        _virtualTable[r][c] = _virtualTable[r][c] || {
          baseCell: cell,
          isRowSpan: cell.rowSpan !== 1,
          isColSpan: cell.colSpan > 1,
          isFirstRow: r === rowIndex,
          isFirstCol: c === colIndex,
        };
      }
    }
  }

  /**
   * Create virtual table of cells with all cells, including span cells.
   */
  function createVirtualTable() {
    const rows = Array.from(domTable.rows);
    rows.forEach(() => _virtualTable.push([]));
    rows.forEach((row) => Array.from(row.cells).forEach((cell) => addCellInfoToVirtual(row, cell)));
  }

  /**
   * Get action to be applied on the cell.
   *
   * @param {object} cell virtual table cell to apply action
   */
  function getDeleteResultActionToCell(cell: VirtualCell): ResultAction {
    switch (where) {
      case TableResultAction.where.Column:
        if (cell.isColSpan) {
          return TableResultAction.resultAction.SubtractSpanCount;
        }
        break;
      case TableResultAction.where.Row:
        if (cell.isFirstRow && cell.isRowSpan) {
          return TableResultAction.resultAction.AddCell;
        } else if (cell.isRowSpan) {
          return TableResultAction.resultAction.SubtractSpanCount;
        }
        break;
    }
    return TableResultAction.resultAction.RemoveCell;
  }

  /**
   * Get action to be applied on the cell.
   *
   * @param {object} cell virtual table cell to apply action
   */
  function getAddResultActionToCell(cell: VirtualCell): ResultAction {
    switch (where) {
      case TableResultAction.where.Column:
        if (cell.isColSpan) {
          return TableResultAction.resultAction.SumSpanCount;
        }
        break;
      case TableResultAction.where.Row:
        if (cell.isRowSpan) {
          return TableResultAction.resultAction.SumSpanCount;
        }
        break;
    }
    return TableResultAction.resultAction.AddCell;
  }

  /**
   * Find the cell of the next row that comes after the given cell of the current row.
   */
  function findNextRowCell(cell: HTMLTableCellElement): HTMLTableCellElement | undefined {
    const colIndex = _virtualTable[_startPoint.rowPos].findIndex((position) => position?.baseCell === cell);
    const nextRow = _virtualTable[_startPoint.rowPos + 1] || [];
    return nextRow.find((position, index) => position?.isFirstRow && index > colIndex)?.baseCell;
  }

  /// ///////////////////////////////////////////
  // Public functions
  /// ///////////////////////////////////////////

  /**
   * Recover array os what to do in table.
   */
  this.getActionList = function() {
    const isRow = where === TableResultAction.where.Row;
    const { rowPos, colPos } = _startPoint;
    const cells = isRow ? _virtualTable[rowPos] : _virtualTable.map((row) => row[colPos]);

    cells.forEach((cell) => {
      // a merged cell covers several positions, but changes once
      if (!cell || !(isRow ? cell.isFirstCol : cell.isFirstRow)) {
        return;
      }

      const resultAction = action === TableResultAction.requestAction.Add
        ? getAddResultActionToCell(cell)
        : getDeleteResultActionToCell(cell);
      _actionCellList.push({
        baseCell: cell.baseCell,
        action: resultAction,
        nextRowCell: isRow ? findNextRowCell(cell.baseCell) : undefined,
      });
    });

    return _actionCellList;
  };

  createVirtualTable();
} as unknown as TableResultActionConstructor;
/**
*
* Where action occours enum.
*/
TableResultAction.where = { 'Row': 0, 'Column': 1 };
/**
*
* Requested action to apply enum.
*/
TableResultAction.requestAction = { 'Add': 0, 'Delete': 1 };
/**
*
* Result action to be executed enum.
*/
TableResultAction.resultAction = { 'Ignore': 0, 'SubtractSpanCount': 1, 'RemoveCell': 2, 'AddCell': 3, 'SumSpanCount': 4 };

/**
 *
 * @class editing.Table
 *
 * Table
 *
 */
export default class Table {
  /**
   * handle tab key
   *
   * @param {WrappedRange} rng
   * @param {Boolean} isShift
   */
  tab(rng: WrappedRange, isShift?: boolean) {
    const cell = dom.ancestor(rng.commonAncestor(), dom.isCell)!;
    const table = dom.ancestor(cell, dom.isTable);
    const cells = dom.listDescendant(table!, dom.isCell);

    const nextCell = lists[isShift ? 'prev' : 'next'](cells, cell);
    if (nextCell) {
      range.create(nextCell, 0).select();
    }
  }

  /**
   * Add a new row
   *
   * @param {WrappedRange} rng
   * @param {String} position (top/bottom)
   * @return {Node}
   */
  addRow(rng: WrappedRange, position?: string) {
    const cell = dom.ancestor(rng.commonAncestor(), dom.isCell)!;

    const currentTr = $(cell).closest('tr');
    const trAttributes = this.recoverAttributes(currentTr);
    const html = $('<tr' + trAttributes + '></tr>');

    const vTable = new TableResultAction(cell, TableResultAction.where.Row,
      TableResultAction.requestAction.Add, $(currentTr).closest('table')[0]);
    const actions = vTable.getActionList();

    for (let idCell = 0; idCell < actions.length; idCell++) {
      const currentCell = actions[idCell];
      const tdAttributes = this.recoverAttributes(currentCell.baseCell);
      switch (currentCell.action) {
        case TableResultAction.resultAction.AddCell:
          html.append('<td' + tdAttributes + '>' + dom.blank + '</td>');
          break;
        case TableResultAction.resultAction.SumSpanCount:
          {
            if (position === 'top') {
              const baseCellTr = (currentCell.baseCell as HTMLTableCellElement & { parent?: unknown }).parent;
              const isTopFromRowSpan = (!baseCellTr ? 0 : currentCell.baseCell.closest('tr')!.rowIndex) <= currentTr[0].rowIndex;
              if (isTopFromRowSpan) {
                const newTd = $('<div></div>').append($('<td' + tdAttributes + '>' + dom.blank + '</td>').removeAttr('rowspan')).html();
                html.append(newTd);
                break;
              }
            }
            let rowspanNumber = parseInt(currentCell.baseCell.rowSpan as unknown as string, 10);
            rowspanNumber++;
            currentCell.baseCell.setAttribute('rowSpan', rowspanNumber as unknown as string);
          }
          break;
      }
    }

    if (position === 'top') {
      currentTr.before(html);
    } else {
      const cellHasRowspan = (cell.rowSpan > 1);
      if (cellHasRowspan) {
        const lastTrIndex = currentTr[0].rowIndex + (cell.rowSpan - 2);
        $($(currentTr).parent().find('tr')[lastTrIndex]).after($(html));
        return;
      }
      currentTr.after(html);
    }
  }

  /**
   * Add a new col
   *
   * @param {WrappedRange} rng
   * @param {String} position (left/right)
   * @return {Node}
   */
  addCol(rng: WrappedRange, position?: string) {
    const cell = dom.ancestor(rng.commonAncestor(), dom.isCell)!;
    const row = $(cell).closest('tr');

    const vTable = new TableResultAction(cell, TableResultAction.where.Column,
      TableResultAction.requestAction.Add, $(row).closest('table')[0]);
    const actions = vTable.getActionList();

    for (let actionIndex = 0; actionIndex < actions.length; actionIndex++) {
      const currentCell = actions[actionIndex];
      const tdAttributes = this.recoverAttributes(currentCell.baseCell);
      switch (currentCell.action) {
        case TableResultAction.resultAction.AddCell:
          if (position === 'right') {
            $(currentCell.baseCell).after('<td' + tdAttributes + '>' + dom.blank + '</td>');
          } else {
            $(currentCell.baseCell).before('<td' + tdAttributes + '>' + dom.blank + '</td>');
          }
          break;
        case TableResultAction.resultAction.SumSpanCount:
          if (position === 'right') {
            let colspanNumber = parseInt(currentCell.baseCell.colSpan as unknown as string, 10);
            colspanNumber++;
            currentCell.baseCell.setAttribute('colSpan', colspanNumber as unknown as string);
          } else {
            $(currentCell.baseCell).before('<td' + tdAttributes + '>' + dom.blank + '</td>');
          }
          break;
      }
    }
  }

  /*
  * Copy attributes from element.
  *
  * @param {object} Element to recover attributes.
  * @return {string} Copied string elements.
  */
  recoverAttributes(el: Element | JQuery | null | undefined): string {
    let resultStr = '';

    if (!el) {
      return resultStr;
    }

    const attrList = (el as Element).attributes || [];

    for (let i = 0; i < attrList.length; i++) {
      if (attrList[i].name.toLowerCase() === 'id') {
        continue;
      }

      if (attrList[i].specified) {
        // the value is parsed again: a quote in it must not end it
        const value = attrList[i].value.replace(/[&'<>]/g, (char) => '&#' + char.charCodeAt(0) + ';');
        resultStr += ' ' + attrList[i].name + '=\'' + value + '\'';
      }
    }

    return resultStr;
  }

  /**
   * Delete current row
   *
   * @param {WrappedRange} rng
   * @return {Node}
   */
  deleteRow(rng: WrappedRange) {
    const cell = dom.ancestor(rng.commonAncestor(), dom.isCell)!;
    const row = $(cell).closest('tr');

    const vTable = new TableResultAction(cell, TableResultAction.where.Row,
      TableResultAction.requestAction.Delete, $(row).closest('table')[0]);
    const actions = vTable.getActionList();

    for (let actionIndex = 0; actionIndex < actions.length; actionIndex++) {
      if (!actions[actionIndex]) {
        continue;
      }

      const { baseCell, nextRowCell } = actions[actionIndex];
      switch (actions[actionIndex].action) {
        case TableResultAction.resultAction.Ignore:
          continue;
        case TableResultAction.resultAction.AddCell:
          {
            const nextRow = row.next('tr')[0];
            if (!nextRow) { continue; }
            nextRow.insertBefore(baseCell, nextRowCell || null);
            if (baseCell.rowSpan) { setSpan(baseCell, 'rowSpan', baseCell.rowSpan - 1); }
            if (baseCell === cell) { baseCell.innerHTML = ''; }
          }
          continue;
        case TableResultAction.resultAction.SubtractSpanCount:
          if (baseCell.rowSpan) { setSpan(baseCell, 'rowSpan', baseCell.rowSpan - 1); }
          continue;
        case TableResultAction.resultAction.RemoveCell:
          // Do not need remove cell because row will be deleted.
          continue;
      }
    }
    row.remove();
  }

  /**
   * Delete current col
   *
   * @param {WrappedRange} rng
   * @return {Node}
   */
  deleteCol(rng: WrappedRange) {
    const cell = dom.ancestor(rng.commonAncestor(), dom.isCell)!;
    const row = $(cell).closest('tr');

    const vTable = new TableResultAction(cell, TableResultAction.where.Column,
      TableResultAction.requestAction.Delete, $(row).closest('table')[0]);
    const actions = vTable.getActionList();

    for (let actionIndex = 0; actionIndex < actions.length; actionIndex++) {
      if (!actions[actionIndex]) {
        continue;
      }
      switch (actions[actionIndex].action) {
        case TableResultAction.resultAction.Ignore:
          continue;
        case TableResultAction.resultAction.SubtractSpanCount:
          {
            const baseCell = actions[actionIndex].baseCell;
            setSpan(baseCell, 'colSpan', baseCell.colSpan - 1);
            if (baseCell === cell) { baseCell.innerHTML = ''; }
          }
          continue;
        case TableResultAction.resultAction.RemoveCell:
          dom.remove(actions[actionIndex].baseCell, true);
          continue;
      }
    }
  }

  /**
   * create empty table element
   *
   * @param {Number} rowCount
   * @param {Number} colCount
   * @return {Node}
   */
  createTable(colCount: number, rowCount: number, options?: Partial<Pick<Settings, 'tableClassName'>>): HTMLElement {
    const tds: string[] = [];
    let tdHTML;
    for (let idxCol = 0; idxCol < colCount; idxCol++) {
      tds.push('<td>' + dom.blank + '</td>');
    }
    tdHTML = tds.join('');

    const trs: string[] = [];
    let trHTML;
    for (let idxRow = 0; idxRow < rowCount; idxRow++) {
      trs.push('<tr>' + tdHTML + '</tr>');
    }
    trHTML = trs.join('');
    const $table = $('<table>' + trHTML + '</table>');
    if (options && options.tableClassName) {
      $table.addClass(options.tableClassName);
    }

    return $table[0];
  }

  /**
   * Delete current table
   *
   * @param {WrappedRange} rng
   * @return {Node}
   */
  deleteTable(rng: WrappedRange) {
    const cell = dom.ancestor(rng.commonAncestor(), dom.isCell)!;
    $(cell).closest('table').remove();
  }
}
