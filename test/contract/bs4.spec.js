import '../base/styles/global-jquery';
import 'bootstrap4/dist/css/bootstrap.css';
// the bundle includes popper.js, which is not installed
import 'bootstrap4/dist/js/bootstrap.bundle';
import describePlugins from './plugins';
import describeUi from './ui';
import '@/styles/bs4/summernote-bs4';

describeUi('bs4');
describePlugins('bs4');
