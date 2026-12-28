import { describe, it, expect } from 'vitest';

describe('Host', () => {
  it('should let the editor load without jQuery, and miss it only when it is used', async() => {
    // not through settings.ts, which connects them
    const [{ getHost }, { default: Context }] = await Promise.all([import('@summernote/editor/host'), import('@summernote/editor/Context')]);
    expect(() => getHost()).toThrow('setHost()');
    expect(() => new Context(document.createElement('div'), {})).toThrow('setHost()');
  });
});
