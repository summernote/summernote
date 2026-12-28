/**
 * bs5-native.spec.js
 * (c) 2015~ Summernote Team
 * summernote may be freely distributed under the MIT license./
 */

import { describe, it, expect } from 'vitest';
import 'bootstrap/dist/css/bootstrap.css';
import * as bootstrap from 'bootstrap';
import $ from 'jquery';
import describeStyle from './smoke';
import '/packages/summernote/src/styles/bs5/summernote-bs5';

// jQuery is not global here, so Bootstrap adds no plugins to it (#4704).
window.bootstrap = bootstrap;

describe('Bootstrap 5 without its jQuery plugins', () => {
  it('should be tested', () => {
    expect($.fn.tooltip).toBeUndefined();
    expect($.fn.modal).toBeUndefined();
  });
});

describeStyle('bs5', { editor: 'card', toolbar: 'card-header', button: 'btn-outline-secondary', dialog: '.modal-content' });
