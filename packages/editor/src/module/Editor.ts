import env from '@summernote/core/env';
import key from '@summernote/core/key';
import lists from '@summernote/core/lists';
import dom from '@summernote/core/dom';
import range from '@summernote/core/range';
import { isForbiddenLink } from '@summernote/core/disarm';
import { discard, setContents } from '@summernote/core/contents';
import { setStyle } from '@summernote/core/css';
import { setOuterHeight, setOuterWidth, widthOf } from '@summernote/core/geometry';
import { prettyMarkupOf } from '@summernote/core/serialize';
import { getHost } from '../host';
import History from '@summernote/core/editing/History';
import Style from '@summernote/core/editing/Style';
import * as format from '@summernote/core/editing/Format';
import Typing from '@summernote/core/editing/Typing';
import Table from '@summernote/core/editing/Table';
import Bullet from '@summernote/core/editing/Bullet';
import type Context from '../Context';
import type { WrappedRange } from '@summernote/core/range';
import type { EventHandler, LangInfo, Settings } from '../types';

/** A command that runs between `beforeCommand` and `afterCommand`. */
type Command<Args extends unknown[] = []> = (this: Editor, ...args: Args) => void;

/** What `createLink` takes. */
export interface LinkOptions {
  url: string;
  text: string;
  isNewWindow?: boolean;
  /** What to replace with the link, by default the last range. */
  range?: WrappedRange | null;
}

/** What `getLinkInfo` returns. */
export interface LinkInfo {
  range: WrappedRange;
  text: string;
  url: string | undefined;
  /** Missing if there is no link yet. */
  isNewWindow?: boolean;
}

type FormatCommand = format.ToggleName | `justify${'Left' | 'Center' | 'Right' | 'Full'}` |
  'removeFormat' | 'foreColor' | 'backColor' | 'formatBlock' | 'unlink';

type HeadingCommand = `formatH${1 | 2 | 3 | 4 | 5 | 6}`;

/** What browsers say about these commands in their input events. */
const INPUT_TYPES: Record<FormatCommand, string> = {
  bold: 'formatBold',
  italic: 'formatItalic',
  underline: 'formatUnderline',
  strikethrough: 'formatStrikeThrough',
  superscript: 'formatSuperscript',
  subscript: 'formatSubscript',
  justifyLeft: 'formatJustifyLeft',
  justifyCenter: 'formatJustifyCenter',
  justifyRight: 'formatJustifyRight',
  justifyFull: 'formatJustifyFull',
  removeFormat: 'formatRemove',
  foreColor: 'formatFontColor',
  backColor: 'formatBackColor',
  formatBlock: '',
  unlink: '',
};

const KEY_BOGUS = 'bogus';
const MAILTO_PATTERN = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
const TEL_PATTERN = /^(\+?\d{1,3}[\s-]?)?(\d{1,4})[\s-]?(\d{1,4})[\s-]?(\d{1,4})$/;
const URL_SCHEME_PATTERN = /^([A-Za-z][A-Za-z0-9+-.]*\:|#|\/)/;

/** The selection of the browser, or null if it is not in the editable. */
function getSelection(editable: HTMLElement): WrappedRange | null {
  const rng = range.create();
  return rng && editable.contains(rng.sc) && editable.contains(rng.ec) ? rng : null;
}

/**
 * Make the selection the last range if it moved since that was set. It also
 * moves without a key or mouse event in the editable. One that did not move is
 * left alone, as the last range may have been set to something else since.
 */
function followSelection(editor: Editor) {
  const rng = editor.hasFocus() ? getSelection(editor.editable) : null;
  const last = editor.lastSelection;
  if (rng && !(last && rng.sc === last.sc && rng.so === last.so && rng.ec === last.ec && rng.eo === last.eo)) {
    editor.setLastRange(rng);
  }
}

/**
 * Set the focus for a command. If a field of a dropdown or of the page took the
 * selection, or iOS dropped it, the browser would put the caret at the start.
 */
function focusSelection(editor: Editor) {
  const { context, editable, lastRange: last } = editor;
  if (last && editor.lastSelection && !editor.hasFocus() && !getSelection(editable) &&
      editable.contains(last.sc) && editable.contains(last.ec) &&
      !context.isDisabled() && !context.invoke('codeview.isActivated')) {
    last.select();
  }
  editor.focus();
  followSelection(editor);
}

/** The image or video that a command is for. Sites may have saved a jQuery object. */
const getTarget = (editor: Editor): HTMLElement | undefined => getHost().wrap(editor.restoreTarget())[0];

/**
 * @class Editor
 */
export default class Editor {
  context: Context;
  $note: JQuery;
  $editor: JQuery;
  $editable: JQuery;
  options: Settings;
  lang: LangInfo;
  editable: HTMLElement;
  lastRange: WrappedRange | null;
  /** The selection of the browser in the editable when the last range was set. */
  lastSelection: WrappedRange | null;
  /** An object, as sites can call functions of a module by name. */
  selectionListener: EventListenerObject;
  snapshot: ReturnType<History['makeSnapshot']> | null;
  hasKeyShortCut?: boolean;
  filler?: Node | null;
  /** Removes the styles that the browser adds to text it moves to another block. */
  cleanJoin?: (() => void) | null;
  /** Whether an input event comes from a command that triggers change itself. */
  isChangeTriggered?: boolean;
  /** Runs while a change that the input event told about is still to be triggered. */
  changeTimer: number | null;

  style: Style;
  table: Table;
  typing: Typing;
  bullet: Bullet;
  history: History;

  // native commands
  bold!: Command<[value?: string]>;
  italic!: Command<[value?: string]>;
  underline!: Command<[value?: string]>;
  strikethrough!: Command<[value?: string]>;
  superscript!: Command<[value?: string]>;
  subscript!: Command<[value?: string]>;
  justifyLeft!: Command<[value?: string]>;
  justifyCenter!: Command<[value?: string]>;
  justifyRight!: Command<[value?: string]>;
  justifyFull!: Command<[value?: string]>;
  removeFormat!: Command<[value?: string]>;
  backColor!: Command<[value?: string]>;

  formatH1!: Command;
  formatH2!: Command;
  formatH3!: Command;
  formatH4!: Command;
  formatH5!: Command;
  formatH6!: Command;

  fontName: Command<[value: string]>;
  fontSize: Command<[value: string | number]>;
  fontSizeUnit: Command<[value: string]>;
  insertParagraph: Command;
  insertOrderedList: Command;
  insertUnorderedList: Command;
  indent: Command;
  outdent: Command;
  insertNode: Command<[node: Node]>;
  insertText: Command<[text: string]>;
  pasteText: (text: string) => void;
  pasteHTML: Command<[markup: string]>;
  insertContents: Command<[container: Node]>;
  pasteContents: Command<[container: Node]>;
  formatBlock: Command<[tagName: string, $target?: JQuery]>;
  insertHorizontalRule: Command;
  lineHeight: Command<[value: string | number]>;
  createLink: Command<[linkInfo: LinkOptions]>;
  color: Command<[colorInfo: { foreColor?: string; backColor?: string }]>;
  foreColor: Command<[colorCode: string]>;
  insertTable: Command<[dimension: string]>;
  removeMedia: Command;
  floatMe: Command<[value: string]>;
  resize: Command<[value: string | number]>;

  constructor(context: Context) {
    this.context = context;

    this.$note = context.layoutInfo.note;
    this.$editor = context.layoutInfo.editor;
    this.$editable = context.layoutInfo.editable;
    this.options = context.options;
    this.lang = this.options.langInfo;

    this.editable = this.$editable[0];
    this.lastRange = null;
    this.lastSelection = null;
    this.selectionListener = { handleEvent: () => followSelection(this) };
    this.snapshot = null;
    this.changeTimer = null;

    this.style = new Style();
    this.table = new Table();
    this.typing = new Typing(context);
    this.bullet = new Bullet();
    this.history = new History(context);

    this.context.memo('help.escape', this.lang.help.escape);
    this.context.memo('help.undo', this.lang.help.undo);
    this.context.memo('help.redo', this.lang.help.redo);
    this.context.memo('help.tab', this.lang.help.tab);
    this.context.memo('help.untab', this.lang.help.untab);
    this.context.memo('help.insertParagraph', this.lang.help.insertParagraph);
    this.context.memo('help.insertOrderedList', this.lang.help.insertOrderedList);
    this.context.memo('help.insertUnorderedList', this.lang.help.insertUnorderedList);
    this.context.memo('help.indent', this.lang.help.indent);
    this.context.memo('help.outdent', this.lang.help.outdent);
    this.context.memo('help.formatPara', this.lang.help.formatPara);
    this.context.memo('help.insertHorizontalRule', this.lang.help.insertHorizontalRule);
    this.context.memo('help.fontName', (this.lang.help as { fontName?: string }).fontName);

    // the commands that browsers have as well
    const commands = [
      'bold', 'italic', 'underline', 'strikethrough', 'superscript', 'subscript',
      'justifyLeft', 'justifyCenter', 'justifyRight', 'justifyFull',
      'formatBlock', 'removeFormat', 'backColor',
    ] as const;

    for (let idx = 0, len = commands.length; idx < len; idx++) {
      (this as Editor)[commands[idx]] = ((sCmd) => {
        return (value?: string) => {
          this.beforeCommand();
          this.applyFormat(sCmd, value, false);
          this.setLastRange(); // the command may have replaced its nodes
          this.afterCommand(true); // as the input event leads to change
        };
      })(commands[idx]);
      this.context.memo('help.' + commands[idx], (this.lang.help as Partial<Record<string, string>>)[commands[idx]]);
    }

    this.fontName = this.wrapCommand((value) => {
      return this.fontStyling('font-family', env.validFontName(value));
    });

    this.fontSize = this.wrapCommand((value) => {
      const unit = this.currentStyle()['font-size-unit'] || 'px';
      return this.fontStyling('font-size', (value as string) + unit);
    });

    this.fontSizeUnit = this.wrapCommand((value) => {
      const size = this.currentStyle()['font-size'];
      return this.fontStyling('font-size', size + value);
    });

    for (let idx = 1; idx <= 6; idx++) {
      (this as Editor)[('formatH' + idx) as HeadingCommand] = ((idx) => {
        return () => {
          this.formatBlock('H' + idx);
        };
      })(idx);
      this.context.memo('help.formatH' + idx, this.lang.help[('formatH' + idx) as HeadingCommand]);
    }

    this.insertParagraph = this.wrapCommand(() => {
      this.typing.insertParagraph(this.editable);
    });

    this.insertOrderedList = this.wrapCommand(() => {
      this.bullet.insertOrderedList(this.editable);
    });

    this.insertUnorderedList = this.wrapCommand(() => {
      this.bullet.insertUnorderedList(this.editable);
    });

    this.indent = () => {
      this.beforeCommand();
      this.bullet.indent(this.editable);
      // the first item of a list stays as it is
      this.afterCommand(this.history.isRecorded());
    };

    this.outdent = this.wrapCommand(() => {
      this.bullet.outdent(this.editable);
    });

    /**
     * insertNode
     * insert node
     * @param {Node} node
     */
    this.insertNode = this.wrapCommand((node) => {
      const text = node.nodeType === Node.COMMENT_NODE ? '' : node.textContent || '';
      if (this.isLimited(text.length)) {
        return;
      }
      const rng = this.getLastRange();
      rng.insertNode(node);
      this.setLastRange(range.createFromNodeAfter(node).select());
    });

    /**
     * insert text
     * @param {String} text
     */
    this.insertText = this.wrapCommand((text) => {
      if (this.isLimited(text.length)) {
        return;
      }
      const rng = this.getLastRange();
      const textNode = rng.insertNode(dom.createText(text));
      this.setLastRange(range.create(textNode, dom.nodeLength(textNode)).select());
    });

    /**
     * paste plain text the way the browser does, with its line breaks
     * @param {String} text
     */
    this.pasteText = (text) => {
      if (this.isLimited(text.length)) {
        return;
      }
      this.beforeCommand();
      this.getLastRange().select();
      // The input event would trigger change once more, and only later.
      const stop = (event: Event) => event.stopImmediatePropagation();
      document.addEventListener('input', stop, true);
      document.execCommand('insertText', false, text);
      document.removeEventListener('input', stop, true);
      this.setLastRange();
      this.afterCommand();
    };

    /**
     * paste HTML
     * @param {String} markup
     */
    this.pasteHTML = this.wrapCommand((markup) => {
      if (this.isLimited(markup.length)) {
        return;
      }
      markup = this.context.invoke('codeview.purify', markup);
      const contents = this.getLastRange().pasteHTML(markup);
      if (contents.length) {
        this.setLastRange(range.createFromNodeAfter(lists.last(contents)!).select());
      }
    });

    /**
     * insert the child nodes of the container, like pasteHTML without parsing
     * @param {Node} container
     */
    this.insertContents = this.wrapCommand((container) => {
      if (!container.hasChildNodes() || this.isLimited(container.textContent!.length)) {
        return;
      }
      const contents = this.getLastRange().insertContents(container);
      this.setLastRange(range.createFromNodeAfter(lists.last(contents)!).select());
    });

    /**
     * like insertContents, but replace the selection as a paste does, and put the
     * caret where typing goes on
     * @param {Node} container
     */
    this.pasteContents = this.wrapCommand((container) => {
      const added = container.textContent!.length - (this.context.invoke('cellSelection.getTextLength') || 0);
      if (!container.hasChildNodes() || this.isLimited(added)) {
        return;
      }
      this.context.invoke('cellSelection.replace');
      const rng = this.getLastRange().deleteContents();
      const line = dom.ancestor(rng.sc, (node) => dom.isPara(node) || dom.isCell(node)) as HTMLElement | null;
      const filler = line && dom.isEmpty(line) ? line.querySelector('br') : null;
      let last = lists.last(rng.insertContents(container))!;
      if (filler && (filler.previousSibling || filler.nextSibling)) {
        filler.remove();
      }
      // The contents take the place of an empty line.
      let empty: HTMLElement | null = line;
      while (empty && this.editable.contains(empty) && !dom.isEditable(empty) && !dom.isCell(empty) && dom.isEmpty(empty)) {
        const parent: HTMLElement | null = empty.parentElement;
        empty.remove();
        empty = parent;
      }
      while (last.lastChild && !dom.isBR(last.lastChild)) {
        last = last.lastChild;
      }
      let caret: WrappedRange;
      if (dom.isText(last)) {
        // afterCommand() merges texts, and WebKit does not keep the caret then.
        let offset = last.length;
        for (let prev = last.previousSibling; dom.isText(prev); prev = prev.previousSibling) {
          offset += prev.length;
          last = prev.length ? prev : last;
        }
        this.normalizeContent();
        caret = range.create(last, offset);
      } else if (last.lastChild) {
        caret = range.create(last, dom.position(last.lastChild)); // in front of the <br>
      } else {
        caret = range.createFromNodeAfter(last);
      }
      this.setLastRange(caret.select().scrollIntoView(this.editable));
    });

    /**
     * formatBlock
     *
     * @param {String} tagName
     */
    this.formatBlock = this.wrapCommand((tagName, $target) => {
      const onApplyCustomStyle = this.options.callbacks.onApplyCustomStyle;
      if (onApplyCustomStyle) {
        onApplyCustomStyle.call(this, $target, this.context, this.onFormatBlock.bind(this), tagName);
      } else {
        this.onFormatBlock(tagName, $target);
      }
    });

    /**
     * insert horizontal rule
     */
    this.insertHorizontalRule = this.wrapCommand(() => {
      const hrNode = this.getLastRange().insertNode(dom.create('HR'));
      if (hrNode.nextSibling) {
        this.setLastRange(range.create(hrNode.nextSibling, 0).normalize().select());
      }
    });

    /**
     * lineHeight
     * @param {String} value
     */
    this.lineHeight = this.wrapCommand((value) => {
      this.style.stylePara(this.getLastRange(), {
        lineHeight: value,
      });
    });

    const insertLink = this.wrapCommand((linkInfo: LinkOptions, linkUrl: string) => {
      const rel: string[] = [];
      const linkText = linkInfo.text;
      const isNewWindow = linkInfo.isNewWindow;
      if (this.options.linkAddNoReferrer) {
        rel.push('noreferrer');
      }
      if (this.options.linkAddNoOpener) {
        rel.push('noopener');
      }
      let rng = linkInfo.range || this.getLastRange();
      const additionalTextLength = linkText.length - rng.toString().length;
      if (additionalTextLength > 0 && this.isLimited(additionalTextLength)) {
        return;
      }
      const isTextChanged = rng.toString() !== linkText;

      let anchors: Node[] = [];
      if (isTextChanged) {
        rng = rng.deleteContents();
        const anchor = dom.create('A');
        anchor.textContent = linkText;
        anchors.push(rng.insertNode(anchor));
      } else {
        anchors = format.wrapWithLink(rng);
      }

      (anchors as HTMLElement[]).forEach((anchor) => {
        // onCreateLink may return nothing, which leaves the link alone, or null
        if (linkUrl === null) {
          anchor.removeAttribute('href');
        } else if (linkUrl !== undefined) {
          anchor.setAttribute('href', linkUrl);
        }
        if (isNewWindow) {
          anchor.setAttribute('target', '_blank');
          if (rel.length) {
            anchor.setAttribute('rel', rel.join(' '));
          }
        } else {
          anchor.removeAttribute('target');
        }
      });

      if (anchors.length) {
        this.setLastRange(
          this.createRangeFromList(anchors).select()
        );
      }
    });

    /**
     * create link (command), but none that runs a script
     *
     * @param {Object} linkInfo
     */
    this.createLink = (linkInfo) => {
      let linkUrl = linkInfo.url;

      // handle spaced urls from input
      if (typeof linkUrl === 'string') {
        linkUrl = linkUrl.trim();
      }

      if (this.options.onCreateLink) {
        linkUrl = this.options.onCreateLink(linkUrl);
      } else {
        linkUrl = this.checkLinkUrl(linkUrl);
      }

      // before the command starts, as that would add an undo step
      if (!isForbiddenLink(linkUrl, this.options)) {
        insertLink.call(this, linkInfo, linkUrl);
      }
    };

    /**
     * setting color
     *
     * @param {Object} sObjColor  color code
     * @param {String} sObjColor.foreColor foreground color
     * @param {String} sObjColor.backColor background color
     */
    this.color = this.wrapCommand((colorInfo) => {
      const foreColor = colorInfo.foreColor;
      const backColor = colorInfo.backColor;

      if (foreColor) { this.applyFormat('foreColor', foreColor); }
      if (backColor) { this.applyFormat('backColor', backColor); }
    });

    /**
     * Set foreground color
     *
     * @param {String} colorCode foreground color code
     */
    this.foreColor = this.wrapCommand((colorInfo) => {
      this.applyFormat('foreColor', colorInfo);
    });

    /**
     * insert Table
     *
     * @param {String} dimension of table (ex : "5x5")
     */
    this.insertTable = this.wrapCommand((dim) => {
      const dimension = dim.split('x');

      const rng = this.getLastRange().deleteContents();
      rng.insertNode(this.table.createTable(dimension[0] as unknown as number, dimension[1] as unknown as number, this.options));
    });

    /**
     * remove media object and Figure Elements if media object is img with Figure.
     */
    this.removeMedia = this.wrapCommand(() => {
      const target = getTarget(this);
      const parent = target?.parentElement;
      const figure = parent?.closest('figure');
      if (figure) {
        discard([figure]);
      } else {
        target?.remove(); // keeps its data, as onMediaDelete gets it
      }

      this.setLastRange();
      this.context.triggerEvent('media.delete', getHost().wrap(figure ? parent : target), this.$editable);
    });

    /**
     * float me
     *
     * @param {String} value
     */
    this.floatMe = this.wrapCommand((value) => {
      const target = getTarget(this);
      if (target) {
        target.classList.toggle('note-float-left', value === 'left');
        target.classList.toggle('note-float-right', value === 'right');
        setStyle(target, 'float', value === 'none' ? '' : value);
      }
    });

    /**
     * resize overlay element
     * @param {String} value
     */
    this.resize = this.wrapCommand((value) => {
      const target = getTarget(this);
      if (!target) {
        return;
      }
      value = parseFloat(value as string);
      if (value === 0) {
        target.style.width = '';
      } else {
        target.style.width = Math.max(0, value * 100) + '%';
        target.style.height = '';
      }
    });
  }

  initialize() {
    const keepsFiller = ({ keyCode, key: name }: JQuery.TriggeredEvent) => (
      key.isMove(keyCode) || key.isNavigation(keyCode) || /^(?:Shift|Control|Alt|AltGraph|Meta)$/.test(name!)
    );

    // on the host, as sites trigger these events with it
    const on = (types: string, handler: EventHandler) => getHost().on(this.editable, types, handler);

    // bind custom events
    on('keydown', (event: JQuery.TriggeredEvent) => {
      if (event.keyCode === key.code.ENTER) {
        this.context.triggerEvent('enter', event);
      }
      this.context.triggerEvent('keydown', event);

      // keep a snapshot to limit text on input event
      this.snapshot = this.options.maxTextLength > 0 ? this.history.makeSnapshot() : null;
      this.hasKeyShortCut = false;
      if (!event.isDefaultPrevented()) {
        if (this.options.shortcuts) {
          this.hasKeyShortCut = this.handleKeyMap(event);
        } else {
          this.preventDefaultEditableShortCuts(event);
        }
      }
      if (event.keyCode === key.code.BACKSPACE && !event.isDefaultPrevented() && this.joinItem(event)) {
        event.preventDefault();
        this.hasKeyShortCut = true;
      }
      // here, as the key map ends some keys that type with afterCommand()
      const isShortCut = event.metaKey || (event.ctrlKey && !event.altKey);
      if (!event.isDefaultPrevented() && !isShortCut && !keepsFiller(event)) {
        this.selectFiller();
      }
      if (this.isLimited(1, event)) {
        const lastRange = this.getLastRange();
        if (lastRange.eo - lastRange.so === 0) {
          return false;
        }
      }
      this.setLastRange();

      // record undo in the key event except keyMap.
      if (this.options.recordEveryKeystroke) {
        if (this.hasKeyShortCut === false) {
          this.history.recordCommand();
        }
      }
    });
    on('keyup', (event: JQuery.TriggeredEvent) => {
      this.setLastRange();
      if (!keepsFiller(event)) {
        this.collapseFiller();
      }
      this.context.triggerEvent('keyup', event);
    });
    on('focus', (event: JQuery.TriggeredEvent) => {
      this.setLastRange();
      this.context.triggerEvent('focus', event);
    });
    on('blur', (event: JQuery.TriggeredEvent) => {
      this.context.triggerEvent('blur', event);
    });
    on('mousedown', (event: JQuery.TriggeredEvent) => {
      this.context.triggerEvent('mousedown', event);
    });
    on('mouseup', (event: JQuery.TriggeredEvent) => {
      this.setLastRange();
      this.history.recordCommand();
      this.context.triggerEvent('mouseup', event);
    });
    on('scroll', (event: JQuery.TriggeredEvent) => {
      this.context.triggerEvent('scroll', event);
    });
    on('paste', (event: JQuery.TriggeredEvent) => {
      this.selectFiller();
      this.setLastRange();
      this.history.recordChanges();
      this.context.triggerEvent('paste', event);
    });
    on('copy', (event: JQuery.TriggeredEvent) => {
      this.context.triggerEvent('copy', event);
    });
    on('beforeinput', (event: JQuery.TriggeredEvent) => {
      this.history.openStep();
      this.filler = this.getFillerRange()?.sc ?? null;
      const input = event.originalEvent as InputEvent | undefined;
      // what is pasted has styles of its own
      const isJoin = !!input && !input.isComposing && !/^insertFrom/.test(input.inputType);
      const target = isJoin && input.getTargetRanges?.()[0];
      this.cleanJoin = target ? format.watchJoin(target) : null;
    });
    on('input', (event: JQuery.TriggeredEvent) => {
      this.cleanJoin?.();
      this.cleanJoin = null;
      if (!(event.originalEvent as InputEvent | undefined)?.isComposing) {
        this.removeFiller();
      }
      // To limit composition characters (e.g. Korean)
      if (this.isLimited(0) && this.snapshot) {
        this.history.applySnapshot(this.snapshot);
      }
    });

    this.editable.setAttribute('spellcheck', String(this.options.spellCheck));

    this.editable.setAttribute('autocorrect', String(this.options.spellCheck));

    if (this.options.disableGrammar) {
      this.editable.setAttribute('data-gramm', 'false');
    }

    // init content before set event, but not on reset, which has cleared the
    // editable: a note that is not a textarea still has its old contents
    if (!this.editable.innerHTML) {
      getHost().setContents(this.editable, prettyMarkupOf(this.$note[0]) || dom.emptyPara);
    }

    on(env.inputEventName, () => {
      if (!this.isChangeTriggered) {
        clearTimeout(this.changeTimer!);
        this.changeTimer = window.setTimeout(() => this.flushChange(), 10);
      }
    });

    on('focusin', (event: JQuery.TriggeredEvent) => {
      this.context.triggerEvent('focusin', event);
    });
    on('focusout', (event: JQuery.TriggeredEvent) => {
      this.context.triggerEvent('focusout', event);
    });

    if (this.options.airMode) {
      if (this.options.overrideContextMenu) {
        getHost().on(this.$editor[0], 'contextmenu.editor', (event: JQuery.TriggeredEvent) => {
          this.context.triggerEvent('contextmenu', event);
          return false;
        });
      }
    } else {
      if (this.options.width) {
        setOuterWidth(this.$editor[0], this.options.width);
      }
      if (this.options.height) {
        setOuterHeight(this.editable, this.options.height);
      }
      if (this.options.maxHeight) {
        setStyle(this.editable, 'max-height', this.options.maxHeight);
      }
      if (this.options.minHeight) {
        setStyle(this.editable, 'min-height', this.options.minHeight);
      }
    }

    document.addEventListener('selectionchange', this.selectionListener);

    this.history.recordUndo();
    this.setLastRange();
  }

  /**
   * Trigger change now if it is still to come after an input event.
   */
  flushChange() {
    if (this.changeTimer !== null) {
      clearTimeout(this.changeTimer);
      this.changeTimer = null;
      this.context.triggerEvent('change', this.history.html(), this.$editable);
    }
  }

  destroy() {
    this.flushChange();
    document.removeEventListener('selectionchange', this.selectionListener);
    getHost().off(this.editable);
    getHost().off(this.$editor[0], '.editor');
    this.history.destroy();
  }

  handleKeyMap(event: JQuery.TriggeredEvent): boolean {
    const keyMap = this.options.keyMap[env.isMac ? 'mac' : 'pc'];
    const keys: string[] = [];

    if (event.metaKey) { keys.push('CMD'); }
    if (event.ctrlKey && !event.altKey) { keys.push('CTRL'); }
    if (event.shiftKey) { keys.push('SHIFT'); }

    const keyName = key.nameFromCode[event.keyCode!];
    if (keyName) {
      keys.push(keyName);
    }

    const eventName = keyMap[keys.join('+')];

    if (keyName === 'TAB' && this.options.tabDisable) {
      this.afterCommand();
    } else if (eventName) {
      if (this.context.invoke(eventName) !== false) {
        event.preventDefault();
        return true;
      }
    } else if (key.isEdit(event.keyCode)) {
      if (key.isRemove(event.keyCode)) {
        this.context.invoke('removed');
      }
      this.afterCommand();
    }
    return false;
  }

  preventDefaultEditableShortCuts(event: JQuery.TriggeredEvent) {
    // B(Bold, 66) / I(Italic, 73) / U(Underline, 85)
    if ((event.ctrlKey || event.metaKey) &&
      lists.contains([66, 73, 85], event.keyCode)) {
      event.preventDefault();
    }
  }

  isLimited(pad?: number, event?: JQuery.TriggeredEvent): boolean {
    pad = pad || 0;

    if (typeof event !== 'undefined') {
      if (key.isMove(event.keyCode) ||
          key.isNavigation(event.keyCode) ||
          (event.ctrlKey || event.metaKey) ||
          lists.contains([key.code.BACKSPACE, key.code.DELETE, key.code.TAB], event.keyCode)) {
        return false;
      }
    }

    if (this.options.maxTextLength > 0) {
      if ((this.editable.textContent!.length + pad) > this.options.maxTextLength) {
        return true;
      }
    }
    return false;
  }

  checkLinkUrl(linkUrl: string): string {
    if (MAILTO_PATTERN.test(linkUrl)) {
      return 'mailto:' + linkUrl;
    } else if (TEL_PATTERN.test(linkUrl)) {
      return 'tel:' + linkUrl;
    } else if (!URL_SCHEME_PATTERN.test(linkUrl)) {
      return 'http://' + linkUrl;
    }
    return linkUrl;
  }

  /**
   * create range
   * @return {WrappedRange}
   */
  createRange(): WrappedRange {
    this.focus();
    this.setLastRange();
    return this.getLastRange();
  }

  /**
   * create a new range from the list of elements
   *
   * @param {list} dom element list
   * @return {WrappedRange}
   */
  createRangeFromList(lst: Node[]): WrappedRange {
    const startRange = range.createFromNodeBefore(lists.head(lst)!);
    const startPoint = startRange.getStartPoint();
    const endRange = range.createFromNodeAfter(lists.last(lst)!);
    const endPoint = endRange.getEndPoint();

    return range.create(
      startPoint.node,
      startPoint.offset,
      endPoint.node,
      endPoint.offset
    );
  }

  /**
   * set the last range
   *
   * if given rng is exist, set rng as the last range
   * or create a new range at the end of the document
   *
   * @param {WrappedRange} rng
   */
  setLastRange(rng?: WrappedRange | null) {
    if (rng) {
      this.lastRange = rng;
    } else {
      this.lastRange = range.create(this.editable);

      // The selection may be outside, or in another editor of the page.
      if (!this.editable.contains(this.lastRange.sc)) {
        this.lastRange = range.createFromBodyElement(this.editable);
      }
    }
    this.lastSelection = getSelection(this.editable);
  }

  getLastRange(ignored?: JQuery): WrappedRange;
  /**
   * get the last range
   *
   * if there is a saved last range, return it
   * or create a new range and return it
   *
   * @return {WrappedRange}
   */
  getLastRange() {
    // its nodes are gone once a site has set the contents
    if (!this.lastRange || !this.editable.contains(this.lastRange.sc) || !this.editable.contains(this.lastRange.ec)) {
      this.setLastRange();
    }
    return this.lastRange!;
  }

  /**
   * saveRange
   *
   * save current range
   *
   * @param {Boolean} [thenCollapse=false]
   */
  saveRange(thenCollapse?: boolean) {
    if (thenCollapse) {
      this.getLastRange().collapse().select();
    }
  }

  /**
   * restoreRange
   *
   * restore lately range
   */
  restoreRange() {
    if (this.lastRange) {
      this.lastRange.select();
      this.focus();
    }
  }

  saveTarget(node: HTMLElement) {
    getHost().setData(this.editable, 'target', node);
  }

  clearTarget() {
    getHost().removeData(this.editable, 'target');
  }

  restoreTarget(): HTMLElement | undefined {
    return getHost().getData(this.editable, 'target');
  }

  /**
   * currentStyle
   *
   * current style
   * @return {Object|Boolean} unfocus
   */
  currentStyle() {
    const rng = range.create();
    // WebKit may select the document itself, which has no style
    return rng && rng.sc !== document
      ? this.style.current(rng.normalize())
      : this.style.fromNode(this.editable);
  }

  /**
   * style from node
   *
   * @param {jQuery} $node
   * @return {Object}
   */
  styleFromNode($node: JQuery) {
    return this.style.fromNode($node[0]);
  }

  /**
   * undo
   */
  undo() {
    this.context.triggerEvent('before.command', this.history.html());
    this.history.undo();
    this.setLastRange(); // the nodes of the old one are gone
    this.context.triggerEvent('change', this.history.html(), this.$editable);
  }

  /*
  * commit
  */
  commit() {
    this.context.triggerEvent('before.command', this.history.html());
    this.history.commit();
    this.context.triggerEvent('change', this.history.html(), this.$editable);
  }

  /**
   * redo
   */
  redo() {
    this.context.triggerEvent('before.command', this.history.html());
    this.history.redo();
    this.setLastRange();
    this.context.triggerEvent('change', this.history.html(), this.$editable);
  }

  /**
   * Give what changed since the last record an undo step of its own, before and
   * after the contents are set without a command.
   */
  recordChanges() {
    this.history.recordChanges();
  }

  /**
   * before command
   */
  beforeCommand() {
    this.context.triggerEvent('before.command', this.history.html());

    // Set styleWithCSS before run a command
    document.execCommand('styleWithCSS', false, this.options.styleWithCSS as unknown as string);

    // keep focus on editable before command execution
    focusSelection(this);

    // record what was typed since the last record, so that undoing the command
    // does not take it back as well
    this.history.recordChanges();
    this.history.openStep();
    this.selectFiller();
  }

  /**
   * after command
   * @param {Boolean} isPreventTrigger
   */
  afterCommand(isPreventTrigger?: boolean) {
    this.normalizeContent();
    this.collapseFiller();
    this.history.recordCommand();
    if (!isPreventTrigger) {
      this.context.triggerEvent('change', this.history.html(), this.$editable);
    }
  }

  /**
   * The selected part of the filler that holds a new font until text is typed,
   * see fontStyling().
   */
  getFillerRange(): WrappedRange | null {
    const rng = range.create();
    if (!rng || !this.editable.contains(rng.ec) || !dom.isText(rng.ec) ||
        rng.ec.nodeValue !== dom.ZERO_WIDTH_NBSP_CHAR) {
      return null;
    }
    if (rng.sc !== rng.ec) {
      // WebKit starts it at the end of the text before it after bold.
      let next: Node | null = rng.sc;
      while (next && !next.nextSibling && !dom.isPara(next)) {
        next = next.parentNode;
      }
      next = next && !dom.isPara(next) ? next.nextSibling : null;
      while (next && next.firstChild) {
        next = next.firstChild;
      }
      if (next !== rng.ec || !dom.isText(rng.sc) || rng.so !== dom.nodeLength(rng.sc)) {
        return null;
      }
    }
    return range.createFromNode(rng.ec);
  }

  /**
   * Select the filler, so that what comes next replaces it.
   */
  selectFiller() {
    const rng = this.getFillerRange();
    if (rng) {
      this.setLastRange(rng.select());
    }
  }

  /**
   * Put the caret behind the filler, as browsers hide it while text is selected.
   */
  collapseFiller() {
    const rng = this.getFillerRange();
    if (rng) {
      this.setLastRange(rng.collapse().select());
    }
  }

  /**
   * Remove the filler from the text that was put behind it without a key event,
   * for example by an emoji picker. The browser moves the caret along.
   */
  removeFiller() {
    const rng = range.create();
    if (rng && rng.isCollapsed() && rng.sc === this.filler && rng.sc.nodeValue!.length > 1 &&
        rng.sc.nodeValue!.charAt(0) === dom.ZERO_WIDTH_NBSP_CHAR) {
      (rng.sc as Text).deleteData(0, 1);
      this.setLastRange();
    }
  }

  /**
   * Handle Backspace at the start of a list item, unless the browser has to.
   */
  joinItem(event: JQuery.TriggeredEvent): boolean {
    const isComposing = (event.originalEvent as KeyboardEvent | undefined)?.isComposing;
    const hasModifier = event.ctrlKey || event.metaKey || event.altKey;
    const join = !isComposing && !hasModifier && this.bullet.getJoin(range.create(this.editable));
    if (join) {
      this.wrapCommand(join).call(this);
    }
    return !!join;
  }

  /**
   * handle tab key
   */
  tab(): false | void {
    const rng = this.getLastRange();
    if (rng.isCollapsed() && rng.isOnCell()) {
      this.table.tab(rng);
    } else if (this.bullet.isAtItemStart(rng)) {
      this.indent();
    } else {
      if (this.options.tabSize === 0) {
        return false;
      }

      if (!this.isLimited(this.options.tabSize)) {
        this.beforeCommand();
        this.typing.insertTab(this.getLastRange(), this.options.tabSize);
        this.afterCommand();
      }
    }
  }

  /**
   * handle shift+tab key
   */
  untab(): false | void {
    const rng = this.getLastRange();
    if (rng.isCollapsed() && rng.isOnCell()) {
      this.table.tab(rng, true);
    } else if (this.bullet.isAtItemStart(rng)) {
      this.outdent();
    } else {
      if (this.options.tabSize === 0) {
        return false;
      }
    }
  }

  /**
   * run given function between beforeCommand and afterCommand
   */
  wrapCommand<Args extends unknown[]>(fn: (this: Editor, ...args: Args) => unknown): Command<Args> {
    return function(this: Editor) {
      this.beforeCommand();
      fn.apply(this, arguments as unknown as Args);
      this.afterCommand();
    };
  }
  /**
   * removed (function added by 1der1)
  */
  removed(rng?: WrappedRange, node?: HTMLElement, tagName?: string) { // LB
    rng = range.create() || undefined;
    if (rng && rng.isCollapsed() && rng.isOnCell()) {
      node = rng.ec as HTMLElement;
      if( (tagName = node.tagName) &&
				(node.childElementCount === 1) &&
				((node.childNodes[0] as Element).tagName === "BR") ){

        if(tagName === "P") {
          node.remove();
        } else if(['TH', 'TD'].indexOf(tagName) >=0) {
          node.firstChild!.remove();
        }
      }
    }
  }
  /**
   * insert image
   *
   * @param {String} src
   * @param {String|Function} param
   * @return {Promise}
   */
  insertImage(src: string, param?: string | (($image: JQuery) => void)) {
    return getHost().createImage(src, param).then(($image) => {
      const image = $image[0];
      this.beforeCommand();

      if (typeof param === 'function') {
        param($image);
      } else {
        if (typeof param === 'string') {
          image.setAttribute('data-filename', param);
        }
        setStyle(image, 'width', Math.min(widthOf(this.editable), widthOf(image)));
      }

      getHost().show(image);
      this.getLastRange().insertNode(image);
      this.setLastRange(range.createFromNodeAfter(image).select());
      this.afterCommand();
    }).fail((e) => {
      this.context.triggerEvent('image.upload.error', e);
    });
  }

  /**
   * insertImages
   * @param {File[]} files
   */
  insertImagesAsDataURL(files: FileList | File[]) {
    Array.from(files || []).forEach((file) => {
      const filename = file.name;
      if (this.options.maximumImageFileSize && this.options.maximumImageFileSize < file.size) {
        this.context.triggerEvent('image.upload.error', this.lang.image.maximumFileSizeError);
      } else {
        getHost().readFileAsDataURL(file).then((dataURL) => {
          return this.insertImage(dataURL, filename); // reports its own errors
        }, () => {
          this.context.triggerEvent('image.upload.error');
        });
      }
    });
  }

  /**
   * insertImagesOrCallback
   * @param {File[]} files
   */
  insertImagesOrCallback(files: FileList | File[]) {
    const callbacks = this.options.callbacks;
    // If onImageUpload set,
    if (callbacks.onImageUpload) {
      this.context.triggerEvent('image.upload', files);
      // else insert Image as dataURL
    } else {
      this.insertImagesAsDataURL(files);
    }
  }

  /**
   * return selected plain text
   * @return {String} text
   */
  getSelectedText(): string {
    let rng = this.getLastRange();

    // if range on anchor, expand range with anchor
    if (rng.isOnAnchor()) {
      rng = range.createFromNode(dom.ancestor(rng.sc, dom.isAnchor)!);
    }

    return rng.toString();
  }

  onFormatBlock(tagName: string, $target?: JQuery) {
    this.applyFormat('formatBlock', tagName);

    // support custom class
    if ($target && $target.length) {
      // find the exact element has given tagName
      let target: Element | undefined = $target[0];
      if (target.tagName.toUpperCase() !== tagName.toUpperCase()) {
        target = Array.from($target).map((element) => element.getElementsByTagName(tagName)[0]).find(Boolean);
      }

      if (target) {
        const currentRange = this.createRange();
        const parents = [currentRange.sc, currentRange.ec].map((node) => (
          (dom.isElement(node) ? node as Element : node.parentElement)?.closest(tagName)
        ));
        // remove class added for current block
        parents.forEach((parent) => parent?.setAttribute('class', ''));
        const classNames = (target.className || '').match(/[^ \t\r\n\f]+/g) || [];
        parents.forEach((parent) => parent?.classList.add(...classNames));
      }
    }
  }

  formatPara() {
    this.formatBlock('P');
  }

  /**
   * Run a command on the selection, like document.execCommand
   *
   * @param isChangeTriggered - whether the caller triggers change
   */
  applyFormat(command: FormatCommand, value?: string, isChangeTriggered = true) {
    const rng = range.create();
    if (!rng || !this.editable.contains(rng.sc) || !this.editable.contains(rng.ec)) {
      return;
    }

    const isWithCSS = this.options.styleWithCSS;
    let result: WrappedRange | null;
    switch (command) {
      case 'formatBlock':
        result = format.formatBlock(rng, value!);
        break;
      case 'justifyLeft':
      case 'justifyCenter':
      case 'justifyRight':
      case 'justifyFull':
        result = format.justify(rng, command.slice(7).toLowerCase().replace('full', 'justify') as format.Align);
        break;
      default:
        if (rng.isCollapsed()) {
          // The browser keeps the format for the text typed next. It also does
          // so while an input method composes, which we could not do from here.
          this.isChangeTriggered = isChangeTriggered;
          document.execCommand(command, false, value);
          this.isChangeTriggered = false;
          return;
        }
        if (command === 'removeFormat') {
          result = format.removeFormat(rng);
        } else if (command === 'foreColor' || command === 'backColor') {
          result = format.setColor(rng, command, value!, isWithCSS);
        } else {
          result = format.toggle(rng, command as format.ToggleName, isWithCSS);
        }
    }

    if (result) {
      format.mergeTexts(result, this.editable).select();
      this.triggerInput(command, isChangeTriggered);
    }
  }

  /**
   * Tell the page about a command, as a browser does
   */
  triggerInput(command: FormatCommand, isChangeTriggered: boolean) {
    this.isChangeTriggered = isChangeTriggered;
    this.editable.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: INPUT_TYPES[command] }));
    this.isChangeTriggered = false;
  }

  /**
   * Insert the filler at the caret, in the format of the text to come
   */
  insertFiller(rng: WrappedRange): WrappedRange {
    const pending = format.getPending(rng);
    const filler = dom.createText(dom.ZERO_WIDTH_NBSP_CHAR);
    rng = rng.wrapBodyInlineWithPara();
    const anchor = dom.ancestor(rng.sc, dom.isAnchor);
    if (anchor && dom.isRightEdgePointOf(rng.getStartPoint(), anchor)) {
      dom.insertAfter(filler, anchor); // what is typed behind a link is not part of it
    } else {
      rng.nativeRange().insertNode(filler);
    }

    return pending.reduce((result, [command, value]) => (
      (command === 'foreColor' || command === 'backColor'
        ? format.setColor(result, command, value!, this.options.styleWithCSS)
        : format.toggle(result, command, this.options.styleWithCSS)) || result
    ), range.createFromNode(filler));
  }

  fontStyling(target: string, value: string | number) {
    let rng = this.getLastRange();

    if ((rng as unknown) !== '') {
      this.$editor[0].querySelectorAll('.note-status-output').forEach((output) => setContents(output, ''));
      const isCollapsed = rng.isCollapsed();
      // [workaround] a bogus character holds the font until text is typed
      rng = isCollapsed ? this.insertFiller(rng) : rng;
      rng = format.mergeTexts(format.setStyle(rng, target, String(value)) || rng, this.editable).select();
      this.setLastRange(rng);
      if (isCollapsed) {
        getHost().setData(this.editable, KEY_BOGUS, rng.sc.parentNode);
      }
    } else {
      const noteStatusOutput = Date.now();
      const markup = '<div id="note-status-output-' + noteStatusOutput + '" class="alert alert-info">' + this.lang.output.noSelection + '</div>';
      this.$editor[0].querySelectorAll('.note-status-output').forEach((output) => getHost().setContents(output, markup));
      setTimeout(function() {
        const output = document.getElementById('note-status-output-' + noteStatusOutput);
        if (output) {
          discard([output]);
        }
      }, 5000);
    }
  }

  /**
   * unlink
   *
   * @type command
   */
  unlink() {
    let rng = this.getLastRange();
    if (rng.isOnAnchor()) {
      const anchor = dom.ancestor(rng.sc, dom.isAnchor)!;
      rng = range.createFromNode(anchor);
      rng.select();
      this.setLastRange();

      this.beforeCommand();
      this.setLastRange(format.unlink(anchor).select());
      this.triggerInput('unlink', true);
      this.afterCommand();
    }
  }

  /**
   * returns link info
   *
   * @return {Object}
   * @return {WrappedRange} return.range
   * @return {String} return.text
   * @return {Boolean} [return.isNewWindow=true]
   * @return {String} [return.url=""]
   */
  getLinkInfo(): LinkInfo {
    if (!this.hasFocus()) {
      this.focus();
    }

    const rng = this.getLastRange().expand(dom.isAnchor);
    // Get the first anchor on range(for edit).
    const anchor = lists.head(rng.nodes(dom.isAnchor)) as HTMLElement | undefined;
    const linkInfo: LinkInfo = {
      range: rng,
      text: rng.toString(),
      url: anchor ? anchor.getAttribute('href') ?? undefined : '',
    };

    // When anchor exists,
    if (anchor) {
      // Set isNewWindow by checking its target.
      linkInfo.isNewWindow = anchor.getAttribute('target') === '_blank';
    }

    return linkInfo;
  }

  addRow(position: 'top' | 'bottom') {
    const rng = this.getLastRange(this.$editable);
    if (rng.isCollapsed() && rng.isOnCell()) {
      this.beforeCommand();
      this.table.addRow(rng, position);
      this.afterCommand();
    }
  }

  addCol(position: 'left' | 'right') {
    const rng = this.getLastRange(this.$editable);
    if (rng.isCollapsed() && rng.isOnCell()) {
      this.beforeCommand();
      this.table.addCol(rng, position);
      this.afterCommand();
    }
  }

  deleteRow() {
    const rng = this.getLastRange(this.$editable);
    if (rng.isCollapsed() && rng.isOnCell()) {
      this.beforeCommand();
      this.table.deleteRow(rng);
      this.afterCommand();
    }
  }

  deleteCol() {
    const rng = this.getLastRange(this.$editable);
    if (rng.isCollapsed() && rng.isOnCell()) {
      this.beforeCommand();
      this.table.deleteCol(rng);
      this.afterCommand();
    }
  }

  deleteTable() {
    const rng = this.getLastRange(this.$editable);
    if (rng.isCollapsed() && rng.isOnCell()) {
      this.beforeCommand();
      this.table.deleteTable(rng);
      this.afterCommand();
    }
  }

  /** Merge the selected cells of a table. */
  mergeCells() {
    const cells: HTMLTableCellElement[] = this.context.invoke('cellSelection.getCells') || [];
    if (this.table.canMerge(cells)) {
      this.beforeCommand();
      const cell = this.table.mergeCells(cells);
      this.setLastRange(this.table.createRangeAtEnd(cell).select());
      this.afterCommand();
    }
  }

  /** Split the merged cell at the caret, or those among the selected cells. */
  splitCell() {
    const cells: HTMLTableCellElement[] = this.context.invoke('cellSelection.getCells') || [];
    const merged = cells.filter((cell) => this.table.canSplit(cell));
    if (merged.length) {
      this.beforeCommand();
      merged.forEach((cell) => this.table.splitCell(cell));
      this.afterCommand();
    }
  }

  /**
   * @param {Position} pos
   * @param {jQuery} $target - target element
   * @param {Boolean} [bKeepRatio] - keep ratio
   */
  resizeTo(pos: { x: number; y: number }, $target: JQuery, bKeepRatio?: boolean) {
    let imageSize;
    if (bKeepRatio) {
      const newRatio = pos.y / pos.x;
      const ratio = getHost().getData($target[0], 'ratio');
      imageSize = {
        width: ratio > newRatio ? pos.x : pos.y / ratio,
        height: ratio > newRatio ? pos.x * ratio : pos.y,
      };
    } else {
      imageSize = {
        width: pos.x,
        height: pos.y,
      };
    }

    const { width, height } = imageSize;
    Array.from($target).forEach((element) => {
      setStyle(element, 'width', width);
      setStyle(element, 'height', height);
    });
  }

  /**
   * returns whether editable area has focus or not.
   */
  hasFocus(): boolean {
    return this.editable.matches(':focus');
  }

  /**
   * set focus
   */
  focus() {
    // [workaround] Screen will move when page is scolled in IE.
    //  - do focus when not focused
    if (!this.hasFocus()) {
      getHost().trigger(this.editable, 'focus');
    }
  }

  /**
   * returns whether contents is empty or not.
   * @return {Boolean}
   */
  isEmpty(): boolean {
    return dom.isEmpty(this.$editable[0]) || dom.emptyPara === this.editable.innerHTML;
  }

  /**
   * Removes all contents and restores the editable instance to an _emptyPara_.
   */
  empty() {
    this.context.invoke('code', dom.emptyPara);
  }

  /**
   * normalize content
   */
  normalizeContent() {
    this.$editable[0].normalize();

    // Merging texts removes nodes. The selection moves along, the last range does not.
    const last = this.lastRange;
    if (last && !(this.editable.contains(last.sc) && this.editable.contains(last.ec))) {
      this.setLastRange();
    }
  }
}
