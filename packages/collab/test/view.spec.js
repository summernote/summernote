import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cdp, userEvent } from 'vitest/browser';
import { toggleMark } from '@summernote/collab/commands';
import { basicSchema, Schema } from '@summernote/collab/schema';
import '../src/collab.css';
import { createRandom, randomOps } from './support/random.js';
import { createView, p } from './support/view.js';

const frame = () => new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve)));
const isMac = /Mac/.test(navigator.platform);
const mod = isMac ? 'Meta' : 'Control';

describe('collab view', () => {
  let t;
  const create = (blocks, options) => {
    t = createView(blocks, options);
    return t;
  };
  /** The DOM is what a new view would draw, and the browser has the selection of the state. */
  const expectInSync = async() => {
    await frame();
    const other = createView(t.editor.state.doc.blocks);
    const html = other.element.innerHTML;
    other.destroy();
    expect(t.element.innerHTML).toBe(html);
    const { anchorNode, anchorOffset, focusNode, focusOffset } = document.getSelection();
    expect({
      anchor: t.view.renderer.pointAt(anchorNode, anchorOffset),
      head: t.view.renderer.pointAt(focusNode, focusOffset),
    }).toEqual(t.editor.state.selection);
  };

  afterEach(() => t.destroy());

  // The next spec gets the same page, and its buttons would show their tooltips under the mouse.
  afterAll(() => cdp().send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 0, y: 0 }));

  describe('changes that the store refuses', () => {
    const refuse = () => vi.spyOn(t.store, 'apply').mockImplementationOnce(() => {
      throw new Error('refused');
    });

    it('should take them out of the DOM and go on', async() => {
      create(['ab']);
      t.setCaret(0, 2);
      refuse();
      t.element.firstChild.firstChild.data = 'abc';
      expect(() => t.view.readInput()).toThrow('refused');
      expect(t.element.textContent).toBe('ab');
      await userEvent.keyboard('d');
      await vi.waitFor(() => expect(t.texts()).toEqual(['abd']));
    });

    it('should be destroyed while an input method is at work', () => {
      create(['ab']);
      t.setCaret(0, 2);
      t.view.startComposition();
      t.element.firstChild.firstChild.data = 'abc';
      refuse();
      expect(() => t.view.destroy()).toThrow('refused');
      expect(t.element.hasAttribute('contenteditable')).toBe(false);
    });
  });

  describe('drawing', () => {
    it('should draw blocks, attributes and marks', () => {
      create([
        { type: 'heading', attrs: { level: '2' }, inlines: [{ text: 'a', marks: {} }] },
        { type: 'listItem', attrs: { kind: 'ordered', level: '1' }, inlines: [] },
        { type: 'paragraph', attrs: {}, inlines: [
          { text: 'b', marks: { link: 'https://a.b/', bold: 'true' } },
          { text: '<i>\n', marks: { bold: 'true' } },
        ] },
      ], { label: 'Text', placeholder: 'Write' });
      expect(t.element.innerHTML).toBe(
        '<h2 data-level="2">a</h2><div data-kind="ordered" data-level="1" role="listitem" aria-level="2"><br></div>' +
        '<p><strong><a href="https://a.b/" rel="noopener noreferrer">b</a>&lt;i&gt;\n</strong><br></p>'
      );
      expect(t.element.getAttribute('aria-label')).toBe('Text');
      expect(t.element.getAttribute('translate')).toBe('no');
      expect(t.element.classList.contains('sn-collab-empty')).toBe(false);
    });

    it('should give the element back', () => {
      const element = document.createElement('div');
      element.innerHTML = '<b>old</b>';
      element.className = 'mine';
      const before = element.outerHTML;
      create(['a']);
      const view = new t.view.constructor(t.editor, element, { label: 'x', placeholder: 'y' });
      expect(element.textContent).toBe('a');
      view.destroy();
      expect(element.outerHTML).toBe(before);
    });

    it('should keep the elements of blocks that did not change', () => {
      create(['a', 'b', 'c', 'd']);
      const [a, b, c, d] = t.element.children;
      t.store.applyRemote([
        { type: 'insertBlocks', index: 1, blocks: [p('x')] },
        { type: 'deleteBlocks', index: 3, count: 1 },
      ]);
      expect(t.element.textContent).toBe('axbd');
      expect(Array.from(t.element.children)).toEqual([a, expect.anything(), b, d]);
      expect(c.isConnected).toBe(false);
    });

    it('should show the placeholder in an empty document', async() => {
      create([''], { placeholder: 'Write' });
      expect(t.element.classList.contains('sn-collab-empty')).toBe(true);
      t.setCaret(0, 0);
      await userEvent.keyboard('a');
      expect(t.element.classList.contains('sn-collab-empty')).toBe(false);
    });

    it('should translate positions both ways', () => {
      create(['', { ...p(), inlines: [{ text: 'ab', marks: {} }, { text: 'cd\n', marks: { bold: 'true' } }] }, 'x\ny']);
      const { renderer } = t.view;
      [[0, 0], [1, 0], [1, 1], [1, 2], [1, 3], [1, 4], [1, 5], [2, 0], [2, 2], [2, 3]].forEach(([block, offset]) => {
        const { node, offset: at } = renderer.positionAt({ block, offset });
        expect(renderer.pointAt(node, at)).toEqual({ block, offset });
      });
      expect(renderer.pointAt(t.element, 1)).toEqual({ block: 1, offset: 0 });
      expect(renderer.pointAt(t.element, 3)).toEqual({ block: 2, offset: 3 });
      expect(renderer.pointAt(t.element.children[1], 1)).toEqual({ block: 1, offset: 2 });
      expect(renderer.pointAt(t.element.children[1], 3)).toEqual({ block: 1, offset: 5 });
      expect(renderer.pointAt(document.body, 0)).toBe(null);
    });
  });

  describe('input', () => {
    it('should read what is typed, and leave the DOM alone', async() => {
      create(['hello']);
      t.setCaret(0, 5);
      const text = t.element.firstChild.firstChild;
      await userEvent.keyboard(' you');
      expect(t.texts()).toEqual(['hello you']);
      expect(t.head()).toEqual([0, 9]);
      expect(t.element.firstChild.firstChild).toBe(text);
      await expectInSync();
    });

    it('should tell where one of several equal letters was typed', async() => {
      create([{ ...p(), inlines: [{ text: 'aa', marks: { bold: 'true' } }, { text: 'aa', marks: {} }] }]);
      t.setCaret(0, 1);
      await userEvent.keyboard('a');
      expect(t.editor.state.doc.blocks[0].inlines.map(({ text }) => text)).toEqual(['aaa', 'aa']);
      expect(t.head()).toEqual([0, 2]);
      await expectInSync();
    });

    it('should type into an empty block, after a line break and behind a link', async() => {
      create(['', 'a\n', p('link', { link: 'https://a.b/' })]);
      t.setCaret(0, 0);
      await userEvent.keyboard('x');
      t.setCaret(1, 2);
      await userEvent.keyboard('y');
      t.setCaret(2, 4);
      await userEvent.keyboard('z');
      expect(t.texts()).toEqual(['x', 'a\ny', 'linkz']);
      expect(t.editor.state.doc.blocks[2].inlines[1]).toEqual({ text: 'z', marks: {} });
      await expectInSync();
    });

    it('should split, break and join', async() => {
      create(['hello']);
      t.setCaret(0, 2);
      await userEvent.keyboard('{Enter}x{Shift>}{Enter}{/Shift}');
      expect(t.texts()).toEqual(['he', 'x\nllo']);
      expect(t.head()).toEqual([1, 2]);
      await expectInSync();
      await userEvent.keyboard('{Backspace}{Backspace}{Backspace}');
      expect(t.texts()).toEqual(['hello']);
      await userEvent.keyboard('{Delete}');
      expect(t.texts()).toEqual(['helo']);
      await userEvent.keyboard('{ArrowRight}{ArrowRight}{Shift>}{Enter}{/Shift}');
      expect(t.texts()).toEqual(['helo\n']);
      await userEvent.keyboard('y{Enter}{Enter}z');
      expect(t.texts()).toEqual(['helo\ny', '', 'z']);
      await expectInSync();
    });

    it('should delete a word', async() => {
      create(['one two']);
      t.setCaret(0, 7);
      await userEvent.keyboard(isMac ? '{Alt>}{Backspace}{/Alt}' : '{Control>}{Backspace}{/Control}');
      expect(t.texts()).toEqual(['one ']);
      await expectInSync();
    });

    it('should replace a selection of several blocks', async() => {
      create(['one', 'two', 'three']);
      t.setCaret(2, 2, 0, 1);
      await expectInSync();
      await userEvent.keyboard('X');
      expect(t.texts()).toEqual(['oXree']);
      expect(t.store.applied).toBe(1);
      await expectInSync();
    });

    it('should format with a shortcut, also the next typed text', async() => {
      create(['one']);
      t.setCaret(0, 3);
      await userEvent.keyboard(`{${mod}>}b{/${mod}}xy`);
      expect(t.element.innerHTML).toBe('<p>one<strong>xy</strong></p>');
      await userEvent.keyboard(`{${mod}>}z{/${mod}}`);
      expect(t.texts()).toEqual(['onex']);
      await expectInSync();
    });

    it('should follow the selection of the browser', async() => {
      create(['one', 'two']);
      t.setCaret(0, 1);
      await userEvent.keyboard('{ArrowDown}{Shift>}{ArrowLeft}{/Shift}');
      await frame();
      expect(t.editor.state.selection).toEqual({ anchor: { block: 1, offset: 1 }, head: { block: 1, offset: 0 } });
    });

    it('should keep a caret that was moved just before a remote change', async() => {
      create(['one', 'two']);
      t.setCaret(1, 3);
      await frame();
      document.getSelection().collapse(t.element.children[1].firstChild, 1);
      t.store.applyRemote([{ type: 'insertBlocks', index: 0, blocks: [p('new')] }]);
      await expectInSync();
      expect(t.head()).toEqual([2, 1]);
    });

    it('should delete at the edge of a block without help of the browser', async() => {
      create([{ type: 'heading', attrs: { level: '1' }, inlines: [] }, 'a']);
      t.setCaret(0, 0);
      const press = (key, options) => {
        const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...options });
        t.element.dispatchEvent(event);
        return event.defaultPrevented;
      };
      expect(press('Backspace', { keyCode: 229 })).toBe(false);
      expect(press('Backspace')).toBe(true);
      expect(t.editor.state.doc.blocks[0].type).toBe('paragraph');
      expect(press('Delete')).toBe(true);
      expect(t.texts()).toEqual(['a']);
      expect(press('Delete')).toBe(false);
      await expectInSync();
    });

    it('should select one block with a triple click', async() => {
      create(['one', 'two']);
      await userEvent.tripleClick(t.element.firstChild);
      await frame();
      expect(t.editor.state.selection).toEqual({ anchor: { block: 0, offset: 0 }, head: { block: 0, offset: 3 } });
    });

    it('should have the caret of the state when it gets the focus', async() => {
      create(['one', 'two']);
      const input = document.createElement('input');
      t.element.before(input);
      t.setCaret(0, 1);
      input.focus();
      t.editor.dispatch({ selection: { anchor: { block: 1, offset: 2 }, head: { block: 1, offset: 2 } } });
      await userEvent.keyboard('{Tab}');
      await frame();
      input.remove();
      expect(document.activeElement).toBe(t.element);
      expect(t.head()).toEqual([1, 2]);
      await expectInSync();
    });

    it('should have the caret of the state also after a drag, which has no mouseup', async() => {
      create(['one', 'two']);
      t.setCaret(0, 1);
      t.element.firstChild.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
      t.element.blur();
      t.editor.dispatch({ selection: { anchor: { block: 1, offset: 2 }, head: { block: 1, offset: 2 } } });
      t.element.focus();
      await userEvent.keyboard('X');
      expect(t.texts()).toEqual(['one', 'twXo']);
    });

    it('should work in another document, but not in a shadow root', async() => {
      const iframe = document.body.appendChild(document.createElement('iframe'));
      const { contentDocument } = iframe;
      create(['one'], { parent: contentDocument.body });
      iframe.focus();
      t.setCaret(0, 1);
      await userEvent.keyboard('X{Enter}y');
      expect(t.texts()).toEqual(['oX', 'yne']);
      expect(contentDocument.getSelection().focusOffset).toBe(1);
      t.store.setPeers([{ id: '1', name: 'A', color: 'red', selection: t.editor.state.selection }]);
      await vi.waitFor(() => expect(contentDocument.querySelector('.sn-collab-peer-caret')).not.toBe(null));
      t.destroy();
      iframe.remove();

      const root = document.createElement('div').attachShadow({ mode: 'open' });
      const inner = root.appendChild(document.createElement('div'));
      expect(() => new t.view.constructor(t.editor, inner)).toThrow('shadow root');
      expect(inner.outerHTML).toBe('<div></div>');
    });

    it('should replace a word like a spell checker', async() => {
      create(['teh end']);
      t.setCaret(0, 7);
      const text = t.element.firstChild.firstChild;
      const event = new InputEvent('beforeinput', {
        inputType: 'insertReplacementText',
        data: 'the',
        cancelable: true,
        bubbles: true,
        targetRanges: [new StaticRange({ startContainer: text, startOffset: 0, endContainer: text, endOffset: 3 })],
      });
      t.element.dispatchEvent(event);
      expect(event.defaultPrevented).toBe(true);
      expect(t.texts()).toEqual(['the end']);
      await expectInSync();
    });

    it('should not edit when it is read-only', async() => {
      create(['one two'], { isReadOnly: true });
      await userEvent.dblClick(t.element.firstChild, { position: { x: 5, y: 5 } });
      await frame();
      expect(t.editor.state.selection).toEqual({ anchor: { block: 0, offset: 0 }, head: { block: 0, offset: 3 } });
      await userEvent.keyboard('x{Enter}{Backspace}');
      expect(t.texts()).toEqual(['one two']);
      const event = new ClipboardEvent('copy', { clipboardData: new DataTransfer(), bubbles: true, cancelable: true });
      t.element.dispatchEvent(event);
      expect(event.clipboardData.getData('text/plain')).toBe('one');
    });
  });

  describe('changes of the DOM by others', () => {
    it('should draw over them', async() => {
      create(['one', 'two']);
      t.setCaret(1, 1);
      t.element.firstChild.innerHTML = '<span style="color: red">o</span>ne';
      await expectInSync();
      expect(t.store.applied).toBe(0);
    });

    const input = () => t.element.dispatchEvent(new InputEvent('input', { bubbles: true }));

    it('should read blocks that were joined or split by the browser', async() => {
      create(['one', 'two', 'three']);
      t.setCaret(1, 0);
      t.element.children[0].append('two');
      t.element.children[1].remove();
      input();
      expect(t.texts()).toEqual(['onetwo', 'three']);
      await expectInSync();
      const div = document.createElement('div');
      div.textContent = 'ree';
      t.element.children[1].textContent = 'th';
      t.element.append(div);
      input();
      expect(t.texts()).toEqual(['onetwo', 'th', 'ree']);
      await expectInSync();
    });

    it('should leave alone what extensions add', async() => {
      create(['one', 'two']);
      t.setCaret(0, 3);
      const extension = document.createElement('grammarly-extension');
      const comment = document.createComment('x');
      const empty = document.createElement('span');
      t.element.prepend(empty);
      t.element.firstElementChild.nextSibling.after(comment);
      t.element.append(extension);
      input();
      await frame();
      await userEvent.keyboard('!{Enter}x');
      expect(t.texts()).toEqual(['one!', 'x', 'two']);
      expect(Array.from(t.element.childNodes, (node) => node.nodeName)).toEqual(
        ['SPAN', 'P', '#comment', 'P', 'P', 'GRAMMARLY-EXTENSION']);
      extension.textContent = 'text';
      await frame();
      t.element.append(document.createElement('div'));
      await frame();
      expect(t.texts()).toEqual(['one!', 'x', 'two']);
      expect(t.element.lastChild).toBe(extension);
      expect(t.head()).toEqual([1, 1]);
    });

    it('should not write what somebody adds without input, nor fight with them forever', async() => {
      create(['one']);
      let count = 0;
      const add = () => {
        if (!t.element.querySelector('.added')) {
          count++;
          t.element.insertAdjacentHTML('beforeend', '<div class="added">text</div>');
        }
        const text = t.element.firstChild.firstChild;
        if (text.nodeType === Node.TEXT_NODE) {
          const mark = document.createElement('mark');
          text.replaceWith(mark);
          mark.append(text);
        }
      };
      const observer = new MutationObserver(add);
      observer.observe(t.element, { childList: true, subtree: true });
      add();
      await new Promise((resolve) => setTimeout(resolve, 300));
      const before = count;
      await new Promise((resolve) => setTimeout(resolve, 1200));
      observer.disconnect();
      expect(before).toBeLessThan(20);
      expect(count).toBe(before);
      expect(t.store.applied).toBe(0);
      t.store.applyRemote([{ type: 'insertText', at: { block: 0, offset: 0 }, text: 'X', marks: {} }]);
      expect(t.element.innerHTML).toBe('<p>Xone</p>');
    });

    it('should keep typed text when a remote change comes at the same moment', async() => {
      create(['one', 'two']);
      t.setCaret(1, 3);
      t.element.children[1].firstChild.data = 'two!';
      t.store.applyRemote([{ type: 'insertBlocks', index: 0, blocks: [p('new')] }, { type: 'insertText', at: { block: 2, offset: 0 }, text: 'X', marks: {} }]);
      expect(t.texts()).toEqual(['new', 'one', 'Xtwo!']);
      await expectInSync();
    });
  });

  describe('composition', () => {
    const compose = (text) => cdp().send('Input.imeSetComposition', { text, selectionStart: text.length, selectionEnd: text.length });
    const commit = (text) => cdp().send('Input.insertText', { text });
    const settle = () => new Promise((resolve) => setTimeout(resolve, 50));

    beforeEach(() => {
      expect(cdp().send).toBeTypeOf('function');
    });

    it('should dispatch each syllable once', async() => {
      create(['a']);
      t.setCaret(0, 1);
      await compose('ㅎ');
      await compose('한');
      expect(t.texts()).toEqual(['a']);
      await commit('한');
      await compose('ㄱ');
      expect(t.texts()).toEqual(['a한']);
      await compose('글');
      await commit('글');
      await userEvent.keyboard('.');
      await settle();
      expect(t.texts()).toEqual(['a한글.']);
      expect(t.store.applied).toBe(3);
      await expectInSync();
    });

    it('should compose in an empty document', async() => {
      create([''], { placeholder: 'Write' });
      t.setCaret(0, 0);
      await compose('한');
      expect(t.element.classList.contains('sn-collab-empty')).toBe(false);
      await compose('');
      await settle();
      expect(t.texts()).toEqual(['']);
      expect(t.element.classList.contains('sn-collab-empty')).toBe(true);
      await compose('글');
      await commit('글');
      await settle();
      expect(t.texts()).toEqual(['글']);
      await expectInSync();
    });

    it('should use the stored marks', async() => {
      create(['a']);
      t.setCaret(0, 1);
      toggleMark(t.editor, 'bold');
      for (const text of ['한', '글']) {
        await compose(text);
        await commit(text);
      }
      await settle();
      expect(t.element.innerHTML).toBe('<p>a<strong>한글</strong></p>');
      await expectInSync();
    });

    it.each([
      ['in one block', [0, 1, 0, 3], ['a한d', 'efgh', 'ijkl']],
      ['of several blocks', [2, 1, 0, 1], ['a한jkl']],
    ])('should replace a selection %s in one step', async(_, selection, expected) => {
      create(['abcd', 'efgh', 'ijkl']);
      t.setCaret(...selection);
      await compose('ㅎ');
      await compose('한');
      await commit('한');
      await settle();
      expect(t.texts()).toEqual(expected);
      expect(t.store.applied).toBe(1);
      expect(t.head()).toEqual([0, 2]);
      await expectInSync();
      t.editor.undo();
      expect(t.texts()).toEqual(['abcd', 'efgh', 'ijkl']);
      await expectInSync();
    });

    it('should replace a selection of several blocks while they change', async() => {
      create(['abcd', 'efgh', 'ijkl']);
      t.setCaret(0, 1, 2, 1);
      await compose('ㅎ');
      t.store.applyRemote([
        { type: 'insertText', at: { block: 2, offset: 4 }, text: 'X', marks: {} },
      ]);
      t.store.applyRemote([{ type: 'insertBlocks', index: 0, blocks: [p('new')] }]);
      await compose('한');
      await commit('한');
      await settle();
      expect(t.texts()).toEqual(['new', 'a한jklX']);
      await expectInSync();
    });

    const insert = (block, offset, text) => ({ type: 'insertText', at: { block, offset }, text, marks: {} });
    it.each([
      ['in front of the place', [insert(1, 0, 'XY')], ['one', 'XYtw한o', 'three']],
      ['behind the place', [insert(1, 3, 'XY')], ['one', 'tw한oXY', 'three']],
      ['in another block', [insert(0, 3, 'XY')], ['oneXY', 'tw한o', 'three']],
      ['above', [{ type: 'insertBlocks', index: 0, blocks: [p('X')] }], ['X', 'one', 'tw한o', 'three']],
      ['that removes the block above', [{ type: 'deleteBlocks', index: 0, count: 1 }], ['tw한o', 'three']],
      ['that removes the block', [{ type: 'deleteBlocks', index: 1, count: 1 }], ['one', '한three']],
      ['that removes this block and the next', [{ type: 'deleteBlocks', index: 1, count: 2 }], ['one한']],
      ['that removes everything', [{ type: 'deleteBlocks', index: 0, count: 3 }], ['한']],
      ['that splits in front', [{ type: 'splitBlock', at: { block: 1, offset: 1 } }], ['one', 't', 'w한o', 'three']],
      ['that joins the block above', [{ type: 'mergeBlock', block: 0 }], ['onetw한o', 'three']],
      ['that makes it a heading', [{ type: 'setBlock', block: 1, blockType: 'heading', attrs: { level: '1' } }], ['one', 'tw한o', 'three']],
    ])('should survive a remote change %s', async(_, ops, expected) => {
      create(['one', 'two', 'three']);
      t.setCaret(1, 2);
      await compose('ㅎ');
      const element = t.element.children[1];
      t.store.applyRemote(ops);
      expect(element.isConnected).toBe(true);
      expect(element.textContent).toBe('twㅎo');
      await compose('하');
      expect(element.textContent).toBe('tw하o');
      await compose('한');
      await commit('한');
      // the next one starts at once
      await compose('글');
      await commit('글');
      await settle();
      expect(t.texts()).toEqual(expected.map((text) => text.replace('한', '한글')));
      await expectInSync();
    });

    it('should lose no syllable to random remote changes', async() => {
      for (let seed = 1; seed <= 40; seed++) {
        const random = createRandom(seed);
        create(['abcd', 'efgh', '', 'ijkl']);
        const { store } = t;
        const place = () => {
          const block = random.int(4);
          return [block, random.int(t.texts()[block].length + 1)];
        };
        const from = place();
        t.setCaret(...from, ...(random.chance(0.3) ? place() : from));
        const remote = () => random.chance(0.5) && store.applyRemote(randomOps(random, store.getDoc(), 1 + random.int(2)));
        let typed = '';
        const { apply } = store;
        store.apply = (ops) => {
          typed += ops.map(({ text }) => text || '').join('');
          apply.call(store, ops);
        };
        for (const text of ['가', '나', '다']) {
          await compose('ㅎ');
          remote();
          await compose(text);
          remote();
          await commit(text);
          remote();
        }
        await settle();
        expect(typed, `seed ${seed}`).toBe('가나다');
        await expectInSync();
        t.destroy();
      }
    });

    it('should survive an undo', async() => {
      create(['one', 'two']);
      t.setCaret(0, 3);
      await userEvent.keyboard('X');
      await userEvent.keyboard('Y');
      await compose('ㅎ');
      t.editor.undo();
      await compose('한');
      await commit('한');
      await settle();
      expect(t.texts()).toEqual(['oneX한', 'two']);
      await expectInSync();
    });

    it('should keep the text when it is destroyed, or loses the focus', async() => {
      create(['a']);
      t.setCaret(0, 1);
      await compose('한');
      t.element.blur();
      expect(t.texts()).toEqual(['a한']);
      t.setCaret(0, 2);
      await compose('글');
      t.view.destroy();
      expect(t.texts()).toEqual(['a한글']);
    });
  });

  describe('clipboard', () => {
    const paste = (data) => {
      const clipboardData = new DataTransfer();
      Object.entries(data).forEach(([type, value]) => clipboardData.setData(type, value));
      t.element.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }));
    };

    it('should cut and paste with formats', async() => {
      create([p('one', { bold: 'true' }), 'two']);
      t.setCaret(0, 1, 1, 1);
      await userEvent.cut();
      expect(t.texts()).toEqual(['owo']);
      await userEvent.paste();
      expect(t.texts()).toEqual(['one', 'two']);
      expect(t.element.innerHTML).toBe('<p><strong>one</strong></p><p>two</p>');
      await expectInSync();
    });

    it('should prefer HTML, but not for plain text', async() => {
      create(['']);
      t.setCaret(0, 0);
      const data = { 'text/html': '<p><b>a</b></p><script>x</script>', 'text/plain': 'plain' };
      paste(data);
      expect(t.element.innerHTML).toBe('<p><strong>a</strong></p>');
      t.element.dispatchEvent(new KeyboardEvent('keydown', { key: 'V', shiftKey: true, bubbles: true }));
      paste(data);
      expect(t.texts()).toEqual(['aplain']);
      await expectInSync();
    });

    it('should keep formats in a document that starts with a title', async() => {
      const { spec } = basicSchema;
      const schema = new Schema({
        ...spec,
        name: 'titled',
        firstBlock: 'title',
        blocks: { title: { tag: 'h1', marks: [], next: 'paragraph' }, ...spec.blocks },
      });
      create([{ type: 'title', attrs: {}, inlines: [{ text: 'T', marks: {} }] }, ''], { schema });
      t.setCaret(1, 0);
      paste({ 'text/html': '<p>some <b>bold</b></p>' });
      expect(t.element.innerHTML).toBe('<h1>T</h1><p>some <strong>bold</strong></p>');
    });

    it('should move the dragged selection in one step', async() => {
      create(['one two', 'three']);
      t.setCaret(0, 0, 0, 4);
      const dataTransfer = new DataTransfer();
      const { right, top } = t.element.children[1].getBoundingClientRect();
      const options = { dataTransfer, bubbles: true, cancelable: true, clientX: right - 5, clientY: top + 5 };
      t.element.firstChild.dispatchEvent(new DragEvent('dragstart', options));
      t.element.children[1].dispatchEvent(new DragEvent('drop', options));
      expect(t.texts()).toEqual(['two', 'threeone ']);
      expect(t.store.applied).toBe(1);
      await expectInSync();
    });
  });

  describe('peers', () => {
    const peer = (selection, color = '#ff0000') => ({ id: '1', name: '<b>Ann</b>', color, selection });

    it('should draw carets and selections over the editable', async() => {
      create(['one', '', 'three']);
      t.store.setPeers([peer({ anchor: { block: 0, offset: 1 }, head: { block: 2, offset: 2 } })]);
      await frame();
      const layer = t.element.nextSibling;
      expect(layer.className).toBe('sn-collab-peers');
      expect(layer.querySelectorAll('.sn-collab-peer-selection')).toHaveLength(3);
      expect(layer.querySelector('.sn-collab-peer-label').textContent).toBe('<b>Ann</b>');
      const caret = layer.querySelector('.sn-collab-peer-caret');
      const range = document.createRange();
      range.setStart(t.element.children[2].firstChild, 2);
      expect(Math.abs(caret.getBoundingClientRect().left - range.getBoundingClientRect().left)).toBeLessThan(1.5);
      t.store.applyRemote([{ type: 'insertBlocks', index: 0, blocks: [p('new')] }]);
      t.store.setPeers([]);
      await frame();
      expect(document.querySelector('.sn-collab-peers')).toBe(null);
    });

    it.each([
      ['red; background: url(//a.b)', 'rgb(107, 114, 128)', 'rgb(255, 255, 255)'],
      ['transparent', 'rgb(107, 114, 128)', 'rgb(255, 255, 255)'],
      ['inherit', 'rgb(107, 114, 128)', 'rgb(255, 255, 255)'],
      ['currentColor', 'rgb(107, 114, 128)', 'rgb(255, 255, 255)'],
      ['#ff000010', 'rgb(107, 114, 128)', 'rgb(255, 255, 255)'],
      [null, 'rgb(107, 114, 128)', 'rgb(255, 255, 255)'],
      ['yellow', 'rgb(255, 255, 0)', 'rgb(0, 0, 0)'],
      ['hsl(240, 100%, 30%)', 'rgb(0, 0, 153)', 'rgb(255, 255, 255)'],
    ])('should make a readable label of the color %s', async(color, background, text) => {
      create(['one', '']);
      t.store.setPeers([peer({ anchor: { block: 1, offset: 0 }, head: { block: 1, offset: 0 } }, color)]);
      await frame();
      const caret = document.querySelector('.sn-collab-peer-caret');
      expect(caret.style.backgroundColor).toBe(background);
      expect(caret.firstChild.style.backgroundColor).toBe(background);
      expect(caret.firstChild.style.color).toBe(text);
      expect(caret.getBoundingClientRect().height).toBeGreaterThan(10);
      expect(caret.getBoundingClientRect().top).toBeGreaterThanOrEqual(t.element.children[1].getBoundingClientRect().top);
    });

    it('should not let a long name make the page wider', async() => {
      create(['one two three four five six']);
      const { scrollWidth } = document.documentElement;
      const at = { block: 0, offset: 26 };
      t.store.setPeers([{ ...peer({ anchor: at, head: at }), name: 'x'.repeat(5000) }]);
      await frame();
      const label = document.querySelector('.sn-collab-peer-label');
      expect(label.getBoundingClientRect().width).toBeLessThan(200);
      expect(document.documentElement.scrollWidth).toBe(scrollWidth);
    });
  });
});
