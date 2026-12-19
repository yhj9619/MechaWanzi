/*
 * Mecha Wanzi 아이콘 그림 — 화면 글자 속 이모지를 직접 만든 아이콘 PNG로 바꿔 그림
 * (OttSub의 ottsub-icons.js와 같은 방식 · 같은 그림체: 플랫 다채색, 96px 투명 PNG)
 *
 * - i18n.js가 모든 페이지에 자동으로 넣음. 아이콘 폴더: 이 스크립트 옆 ../icons/ui/
 * - FILES 표에 있는 이모지만 바꿈. 없는 이모지는 글자 그대로
 * - 바꾸지 않는 곳: 입력칸 · select · 코드, 카드 미리보기(#liveCardRender), [data-no-ico] 안쪽
 * - 새 이모지를 화면에 쓰면 FILES에 이름을 넣고 같은 그림체로 PNG를 만들 것
 *   (만드는 법: assets/icons/ui/README.md)
 * - 끄기: <html data-icon-auto="off">
 */
(function () {
  'use strict';

  var FILES = {
    // OttSub에서 가져온 그림
    '🔊': 'speaker', '⚙': 'settings', '🌐': 'globe', '🌍': 'globe', '🎨': 'palette', '📋': 'clipboard',
    '📘': 'manual', '💡': 'bulb', '🔄': 'refresh', '🔁': 'refresh', '🔂': 'refresh', '🎙': 'speak', '✨': 'ai',
    '🎯': 'target', '❓': 'faq', '📖': 'vocab', '📝': 'mc', '📱': 'phone', '📲': 'phone', '📚': 'books',
    '📜': 'scroll', '🔒': 'lock', '🎉': 'party', '✅': 'check', '🌙': 'moon', '🎬': 'movie', '⏱': 'timer',
    '⏳': 'timer', '⏲': 'timer', '⏰': 'timer', '🎧': 'listen', '📌': 'pin', '🏠': 'home', '🗣': 'talk', '⏹': 'stop',
    '🔍': 'search', '🔎': 'search', '⭐': 'star', '🌟': 'star', '📄': 'terms', '⚡': 'speed', '👁': 'eye',
    '✏': 'write', '✍': 'write', '🙈': 'hide', '🃏': 'match', '📊': 'stats', '📈': 'chart_up', '🔔': 'bell',
    '🗂': 'cards', '🎤': 'mic', '🏆': 'rank', '🧩': 'scramble', '👍': 'thumbs', '☀': 'sun', '💬': 'sentences',
    '🥇': 'gold', '🥈': 'silver', '🥉': 'bronze', '📒': 'notebook', '🪟': 'window', '🌊': 'wave', '🔢': 'numbers',
    '📦': 'box', '🌅': 'sunrise', '🌄': 'sunrise', '🔑': 'key', '📅': 'calendar', '🗓': 'calendar', '🔥': 'fire',
    '💯': 'perfect', '🏅': 'medal', '🎲': 'shuffle', '🔀': 'shuffle',
    // Mecha Wanzi용으로 새로 만든 그림
    '🤖': 'robot', '☁': 'cloud', '💾': 'save', '📥': 'download', '📤': 'upload',
    '📂': 'folder', '📁': 'folder', '🗑': 'trash', '💻': 'laptop', '🖥': 'desktop', '⚠': 'warning',
    '🔗': 'link', '🔤': 'letters', '🚀': 'rocket', '🧪': 'flask', '🗒': 'memo', '🧰': 'toolbox',
    '🛠': 'tools', '🧹': 'broom', '🧠': 'brain', '🛟': 'lifebuoy', '❗': 'exclaim', '➕': 'plus',
    'ℹ': 'info', '🍎': 'apple', '☕': 'coffee', '🎵': 'music'
  };

  // 카드 테마 그림 (OttSub과 같은 theme_<id>.png) — 이모지가 아니라 테마 이름을 그린 것
  //   <span data-theme-ico="forest">🌿</span> 처럼 테마 id를 달아 두면 그 그림으로 바꿈
  var THEMES = ['default', 'flashcard', 'sticky', 'forest', 'paper', 'pastel', 'dark', 'chalk', 'ocean',
    'hanji', 'obang', 'bangwi', 'irworobong', 'dancheong', 'taegeuk', 'jogakbo', 'celadon', 'najeon', 'munsal', 'minhwa', 'sheet'];

  var SKIP_TAGS = { SCRIPT: 1, STYLE: 1, TEXTAREA: 1, INPUT: 1, SELECT: 1, OPTION: 1, CANVAS: 1, svg: 1, SVG: 1, NOSCRIPT: 1, CODE: 1, PRE: 1, TITLE: 1 };
  var SKIP_SEL = '[data-no-ico], [data-theme-ico], [contenteditable="true"], #liveCardRender';

  var scriptBase = '';
  try {
    var cs = document.currentScript;
    if (cs && cs.src) scriptBase = cs.src.replace(/[^/]*$/, '') + '../icons/ui/';
  } catch (e) { /* ignore */ }

  function base() {
    var b = document.documentElement && document.documentElement.getAttribute('data-icon-base');
    return b || scriptBase || 'assets/icons/ui/';
  }

  function escapeRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
  var keys = Object.keys(FILES).sort(function (a, b) { return b.length - a.length; });
  var ALT = keys.map(escapeRe).join('|');
  var RE_ANY = new RegExp('(?:' + ALT + ')');
  var RE_ALL = new RegExp('(' + ALT + ')\\uFE0F?', 'g');

  function stripVs(s) { return String(s || '').replace(/️/g, ''); }
  function url(name) { return base() + name + '.png'; }

  function img(name, cls) {
    var el = document.createElement('img');
    el.className = 'oi' + (cls ? ' ' + cls : '');
    el.src = url(name);
    el.alt = '';
    el.draggable = false;
    el.decoding = 'async';
    el.setAttribute('data-oi', name);
    return el;
  }

  function fileFor(emoji) { return FILES[stripVs(emoji)] || ''; }

  function skipped(node) {
    var p = node.parentNode;
    if (!p || p.nodeType !== 1) return true;
    if (SKIP_TAGS[p.nodeName]) return true;
    if (p.closest && p.closest(SKIP_SEL)) return true;
    return false;
  }

  function convertText(node) {
    var text = node.nodeValue;
    if (!text || !RE_ANY.test(text) || skipped(node)) return;
    RE_ALL.lastIndex = 0;
    var frag = document.createDocumentFragment();
    var last = 0;
    var changed = false;
    var m;
    while ((m = RE_ALL.exec(text))) {
      var name = fileFor(m[1]);
      if (!name) continue;
      var before = text.slice(last, m.index);
      var atStart = before.replace(/\s+$/, '') === '' && last === 0;
      var after = text.slice(m.index + m[0].length);
      var atEnd = after.replace(/^\s+/, '') === '';
      if (before) frag.appendChild(document.createTextNode(atStart ? before : before.replace(/\s$/, '')));
      frag.appendChild(img(name, atStart && atEnd ? 'oi-solo' : (atStart ? 'oi-lead' : (atEnd ? 'oi-tail' : 'oi-mid'))));
      last = m.index + m[0].length;
      if (!atEnd && text.charAt(last) === ' ') last++;
      changed = true;
    }
    if (!changed) return;
    if (last < text.length) frag.appendChild(document.createTextNode(text.slice(last)));
    node.parentNode.replaceChild(frag, node);
  }

  function convertThemes(root) {
    var list = [];
    if (root.nodeType === 1 && root.hasAttribute('data-theme-ico')) list.push(root);
    if (root.querySelectorAll) list = list.concat(Array.prototype.slice.call(root.querySelectorAll('[data-theme-ico]')));
    for (var i = 0; i < list.length; i++) {
      var el = list[i];
      var id = el.getAttribute('data-theme-ico');
      if (THEMES.indexOf(id) === -1) { el.removeAttribute('data-theme-ico'); continue; } // 그림 없는 테마: 이모지 그대로 (표에 있으면 일반 아이콘)
      if (el.getAttribute('data-theme-done') === id) continue;
      el.setAttribute('data-theme-done', id);
      while (el.firstChild) el.removeChild(el.firstChild);
      el.appendChild(img('theme_' + id, 'oi-theme'));
    }
  }

  function scan(root) {
    if (!root) return;
    if (root.nodeType === 3) { convertText(root); return; }
    if (root.nodeType !== 1 && root.nodeType !== 11) return;
    convertThemes(root);
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
    var list = [];
    var n;
    while ((n = walker.nextNode())) {
      if (RE_ANY.test(n.nodeValue)) list.push(n);
    }
    for (var i = 0; i < list.length; i++) convertText(list[i]);
  }

  var observer = null;
  function observe(root) {
    root = root || document.body;
    if (!root || observer || typeof MutationObserver === 'undefined') return;
    scan(root);
    observer = new MutationObserver(function (records) {
      for (var i = 0; i < records.length; i++) {
        var r = records[i];
        if (r.type === 'characterData') convertText(r.target);
        else for (var j = 0; j < r.addedNodes.length; j++) scan(r.addedNodes[j]);
      }
    });
    observer.observe(root, { childList: true, subtree: true, characterData: true });
  }

  window.SwzIcons = { url: url, img: img, fileFor: fileFor, scan: scan, observe: observe };

  function start() {
    var off = document.documentElement && document.documentElement.getAttribute('data-icon-auto') === 'off';
    if (!off) observe(document.body);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
