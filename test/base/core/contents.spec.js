import '@summernote/editor/jquery/release';
import { describe, it, expect } from 'vitest';
import { discard } from '@summernote/core/contents';

describe('base:core.contents', () => {
  it('should remove more nodes than a function takes arguments', () => {
    const box = document.createElement('div');
    box.innerHTML = '<br>'.repeat(200000);
    discard(Array.from(box.childNodes));
    expect(box.childNodes.length).toBe(0);
  });
});
