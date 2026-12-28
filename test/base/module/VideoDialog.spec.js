/**
 * VideoDialog.spec.js
 * (c) 2015~ Summernote Team
 * summernote may be freely distributed under the MIT license./
 */

import { describe, it, expect } from 'vitest';
import $ from 'jquery';
import Context from '@summernote/editor/Context';
import VideoDialog from '@summernote/editor/module/VideoDialog';
import '/packages/summernote/src/styles/lite/summernote-lite';

describe('VideoDialog', () => {
  var context, $video;

  function expectUrl(source, target) {
    var iframe = $video.createVideoNode(source);
    expect(iframe).to.not.equal(false);
    expect(iframe.tagName).to.equal('IFRAME');
    expect(iframe.src).to.be.have.string(target);
  }

  beforeEach(() => {
    var $note = $('<div></div>').appendTo('body');
    var options = $.extend({}, $.summernote.options);
    options.toolbar = [['video', ['video']]];
    context = new Context($note, options);
    context.initialize();

    $video = new VideoDialog(context);
  });

  describe('#createVideoNode', () => {
    it('should get false when insert invalid urls', () => {
      expect($video.createVideoNode('http://www.google.com')).to.equal(false);
      expect($video.createVideoNode('http://www.youtube.com')).to.equal(false);
      expect($video.createVideoNode('http://www.facebook.com')).to.equal(false);
    });

    it('should get proper iframe src when insert valid video urls', () => {
      // YouTube
      expectUrl('https://www.youtube.com/watch?v=jNQXAC9IVRw', '//www.youtube.com/embed/jNQXAC9IVRw');
      // Instagram
      expectUrl('https://www.instagram.com/p/C6y2mNwpj1k/', '//instagram.com/p/C6y2mNwpj1k/embed/');
      // v.qq.com
      expectUrl(
        'http://v.qq.com/cover/6/640ewqy2v071ppd.html?vid=f0196y2b2cx',
        '//v.qq.com/txp/iframe/player.html?vid=f0196y2b2cx&auto=0',
      );
      expectUrl(
        'http://v.qq.com/x/page/p0330y279lm.html',
        '//v.qq.com/txp/iframe/player.html?vid=p0330y279lm&auto=0',
      );
      // Facebook
      expectUrl(
        'https://www.facebook.com/Engineering/videos/631826881803/',
        '//www.facebook.com/plugins/video.php?href=www.facebook.com%2FEngineering%2Fvideos%2F631826881803',
      );
    });

    it('should keep the parameters of a PeerTube video', () => {
      const src = (url) => $video.createVideoNode(url).getAttribute('src');
      const watch = 'https://peertube.example/videos/watch/52a10666';
      const embed = '//peertube.example/videos/embed/52a10666';

      expect(src(watch)).to.equal(embed);
      expect(src(watch + '?start=1m4s')).to.equal(embed + '?start=1m4s');
      expect(src(watch + '?start=5&stop=18&loop=1&autoplay=0&muted=1'))
        .to.equal(embed + '?start=5&stop=18&loop=1&autoplay=0&muted=1');
      expect(src(watch + '?muted=1&stop=18')).to.equal(embed + '?stop=18&muted=1');
    });

    it('should keep the hash of an unlisted Vimeo video', () => {
      const src = (url) => $video.createVideoNode(url).getAttribute('src');
      const embed = '//player.vimeo.com/video/123456789';

      expect(src('https://vimeo.com/123456789/0a1b2c3d4e')).to.equal(embed + '?h=0a1b2c3d4e');
      expect(src('https://vimeo.com/123456789/0a1b2c3d4e?share=copy')).to.equal(embed + '?h=0a1b2c3d4e');
      expect(src('https://player.vimeo.com/video/123456789?h=0a1b2c3d4e')).to.equal(embed + '?h=0a1b2c3d4e');
      expect(src('https://player.vimeo.com/video/123456789/?h=0a1b2c3d4e')).to.equal(embed + '?h=0a1b2c3d4e');
      expect(src('https://player.vimeo.com/video/123456789?title=0&h=0a1b2c3d4e')).to.equal(embed + '?h=0a1b2c3d4e');

      expect(src('https://player.vimeo.com/video/123456789?h=0a1b2c3d4e#t=10s&h=1')).to.equal(embed + '?h=0a1b2c3d4e');

      expect(src('https://vimeo.com/123456789')).to.equal(embed);
      expect(src('https://vimeo.com/123456789?share=copy#t=10s&h=1')).to.equal(embed);
      expect(src('https://vimeo.com/channels/staffpicks/123456789')).to.equal(embed);
      expect(src('https://vimeo.com/123456789?share=copy')).to.equal(embed);
      expect(src('https://vimeo.com/123456789/settings')).to.equal(embed);
    });

    it('should be embedded start parameter when insert YouTube video with t', () => {
      expectUrl('https://youtu.be/wZZ7oFKsKzY?t=4h2m42s', '//www.youtube.com/embed/wZZ7oFKsKzY?start=14562');
    });

    it('should get proper iframe src when insert various youtube urls', () => {
      // Normal
      expectUrl('https://www.youtube.com/watch?v=jNQXAC9IVRw', '//www.youtube.com/embed/jNQXAC9IVRw');
      // Shorten
      expectUrl('https://youtu.be/jNQXAC9IVRw', '//www.youtube.com/embed/jNQXAC9IVRw');
      // Embed
      expectUrl('https://www.youtube.com/embed/jNQXAC9IVRw', '//www.youtube.com/embed/jNQXAC9IVRw');
      // Shorts
      expectUrl('https://www.youtube.com/shorts/SXHMnicI6Pg', '//www.youtube.com/embed/SXHMnicI6Pg');
      // Live
      expectUrl('https://www.youtube.com/live/DxmRTlPv8Q4', '//www.youtube.com/embed/DxmRTlPv8Q4');
    });
  });
});
