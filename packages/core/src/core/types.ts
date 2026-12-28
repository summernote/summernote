/**
 * What the core and the editing code need from an editor. `Context` and
 * `Settings` of the editor have this and more.
 */
export interface CodeviewFilterOptions {
  codeviewFilter: boolean;
  codeviewFilterRegex: RegExp | string;
}

export interface EditingOptions {
  blockquoteBreakingLevel: 0 | 1 | 2;
  historyLimit: number;
  tableClassName: string | string[];
}

export interface EditingContext {
  layoutInfo: { editable: ArrayLike<HTMLElement> };
  options: EditingOptions;
}
