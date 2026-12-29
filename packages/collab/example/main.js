// The script of examples/collab.html. It is here because only this package has
// the SDK of Yorkie.
import { Client, Document } from '@yorkie-js/sdk';
import { basicSchema, commands, Editor, EditorView, Toolbar, YorkieStore } from '../src/index.ts';
import '../src/collab.css';

const inlines = (...items) => items.map((item) => Array.isArray(item) ? { text: item[0], marks: item[1] } : { text: item, marks: {} });
const listItem = (kind, level, text) => ({ type: 'listItem', attrs: { kind, level }, inlines: inlines(text) });

const initial = {
  blocks: [
    { type: 'heading', attrs: { level: '1' }, inlines: inlines('Editing together') },
    {
      type: 'paragraph',
      attrs: {},
      inlines: inlines('Both editors show ', ['one document', { bold: 'true' }], '. It is kept by ', ['Yorkie', { link: 'https://yorkie.dev/' }], '.'),
    },
    listItem('ordered', '0', 'Go offline'),
    listItem('ordered', '0', 'Change both sides'),
    listItem('bullet', '1', 'the same line, for example'),
    listItem('ordered', '0', 'Go online again'),
  ],
};

function createEditor(document, user) {
  const panel = window.document.createElement('section');
  panel.className = 'panel';
  panel.setAttribute('aria-label', user.name);
  panel.innerHTML = '<h2></h2><div class="toolbar"></div><div class="editor"></div>';
  panel.querySelector('h2').textContent = user.name;
  panel.querySelector('h2').style.color = user.color;
  window.document.getElementById('editors').append(panel);

  const editor = new Editor(basicSchema, YorkieStore.open(basicSchema, document, { user, initial }));
  new Toolbar(editor, panel.querySelector('.toolbar'));
  new EditorView(editor, panel.querySelector('.editor'), { label: `Text of ${user.name}`, placeholder: 'Write something' });
  return editor;
}

/** Two documents in this page, which exchange their changes without a server. */
async function openLocal() {
  const { connect } = await import('../test/support/relay.js');
  const documents = [new Document('example'), new Document('example')];
  const relay = connect(...documents);
  const users = [{ name: 'Ann', color: '#c2410c' }, { name: 'Ben', color: '#1d4ed8' }];
  const editors = documents.map((document, idx) => {
    const editor = createEditor(document, users[idx]);
    // the second one has to find the content of the first
    relay.sync();
    return editor;
  });

  const offline = window.document.getElementById('offline');
  offline.checked = false;
  offline.addEventListener('change', () => offline.checked ? relay.pause() : relay.resume());
  window.document.getElementById('local').hidden = false;
  return editors;
}

async function openRemote(server, key) {
  const client = new Client({ rpcAddr: server });
  await client.activate();
  const document = new Document(key);
  await client.attach(document);
  const color = `hsl(${Math.floor(Math.random() * 12) * 30}, 70%, 38%)`;
  return [createEditor(document, { name: `Guest ${Math.floor(Math.random() * 1000)}`, color })];
}

const params = new URLSearchParams(window.location.search);
const server = params.get('server');
const status = window.document.getElementById('status');

try {
  window.commands = commands;
  window.editors = server ? await openRemote(server, params.get('key') || 'summernote-example') : await openLocal();
  status.textContent = server ? `Connected to ${server}. Open this page once more to edit together.` : '';
} catch (error) {
  status.textContent = `The document cannot be opened: ${error.message}`;
  throw error;
}
