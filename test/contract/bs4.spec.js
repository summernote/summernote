import '../base/styles/global-jquery';
import 'bootstrap4/dist/css/bootstrap.css';
// the bundle includes popper.js, which is not installed
import 'bootstrap4/dist/js/bootstrap.bundle';
import describePlugins from './plugins';
import describeSurface from './surface';
import describeUi from './ui';
import '/packages/summernote/src/styles/bs4/summernote-bs4';

// The surface comes first, as the plugins add to it.
describeSurface('bs4');
describeUi('bs4');
describePlugins('bs4');
