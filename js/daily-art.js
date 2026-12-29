/* Today's sheet: the one helper the Check-in pictures (photo-mode/js/sk-ci-art.js) need, so this page can use the same pictures
   without loading the sticker maker. Load this file first. */
(function () {
  'use strict';
  var SK = window.SK = window.SK || {};
  SK.roundRect = SK.roundRect || function (c, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
  };
})();
