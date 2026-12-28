/**
 * The types of the public API. They are published, and importing this file adds
 * `$.summernote` and `$(...).summernote()` to the types of jQuery.
 */
import type Context from './Context';
import type dom from './jquery/dom';
import type lists from '@summernote/core/lists';
import type range from '@summernote/core/range';
import type { CodeMirrorEditor } from './module/Codeview';
import type Editor from './module/Editor';

export type { Context };
export type { WrappedRange } from '@summernote/core/range';

/** The texts of the editor. Every language is merged into the English ones. */
export interface LangInfo {
  font: {
    bold: string;
    italic: string;
    underline: string;
    clear: string;
    height: string;
    name: string;
    strikethrough: string;
    subscript: string;
    superscript: string;
    size: string;
    sizeunit: string;
  };
  image: {
    image: string;
    insert: string;
    resizeFull: string;
    resizeHalf: string;
    resizeQuarter: string;
    resizeNone: string;
    floatLeft: string;
    floatRight: string;
    floatNone: string;
    shapeRounded: string;
    shapeCircle: string;
    shapeThumbnail: string;
    shapeNone: string;
    dragImageHere: string;
    dropImage: string;
    selectFromFiles: string;
    maximumFileSize: string;
    maximumFileSizeError: string;
    url: string;
    remove: string;
    original: string;
  };
  video: {
    video: string;
    videoLink: string;
    insert: string;
    url: string;
    providers: string;
  };
  link: {
    link: string;
    insert: string;
    unlink: string;
    edit: string;
    textToDisplay: string;
    url: string;
    openInNewWindow: string;
  };
  table: {
    table: string;
    addRowAbove: string;
    addRowBelow: string;
    addColLeft: string;
    addColRight: string;
    delRow: string;
    delCol: string;
    delTable: string;
    // missing in the languages that do not translate them yet
    mergeCells?: string;
    splitCell?: string;
  };
  hr: {
    insert: string;
  };
  style: {
    style: string;
    p: string;
    blockquote: string;
    pre: string;
    h1: string;
    h2: string;
    h3: string;
    h4: string;
    h5: string;
    h6: string;
  };
  lists: {
    unordered: string;
    ordered: string;
  };
  options: {
    help: string;
    fullscreen: string;
    codeview: string;
    editor?: string;
  };
  paragraph: {
    paragraph: string;
    outdent: string;
    indent: string;
    left: string;
    center: string;
    right: string;
    justify: string;
  };
  color: {
    recent: string;
    more: string;
    background: string;
    foreground: string;
    transparent: string;
    setTransparent: string;
    reset: string;
    resetToDefault: string;
    cpSelect: string;
  };
  shortcut: {
    shortcuts: string;
    close: string;
    textFormatting: string;
    action: string;
    paragraphFormatting: string;
    documentStyle: string;
    extraKeys: string;
  };
  help: {
    escape: string;
    insertParagraph: string;
    undo: string;
    redo: string;
    tab: string;
    untab: string;
    bold: string;
    italic: string;
    underline: string;
    strikethrough: string;
    removeFormat: string;
    justifyLeft: string;
    justifyCenter: string;
    justifyRight: string;
    justifyFull: string;
    insertUnorderedList: string;
    insertOrderedList: string;
    outdent: string;
    indent: string;
    formatPara: string;
    formatH1: string;
    formatH2: string;
    formatH3: string;
    formatH4: string;
    formatH5: string;
    formatH6: string;
    insertHorizontalRule: string;
    'linkDialog.show': string;
  };
  history: {
    undo: string;
    redo: string;
  };
  specialChar: {
    specialChar: string;
    select: string;
  };
  output: {
    noSelection: string;
  };
  modal?: {
    close?: string;
  };
}

type DeepPartial<T> = { [K in keyof T]?: T[K] extends object | undefined ? DeepPartial<T[K]> : T[K] };

/** The class names of the icons, or their markup. */
export interface Icons {
  align: string;
  alignCenter: string;
  alignJustify: string;
  alignLeft: string;
  alignRight: string;
  rowBelow: string;
  colBefore: string;
  colAfter: string;
  rowAbove: string;
  rowRemove: string;
  colRemove: string;
  mergeCells?: string;
  splitCell?: string;
  indent: string;
  outdent: string;
  arrowsAlt: string;
  bold: string;
  caret: string;
  circle: string;
  close: string;
  code: string;
  eraser: string;
  floatLeft: string;
  floatRight: string;
  font: string;
  frame: string;
  italic: string;
  link: string;
  unlink: string;
  magic: string;
  menuCheck: string;
  minus: string;
  orderedlist: string;
  pencil: string;
  picture: string;
  question: string;
  redo: string;
  rollback: string;
  square: string;
  strikethrough: string;
  subscript: string;
  superscript: string;
  table: string;
  textHeight: string;
  trash: string;
  underline: string;
  undo: string;
  unorderedlist: string;
  video: string;
}

/** A group of buttons: its name, then the names of the buttons. */
export type ToolbarGroup = [name: string, buttons: string[]];

/** A paragraph style of the style dropdown. */
export interface StyleTag {
  tag: string;
  title: string;
  style?: string;
  className?: string;
  value?: string;
}

/** An item that a hint offers. What it is depends on `search`. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type HintItem = any;

export interface Hint {
  match: RegExp;
  /** `keyword` is the first group of `match`. The callback may be called later. */
  search(keyword: string, callback: (items?: HintItem[] | null) => void): void;
  /** Returns the markup or element of an item in the list. */
  template?(item: HintItem): JQuery.htmlString | JQuery.Node | JQuery;
  /** Returns what is inserted. By default, it is the item itself. */
  content?(item: HintItem): string | Node;
  /** Data of the hint, which its functions can read from `this`. */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  [data: string]: any;
}

/** Replaces the last word when it is ended by a space, enter or a mark. */
export interface Replace {
  /** Calls `callback` with the replacement, or without one to keep the word. It may do so later. */
  match(keyword: string, callback: (replacement?: string | Node | JQuery | null) => void): void;
}

/** The parts of the page that make up an editor. */
export interface LayoutInfo {
  note: JQuery;
  editor: JQuery;
  toolbar: JQuery;
  editingArea: JQuery;
  editable: JQuery;
  codable: JQuery;
  statusbar: JQuery;
}

/** The handler of an event: the event, then what comes with it. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type EventHandler = (event: any, ...args: any[]) => unknown;

/** A module or plugin. `context.invoke()` reaches all of its methods by name. */
export interface Module {
  shouldInitialize?(): boolean;
  initialize?(): void;
  destroy?(): void;
  events?: Record<string, EventHandler>;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  [member: string]: any;
}

/** The constructor of a module. Plugins may also be plain functions. */
export type ModuleConstructor =
  | (new (context: Context) => Module)
  | ((this: Module, context: Context) => void);

/** What is kept with `context.memo()`: buttons (`button.*`) and help (`help.*`). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Memo = any;

/** Called with the original element as `this`. */
type Callback<Args extends unknown[] = []> = ((this: HTMLElement, ...args: Args) => unknown) | null;

export interface Callbacks {
  /** Replaces `formatBlock`. Unlike the others, it gets the editor module as `this`. */
  onApplyCustomStyle: ((
    this: Editor,
    $target: JQuery | undefined,
    context: Context,
    onFormatBlock: (tagName: string, $target?: JQuery) => void,
    tagName: string
  ) => unknown) | null;
  onBeforeCommand: Callback<[contents: string]>;
  onBlur: Callback<[event: JQuery.TriggeredEvent]>;
  onBlurCodeview: Callback<[contents: string, event: JQuery.TriggeredEvent | CodeMirrorEditor]>;
  onChange: Callback<[contents: string, $editable: JQuery]>;
  onChangeCodeview: Callback<[contents: string, codable: JQuery | CodeMirrorEditor]>;
  onDestroy: Callback<[context: Context]>;
  onDialogShown: Callback;
  onDisable: Callback<[disabled: boolean]>;
  onEnter: Callback<[event: JQuery.TriggeredEvent]>;
  onFocus: Callback<[event: JQuery.TriggeredEvent]>;
  onImageLinkInsert: Callback<[url: string]>;
  onImageUpload: Callback<[files: FileList | File[]]>;
  onImageUploadError: Callback<[error?: string | JQuery]>;
  onInit: Callback<[layoutInfo: LayoutInfo]>;
  onKeydown: Callback<[event: JQuery.TriggeredEvent]>;
  onKeyup: Callback<[event: JQuery.TriggeredEvent]>;
  onMousedown: Callback<[event: JQuery.TriggeredEvent]>;
  onMouseup: Callback<[event: JQuery.TriggeredEvent]>;
  onPaste: Callback<[event: JQuery.TriggeredEvent]>;
  onScroll: Callback<[event: JQuery.TriggeredEvent]>;
  /** The callback of an event that a plugin triggers. */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  [name: `on${string}`]: ((this: any, ...args: any[]) => unknown) | null;
}

/** The options as an editor sees them, with every default filled in. */
export interface Settings {
  /** Set by the editor. */
  id: string;
  /** The texts of the chosen language, filled in by the editor. */
  langInfo: LangInfo;
  editing: boolean;
  modules: Record<string, ModuleConstructor>;
  buttons: Record<string, (context: Context) => JQuery>;
  lang: string;

  followingToolbar: boolean;
  toolbarPosition: 'top' | 'bottom';
  toolbarContainer?: string | Element | JQuery;
  otherStaticBar: string | Element | JQuery;
  codeviewKeepButton: boolean;
  toolbar: ToolbarGroup[] | false;

  popatmouse: boolean;
  /** Replaced as a whole: a popover that is left out is not shown. */
  popover: {
    image?: ToolbarGroup[];
    link?: ToolbarGroup[];
    table?: ToolbarGroup[];
    air?: ToolbarGroup[];
    /** The popover of a plugin. */
    [name: string]: ToolbarGroup[] | undefined;
  };

  linkAddNoReferrer: boolean;
  linkAddNoOpener: boolean;
  linkTargetBlank: boolean;
  disableLinkTarget?: boolean;
  onCreateLink?: (url: string) => string;

  airMode: boolean;
  overrideContextMenu: boolean;

  width: number | string | null;
  height: number | string | null;
  minHeight?: number | null;
  maxHeight?: number | null;
  focus: boolean;
  /**
   * Leave Tab and Shift+Tab to the browser, which moves the focus out of the
   * editor. With `false` their entries of `keyMap` run: by default they insert
   * `tabSize` spaces and move between the cells of a table.
   */
  tabDisable: boolean;
  tabSize: number;
  styleWithCSS: boolean;
  shortcuts: boolean;
  textareaAutoSync: boolean;
  tooltip: boolean | 'auto';
  container: string | Element | JQuery | null;
  direction?: string;
  maxTextLength: number;
  blockquoteBreakingLevel: 0 | 1 | 2;
  spellCheck: boolean;
  disableGrammar: boolean;
  disableDragAndDrop?: boolean;
  disableResizeEditor?: boolean;
  disableResizeImage?: boolean;
  placeholder: string | null;
  inheritPlaceholder: boolean;
  recordEveryKeystroke: boolean;
  historyLimit: number;
  showDomainOnlyForAutolink: boolean;

  replace?: Replace;
  hint?: Hint | Hint[];
  hintMode: 'word' | 'words';
  hintSelect: 'after' | 'next';
  hintDirection: 'bottom' | 'top';

  styleTags: (string | StyleTag)[];
  fontNames: string[];
  fontNamesIgnoreCheck: string[];
  addDefaultFonts: boolean;
  fontSizes: string[];
  fontSizeUnits: string[];
  colors: string[][];
  colorsName: string[][];
  colorButton: { foreColor: string; backColor: string };
  lineHeights: string[];
  tableClassName: string | string[];
  insertTableMaxSize: { col: number; row: number };

  dialogsInBody: boolean;
  dialogsFade: boolean;

  /** In bytes. */
  maximumImageFileSize: number | null;
  acceptImageFileTypes: string;
  allowClipboardImagePasting: boolean;
  /**
   * Whether to clean HTML that is pasted from Word, Excel, Outlook or Google
   * Docs, and to keep the style sheets of other pages out of the document. If
   * false, it is left to the browser. The filter of the code view has no part in
   * this: `codeviewFilter` is about HTML that the user writes.
   */
  cleanPaste: boolean;

  callbacks: Partial<Callbacks>;

  /** Options of CodeMirror, and `CodeMirrorConstructor` to use a certain one. */
  codemirror: Record<string, unknown>;
  prettifyHtml?: boolean;
  codeviewFilter: boolean;
  codeviewFilterRegex: RegExp | string;
  codeviewIframeFilter: boolean;
  codeviewIframeWhitelistSrc: string[];
  codeviewIframeWhitelistSrcBase: string[];

  /** The method to invoke for a shortcut such as `CTRL+B`. Replaced as a whole. */
  keyMap: {
    pc: Record<string, string>;
    mac: Record<string, string>;
  };
  icons: Icons;
}

/** The options of `$(...).summernote(options)`. */
export type Options = Partial<Omit<Settings, 'id' | 'langInfo' | 'icons'>> & {
  icons?: Partial<Icons>;
  // options of plugins
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  [option: string]: any;
};

/** A part of the user interface that is not in the page yet. */
export interface Component {
  render($parent?: JQuery): JQuery;
}

/** What every component takes. */
export interface ComponentOptions {
  className?: string;
  contents?: JQuery.htmlString | JQuery.Node | JQuery.Node[] | JQuery;
  data?: Record<string, string | number | null>;
  children?: Component[];
  click?: EventHandler;
  callback?: ($node: JQuery) => void;
}

/** Creates a component from its children, its options, or both. */
export interface ComponentFactory<O extends ComponentOptions = ComponentOptions> {
  (childrenOrOptions?: Component[] | O, options?: O): Component;
}

export interface ButtonOptions extends ComponentOptions {
  tooltip?: string;
  container?: Settings['container'];
  codeviewButton?: boolean;
  codeviewKeepButton?: boolean;
}

/** An item of a dropdown: text, or an object that `template` turns into it. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type DropdownItem = any;

export interface DropdownOptions extends ComponentOptions {
  items?: string | DropdownItem[];
  title?: string;
  template?: (item: DropdownItem) => string;
  checkClassName?: string;
  codeviewKeepButton?: boolean;
  itemClick?: (event: JQuery.TriggeredEvent, item: DropdownItem, value: string) => void;
}

export interface DialogOptions extends ComponentOptions {
  title?: string;
  body?: string;
  footer?: string;
  fade?: boolean;
  lang?: LangInfo;
}

export interface PopoverOptions extends ComponentOptions {
  direction?: string;
  hideArrow?: boolean;
}

export interface CheckboxOptions extends ComponentOptions {
  id?: string;
  text?: string;
  checked?: boolean;
}

export interface PaletteOptions extends ComponentOptions {
  colors: string[][];
  colorsName: string[][];
  eventName: string;
  container?: Settings['container'];
  tooltip?: Settings['tooltip'];
}

/** The user interface of a style, such as Bootstrap 5. */
export interface UI {
  editor: ComponentFactory;
  toolbar: ComponentFactory;
  editingArea: ComponentFactory;
  codable: ComponentFactory;
  editable: ComponentFactory;
  statusbar: ComponentFactory;
  airEditor: ComponentFactory;
  airEditable: ComponentFactory;
  buttonGroup: ComponentFactory;
  button(options: ButtonOptions): Component;
  dropdown: ComponentFactory<DropdownOptions>;
  dropdownCheck: ComponentFactory<DropdownOptions>;
  dropdownButtonContents(contents: string, options: Settings): string;
  palette: ComponentFactory<PaletteOptions>;
  dialog: ComponentFactory<DialogOptions>;
  popover: ComponentFactory<PopoverOptions>;
  checkbox: ComponentFactory<CheckboxOptions>;
  icon(iconClassName: string, tagName?: string): string;
  options: Settings;

  /** Enables the buttons if `isEnable` is truthy, such as the text of an input. */
  toggleBtn($btn: JQuery, isEnable: unknown): void;
  toggleBtnActive($btn: JQuery, isActive: boolean): void;
  /** Lets Tab reach one button of the toolbar. Called when its buttons change. */
  updateTabStop?($toolbar: JQuery): void;
  onDialogShown($dialog: JQuery, handler: EventHandler): void;
  onDialogHidden($dialog: JQuery, handler: EventHandler): void;
  showDialog($dialog: JQuery): void;
  hideDialog($dialog: JQuery): void;
  createLayout($note: JQuery): LayoutInfo;
  removeLayout($note: JQuery, layoutInfo: LayoutInfo): void;

  /** Some styles have more components. */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  [name: string]: any;
}

/** `$.summernote` */
export interface SummernoteStatic {
  version: string;
  /** The name of the style: `bs3`, `bs4`, `bs5` or `lite`. */
  interface: string;
  options: Settings;
  lang: { 'en-US': LangInfo } & Record<string, DeepPartial<LangInfo>>;
  plugins: Record<string, ModuleConstructor>;
  /** The user interface of the editor that was created last. */
  ui: UI;
  ui_template: (options: Settings) => UI;
  dom: typeof dom;
  range: typeof range;
  lists: typeof lists;
}

declare global {
  interface JQueryStatic {
    summernote: SummernoteStatic;
  }

  interface JQuery {
    /** Creates an editor for each of the elements. */
    summernote(options?: Options): this;
    /** Returns the content of the first editor. */
    summernote(method: 'code'): string;
    /**
     * Calls a method of the first editor, such as `'code'`, `'editor.bold'` or
     * `'insertText'`. Returns what the method returns.
     */
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    summernote(method: string, ...args: any[]): any;
  }
}
