import { describe, it, expect } from 'vitest';
import $ from 'jquery';

// The committed lists, one name per line, so that a diff shows what changed.
const committed = import.meta.glob('./surface/*.txt', { query: '?raw', import: 'default', eager: true });

const members = (prefix, object) => Object.keys(object)
  .map((key) => prefix + key + (typeof object[key] === 'function' ? '()' : ''));

/** The names of all methods of an instance, own and inherited ones. */
function methodsOf(instance) {
  const names = new Set();
  for (let object = instance; object && object !== Object.prototype; object = Object.getPrototypeOf(object)) {
    Object.getOwnPropertyNames(object)
      .filter((name) => name !== 'constructor' && typeof instance[name] === 'function')
      .forEach((name) => names.add(name));
  }
  return [...names];
}

function collect() {
  const $note = $('<div><p>text</p></div>').appendTo('body').summernote();
  const context = $note.data('summernote');
  const { summernote } = $;

  const core = [
    ...members('$.summernote.', summernote),
    ...['dom', 'range', 'lists'].flatMap((name) => members(`$.summernote.${name}.`, summernote[name])),
    ...methodsOf(summernote.range.createFromNode($note[0])).map((name) => `$.summernote.range.create().${name}()`),
    ...methodsOf(context).map((name) => `$(note).summernote('${name}')`),
    ...Object.keys(context.modules).flatMap((module) => (
      methodsOf(context.modules[module]).map((name) => `$(note).summernote('${module}.${name}')`)
    )),
  ];
  const ui = members('$.summernote.ui.', summernote.ui);

  $note.summernote('destroy');
  $note.remove();
  return { core, ui };
}

async function expectSurface(names, file) {
  // by code unit: the order must not depend on the locale
  const lines = [...new Set(names)].sort();
  const known = (committed[file] || '').split('\n').filter(Boolean);
  const list = (title, items) => items.length ? `${title}\n${items.map((item) => `  ${item}\n`).join('')}` : '';

  await expect(lines.join('\n') + '\n', [
    `The public API is not what test/contract/${file.slice(2)} says.`,
    list('REMOVED, which breaks the sites and plugins that use it. Bring it back:', known.filter((name) => !lines.includes(name))),
    list('Added. Sites will rely on it, so keep it only if it is meant to be public:', lines.filter((name) => !known.includes(name))),
    'To accept the change, run `pnpm test test/contract -u` and commit the list.',
  ].filter(Boolean).join('\n')).toMatchFileSnapshot(file);
}

/**
 * What a site can reach by name. A style is a build of its own, so each one has
 * to have all of it.
 *
 * @param {String} style - $.summernote.interface
 */
export default function describeSurface(style) {
  describe(`Public surface of ${style}`, () => {
    it('should have the same names outside of ui as every style', async() => {
      await expectSurface(collect().core, './surface/core.txt');
    });

    it('should have its names in ui', async() => {
      await expectSurface(collect().ui, `./surface/ui-${style}.txt`);
    });
  });
}
