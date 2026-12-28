/**
 * bs5.spec.js
 * (c) 2015~ Summernote Team
 * summernote may be freely distributed under the MIT license./
 */

import './global-jquery';
import 'bootstrap/dist/css/bootstrap.css';
import 'bootstrap';
import describeStyle from './smoke';
import describeMarkup from './markup';
import '/packages/summernote/src/styles/bs5/summernote-bs5';

describeStyle('bs5', { editor: 'card', toolbar: 'card-header', button: 'btn-outline-secondary', dialog: '.modal-content' });
describeMarkup('bs5');
