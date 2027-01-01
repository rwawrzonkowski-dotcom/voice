/* DIBS tools shell: the Tools menu, the gliding tab tile and the phone layout helpers shared by all six tools.
   A new tool adds one line to TOOLS. Plain ES5, nothing is fetched. */
(function () {
  'use strict';
  var TOOLS = [['index.html', 'Photo mode'], ['puppet.html', 'Puppet Studio'], ['dance.html', 'Daily Dance'], ['episode.html', 'Episodes'], ['stickers.html', 'Stickers'], ['memes.html', 'Memes']];
  /* the same words as in css/shell.css */
  var QUERY = 'screen and (max-width:899px), screen and (max-height:520px)';
  var mq = window.matchMedia(QUERY);
  var D = window.DIBSShell = {};
  D.on = function () { return mq.matches; };

  function outer(e) {
    if (!e || !e.offsetHeight) return 0;
    var s = getComputedStyle(e);
    return e.offsetHeight + parseFloat(s.marginTop) + parseFloat(s.marginBottom);
  }
  /* how tall the stage may be if the controls below keep minPanel pixels */
  D.maxStage = function (minPanel) {
    var stage = document.getElementById('stage'), left = document.querySelector('.left'), right = document.querySelector('.right');
    var used = outer(document.querySelector('.top')) + 14;
    for (var e = stage; e && e !== left; e = e.parentNode) {   /* everything pinned above and below it (the column itself may be stretched) */
      var s = getComputedStyle(e.parentNode); used += parseFloat(s.paddingTop) + parseFloat(s.paddingBottom);
      Array.prototype.forEach.call(e.parentNode.children, function (c) { if (c !== e && getComputedStyle(c).position !== 'absolute' && getComputedStyle(c).position !== 'fixed') used += outer(c); });
    }
    var beside = right && right.getBoundingClientRect().left > left.getBoundingClientRect().left + 50;
    if (!beside) {
      used += minPanel;
      Array.prototype.forEach.call(right.querySelectorAll(':scope > .modes, :scope > .ptabs'), function (e) { used += outer(e); });
    }
    return window.innerHeight - used;
  };
  /* runs fn when the screen or anything pinned around the stage changes size */
  D.onLayout = function (fn) {
    var queued = false;
    function go() { if (queued) return; queued = true; requestAnimationFrame(function () { queued = false; fn(); }); }
    window.addEventListener('resize', go);
    if (mq.addEventListener) mq.addEventListener('change', go); else if (mq.addListener) mq.addListener(go);
    if (!window.ResizeObserver) return;
    var ro = new ResizeObserver(go), stage = document.getElementById('stage');
    var top = document.querySelector('.top'); if (top) ro.observe(top);
    var e = stage;
    while (e && !e.classList.contains('left')) {
      Array.prototype.forEach.call(e.parentNode.children, function (c) { if (c !== e) ro.observe(c); });
      e = e.parentNode;
    }
    Array.prototype.forEach.call(document.querySelectorAll('.right > .modes, .right > .ptabs'), function (c) { ro.observe(c); });
  };

  /* ---------- the Tools menu ---------- */
  function here() { var p = location.pathname.split('/').pop(); return p || 'index.html'; }
  function menu(box) {
    var extra = Array.prototype.slice.call(box.children);
    var btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'toolsbtn'; btn.textContent = 'Tools'; btn.setAttribute('aria-expanded', 'false');
    var list = document.createElement('div'); list.className = 'toolsmenu'; list.hidden = true;
    var now = here();
    TOOLS.forEach(function (t) {
      var a = document.createElement('a'); a.href = t[0]; a.textContent = t[1];
      if (t[0] === now) a.setAttribute('aria-current', 'page');
      list.appendChild(a);
    });
    extra.forEach(function (x) { x.className = ''; list.appendChild(x); });
    box.appendChild(btn); box.appendChild(list);
    function set(open) { list.hidden = !open; btn.setAttribute('aria-expanded', String(open)); }
    btn.addEventListener('click', function () { set(list.hidden); });
    list.addEventListener('click', function (e) { if (e.target.closest('a,button')) set(false); });
    document.addEventListener('pointerdown', function (e) { if (!box.contains(e.target)) set(false); }, true);
    box.addEventListener('focusout', function (e) { if (e.relatedTarget && !box.contains(e.relatedTarget)) set(false); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !list.hidden) { set(false); btn.focus(); } });
  }

  /* ---------- the tile that glides to the picked tab ---------- */
  function glide(strip) {
    var last = null;
    function place() {
      var on = strip.querySelector('[aria-selected="true"]') || strip.querySelector('[aria-pressed="true"]');
      if (!on || !on.offsetWidth) { strip.style.setProperty('--gw', '0px'); return; }
      strip.style.setProperty('--gx', on.offsetLeft + 'px'); strip.style.setProperty('--gy', on.offsetTop + 'px');
      strip.style.setProperty('--gw', on.offsetWidth + 'px'); strip.style.setProperty('--gh', on.offsetHeight + 'px');
      var key = on.textContent;
      if (key !== last) {   /* bring a newly picked tab into view, without moving the page */
        last = key;
        if (on.offsetLeft < strip.scrollLeft) strip.scrollLeft = on.offsetLeft - 8;
        else if (on.offsetLeft + on.offsetWidth > strip.scrollLeft + strip.clientWidth) strip.scrollLeft = on.offsetLeft + on.offsetWidth - strip.clientWidth + 8;
      }
    }
    strip.classList.add('glide');
    new MutationObserver(place).observe(strip, { childList: true, subtree: true, attributes: true, attributeFilter: ['aria-selected', 'aria-pressed'] });
    if (window.ResizeObserver) new ResizeObserver(place).observe(strip);
    window.addEventListener('resize', place);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(place);
    place();
  }

  Array.prototype.forEach.call(document.querySelectorAll('[data-tools]'), menu);
  Array.prototype.forEach.call(document.querySelectorAll('#panelTabs, #tabs'), glide);
})();
