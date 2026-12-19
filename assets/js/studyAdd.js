// 단어 공부 — 단어 가져오기 (study/add.html?deck=<id>)
// - 붙여넣기 · CSV/TXT 파일 → 고른 덱(또는 새 덱)에 합치기. 같은 단어는 기록 유지
// - 예제 덱 받기
(function () {
  'use strict';

  const C = window.StudyCore;
  const { t, esc, store } = C;
  const $ = id => document.getElementById(id);
  const NEW_ID = '__new__';

  const els = {
    target: $('targetDeck'),
    nameWrap: $('newDeckNameWrap'),
    name: $('newDeckName'),
    lang: $('deckLang'),
    input: $('wordInput'),
    file: $('wordFile'),
    result: $('addResult'),
  };

  function renderTargets(selected) {
    els.target.innerHTML = '';
    const optNew = document.createElement('option');
    optNew.value = NEW_ID;
    optNew.textContent = t('study.add.newDeck');
    els.target.appendChild(optNew);
    store.decks.forEach(d => {
      const o = document.createElement('option');
      o.value = d.id;
      o.textContent = `${d.name} (${d.cards.length})`;
      els.target.appendChild(o);
    });
    els.target.value = selected && C.findDeck(selected) ? selected : NEW_ID;
    syncTarget();
  }

  function syncTarget() {
    const deck = C.findDeck(els.target.value);
    els.nameWrap.classList.toggle('hidden', Boolean(deck));
    if (deck) els.lang.value = deck.lang;
  }

  function showResult(ok, text, deckId) {
    els.result.classList.remove('hidden', 'is-ok', 'is-bad');
    els.result.classList.add(ok ? 'is-ok' : 'is-bad');
    els.result.innerHTML = `<p>${esc(text)}</p>`;
    if (deckId) {
      const q = encodeURIComponent(deckId);
      els.result.insertAdjacentHTML('beforeend',
        `<div class="sw-row-actions"><a class="sw-btn is-primary" href="review.html?deck=${q}">${esc(t('study.add.studyNow'))}</a>`
        + `<a class="sw-btn" href="index.html#deck=${q}">${esc(t('study.add.openDeck'))}</a></div>`);
    }
  }

  // ===== 칸 정하기 =====
  const map = { parsed: null, roles: [], names: null, touched: false, width: 0 };
  const ROLE_ICON = { word: '🅰', meaning: '💬', reading: '🔤', example: '📝', exampleTr: '🗒', extra: '➕', skip: '🚫' };

  function cut(text, n) {
    const v = String(text || '');
    return v.length > n ? v.slice(0, n) + '…' : v;
  }

  function refreshMap() {
    const parsed = C.parseWordRows(els.input.value);
    map.parsed = parsed;
    const panel = $('mapPanel');
    if (!parsed.rows.length) {
      panel.classList.add('hidden');
      map.width = 0;
      return;
    }
    // 칸 수가 바뀌었거나 아직 손대지 않았으면 다시 짐작
    if (!map.touched || parsed.width !== map.width) {
      map.roles = C.guessColumns(parsed.rows, parsed.width, map.names || parsed.header);
      map.touched = false;
    }
    map.width = parsed.width;
    renderMap();
    panel.classList.remove('hidden');
  }

  function renderMap() {
    const { parsed, roles } = map;
    const names = map.names || parsed.header || [];
    const table = $('mapTable');
    let html = '<thead><tr>';
    for (let i = 0; i < parsed.width; i++) {
      const label = names[i] ? cut(names[i], 16) : t('study.map.colN', { n: i + 1 });
      html += `<th><span class="sw-map-colname">${esc(label)}</span>`
        + `<select class="sw-select sw-map-select role-${esc(roles[i])}" data-col="${i}" aria-label="${esc(t('study.map.colN', { n: i + 1 }))}">`
        + C.COLUMN_ROLES.map(r => `<option value="${r}"${roles[i] === r ? ' selected' : ''}>${ROLE_ICON[r]} ${esc(t('study.map.role.' + r))}</option>`).join('')
        + '</select></th>';
    }
    html += '</tr></thead><tbody>';
    parsed.rows.slice(0, 3).forEach(r => {
      html += '<tr>';
      for (let i = 0; i < parsed.width; i++) {
        html += `<td class="${roles[i] === 'skip' ? 'is-skip' : ''}">${esc(cut(r[i], 40))}</td>`;
      }
      html += '</tr>';
    });
    html += '</tbody>';
    table.innerHTML = html;
    table.querySelectorAll('.sw-map-select').forEach(sel => {
      sel.addEventListener('change', () => {
        const col = Number(sel.dataset.col);
        const role = sel.value;
        // 단어 · 뜻 · 읽기 · 예문 · 예문 해석은 한 칸만 — 같은 걸 고른 다른 칸은 '기타 줄'로
        if (role !== 'extra' && role !== 'skip') {
          map.roles.forEach((r, i) => {
            if (i !== col && r === role) map.roles[i] = 'extra';
          });
        }
        map.roles[col] = role;
        map.touched = true;
        renderMap();
      });
    });
    renderMapSummary();
  }

  function renderMapSummary() {
    const out = $('mapSummary');
    const { roles, parsed } = map;
    out.classList.remove('is-bad');
    if (!roles.includes('word') || !roles.includes('meaning')) {
      out.textContent = t('study.map.needBoth');
      out.classList.add('is-bad');
      return;
    }
    const built = C.rowsToCards(parsed.rows, roles);
    let msg = t('study.map.summary', { n: built.cards.length });
    const skipped = parsed.skipped + built.skipped;
    if (skipped) msg += ' ' + t('study.add.skipped', { n: skipped });
    out.textContent = msg;
  }

  function addWords() {
    refreshMap();
    const parsed = map.parsed;
    if (!parsed || !parsed.rows.length) {
      showResult(false, t('study.add.noCards'));
      return;
    }
    if (!map.roles.includes('word') || !map.roles.includes('meaning')) {
      showResult(false, t('study.map.needBoth'));
      return;
    }
    const built = C.rowsToCards(parsed.rows, map.roles);
    if (!built.cards.length) {
      showResult(false, t('study.add.noCards'));
      return;
    }
    let deck = C.findDeck(els.target.value);
    const isNew = !deck;
    if (isNew) deck = C.createDeck(els.name.value, els.lang.value);
    else deck.lang = els.lang.value || deck.lang;
    const merged = C.mergeCards(deck, built.cards);
    if (!C.save()) return;
    C.requestPersistentStorage();

    let msg = isNew
      ? t('study.add.created', { name: deck.name, n: merged.added })
      : t('study.add.merged', { name: deck.name, added: merged.added, updated: merged.updated });
    const skipped = parsed.skipped + built.skipped;
    if (skipped) msg += ' ' + t('study.add.skipped', { n: skipped });
    if (parsed.truncated) msg += ' ' + t('study.add.truncated', { max: C.MAX_IMPORT });
    els.input.value = '';
    els.name.value = '';
    map.names = null;
    map.touched = false;
    refreshMap();
    $('handoffNote').classList.add('hidden');
    renderTargets(deck.id);
    showResult(true, msg, deck.id);
  }

  function renderSamples() {
    const grid = $('sampleGrid');
    grid.innerHTML = '';
    C.getSampleDecks().forEach(s => {
      const card = document.createElement('div');
      card.className = 'sw-sample';
      card.innerHTML = `<span class="sw-sample-icon">${s.icon}</span>
        <span class="sw-sample-text"><strong>${esc(s.name)}</strong><small>${esc(C.langLabel(s.lang))} · ${esc(t('study.decks.cardCount', { n: s.cards.length }))}</small></span>
        <button type="button" class="sw-btn">${esc(t('study.add.getSample'))}</button>`;
      card.querySelector('button').addEventListener('click', () => {
        const deck = C.createDeck(s.name, s.lang);
        C.mergeCards(deck, s.cards);
        C.save();
        C.requestPersistentStorage();
        location.href = `index.html#deck=${encodeURIComponent(deck.id)}`;
      });
      grid.appendChild(card);
    });
  }

  function init() {
    let wanted = '';
    try {
      wanted = new URLSearchParams(location.search).get('deck') || '';
    } catch (e) {}
    C.fillLangSelect(els.lang, C.uiLang === 'en' ? 'ja' : 'en');
    renderTargets(wanted);
    renderSamples();
    els.target.addEventListener('change', syncTarget);
    $('btnAdd').addEventListener('click', addWords);
    let mapTimer = 0;
    els.input.addEventListener('input', () => {
      clearTimeout(mapTimer);
      mapTimer = setTimeout(refreshMap, 200);
    });
    $('btnOpenFile').addEventListener('click', () => els.file.click());
    els.file.addEventListener('change', () => {
      const file = els.file.files && els.file.files[0];
      els.file.value = '';
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        els.input.value = String(reader.result || '');
        if (!C.findDeck(els.target.value) && !els.name.value.trim()) {
          els.name.value = file.name.replace(/\.[^.]+$/, '').slice(0, 60);
        }
        // 바로 넣지 않고 칸 정하기를 보여 줌 → 확인하고 [덱에 넣기]
        map.names = null;
        map.touched = false;
        refreshMap();
        $('mapPanel').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        $('btnAdd').focus({ preventScroll: true });
      };
      reader.readAsText(file, 'utf-8');
    });
    if (location.hash === '#samples') $('samples').scrollIntoView();
    takeHandoff();
  }

  // AI 단어장 생성기에서 [📚 단어 공부에 바로 넣기]로 넘어왔을 때: 내용 · 언어를 채워 두고 덱만 고르게
  function takeHandoff() {
    let h = null;
    try {
      h = JSON.parse(sessionStorage.getItem('swz_study_handoff') || 'null');
      sessionStorage.removeItem('swz_study_handoff');
    } catch (e) {}
    if (!h || !h.text || Date.now() - (h.at || 0) > 30 * 60000) return;
    els.input.value = h.text;
    map.names = Array.isArray(h.names) && h.names.length ? h.names.map(String) : null;
    map.touched = false;
    refreshMap();
    if (h.lang && [...els.lang.options].some(o => o.value === h.lang)) {
      els.lang.value = h.lang;
      // 같은 언어의 덱이 하나뿐이면 그 덱을 미리 골라 둠 (아니면 새 덱)
      const same = store.decks.filter(d => d.lang === h.lang);
      if (same.length === 1) {
        els.target.value = same[0].id;
        syncTarget();
      }
    }
    const note = $('handoffNote');
    note.textContent = t('study.add.handoff', { n: h.count || (map.parsed ? map.parsed.rows.length : 0) });
    note.classList.remove('hidden');
    (C.findDeck(els.target.value) ? $('btnAdd') : els.name).focus();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
