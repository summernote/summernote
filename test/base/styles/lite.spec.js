/**
 * lite.spec.js
 * (c) 2015~ Summernote Team
 * summernote may be freely distributed under the MIT license./
 */

import describeStyle from './smoke';
import '@/styles/lite/summernote-lite';

describeStyle('lite', { editor: 'note-frame', toolbar: 'note-toolbar', button: 'note-btn', dialog: '.note-modal-content' });
