import '../base/styles/global-jquery';
import 'bootstrap3/dist/css/bootstrap.css';
import 'bootstrap3';
import describePlugins from './plugins';
import describeSurface from './surface';
import describeUi from './ui';
import '/packages/summernote/src/styles/bs3/summernote-bs3';

// The surface comes first, as the plugins add to it.
describeSurface('bs3');
describeUi('bs3');
describePlugins('bs3');
