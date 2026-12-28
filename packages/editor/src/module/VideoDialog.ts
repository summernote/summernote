import env from '@summernote/core/env';
import key from '@summernote/core/key';
import { discard } from '@summernote/core/contents';
import { createElementFrom } from '@summernote/core/markup';
import { find, getValue } from '../elements';
import { getHost } from '../host';
import type Context from '../Context';
import type { LangInfo, Settings, UI } from '../types';

/** Users get the attributes in this order in their documents. */
function createVideo(markup: string, attributes: Record<string, string>): HTMLElement {
  const video = createElementFrom(markup);
  Object.keys(attributes).forEach((name) => video.setAttribute(name, attributes[name]));
  return video;
}

export default class VideoDialog {
  context: Context;
  ui: UI;
  $body: JQuery;
  $editor: JQuery;
  options: Settings;
  lang: LangInfo;
  $dialog!: JQuery;

  constructor(context: Context) {
    this.context = context;

    this.ui = context.ui || getHost().statics.ui;
    this.$body = getHost().wrap(document.body);
    this.$editor = context.layoutInfo.editor;
    this.options = context.options;
    this.lang = this.options.langInfo;
  }

  initialize(): void {
    const $container = this.options.dialogsInBody ? this.$body : this.options.container;
    const body = [
      '<div class="form-group note-form-group row-fluid">',
        `<label for="note-dialog-video-url-${this.options.id}" class="note-form-label">${this.lang.video.url} <small class="text-muted">${this.lang.video.providers}</small></label>`,
        `<input id="note-dialog-video-url-${this.options.id}" class="note-video-url form-control note-form-control note-input" type="text"/>`,
      '</div>',
    ].join('');
    const buttonClass = 'btn btn-primary note-btn note-btn-primary note-video-btn';
    const footer = `<button type="button" class="${buttonClass}" disabled>${this.lang.video.insert}</button>`;

    const $dialog = this.ui.dialog({
      title: this.lang.video.insert,
      fade: this.options.dialogsFade,
      body: body,
      footer: footer,
      lang: this.lang,
    }).render();
    this.$dialog = getHost().appendTo($dialog, $container);
  }

  destroy(): void {
    this.ui.hideDialog(this.$dialog);
    discard(Array.from(this.$dialog));
  }

  bindEnterKey($input: JQuery, $btn: JQuery): void {
    getHost().on($input, 'keypress', (event: JQuery.KeyPressEvent) => {
      if (event.keyCode === key.code.ENTER) {
        event.preventDefault();
        getHost().trigger($btn, 'click');
      }
    });
  }

  createVideoNode(url: string): HTMLElement | false {
    // video url patterns(youtube, instagram, vimeo, dailymotion, youku, peertube, mp4, ogg, webm)
    const ytRegExp = /(?:youtu\.be\/|youtube\.com\/(?:[^\/\n\s]+\/\S+\/|(?:v|e(?:mbed)?)\/|\S*?[?&]v=|shorts\/|live\/))([^&\n?]+)(?:.*[?&]t=([^&\n]+))?.*/;
    const ytRegExpForStart = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/;
    const ytMatch = url.match(ytRegExp);

    const gdRegExp = /(?:\.|\/\/)drive\.google\.com\/file\/d\/(.[a-zA-Z0-9_-]*)\/view/;
    const gdMatch = url.match(gdRegExp);

    const igRegExp = /(?:www\.|\/\/)instagram\.com\/(reel|p)\/(.[a-zA-Z0-9_-]*)/;
    const igMatch = url.match(igRegExp);

    const vRegExp = /\/\/vine\.co\/v\/([a-zA-Z0-9]+)/;
    const vMatch = url.match(vRegExp);

    // an unlisted video has a hash, as in `vimeo.com/1/0a1b2c` or `player.vimeo.com/video/1?h=0a1b2c`
    const vimRegExp = /\/\/(player\.)?vimeo\.com\/([a-z]*\/)*(\d+)(?:(?:\/|\/?\?(?:[^#]*&)?h=)([\da-f]+)\b)?.*/;
    const vimMatch = url.match(vimRegExp);

    const dmRegExp = /.+dailymotion.com\/(video|hub)\/([^_]+)[^#]*(#video=([^_&]+))?/;
    const dmMatch = url.match(dmRegExp);

    const youkuRegExp = /\/\/v\.youku\.com\/v_show\/id_(\w+)=*\.html/;
    const youkuMatch = url.match(youkuRegExp);

    const peerTubeRegExp = /\/\/(.*)\/videos\/watch\/([^?]*)(.*)/;
    const peerTubeMatch = url.match(peerTubeRegExp);

    const qqRegExp = /\/\/v\.qq\.com.*?vid=(.+)/;
    const qqMatch = url.match(qqRegExp);

    const qqRegExp2 = /\/\/v\.qq\.com\/x?\/?(page|cover).*?\/([^\/]+)\.html\??.*/;
    const qqMatch2 = url.match(qqRegExp2);

    const mp4RegExp = /^.+.(mp4|m4v)$/;
    const mp4Match = url.match(mp4RegExp);

    const oggRegExp = /^.+.(ogg|ogv)$/;
    const oggMatch = url.match(oggRegExp);

    const webmRegExp = /^.+.(webm)$/;
    const webmMatch = url.match(webmRegExp);

    const fbRegExp = /(?:www\.|\/\/)facebook\.com\/([^\/]+)\/videos\/([0-9]+)/;
    const fbMatch = url.match(fbRegExp);

    let video: HTMLElement;
    if (ytMatch && ytMatch[1].length === 11) {
      const youtubeId = ytMatch[1];
      var start = 0;
      if (typeof ytMatch[2] !== 'undefined') {
        const ytMatchForStart = ytMatch[2].match(ytRegExpForStart);
        if (ytMatchForStart) {
          for (var n = [3600, 60, 1], i = 0, r = n.length; i < r; i++) {
            start += (typeof ytMatchForStart[i + 1] !== 'undefined' ? n[i] * parseInt(ytMatchForStart[i + 1], 10) : 0);
          }
        }else{
          start = parseInt(ytMatch[2], 10);
        }
      }
      video = createVideo('<iframe>', {
        frameborder: '0',
        src: '//www.youtube.com/embed/' + youtubeId + (start > 0 ? '?start=' + start : ''),
        width: '640',
        height: '360',
      });
    } else if (gdMatch && gdMatch[0].length) {
      video = createVideo('<iframe>', {
        frameborder: '0',
        src: 'https://drive.google.com/file/d/' + gdMatch[1] + '/preview',
        width: '640',
        height: '480',
      });
    } else if (igMatch && igMatch[0].length) {
      video = createVideo('<iframe>', {
        frameborder: '0',
        src: 'https://instagram.com/p/' + igMatch[2] + '/embed/',
        width: '612',
        height: '710',
        scrolling: 'no',
        allowtransparency: 'true',
      });
    } else if (vMatch && vMatch[0].length) {
      video = createVideo('<iframe>', {
        frameborder: '0',
        src: vMatch[0] + '/embed/simple',
        width: '600',
        height: '600',
        class: 'vine-embed',
      });
    } else if (vimMatch && vimMatch[3].length) {
      video = createVideo('<iframe webkitallowfullscreen mozallowfullscreen allowfullscreen>', {
        frameborder: '0',
        src: '//player.vimeo.com/video/' + vimMatch[3] + (vimMatch[4] ? '?h=' + vimMatch[4] : ''),
        width: '640',
        height: '360',
      });
    } else if (dmMatch && dmMatch[2].length) {
      video = createVideo('<iframe>', {
        frameborder: '0',
        src: '//www.dailymotion.com/embed/video/' + dmMatch[2],
        width: '640',
        height: '360',
      });
    } else if (youkuMatch && youkuMatch[1].length) {
      video = createVideo('<iframe webkitallowfullscreen mozallowfullscreen allowfullscreen>', {
        frameborder: '0',
        height: '498',
        width: '510',
        src: '//player.youku.com/embed/' + youkuMatch[1],
      });
    } else if (peerTubeMatch && peerTubeMatch[0].length){
      const params = ['start', 'stop', 'loop', 'autoplay', 'muted'].map((name) => {
        const param = peerTubeMatch[3].match(new RegExp('[?&](' + name + '=\\w+)'));
        return param && param[1];
      }).filter(Boolean);
      video = createVideo('<iframe allowfullscreen sandbox="allow-same-origin allow-scripts allow-popups">', {
        frameborder: '0',
        src: '//' + peerTubeMatch[1] + '/videos/embed/' + peerTubeMatch[2] + (params.length ? '?' + params.join('&') : ''),
        width: '560',
        height: '315',
      });
    }else if ((qqMatch && qqMatch[1].length) || (qqMatch2 && qqMatch2[2].length)) {
      const vid = ((qqMatch && qqMatch[1].length) ? qqMatch[1] : qqMatch2![2]);
      video = createVideo('<iframe webkitallowfullscreen mozallowfullscreen allowfullscreen>', {
        frameborder: '0',
        height: '310',
        width: '500',
        src: 'https://v.qq.com/txp/iframe/player.html?vid=' + vid + '&auto=0',
      });
    } else if (mp4Match || oggMatch || webmMatch) {
      video = createVideo('<video controls>', {
        src: url,
        width: '640',
        height: '360',
      });
    } else if (fbMatch && fbMatch[0].length) {
      video = createVideo('<iframe>', {
        frameborder: '0',
        src: 'https://www.facebook.com/plugins/video.php?href=' + encodeURIComponent(fbMatch[0]) + '&show_text=0&width=560',
        width: '560',
        height: '301',
        scrolling: 'no',
        allowtransparency: 'true',
      });
    } else {
      // this is not a known video link. Now what, Cat? Now what?
      return false;
    }

    video.classList.add('note-video-clip');

    return video;
  }

  show(): void {
    const text: string = this.context.invoke('editor.getSelectedText');
    this.context.invoke('editor.saveRange');
    this.showVideoDialog(text).then((url) => {
      // [workaround] hide dialog before restore range for IE range focus
      this.ui.hideDialog(this.$dialog);
      this.context.invoke('editor.restoreRange');

      // build node
      const $node = this.createVideoNode(url);

      if ($node) {
        // insert video node
        this.context.invoke('editor.insertNode', $node);
      }
    }).fail(() => {
      this.context.invoke('editor.restoreRange');
    });
  }

  showVideoDialog(text?: string): JQuery.Promise<string>;
  /**
   * show video dialog
   *
   * @param {jQuery} $dialog
   * @return {Promise}
   */
  showVideoDialog(/* text */): JQuery.Promise<string> {
    const deferred = getHost().deferred<string>();
    const $videoUrl = find(this.$dialog, '.note-video-url');
    const $videoBtn = find(this.$dialog, '.note-video-btn');

    this.ui.onDialogShown(this.$dialog, () => {
      this.context.triggerEvent('dialog.shown');

      getHost().on($videoUrl, 'input paste propertychange', () => {
        this.ui.toggleBtn($videoBtn, getValue($videoUrl));
      });

      if (!env.isSupportTouch) {
        getHost().trigger($videoUrl, 'focus');
      }

      getHost().on($videoBtn, 'click', (event: JQuery.TriggeredEvent) => {
        event.preventDefault();
        deferred.resolve(getValue($videoUrl) as string);
      });

      this.bindEnterKey($videoUrl, $videoBtn);
    });

    this.ui.onDialogHidden(this.$dialog, () => {
      getHost().off($videoUrl);
      getHost().off($videoBtn);

      if (deferred.state() === 'pending') {
        deferred.reject();
      }
    });

    this.ui.showDialog(this.$dialog);

    return deferred;
  }
}
