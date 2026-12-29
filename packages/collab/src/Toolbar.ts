import {
  activeBlock, insertText, isMarkActive, marksAt, setBlock, setMark, toggleList, toggleMark,
} from './commands';
import { isCollapsed, selectionRange } from './doc';
import type { Editor } from './Editor';
import type { Attrs } from './types';

interface BlockOption {
  label: string;
  type: string;
  attrs: Attrs;
}

/** Buttons for the usual marks and blocks, as far as the schema has them. */
export class Toolbar {
  private items: HTMLElement[] = [];
  private updates: (() => void)[] = [];
  private unsubscribe: () => void;
  /** What had the focus before the pointer took it. */
  private returnTo: HTMLElement | null = null;
  private hasOwnLabel: boolean;

  constructor(private readonly editor: Editor, private readonly element: HTMLElement) {
    element.classList.add('sn-collab-toolbar');
    element.setAttribute('role', 'toolbar');
    this.hasOwnLabel = !element.hasAttribute('aria-label');
    if (this.hasOwnLabel) {
      element.setAttribute('aria-label', 'Formatting');
    }
    this.addBlockSelect();
    this.addMark('bold', 'Bold', 'B');
    this.addMark('italic', 'Italic', 'I');
    this.addMark('underline', 'Underline', 'U');
    this.addLink();
    this.addLists();
    this.addHistory();
    this.setTabStop(this.items[0]);
    element.addEventListener('keydown', this.onKeydown);
    element.addEventListener('focusin', this.onFocusin);
    this.unsubscribe = editor.subscribe(() => this.update());
    this.update();
  }

  destroy(): void {
    this.unsubscribe();
    this.element.removeEventListener('keydown', this.onKeydown);
    this.element.removeEventListener('focusin', this.onFocusin);
    this.element.classList.remove('sn-collab-toolbar');
    this.element.removeAttribute('role');
    if (this.hasOwnLabel) {
      this.element.removeAttribute('aria-label');
    }
    this.element.replaceChildren();
  }

  private update() {
    this.updates.forEach((update) => update());
  }

  private add(item: HTMLButtonElement | HTMLSelectElement) {
    item.disabled = this.editor.isReadOnly;
    this.items.push(item);
    this.element.append(item);
  }

  private addButton(name: string, label: string, text: string, onClick: () => void): HTMLButtonElement {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `sn-collab-button sn-collab-button-${name}`;
    button.title = label;
    button.setAttribute('aria-label', label);
    button.textContent = text;
    // keeps the focus and the selection in the editor
    button.addEventListener('mousedown', (event) => event.preventDefault());
    button.addEventListener('click', onClick);
    this.add(button);
    return button;
  }

  private addToggle(name: string, label: string, text: string, isActive: () => boolean, onClick: () => void) {
    const button = this.addButton(name, label, text, onClick);
    this.updates.push(() => button.setAttribute('aria-pressed', String(isActive())));
  }

  private addMark(name: string, label: string, text: string) {
    const { editor } = this;
    if (editor.schema.mark(name)) {
      this.addToggle(name, label, text, () => isMarkActive(editor, name), () => toggleMark(editor, name));
    }
  }

  private addLink() {
    const { editor } = this;
    if (editor.schema.mark('link')) {
      this.addToggle('link', 'Link', 'Link', () => isMarkActive(editor, 'link'), () => this.editLink());
    }
  }

  private editLink() {
    const { editor } = this;
    const current = marksAt(editor).link || '';
    const answer = window.prompt('Address of the link. Leave it empty to remove the link.', current);
    if (answer === null) {
      return;
    }
    const text = answer.trim();
    if (!text) {
      if (current || isMarkActive(editor, 'link') || !isCollapsed(editor.state.selection)) {
        setMark(editor, 'link', null);
      }
      return;
    }
    // without it, the address would be one of this site
    const url = /^[\w-]+(?:\.[\w-]+)+(?:[/?#:]|$)/.test(text) ? `https://${text}` : text;
    const { from, to } = selectionRange(editor.state.selection);
    const blocks = editor.state.doc.blocks.slice(from.block, to.block + 1);
    if (!blocks.some(({ type }) => editor.schema.allowsMark(type, 'link', url))) {
      window.alert('A link with this address is not possible here.');
      return;
    }
    setMark(editor, 'link', url);
    if (isCollapsed(editor.state.selection) && editor.state.storedMarks?.link === url) {
      insertText(editor, text);
    }
  }

  private addLists() {
    const { editor } = this;
    const { schema } = editor;
    const type = Object.keys(schema.spec.blocks).find((name) => schema.block(name)?.isListItem);
    if (type === undefined) {
      return;
    }
    [['bullet', 'Bulleted list', '\u2022'], ['ordered', 'Numbered list', '1.']].forEach(([kind, label, text]) => {
      if (schema.cleanAttrs(type, { kind }).kind === kind) {
        const isActive = () => activeBlock(editor).type === type && activeBlock(editor).attrs.kind === kind;
        this.addToggle(kind, label, text, isActive, () => toggleList(editor, kind));
      }
    });
  }

  private addHistory() {
    const { editor } = this;
    const { store } = editor;
    const undo = this.addButton('undo', 'Undo', '\u21b6', () => editor.undo());
    const redo = this.addButton('redo', 'Redo', '\u21b7', () => editor.redo());
    // a button with `disabled` would lose the focus
    this.updates.push(() => {
      undo.setAttribute('aria-disabled', String(!store.canUndo()));
      redo.setAttribute('aria-disabled', String(!store.canRedo()));
    });
  }

  private blockOptions(): BlockOption[] {
    const { schema } = this.editor;
    const options: BlockOption[] = schema.block('paragraph') ? [{ label: 'Paragraph', type: 'paragraph', attrs: {} }] : [];
    if (schema.block('heading') && schema.spec.firstBlock !== 'heading') {
      const levels = ['1', '2', '3', '4', '5', '6'].filter((level) => schema.cleanAttrs('heading', { level }).level === level);
      options.push(...levels.map((level) => ({ label: `Heading ${level}`, type: 'heading', attrs: { level } })));
      if (!levels.length) {
        options.push({ label: 'Heading', type: 'heading', attrs: {} });
      }
    }
    return options;
  }

  private addBlockSelect() {
    const { editor } = this;
    const options = this.blockOptions();
    if (options.length < 2) {
      return;
    }
    const select = document.createElement('select');
    select.className = 'sn-collab-select';
    select.setAttribute('aria-label', 'Kind of block');
    select.append(...options.map(({ label }) => new Option(label)));
    let isPointer = false;
    select.addEventListener('pointerdown', () => {
      isPointer = true;
    });
    select.addEventListener('keydown', () => {
      isPointer = false;
    });
    select.addEventListener('change', () => {
      const { type, attrs } = options[select.selectedIndex];
      setBlock(editor, type, attrs);
      this.update();
      // with the keyboard, each step through the options is a change
      if (isPointer) {
        this.returnTo?.focus();
      }
    });
    this.add(select);
    this.updates.push(() => {
      const block = activeBlock(editor);
      // none of them for a list item
      select.selectedIndex = options.findIndex(({ type, attrs }) => (
        block.type === type && Object.keys(attrs).every((name) => block.attrs[name] === attrs[name])
      ));
    });
  }

  private setTabStop(current: HTMLElement) {
    this.items.forEach((item) => {
      item.tabIndex = item === current ? 0 : -1;
    });
  }

  private onFocusin = ({ target, relatedTarget }: FocusEvent) => {
    if (relatedTarget instanceof HTMLElement && !this.element.contains(relatedTarget)) {
      this.returnTo = relatedTarget;
    }
    const item = this.items.find((item) => item === target);
    if (item) {
      this.setTabStop(item);
    }
  };

  /** One stop for Tab, and arrow keys inside, as other toolbars have it. */
  private onKeydown = (event: KeyboardEvent) => {
    const index = this.items.findIndex((item) => item === event.target);
    const { length } = this.items;
    const targets: Record<string, number> = {
      ArrowLeft: (index + length - 1) % length,
      ArrowRight: (index + 1) % length,
      Home: 0,
      End: length - 1,
    };
    const next = this.items[targets[event.key]];
    if (index >= 0 && next && !event.ctrlKey && !event.metaKey && !event.altKey) {
      event.preventDefault();
      next.focus();
    }
  };
}
