/* DIBS Stickers, Check-in: the flat cut-paper pictures. The tile pictures are drawn in a 100 by 100 box (the app's own pictures are not in this
   repo, so these are simple paper versions in the same spirit), and the props for each answer (day calendar, wall calendar, odometer,
   weather window, thermometer, pocket chart). Plain canvas shapes, ink outlines, hard offset shadows. No blur, no glow, no gradients. */
(function () {
  'use strict';
  var SK = window.SK, INK = '#2a2350', FONT = 'Lexend, "Atkinson Hyperlegible", system-ui, sans-serif', PI = Math.PI;
  var ART = SK.CIART = {};

  function cloudPath(c, x, y, s) {   // a cloud whose middle bottom is at x, y, about 2.2 s wide
    c.beginPath();
    c.moveTo(x - s * 1.0, y);
    c.arc(x - s * 0.9, y - s * 0.35, s * 0.35, PI * 0.5, PI * 1.5);
    c.arc(x - s * 0.45, y - s * 0.7, s * 0.45, PI * 1.05, PI * 1.9);
    c.arc(x + s * 0.25, y - s * 0.62, s * 0.55, PI * 1.15, PI * 2.0);
    c.arc(x + s * 0.9, y - s * 0.3, s * 0.36, PI * 1.5, PI * 0.5);
    c.closePath();
  }
  ART.cloudPath = cloudPath;
  function shape(c, fill, lw, d) {   // fills and outlines the current path, with a hard offset shadow when d
    c.lineJoin = 'round'; c.lineCap = 'round';
    c.fillStyle = fill; c.fill(); c.strokeStyle = INK; c.lineWidth = lw; c.stroke();
  }
  function cloud(c, x, y, s, fill, lw) { cloudPath(c, x, y, s); shape(c, fill, lw); }
  function bolt(c, x, y, s, fill, lw) {   // a paper lightning bolt, top at x, y, s tall
    c.beginPath(); c.moveTo(x + s * 0.18, y); c.lineTo(x - s * 0.28, y + s * 0.55); c.lineTo(x - s * 0.02, y + s * 0.55); c.lineTo(x - s * 0.2, y + s); c.lineTo(x + s * 0.32, y + s * 0.4); c.lineTo(x + s * 0.06, y + s * 0.4); c.closePath(); shape(c, fill, lw);
  }
  ART.bolt = bolt;
  function drop(c, x, y, r, fill, lw) {   // a teardrop, point at the top
    c.beginPath(); c.moveTo(x, y - r * 1.6); c.quadraticCurveTo(x + r * 1.1, y - r * 0.2, x + r * 0.9, y + r * 0.3); c.arc(x, y + r * 0.3, r * 0.9, 0, PI); c.quadraticCurveTo(x - r * 1.1, y - r * 0.2, x, y - r * 1.6); c.closePath(); shape(c, fill, lw);
  }
  ART.drop = drop;
  function flake(c, x, y, r, fill, lw) {
    c.save(); c.translate(x, y); c.lineCap = 'round';
    c.strokeStyle = INK; c.lineWidth = lw * 2.4; for (var i = 0; i < 3; i++) { c.rotate(PI / 3); c.beginPath(); c.moveTo(-r, 0); c.lineTo(r, 0); c.stroke(); }
    c.strokeStyle = fill; c.lineWidth = lw * 1.1; for (i = 0; i < 3; i++) { c.rotate(PI / 3); c.beginPath(); c.moveTo(-r, 0); c.lineTo(r, 0); c.stroke(); }
    c.restore();
  }
  ART.flake = flake;
  function sun(c, x, y, r, rot, lw, face) {
    c.save(); c.translate(x, y); c.rotate(rot || 0);
    c.fillStyle = '#ffd84a'; c.strokeStyle = INK; c.lineWidth = lw; c.lineJoin = 'round';
    for (var i = 0; i < 8; i++) { c.rotate(PI / 4); c.beginPath(); c.moveTo(r * 1.15, -r * 0.27); c.lineTo(r * 1.8, 0); c.lineTo(r * 1.15, r * 0.27); c.closePath(); c.fill(); c.stroke(); }
    c.beginPath(); c.arc(0, 0, r, 0, 6.2832); c.fill(); c.stroke();
    c.restore();
    if (face) { c.fillStyle = INK; c.beginPath(); c.arc(x - r * 0.3, y - r * 0.1, r * 0.09, 0, 6.2832); c.arc(x + r * 0.3, y - r * 0.1, r * 0.09, 0, 6.2832); c.fill(); c.strokeStyle = INK; c.lineWidth = lw * 0.8; c.beginPath(); c.arc(x, y + r * 0.05, r * 0.4, 0.2, PI - 0.2); c.stroke(); }
  }
  ART.sun = sun;
  function thermo(c, x, y, h, w, fill, lvl, lw) {
    c.beginPath(); SK.roundRect(c, x - w / 2, y, w, h, w / 2); c.fillStyle = '#fffdf8'; c.fill();
    c.fillStyle = fill; c.fillRect(x - w * 0.22, y + h * (1 - lvl), w * 0.44, h * lvl);
    c.beginPath(); SK.roundRect(c, x - w / 2, y, w, h, w / 2); c.strokeStyle = INK; c.lineWidth = lw; c.stroke();
    c.beginPath(); c.arc(x, y + h + w * 0.35, w * 0.85, 0, 6.2832); c.fillStyle = fill; c.fill(); c.stroke();
  }

  /* tile pictures: ART.icon(name, ctx, x, y, size). Drawn in a 100 box, line weight 4. */
  var ICONS = {};
  ICONS.cal = function (c, n) {
    c.beginPath(); SK.roundRect(c, 12, 20, 76, 68, 6); c.fillStyle = '#fffdf8'; c.fill(); c.strokeStyle = INK; c.lineWidth = 4; c.stroke();
    c.fillStyle = '#3b8fd9'; c.beginPath(); SK.roundRect(c, 12, 20, 76, 20, 6); c.fill(); c.fillRect(12, 30, 76, 10); c.beginPath(); SK.roundRect(c, 12, 20, 76, 68, 6); c.stroke();
    c.lineWidth = 5; c.beginPath(); c.moveTo(30, 12); c.lineTo(30, 26); c.moveTo(70, 12); c.lineTo(70, 26); c.stroke();
    var cols = 4, k = 0; for (var r = 0; r < 3; r++) for (var q = 0; q < cols; q++, k++) { c.fillStyle = (k === n) ? '#e4002b' : '#d9d6e6'; c.fillRect(20 + q * 17, 47 + r * 13, 12, 9); }
  };
  ICONS.sun = function (c) { sun(c, 50, 50, 20, 0, 3, true); };
  ICONS.today = function (c) { sun(c, 50, 46, 16, 0, 3); c.strokeStyle = INK; c.lineWidth = 4; c.lineCap = 'round'; c.beginPath(); c.moveTo(20, 84); c.lineTo(80, 84); c.stroke(); c.beginPath(); c.moveTo(50, 8); c.lineTo(50, 16); c.stroke(); };
  ICONS.pastfuture = function (c, dir) { sun(c, 28, 56, 10, 0, 2.6); sun(c, 72, 56, 10, 0, 2.6); c.strokeStyle = INK; c.lineWidth = 4; c.lineCap = 'round'; c.beginPath(); c.moveTo(20, 84); c.lineTo(80, 84); c.stroke(); c.beginPath(); c.arc(50, 56, 22, dir > 0 ? PI * 1.1 : PI * 1.9, dir > 0 ? PI * 1.9 : PI * 1.1, dir < 0); c.stroke(); };
  ICONS.week = function (c) { c.lineWidth = 4; for (var i = 0; i < 7; i++) { c.fillStyle = i === 6 ? '#e4002b' : '#fffdf8'; c.strokeStyle = INK; c.beginPath(); c.rect(10 + i * 11.5, 40, 11, 24); c.fill(); c.stroke(); } };
  ICONS.cloudy = function (c) { cloud(c, 40, 66, 20, '#e9eff7', 4); cloud(c, 70, 44, 13, '#ffffff', 4); };
  ICONS.rainy = function (c) { cloud(c, 50, 54, 24, '#c6cdd8', 4); [28, 50, 72].forEach(function (x, i) { drop(c, x, 74 + (i % 2) * 6, 5, '#4aa3df', 3); }); };
  ICONS.windy = function (c) {
    cloud(c, 52, 46, 18, '#e9eff7', 4); c.strokeStyle = INK; c.lineWidth = 4.5; c.lineCap = 'round';
    c.beginPath(); c.moveTo(14, 58); c.lineTo(66, 58); c.arc(66, 64, 6, -PI / 2, PI / 2); c.stroke();
    c.beginPath(); c.moveTo(24, 74); c.lineTo(78, 74); c.arc(78, 68, 6, PI / 2, -PI / 2, true); c.stroke();
  };
  ICONS.stormy = function (c) { cloud(c, 50, 52, 24, '#9aa3b8', 4); bolt(c, 50, 54, 34, '#ffd84a', 3.5); drop(c, 28, 76, 4.5, '#4aa3df', 3); drop(c, 74, 76, 4.5, '#4aa3df', 3); };
  ICONS.thunder = function (c) { cloud(c, 50, 50, 24, '#9aa3b8', 4); bolt(c, 36, 52, 32, '#ffd84a', 3.5); bolt(c, 66, 56, 28, '#ffd84a', 3.5); };
  ICONS.lightning = function (c) { bolt(c, 52, 8, 84, '#ffd84a', 5); };
  ICONS.rainbow = function (c) {
    ['#e4002b', '#f2903f', '#ffd84a', '#5fc06a', '#4a8fe0'].forEach(function (col, i) { c.beginPath(); c.arc(50, 70, 38 - i * 6.5, PI, 0); c.strokeStyle = INK; c.lineWidth = 8; c.stroke(); c.strokeStyle = col; c.lineWidth = 4.6; c.stroke(); });
    cloud(c, 22, 78, 11, '#ffffff', 3.5); cloud(c, 78, 78, 11, '#ffffff', 3.5);
  };
  ICONS.foggy = function (c) { [[16, 28, 66], [26, 46, 62], [12, 64, 70]].forEach(function (r, i) { c.beginPath(); SK.roundRect(c, r[0], r[1], r[2], 13, 6.5); shape(c, i === 1 ? '#7fc9a3' : '#cfe6e0', 4); }); };
  ICONS.hot = function (c) { sun(c, 28, 30, 10, 0, 2.6); thermo(c, 66, 14, 52, 16, '#e4002b', 0.8, 4); };
  ICONS.cold = function (c) { flake(c, 28, 32, 13, '#6cb8f0', 3); thermo(c, 66, 14, 52, 16, '#3b8fd9', 0.35, 4); };
  ICONS.snowy = function (c) { cloud(c, 50, 54, 24, '#e9eff7', 4); [[30, 74], [50, 80], [70, 74]].forEach(function (p) { flake(c, p[0], p[1], 6, '#ffffff', 2.4); }); };
  /* the forecast card: a thermometer with an up or a down arrow, and a person beside a thermometer */
  function arrow(c, x, y, up, fill) {   // a block arrow, middle at x, y
    var d = up ? 1 : -1;
    c.beginPath(); c.moveTo(x, y - 30 * d); c.lineTo(x + 20, y - 4 * d); c.lineTo(x + 8, y - 4 * d); c.lineTo(x + 8, y + 28 * d); c.lineTo(x - 8, y + 28 * d); c.lineTo(x - 8, y - 4 * d); c.lineTo(x - 20, y - 4 * d); c.closePath(); shape(c, fill, 4);
  }
  ICONS['wx-high'] = function (c) { thermo(c, 28, 10, 60, 18, '#e4002b', 0.85, 4); arrow(c, 70, 50, true, '#e4002b'); };
  ICONS['wx-low'] = function (c) { thermo(c, 28, 10, 60, 18, '#3b8fd9', 0.28, 4); arrow(c, 70, 50, false, '#3b8fd9'); };
  ICONS['wx-feels'] = function (c) {
    c.beginPath(); c.arc(30, 30, 15, 0, 6.2832); shape(c, '#ffe6d4', 4);
    c.beginPath(); c.moveTo(8, 90); c.lineTo(8, 70); c.quadraticCurveTo(8, 50, 30, 50); c.quadraticCurveTo(52, 50, 52, 70); c.lineTo(52, 90); c.closePath(); shape(c, '#5fb8a0', 4);
    thermo(c, 76, 12, 58, 17, '#f2903f', 0.55, 4);
  };
  ICONS.check = function (c) { c.beginPath(); c.moveTo(18, 54); c.lineTo(40, 76); c.lineTo(84, 24); c.lineTo(72, 14); c.lineTo(40, 52); c.lineTo(28, 42); c.closePath(); shape(c, '#4cb860', 4); };
  ICONS.back = function (c) { c.strokeStyle = INK; c.lineWidth = 6; c.lineCap = 'round'; c.lineJoin = 'round'; c.beginPath(); c.moveTo(82, 50); c.lineTo(20, 50); c.moveTo(42, 28); c.lineTo(20, 50); c.lineTo(42, 72); c.stroke(); };
  ICONS.gear = function (c) { c.fillStyle = '#b8681f'; c.beginPath(); for (var i = 0; i < 16; i++) { var a = i / 16 * 6.2832, r = i % 2 ? 34 : 46; c.lineTo(50 + Math.cos(a) * r, 50 + Math.sin(a) * r); } c.closePath(); c.fill(); c.fillStyle = '#e8923a'; c.beginPath(); c.arc(50, 50, 14, 0, 6.2832); c.fill(); };
  ICONS.camera = function (c) { c.beginPath(); SK.roundRect(c, 12, 28, 76, 54, 8); c.fillStyle = '#cfe3f7'; c.fill(); c.strokeStyle = INK; c.lineWidth = 6; c.stroke(); c.beginPath(); c.arc(50, 56, 15, 0, 6.2832); c.stroke(); c.beginPath(); c.moveTo(36, 28); c.lineTo(42, 18); c.lineTo(58, 18); c.lineTo(64, 28); c.stroke(); };
  ART.ICONS = ICONS;
  ART.hasIcon = function (n) { return !!ICONS[n]; };
  ART.icon = function (c, name, x, y, size, arg) {
    var f = ICONS[name]; if (!f) return;
    c.save(); c.translate(x, y); c.scale(size / 100, size / 100); f(c, arg); c.restore();
  };

  /* ---------- month props: a small paper picture for each month ---------- */
  var MONTH_THEME = [
    { name: 'January', bg: '#bcd9f5', prop: 'burst' }, { name: 'February', bg: '#f9cddd', prop: 'heart' }, { name: 'March', bg: '#c9edc2', prop: 'clover' }, { name: 'April', bg: '#c6e0f7', prop: 'umbrella' },
    { name: 'May', bg: '#f9d7e6', prop: 'flower' }, { name: 'June', bg: '#fff3a8', prop: 'sun' }, { name: 'July', bg: '#c6e0f7', prop: 'flag' }, { name: 'August', bg: '#ffe9b8', prop: 'ball' },
    { name: 'September', bg: '#fddcb2', prop: 'apple' }, { name: 'October', bg: '#ffd9a0', prop: 'pumpkin' }, { name: 'November', bg: '#f0d8b4', prop: 'leaf' }, { name: 'December', bg: '#cfe3f7', prop: 'flakeprop' }
  ];
  ART.MONTH_THEME = MONTH_THEME;
  /* draws a month's prop centered at x, y, about s big */
  ART.monthProp = function (c, id, x, y, s, lw) {
    c.save(); c.translate(x, y); var k = s / 100; c.scale(k, k); lw = lw / k; c.lineJoin = 'round'; c.lineCap = 'round';
    if (id === 'flakeprop') { flake(c, 0, 0, 40, '#ffffff', 7); c.fillStyle = '#ffffff'; c.strokeStyle = INK; c.lineWidth = lw; c.beginPath(); c.arc(0, 0, 8, 0, 6.2832); c.fill(); c.stroke(); }
    else if (id === 'heart') { c.beginPath(); c.moveTo(0, 36); c.bezierCurveTo(-58, -4, -34, -48, 0, -20); c.bezierCurveTo(34, -48, 58, -4, 0, 36); c.closePath(); shape(c, '#e6457a', lw); }
    else if (id === 'burst') { c.beginPath(); for (var i = 0; i < 16; i++) { var a = i / 16 * 6.2832 - 1.5708, r = i % 2 ? 22 : 46; c.lineTo(Math.cos(a) * r, Math.sin(a) * r); } c.closePath(); shape(c, '#ffd84a', lw); }
    else if (id === 'clover') { [[-16, -10], [16, -10], [0, 16]].forEach(function (p) { c.beginPath(); c.arc(p[0], p[1], 20, 0, 6.2832); shape(c, '#4cb860', lw); }); c.strokeStyle = INK; c.lineWidth = lw * 1.5; c.beginPath(); c.moveTo(0, 8); c.lineTo(6, 44); c.stroke(); }
    else if (id === 'umbrella') { c.beginPath(); c.arc(0, 0, 44, PI, 0); c.closePath(); shape(c, '#e4002b', lw); c.strokeStyle = INK; c.lineWidth = lw * 1.4; c.beginPath(); c.moveTo(0, 0); c.lineTo(0, 40); c.arc(-8, 40, 8, 0, PI); c.stroke(); drop(c, 38, 26, 5, '#4aa3df', lw * 0.8); drop(c, -38, 30, 5, '#4aa3df', lw * 0.8); }
    else if (id === 'flower') { for (var j = 0; j < 6; j++) { c.save(); c.rotate(j / 6 * 6.2832); c.beginPath(); c.ellipse(0, -26, 13, 20, 0, 0, 6.2832); shape(c, '#ff9ec4', lw); c.restore(); } c.beginPath(); c.arc(0, 0, 14, 0, 6.2832); shape(c, '#ffd84a', lw); }
    else if (id === 'sun') sun(c, 0, 0, 24, 0, lw, true);
    else if (id === 'flag') { c.beginPath(); c.rect(-44, -28, 88, 56); shape(c, '#fffdf8', lw); c.fillStyle = '#e4002b'; for (var q = 0; q < 3; q++) c.fillRect(-44, -28 + q * 19, 88, 9.3); c.fillStyle = '#2d56b3'; c.fillRect(-44, -28, 38, 28); c.beginPath(); c.rect(-44, -28, 88, 56); c.stroke(); }
    else if (id === 'ball') { c.beginPath(); c.arc(0, 0, 38, 0, 6.2832); shape(c, '#fffdf8', lw); ['#e4002b', '#ffd84a', '#4a8fe0'].forEach(function (col, n) { c.save(); c.beginPath(); c.arc(0, 0, 38, 0, 6.2832); c.clip(); c.fillStyle = col; c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, 40, n * 2.0944 - 0.5, n * 2.0944 + 0.55); c.closePath(); c.fill(); c.restore(); }); c.beginPath(); c.arc(0, 0, 38, 0, 6.2832); c.stroke(); }
    else if (id === 'apple') { c.beginPath(); c.arc(-14, 4, 28, 0, 6.2832); c.arc(14, 4, 28, 0, 6.2832); shape(c, '#e4002b', lw); c.strokeStyle = INK; c.lineWidth = lw * 1.5; c.beginPath(); c.moveTo(0, -18); c.lineTo(4, -38); c.stroke(); c.beginPath(); c.ellipse(16, -34, 14, 7, -0.5, 0, 6.2832); shape(c, '#4cb860', lw); }
    else if (id === 'pumpkin') { [-22, 0, 22].forEach(function (px, n) { c.beginPath(); c.ellipse(px, 6, n === 1 ? 22 : 17, 32, 0, 0, 6.2832); shape(c, '#f2903f', lw); }); c.fillStyle = '#4cb860'; c.fillRect(-4, -34, 8, 12); c.strokeStyle = INK; c.lineWidth = lw; c.strokeRect(-4, -34, 8, 12); }
    else if (id === 'leaf') { c.beginPath(); c.moveTo(-40, 30); c.quadraticCurveTo(-36, -36, 40, -34); c.quadraticCurveTo(40, 36, -40, 30); c.closePath(); shape(c, '#e07a2a', lw); c.strokeStyle = INK; c.lineWidth = lw * 0.9; c.beginPath(); c.moveTo(-40, 30); c.lineTo(20, -18); c.stroke(); }
    c.restore();
  };

  /* ---------- props ---------- */
  function pageStyle(c, x, y, w, h, fill, lw, d) {
    if (d) { c.fillStyle = 'rgba(42,35,80,0.28)'; c.fillRect(x + d, y + d, w, h); }
    c.fillStyle = fill; c.fillRect(x, y, w, h); c.strokeStyle = INK; c.lineWidth = lw; c.lineJoin = 'round'; c.strokeRect(x, y, w, h);
  }
  function fitText(c, text, cx, cy, maxW, px, weight) {
    c.font = (weight || 700) + ' ' + px + 'px ' + FONT;
    while (px > 5 && c.measureText(text).width > maxW) { px -= 1; c.font = (weight || 700) + ' ' + px + 'px ' + FONT; }
    c.fillText(text, cx, cy);
  }
  ART.fitText = fitText;
  var DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], MON3 = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
  /* one page of the tear-off day calendar, top left at x, y. info = {mon, year, num, name (or null for a blank strip)} */
  ART.dayPage = function (c, x, y, w, h, info, lw) {
    pageStyle(c, x, y, w, h, '#fffdf8', lw, 0);
    c.fillStyle = '#3d3a4f'; c.fillRect(x, y, w, h * 0.09); c.fillStyle = '#fffdf8';
    [0.28, 0.72].forEach(function (p) { c.beginPath(); c.arc(x + w * p, y + h * 0.045, h * 0.022, 0, 6.2832); c.fill(); });
    c.fillStyle = '#d9453f'; c.fillRect(x, y + h * 0.09, w, h * 0.13); c.strokeStyle = INK; c.lineWidth = lw * 0.7; c.beginPath(); c.moveTo(x, y + h * 0.22); c.lineTo(x + w, y + h * 0.22); c.stroke();
    c.fillStyle = '#ffffff'; c.textAlign = 'center'; c.textBaseline = 'middle'; fitText(c, info.mon + ' ' + info.year, x + w / 2, y + h * 0.155, w * 0.86, h * 0.075);
    c.fillStyle = INK; fitText(c, String(info.num), x + w / 2, y + h * 0.48, w * 0.8, h * 0.36);
    if (info.name) { c.fillStyle = '#c6e0f7'; c.fillRect(x + w * 0.06, y + h * 0.74, w * 0.88, h * 0.18); c.strokeRect(x + w * 0.06, y + h * 0.74, w * 0.88, h * 0.18); c.fillStyle = INK; fitText(c, info.name, x + w / 2, y + h * 0.83, w * 0.8, h * 0.1); }
  };
  ART.nameStrip = function (c, x, y, w, h, name, lw) {   // the paper strip with the day name, centered at x, y
    c.fillStyle = 'rgba(42,35,80,0.28)'; c.fillRect(x - w / 2 + lw * 1.2, y - h / 2 + lw * 1.2, w, h);
    c.fillStyle = '#c6e0f7'; c.fillRect(x - w / 2, y - h / 2, w, h); c.strokeStyle = INK; c.lineWidth = lw; c.strokeRect(x - w / 2, y - h / 2, w, h);
    c.fillStyle = INK; c.textAlign = 'center'; c.textBaseline = 'middle'; fitText(c, name, x, y + h * 0.04, w * 0.9, h * 0.58);
  };
  /* a month page of the wall calendar. lit = day of the month to circle in red, or 0 */
  ART.monthPage = function (c, x, y, w, h, month, year, lit, lw, flipTop) {
    var th = MONTH_THEME[month];
    pageStyle(c, x, y, w, h, '#fffdf8', lw, 0);
    c.fillStyle = th.bg; c.fillRect(x, y, w, h * 0.4); c.strokeStyle = INK; c.lineWidth = lw * 0.8; c.beginPath(); c.moveTo(x, y + h * 0.4); c.lineTo(x + w, y + h * 0.4); c.stroke();
    ART.monthProp(c, th.prop, x + w / 2, y + h * 0.2, Math.min(w * 0.46, h * 0.3), lw * 0.9);
    c.fillStyle = INK; c.textAlign = 'center'; c.textBaseline = 'middle'; fitText(c, th.name + ' ' + year, x + w / 2, y + h * 0.455, w * 0.9, h * 0.062);
    var gx = x + w * 0.05, gy = y + h * 0.51, gw = w * 0.9, cw = gw / 7, rh = (h * 0.47) / 6, first = new Date(year, month, 1).getDay(), dim = new Date(year, month + 1, 0).getDate(), i, fs = Math.min(cw * 0.5, rh * 0.62);
    'SMTWTFS'.split('').forEach(function (d, k) { c.fillStyle = (k === 0 || k === 6) ? '#8a1c1c' : '#6a6590'; c.font = '700 ' + fs * 0.85 + 'px ' + FONT; c.fillText(d, gx + k * cw + cw / 2, gy + rh * 0.4); });
    for (i = 1; i <= dim; i++) {
      var k2 = first + i - 1, cx = gx + (k2 % 7) * cw + cw / 2, cy = gy + (Math.floor(k2 / 7) + 1) * rh + rh * 0.4;
      if (i === lit) { c.fillStyle = '#e4002b'; c.beginPath(); c.arc(cx, cy, Math.min(cw, rh) * 0.46, 0, 6.2832); c.fill(); c.fillStyle = '#ffffff'; } else c.fillStyle = (k2 % 7 === 0 || k2 % 7 === 6) ? '#8a1c1c' : INK;
      c.font = '700 ' + fs + 'px ' + FONT; c.fillText(String(i), cx, cy);
    }
  };
  ART.DAYS = DAYS; ART.MON3 = MON3;
  ART.shape = shape; ART.cloud = cloud; ART.thermo = thermo;
})();
