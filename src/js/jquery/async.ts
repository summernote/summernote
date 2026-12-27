import $ from 'jquery';

/**
 * @method readFileAsDataURL
 *
 * read contents of file as representing URL
 *
 * @param file
 * @return then: dataUrl
 */
export function readFileAsDataURL(file: Blob): JQuery.Promise<string, ProgressEvent<FileReader>> {
  return $.Deferred<string, ProgressEvent<FileReader>>((deferred) => {
    $.extend(new FileReader(), {
      onload: (event: ProgressEvent<FileReader>) => {
        const dataURL = event.target!.result as string;
        deferred.resolve(dataURL);
      },
      onerror: (err: ProgressEvent<FileReader>) => {
        deferred.reject(err);
      },
    }).readAsDataURL(file);
  }).promise();
}

/**
 * @method createImage
 *
 * create `<image>` from url string
 *
 * @param url
 * @param [param] - not used, but the editor passes what `insertImage` got
 * @return then: $image
 */
export function createImage(url: string, param?: unknown): JQuery.Promise<JQuery, JQuery>;
export function createImage(url: string) {
  return $.Deferred<JQuery, JQuery>((deferred) => {
    const $img = $('<img>');

    $img.one('load', () => {
      $img.off('error abort');
      deferred.resolve($img);
    }).one('error abort', () => {
      $img.off('load').detach();
      deferred.reject($img);
    }).css({
      display: 'none',
    }).appendTo(document.body).attr('src', url);
  }).promise();
}
