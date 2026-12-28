import '../base/styles/global-jquery';
import 'bootstrap/dist/css/bootstrap.css';
import 'bootstrap';
import describePlugins from './plugins';
import describeSurface from './surface';
import describeUi from './ui';
import '/packages/summernote/src/styles/bs5/summernote-bs5';

// The surface comes first, as the plugins add to it.
describeSurface('bs5');
describeUi('bs5');
describePlugins('bs5');
