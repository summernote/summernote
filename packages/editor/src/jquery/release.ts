import $ from 'jquery';
import { onRelease } from '@summernote/core/contents';

// Handlers and data that sites and plugins gave to nodes of the contents go with
// them, and widgets are told, as .remove() and .html() do.
onRelease((elements) => $.cleanData(elements));
