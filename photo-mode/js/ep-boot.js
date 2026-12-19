/* DIBS Episodes: starts the page. Opens the last episode kept in this browser, or a new one with the example script. Plain ES5 in an IIFE. */
(function () {
  'use strict';
  var EP = window.EP, UI = EP.ui, PP = window.PP;
  PP.loadMap && PP.loadMap();
  PP.keyboardOn = false;
  PP.onPropLoaded = function () { UI.redraw(); };
  UI.start();
  EP.store.list().then(function (l) {
    if (l.length) return EP.store.get(l[0].id).then(function (r) { EP.open(r.ep, r.blobs); UI.say('Opened "' + r.ep.name + '", your last episode.'); }, function () { return UI.newEpisode('16:9'); });
    return UI.newEpisode('16:9');
  }).then(function () { EP.booted = true; }, function (e) { UI.say('Could not start: ' + (e && e.message || e), true); });
})();
