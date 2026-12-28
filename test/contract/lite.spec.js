import '../base/styles/global-jquery';
import describePlugins from './plugins';
import describeSurface from './surface';
import describeUi from './ui';
import '/packages/summernote/src/styles/lite/summernote-lite';

// The surface comes first, as the plugins add to it.
describeSurface('lite');
describeUi('lite');
describePlugins('lite');
