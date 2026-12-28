/**
 * bs4.spec.js
 * (c) 2015~ Summernote Team
 * summernote may be freely distributed under the MIT license./
 */

import './global-jquery';
import 'bootstrap4/dist/css/bootstrap.css';
// the bundle includes popper.js, which is not installed
import 'bootstrap4/dist/js/bootstrap.bundle';
import describeStyle from './smoke';
import describeMarkup from './markup';
import '/packages/summernote/src/styles/bs4/summernote-bs4';

describeStyle('bs4', { editor: 'card', toolbar: 'card-header', button: 'btn-light', dialog: '.modal-content' });
describeMarkup('bs4');
