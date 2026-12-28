import dom from '../core/dom';
import range from '../core/range';
import lists from '../core/lists';
import { discard } from '../core/contents';
import type { WrappedRange } from '../core/range';
import type { EditingOptions } from '../core/types';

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
    domTable: HTMLTableElement,
    isBefore?: boolean
  ): { getActionList(): ActionCell[]; getBaseRow(): HTMLTableRowElement };
  where: { Row: 0; Column: 1 };
  requestAction: { Add: 0; Delete: 1 };
  resultAction: { Ignore: 0; SubtractSpanCount: 1; RemoveCell: 2; AddCell: 3; SumSpanCount: 4 };
}

type Where = TableResultActionConstructor['where'][keyof TableResultActionConstructor['where']];
type RequestAction = TableResultActionConstructor['requestAction'][keyof TableResultActionConstructor['requestAction']];
type ResultAction = TableResultActionConstructor['resultAction'][keyof TableResultActionConstructor['resultAction']];

/** Positions of a table, from the first row and column to the last ones. */
interface Area {
  top: number;
  left: number;
  bottom: number;
  right: number;
}

/** What makes an element not empty besides text. */
const CONTENT = 'img,hr,table,iframe,video,audio,embed,object,canvas,svg,math,input,button,select,textarea,progress,meter';

/**
 * Get the cell at every position of a table. A merged cell is at each position
 * that it covers.
 */
function createGrid(table: HTMLTableElement): VirtualCell[][] {
  const rows = Array.from(table.rows);
  const grid: VirtualCell[][] = rows.map(() => []);

  rows.forEach((row, rowIndex) => Array.from(row.cells).forEach((cell) => {
    let colIndex = 0;
    while (grid[rowIndex][colIndex]) {
      colIndex++;
    }

    // a rowspan of 0 reaches to the end of the thead, tbody or tfoot, and no span goes beyond it
    const rowEnd = rowIndex + (cell.rowSpan || Infinity);
    for (let r = rowIndex; r < rowEnd && rows[r]?.parentNode === row.parentNode; r++) {
      for (let c = colIndex; c < colIndex + cell.colSpan; c++) {
        grid[r][c] = grid[r][c] || {
          baseCell: cell,
          isRowSpan: cell.rowSpan !== 1,
          isColSpan: cell.colSpan > 1,
          isFirstRow: r === rowIndex,
          isFirstCol: c === colIndex,
        };
      }
    }
  }));
  return grid;
}

/** Get the smallest area that has the given cells as a whole. */
function getArea(grid: VirtualCell[][], cells: HTMLTableCellElement[]): Area {
  const wanted = new Set(cells);
  const area = { top: Infinity, left: Infinity, bottom: -1, right: -1 };
  grid.forEach((row, r) => row.forEach(({ baseCell }, c) => {
    if (wanted.has(baseCell)) {
      area.top = Math.min(area.top, r);
      area.left = Math.min(area.left, c);
      area.bottom = r;
      area.right = Math.max(area.right, c);
    }
  }));
  return area;
}

/** List the cells that are at least partly in an area, in reading order. */
function listCells(grid: VirtualCell[][], area: Area): HTMLTableCellElement[] {
  const positions = grid.slice(area.top, area.bottom + 1).flatMap((row) => row.slice(area.left, area.right + 1));
  return Array.from(new Set(positions.filter(Boolean).map(({ baseCell }) => baseCell)));
}

/**
 * Remove the rows and columns of an area in which no cell starts: they show
 * nothing, and HTML does not allow them.
 */
function removeHollowTracks(table: HTMLTableElement, area: Area) {
  const grid = createGrid(table);
  const rows = Array.from(table.rows);
  const shrink = (positions: VirtualCell[], name: 'rowSpan' | 'colSpan') => {
    new Set(positions.filter(Boolean).map(({ baseCell }) => baseCell)).forEach((cell) => {
      // a rowspan of 0 follows by itself
      if (cell[name]) { setSpan(cell, name, cell[name] - 1); }
    });
  };

  for (let r = area.top; r <= area.bottom; r++) {
    if (!rows[r].cells.length) {
      shrink(grid[r], 'rowSpan');
      rows[r].remove();
    }
  }
  if (Array.from(table.children).some((child) => /^COL/.test(child.nodeName))) {
    return; // the columns have elements of their own, which are counted from the left
  }
  for (let c = area.left; c <= area.right; c++) {
    const column = grid.map((row) => row[c]);
    if (!column.some((position) => position?.isFirstCol)) {
      shrink(column, 'colSpan');
    }
  }
}

/** Put the inline content of a cell in paragraphs, so that other content can follow it. */
function wrapInlines(cell: HTMLTableCellElement) {
  let para: HTMLElement | null = null;
  lists.from(cell.childNodes).forEach((node) => {
    if (!dom.isInline(node) || dom.listDescendant(node, dom.isBlock).length) {
      para = null;
    } else if (para) {
      para.appendChild(node);
    } else if (dom.isElement(node) || (dom.isText(node) && node.data.trim())) {
      para = dom.wrap(node, 'p');
    }
  });
  Array.from(cell.children).filter((child) => dom.isPara(child) && !child.attributes.length && dom.isEmpty(child))
    .forEach((child) => child.remove());
}

/** Set how many rows or columns a cell covers. */
function setSpan(cell: HTMLTableCellElement, name: 'rowSpan' | 'colSpan', count: number) {
  if (count > 1) {
    cell.setAttribute(name, String(count));
  } else {
    cell.removeAttribute(name);
  }
}

/** Create an element with the attributes of another one, except its id and the given one. */
function createLike<K extends 'tr' | 'td' | 'th'>(name: K, base: Element, except?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(name);
  Array.from(base.attributes)
    .filter((attr) => attr.name !== 'id' && attr.name !== except)
    .forEach((attr) => node.setAttributeNode(attr.cloneNode() as Attr));
  return node;
}

function createCell(base: Element, except: string) {
  const cell = createLike('td', base, except);
  cell.innerHTML = dom.blank;
  return cell;
}

/**
 * @class Create a virtual table to create what actions to do in change.
 * @param {object} startPoint Cell selected to apply change.
 * @param {enum} where  Where change will be applied Row or Col. Use enum: TableResultAction.where
 * @param {enum} action Action to be applied. Use enum: TableResultAction.requestAction
 * @param {object} domTable Dom element of table to make changes.
 * @param {bool} isBefore Whether a row or column is added before the selected cell, not after it.
 */
const TableResultAction = function(
  this: InstanceType<TableResultActionConstructor>,
  startPoint: HTMLTableCellElement | null,
  where: Where,
  action: RequestAction,
  domTable: HTMLTableElement,
  isBefore?: boolean
) {
  const _startPoint = { 'colPos': 0, 'rowPos': 0 };
  const _virtualTable = createGrid(domTable);
  const _actionCellList: ActionCell[] = [];

  /// ///////////////////////////////////////////
  // Private functions
  /// ///////////////////////////////////////////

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
        if (cell.isColSpan && !(isBefore && cell.isFirstCol)) {
          return TableResultAction.resultAction.SumSpanCount;
        }
        break;
      case TableResultAction.where.Row:
        if (cell.isRowSpan && !(isBefore && cell.isFirstRow)) {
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

  /**
   * Get the index of the row to change: the row of the selected cell, or its
   * last row when a row is added after it.
   */
  function getBaseRowIndex(): number {
    let rowIndex = _startPoint.rowPos;
    if (action === TableResultAction.requestAction.Add && !isBefore) {
      while (_virtualTable[rowIndex + 1]?.[_startPoint.colPos]?.baseCell === startPoint) {
        rowIndex++;
      }
    }
    return rowIndex;
  }

  /// ///////////////////////////////////////////
  // Public functions
  /// ///////////////////////////////////////////

  /**
   * Get the row next to which a row is added.
   */
  this.getBaseRow = () => domTable.rows[getBaseRowIndex()];

  /**
   * Recover array os what to do in table.
   */
  this.getActionList = function() {
    const isRow = where === TableResultAction.where.Row;
    const cells = isRow ? _virtualTable[getBaseRowIndex()] : _virtualTable.map((row) => row[_startPoint.colPos]);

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
        nextRowCell: isRow && action === TableResultAction.requestAction.Delete ? findNextRowCell(cell.baseCell) : undefined,
      });
    });

    return _actionCellList;
  };

  if (startPoint) {
    const { top, left } = getArea(_virtualTable, [startPoint]);
    _startPoint.rowPos = top;
    _startPoint.colPos = left;
  }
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

    const vTable = new TableResultAction(cell, TableResultAction.where.Row,
      TableResultAction.requestAction.Add, cell.closest('table')!, position === 'top');
    const actions = vTable.getActionList();
    const baseRow = vTable.getBaseRow();
    const newRow = createLike('tr', baseRow);

    for (let idCell = 0; idCell < actions.length; idCell++) {
      const currentCell = actions[idCell];
      switch (currentCell.action) {
        case TableResultAction.resultAction.AddCell:
          newRow.append(createCell(currentCell.baseCell, 'rowspan'));
          break;
        case TableResultAction.resultAction.SumSpanCount:
          if (currentCell.baseCell.rowSpan) { setSpan(currentCell.baseCell, 'rowSpan', currentCell.baseCell.rowSpan + 1); }
          break;
      }
    }

    if (position === 'top') {
      baseRow.before(newRow);
    } else {
      baseRow.after(newRow);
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

    const vTable = new TableResultAction(cell, TableResultAction.where.Column,
      TableResultAction.requestAction.Add, cell.closest('table')!, position !== 'right');
    const actions = vTable.getActionList();

    for (let actionIndex = 0; actionIndex < actions.length; actionIndex++) {
      const currentCell = actions[actionIndex];
      switch (currentCell.action) {
        case TableResultAction.resultAction.AddCell:
          {
            const newTd = createCell(currentCell.baseCell, 'colspan');
            if (position === 'right') {
              currentCell.baseCell.after(newTd);
            } else {
              currentCell.baseCell.before(newTd);
            }
          }
          break;
        case TableResultAction.resultAction.SumSpanCount:
          setSpan(currentCell.baseCell, 'colSpan', currentCell.baseCell.colSpan + 1);
          break;
      }
    }
  }

  /**
   * Delete current row
   *
   * @param {WrappedRange} rng
   * @return {Node}
   */
  deleteRow(rng: WrappedRange) {
    const cell = dom.ancestor(rng.commonAncestor(), dom.isCell)!;
    const row = cell.closest('tr')!;

    const vTable = new TableResultAction(cell, TableResultAction.where.Row,
      TableResultAction.requestAction.Delete, cell.closest('table')!);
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
            const nextRow = row.nextElementSibling;
            if (!nextRow || nextRow.nodeName !== 'TR') { continue; }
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
    discard([row]);
  }

  /**
   * Delete current col
   *
   * @param {WrappedRange} rng
   * @return {Node}
   */
  deleteCol(rng: WrappedRange) {
    const cell = dom.ancestor(rng.commonAncestor(), dom.isCell)!;

    const vTable = new TableResultAction(cell, TableResultAction.where.Column,
      TableResultAction.requestAction.Delete, cell.closest('table')!);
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
  createTable(colCount: number, rowCount: number, options?: Partial<Pick<EditingOptions, 'tableClassName'>>): HTMLElement {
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
    const table = dom.create('table');
    table.innerHTML = trHTML;
    if (options && options.tableClassName) {
      let names: unknown = options.tableClassName;
      names = typeof names === 'function' ? names.call(table, 0, '') : names;
      names = ([] as unknown[]).concat(names || []).join(' ');
      table.classList.add(...(names as string).split(/\s+/).filter(Boolean));
    }

    return table;
  }

  /**
   * Delete current table
   *
   * @param {WrappedRange} rng
   * @return {Node}
   */
  deleteTable(rng: WrappedRange) {
    const table = dom.ancestor(rng.commonAncestor(), dom.isCell)?.closest('table');
    if (table) {
      discard([table]);
    }
  }

  /** Whether an element has no text and no other content. */
  isBlank(element: HTMLElement): boolean {
    return !element.textContent!.trim() && !element.querySelector(CONTENT);
  }

  /** Create a range at the end of a cell, before a <br> that holds its last line open. */
  createRangeAtEnd(cell: HTMLTableCellElement): WrappedRange {
    return range.create(cell, dom.nodeLength(cell) - (dom.isBR(cell.lastChild) ? 1 : 0)).normalize();
  }

  /**
   * List the cells of the rectangle from one node to another, extended to whole
   * merged cells. They belong to the innermost table that has a cell around
   * each of the two nodes.
   */
  findCells(from: Node, to: Node): HTMLTableCellElement[] {
    for (let first = dom.ancestor(from, dom.isCell); first; first = dom.ancestor(first.parentNode, dom.isCell)) {
      const table = first.closest('table')!;
      if (!table.contains(to)) {
        continue;
      }
      let last = dom.ancestor(to, dom.isCell);
      while (last && last.closest('table') !== table) {
        last = dom.ancestor(last.parentNode, dom.isCell);
      }
      if (!last || first === last) {
        return last ? [first] : [];
      }

      const grid = createGrid(table);
      let cells: HTMLTableCellElement[] = [first, last];
      let count;
      do {
        count = cells.length;
        cells = listCells(grid, getArea(grid, cells));
      } while (cells.length !== count);
      return cells;
    }
    return [];
  }

  /** Whether the given cells are all of those in the rectangle around them. */
  isRectangle(cells: HTMLTableCellElement[]): boolean {
    const grid = createGrid(cells[0].closest('table')!);
    return listCells(grid, getArea(grid, cells)).length === cells.length;
  }

  /**
   * Whether a cell touches an outer edge of its table.
   *
   * @param isEnd - the last row, else the first one
   */
  isInEdgeRow(cell: HTMLTableCellElement, isEnd: boolean): boolean {
    const grid = createGrid(cell.closest('table')!);
    const area = getArea(grid, [cell]);
    return isEnd ? area.bottom === grid.length - 1 : area.top === 0;
  }

  /** Create a table of the given cells, which form a rectangle. */
  copyCells(cells: HTMLTableCellElement[]): HTMLTableElement {
    const table = cells[0].closest('table')!;
    const copy = table.cloneNode() as HTMLTableElement;
    copy.removeAttribute('id');

    const area = getArea(createGrid(table), cells);
    let section: Node | undefined;
    let sectionCopy: Node = copy;
    Array.from(table.rows).slice(area.top, area.bottom + 1).forEach((row) => {
      if (row.parentNode !== section) {
        section = row.parentNode!;
        sectionCopy = section === table ? copy : copy.appendChild(section.cloneNode());
      }
      const rowCopy = sectionCopy.appendChild(row.cloneNode());
      cells.filter((cell) => cell.parentNode === row).forEach((cell) => rowCopy.appendChild(cell.cloneNode(true)));
    });
    removeHollowTracks(copy, { top: 0, left: 0, bottom: copy.rows.length - 1, right: area.right - area.left });
    return copy;
  }

  /** Whether the given cells can become one: no cell goes from a thead to a tbody. */
  canMerge(cells: HTMLTableCellElement[]): boolean {
    return cells.length > 1 && cells.every((cell) => cell.parentNode!.parentNode === cells[0].parentNode!.parentNode);
  }

  /**
   * Merge cells that form a rectangle.
   *
   * @return the merged cell
   */
  mergeCells(cells: HTMLTableCellElement[]): HTMLTableCellElement {
    const [base] = cells;
    const table = base.closest('table')!;
    const area = getArea(createGrid(table), cells);

    const filled = cells.filter((cell) => !this.isBlank(cell));
    if (filled.length > 1) {
      filled.forEach(wrapInlines);
    }
    if (filled.length && filled[0] !== base) {
      base.innerHTML = '';
    }
    cells.filter((cell) => cell !== base).forEach((cell) => {
      if (filled.includes(cell)) {
        dom.appendChildNodes(base, lists.from(cell.childNodes));
      }
      cell.remove();
    });

    setSpan(base, 'rowSpan', area.bottom - area.top + 1);
    setSpan(base, 'colSpan', area.right - area.left + 1);
    removeHollowTracks(table, area);
    return base;
  }

  /** The positions that a cell can be split into. */
  private getSplitArea(grid: VirtualCell[][], cell: HTMLTableCellElement): Area {
    const area = getArea(grid, [cell]);
    // such as colspan="100" for the whole width of a table with less columns
    const width = grid.reduce((max, row) => (
      row.reduce((end, { baseCell }, c) => (baseCell === cell ? end : Math.max(end, c + 1)), max)
    ), 0);
    if (width > area.left) {
      area.right = Math.min(area.right, width - 1);
    }
    return area;
  }

  /** Whether a cell covers several rows or columns. */
  canSplit(cell: HTMLTableCellElement): boolean {
    if (cell.rowSpan === 1 && cell.colSpan === 1) {
      return false;
    }
    const area = this.getSplitArea(createGrid(cell.closest('table')!), cell);
    return area.bottom > area.top || area.right > area.left;
  }

  /** Split a merged cell. Its content stays in the first one of the new cells. */
  splitCell(cell: HTMLTableCellElement) {
    const table = cell.closest('table')!;
    const grid = createGrid(table);
    const area = this.getSplitArea(grid, cell);

    for (let r = area.top; r <= area.bottom; r++) {
      const next = grid[r].find((position, c) => c > area.right && position?.isFirstRow && position.isFirstCol &&
        position.baseCell !== cell);
      for (let c = area.left; c <= area.right; c++) {
        if (r > area.top || c > area.left) {
          const added = createLike(cell.nodeName.toLowerCase() as 'td' | 'th', cell, 'rowspan');
          added.removeAttribute('colspan');
          added.innerHTML = dom.blank;
          table.rows[r].insertBefore(added, next ? next.baseCell : null);
        }
      }
    }
    setSpan(cell, 'rowSpan', 1);
    setSpan(cell, 'colSpan', 1);
  }
}
