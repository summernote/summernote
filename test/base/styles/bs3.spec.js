/**
 * bs3.spec.js
 * (c) 2015~ Summernote Team
 * summernote may be freely distributed under the MIT license./
 */

import './global-jquery';
import 'bootstrap3/dist/css/bootstrap.css';
import 'bootstrap3';
import describeStyle from './smoke';
import describeMarkup from './markup';
import '/packages/summernote/src/styles/bs3/summernote-bs3';

describeStyle('bs3', { editor: 'panel-default', toolbar: 'panel-heading', button: 'btn-default', dialog: '.modal-content' });
describeMarkup('bs3');
