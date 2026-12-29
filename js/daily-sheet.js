/* Today's sheet: makes a one-page printable check-in from today's date and whatever the adult adds.
   Everything happens on this page: nothing is saved and nothing is sent. Pictures come from the Check-in mode of DIBS Stickers
   (photo-mode/js/sk-ci-art.js), and the words match its word lists. */
(function () {
  'use strict';
  var ART = window.SK && window.SK.CIART, app = document.getElementById('ds-app');
  if (!ART || !app) return;
  var INK = '#2a2350';
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function mod(n, m) { return ((n % m) + m) % m; }

  var DAYS = ART.DAYS, MONTHS = ART.MONTH_THEME;
  // label, picture, and two wrong answers that can't also be true on the same day
  var WEATHER = [
    ['sunny', 'sun', ['rainy', 'snowy']], ['cloudy', 'cloudy', ['sunny', 'snowy']], ['rainy', 'rainy', ['sunny', 'snowy']], ['windy', 'windy', ['foggy', 'rainbow']],
    ['stormy', 'stormy', ['sunny', 'snowy']], ['thunder', 'thunder', ['sunny', 'snowy']], ['lightning', 'lightning', ['sunny', 'snowy']], ['rainbow', 'rainbow', ['snowy', 'foggy']],
    ['foggy', 'foggy', ['sunny', 'rainbow']], ['hot outside', 'hot', ['cold outside', 'snowy']], ['cold outside', 'cold', ['hot outside', 'rainbow']], ['snowy', 'snowy', ['hot outside', 'rainbow']]];
  var COMMON = ['sunny', 'cloudy', 'rainy', 'windy', 'snowy'];
  // same cut-offs as the Check-in: 85, 65 and 45 degrees F
  var TEMPS = [['hot', 0.92, '#e4002b'], ['warm', 0.68, '#f2903f'], ['cool', 0.42, '#6cb8f0'], ['cold', 0.18, '#3b8fd9']];

  var S = { level: 2, weather: '', unit: 'F', date: new Date(), picked: false };

  /* ---------- pictures: drawn once on a canvas, kept as images so every browser prints them ---------- */
  var cache = {};
  function pic(key, draw) {
    if (!cache[key]) {
      var cv = document.createElement('canvas'); cv.width = cv.height = 300;
      var c = cv.getContext('2d'); c.scale(3, 3); draw(c); cache[key] = cv.toDataURL('image/png');
    }
    return '<img src="' + cache[key] + '" alt="">';
  }
  function icon(name, arg) { return pic(name + '/' + arg, function (c) { ART.icon(c, name, 0, 0, 100, arg); }); }
  function weatherRow(label) { return WEATHER.filter(function (w) { return w[0] === label; })[0]; }
  function weatherPic(label) { return icon(weatherRow(label)[1]); }
  function dayPic(d) { return icon('cal', mod(d - 1, 7)); }   // the app counts Monday first
  function monthPic(m) { return pic('month/' + m, function (c) { ART.monthProp(c, MONTHS[m].prop, 50, 50, 90, 3.5); }); }
  function tempPic(i) { return pic('temp/' + i, function (c) { ART.thermo(c, 50, 8, 62, 20, TEMPS[i][2], TEMPS[i][1], 4); }); }
  function noPic() {
    return pic('no', function (c) {
      c.lineCap = 'round'; [[INK, 22], ['#e4002b', 13]].forEach(function (p) { c.strokeStyle = p[0]; c.lineWidth = p[1]; c.beginPath(); c.moveTo(24, 24); c.lineTo(76, 76); c.moveTo(76, 24); c.lineTo(24, 76); c.stroke(); });
    });
  }

  /* ---------- what was typed ---------- */
  function num(id) { var t = $(id).value.replace(/[−–]/g, '-').replace(/[°\s]/g, ''); return /^-?\d{1,3}$/.test(t) ? parseInt(t, 10) : null; }
  function name() { return $('ds-name').value.replace(/\s+/g, ' ').trim(); }
  function tempIndex(v) { var f = S.unit === 'C' ? v * 9 / 5 + 32 : v; return f >= 85 ? 0 : (f >= 65 ? 1 : (f >= 45 ? 2 : 3)); }

  /* ---------- building blocks ---------- */
  function tile(p, label, cls) { return '<div class="ds-tile ' + (cls || '') + '">' + (p || '') + '<b>' + esc(label) + '</b></div>'; }
  // the answer and its neighbors in order; the answer's place (0, 1 or 2) changes from day to day and from question to question
  function place(q) { var d = S.date; return mod(Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5) * (q % 2 ? 2 : 1) + q, 3); }
  function around(q, make) { var at = place(q), o = [], i; for (i = 0; i < 3; i++) o.push(make(i - at)); return o; }
  function row(n, question, body, cls) { return '<section class="ds-row ' + (cls || '') + '"><h3><i>' + n + '</i>' + esc(question) + '</h3><div class="ds-body">' + body + '</div></section>'; }
  function choices(list) { return '<div class="ds-choices n' + list.length + '">' + list.join('') + '</div>'; }
  function match(model, list) { return '<div class="ds-model">' + model + '</div>' + choices(list); }
  // handwriting lines, with gray letters to trace when there is a word
  function lines(word) {
    var fs = 56, w = word ? Math.min(1, 372 / (word.length * 33)) : 1;
    return '<svg class="ds-lines" viewBox="0 0 400 74"' + (word ? ' role="img" aria-label="Trace: ' + esc(word) + '"' : ' aria-hidden="true"') + '><path d="M2 14H398M2 54H398" stroke="#6a6590" stroke-width="1.6"/><path d="M2 26H398" stroke="#a5a1bd" stroke-width="1.4" stroke-dasharray="7 6"/>' +
      (word ? '<text x="10" y="54" font-size="' + fs * w + '">' + esc(word) + '</text>' : '') + '</svg>';
  }
  function write(p, lead, word, hint) { return '<div class="ds-lead">' + (p || '') + '<span>' + esc(lead) + '</span></div>' + (word ? lines(word) : (hint || lines(''))) + lines(''); }
  function numbers() {
    return '<div class="ds-nums">' + [['High', 'ds-high'], ['Low', 'ds-low'], ['Feels like', 'ds-feels']].map(function (f) {
      var v = num(f[1]);
      return '<span>' + f[0] + ' <b class="' + (v === null ? 'blank' : (S.level === 3 ? 'trace' : '')) + '">' + (v === null ? '' : v) + '</b>°' + S.unit + '</span>';
    }).join('') + '</div>';
  }

  /* ---------- the page ---------- */
  function build() {
    var L = S.level, d = S.date, dow = d.getDay(), m = d.getMonth(), y = d.getFullYear(), w = S.weather, now = num('ds-now'), who = name(), ti = now === null ? -1 : tempIndex(now);
    var deg = now === null ? '' : now + '°' + S.unit;
    var dayT = function (k) { return tile(dayPic(mod(k, 7)), DAYS[mod(k, 7)]); };
    var monT = function (k) { return tile(monthPic(mod(k, 12)), MONTHS[mod(k, 12)].name); };
    var yearT = function (k) { return tile('', String(k), 'big'); };
    var weaT = function (k) { return tile(weatherPic(k), k); };
    var temT = function (i) { return tile(tempPic(i), TEMPS[i][0]); };
    var days = around(0, function (k) { return dayT(dow + k); }), months = around(1, function (k) { return monT(m + k); }), years = around(2, function (k) { return yearT(y + k); });
    var weather;
    if (w) { var o = weatherRow(w)[2].slice(); o.splice(place(3), 0, w); weather = o.map(weaT); } else weather = COMMON.map(weaT);
    var temps = TEMPS.map(function (t, i) { return temT(i); });
    var Q = ['What day is it?', 'What month is it?', 'What year is it?', 'What is the weather?', 'How hot or cold is it?', 'Who is here today?'], r = [], how;

    if (L === 1) {
      how = 'Find the one that is the same as the first.';
      r.push(row(1, Q[0], match(dayT(dow), days)), row(2, Q[1], match(monT(m), months)), row(3, Q[2], match(yearT(y), years), 'short'));
      r.push(row(4, Q[3] + (w ? '' : ' Point to it.'), w ? match(weaT(w), weather) : choices(weather)));
      r.push(row(5, Q[4] + (ti >= 0 ? '' : ' Point to it.'), (ti >= 0 ? match(tile(tempPic(ti), deg), temps) : choices(temps)) + numbers(), 'nums'));
      r.push(row(6, Q[5], '<div class="ds-here"><svg viewBox="0 0 100 100" aria-hidden="true"><path d="M50 7l13 28 31 4-23 21 6 31-27-15-27 15 6-31L6 39l31-4z" fill="#fff" stroke="' + INK + '" stroke-width="3.5" stroke-linejoin="round"/></svg><p><b>' + esc(who ? who + ' is here!' : 'I am here!') + '</b>Color the star.</p></div>'));
    } else if (L === 2) {
      how = 'Circle the answer.';
      r.push(row(1, Q[0], choices(days)), row(2, Q[1], choices(months)), row(3, Q[2], choices(years), 'short'), row(4, Q[3], choices(weather)));
      r.push(row(5, Q[4] + (deg ? ' It is ' + deg + '.' : ''), choices(temps) + numbers(), 'nums'));
      r.push(row(6, 'Are you here today?', choices([tile(icon('check'), 'yes'), tile(noPic(), 'no')])));
    } else {
      how = 'Trace the gray word. Then write it.';
      var small = '<div class="ds-hint">' + COMMON.map(function (k) { return weaT(k); }).join('') + '</div>';
      r.push(row(1, Q[0], write(dayPic(dow), 'Today is', DAYS[dow])), row(2, Q[1], write(monthPic(m), 'The month is', MONTHS[m].name)), row(3, Q[2], write('', 'The year is', String(y))));
      r.push(row(4, Q[3], write(w ? weatherPic(w) : '', 'It is', w, small)));
      r.push(row(5, Q[4], write(ti >= 0 ? tempPic(ti) : '', 'It is', deg, choices(temps)) + numbers(), 'nums'));
      r.push(row(6, Q[5], write(icon('check'), 'I am here', who)));
    }
    $('ds-page').innerHTML = '<div class="ds-paper l' + L + '"><header><img src="img/dibs/dibs.svg" alt=""><div><h2>Today’s check-in</h2><p>' + how + '</p></div>' +
      '<div class="ds-name">Name <span>' + esc(L === 3 ? '' : who) + '</span></div></header>' + r.join('') +
      '<footer><span>Sheet for ' + (m + 1) + '/' + d.getDate() + '/' + y + '</span><span class="ds-site"><span><b>Visit the V.O.I.C.E.™ website</b><a href="https://rwawrzonkowski-dotcom.github.io/voice/">rwawrzonkowski-dotcom.github.io/voice</a></span><img src="img/qr-site.svg" alt="QR code that opens the V.O.I.C.E. website"></span></footer></div>';
  }

  /* ---------- controls ---------- */
  function press(box, attr, val) { Array.prototype.forEach.call(box.querySelectorAll('[' + attr + ']'), function (b) { b.setAttribute('aria-pressed', b.getAttribute(attr) === String(val) ? 'true' : 'false'); }); }
  function two(n) { return (n < 10 ? '0' : '') + n; }
  function showDate() { var d = S.date; $('ds-date').value = d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate()); }
  $('ds-weather').innerHTML = WEATHER.map(function (w) { return '<button type="button" class="wchip" data-w="' + w[0] + '" aria-pressed="false">' + weatherPic(w[0]) + w[0] + '</button>'; }).join('');
  $('ds-weather').addEventListener('click', function (e) {
    var b = e.target.closest('[data-w]'); if (!b) return;
    var v = b.getAttribute('data-w'); S.weather = S.weather === v ? '' : v;   // tap again to clear
    press(this, 'data-w', S.weather); build();
  });
  $('ds-levels').addEventListener('click', function (e) { var b = e.target.closest('[data-level]'); if (!b) return; S.level = +b.getAttribute('data-level'); press(this, 'data-level', S.level); build(); });
  $('ds-unit').addEventListener('click', function (e) { var b = e.target.closest('[data-unit]'); if (!b) return; S.unit = b.getAttribute('data-unit'); press(this, 'data-unit', S.unit); build(); });
  ['ds-now', 'ds-high', 'ds-low', 'ds-feels', 'ds-name'].forEach(function (id) { $(id).addEventListener('input', build); });
  $('ds-date').addEventListener('change', function () {
    var p = /^(\d{4})-(\d\d)-(\d\d)$/.exec(this.value);
    S.picked = !!p; S.date = p ? new Date(+p[1], p[2] - 1, +p[3]) : new Date();
    if (!p) showDate(); build();
  });
  // a page left open overnight moves on to the new day, unless a date was picked
  function freshen() { var n = new Date(); if (!S.picked && n.toDateString() !== S.date.toDateString()) { S.date = n; showDate(); build(); } }
  document.addEventListener('visibilitychange', function () { if (!document.hidden) freshen(); });
  $('ds-form').addEventListener('submit', function (e) {
    e.preventDefault(); freshen();
    var imgs = Array.prototype.slice.call($('ds-page').querySelectorAll('img')).map(function (i) { return i.decode ? i.decode().catch(function () {}) : null; });
    Promise.all(imgs).then(function () { window.print(); });
  });
  app.hidden = false; showDate(); build();
})();
