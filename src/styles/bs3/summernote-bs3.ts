import '@/js/settings';
import { bootstrap, closeButton, register } from '../shared/bootstrap';

import './summernote-bs3.scss';

register('bs3', {
  ...bootstrap,
  classes: {
    editor: 'note-editor note-frame panel panel-default',
    toolbar: 'panel-heading note-toolbar',
    editable: 'note-editable',
    buttonGroup: 'note-btn-group btn-group',
    button: 'note-btn btn btn-default btn-sm',
    swatch: 'note-color-btn',
    checkbox: 'checkbox',
  },
  dropdown: '<ul class="note-dropdown-menu dropdown-menu">',
  dropdownCheck: '<ul class="note-dropdown-menu dropdown-menu note-check">',
  dropdownItem: (value, attributes) => `<li aria-label="${value}"><a href="#" ${attributes}></a></li>`,
  caret: true,
  modalHeader: (title, closeLabel) => closeButton(closeLabel) + `<h4 class="modal-title">${title}</h4>`,
  checkbox: () => ({ label: '', input: '', gap: '' }),
});
