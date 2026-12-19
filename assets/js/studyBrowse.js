// 단어 공부 — 찾아보기 (study/browse.html?deck=<id>)
// - Anki '찾아보기'처럼 모든 카드를 덱 · 상태 · 검색어로 골라 보고, 누르면 고치기 · 지우기 · 기록 초기화
(function () {
  'use strict';

  const C = window.StudyCore;
  const { t, esc, store } = C;
  const $ = id => document.getElementById(id);
  const PAGE = 100;

  const els = {
    search: $('searchInput'),
    deck: $('deckFilter'),
    state: $('stateFilter'),
    sort: $('sortSelect'),
    rows: $('browseRows'),
    list: $('browseList'),
    more: $('btnMore'),
    empty: $('browseEmpty'),
    emptyText: $('browseEmptyText'),
    count: $('countLabel'),
  };

  let shown = PAGE;
  let items = [];

  function renderDeckOptions(selected) {
    els.deck.innerHTML = '';
    const all = document.createElement('option');
    all.value = '';
    all.textContent = t('study.browse.allDecks');
    els.deck.appendChild(all);
    store.decks.forEach(d => {
      const o = document.createElement('option');
      o.value = d.id;
      o.textContent = d.name;
      els.deck.appendChild(o);
    });
    els.deck.value = selected && C.findDeck(selected) ? selected : '';
  }

  // 다음 복습: 오늘 · 내일 · n일 뒤 · 날짜
  function dueLabel(rec, now) {
    if (!rec) return '—';
    if (!rec.d || rec.d <= now) return t('study.browse.dueNow');
    const days = Math.round((C.dayStart(rec.d) - C.dayStart(now)) / C.DAY_MS);
    if (days <= 0) return t('study.browse.dueToday');
    if (days === 1) return t('study.browse.dueTomorrow');
    if (days < 30) return t('study.browse.dueDays', { n: days });
    return new Date(rec.d).toLocaleDateString(C.uiLang);
  }

  function collect() {
    const now = Date.now();
    const q = els.search.value.trim().toLowerCase();
    const deckId = els.deck.value;
    const want = els.state.value;
    const out = [];
    store.decks.forEach(deck => {
      if (deckId && deck.id !== deckId) return;
      deck.cards.forEach((card, idx) => {
        const rec = C.getRecord(deck, card);
        const st = C.cardState(rec);
        if (want === 'due') {
          if (!rec || (rec.d && rec.d > now)) return;
        } else if (want !== 'all' && st !== want) return;
        if (q) {
          const hay = [card.word, card.reading, card.meaning, card.example, card.exampleTr].concat(card.extras).join('\n').toLowerCase();
          if (!hay.includes(q)) return;
        }
        out.push({ deck, card, rec, st, idx });
      });
    });
    const sort = els.sort.value;
    if (sort === 'word') out.sort((a, b) => a.card.word.localeCompare(b.card.word, C.uiLang));
    else if (sort === 'due') out.sort((a, b) => (a.rec ? a.rec.d || 0 : Infinity) - (b.rec ? b.rec.d || 0 : Infinity));
    return out;
  }

  function render() {
    items = collect();
    const now = Date.now();
    const multi = !els.deck.value && store.decks.length > 1;
    els.list.classList.toggle('show-deck', multi);
    els.count.textContent = t('study.browse.count', { n: items.length });
    els.rows.innerHTML = '';
    const frag = document.createDocumentFragment();
    items.slice(0, shown).forEach((it, i) => {
      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'sw-browse-row';
      row.setAttribute('role', 'row');
      row.dataset.i = String(i);
      row.innerHTML = `
        <span class="col-word" role="cell"><strong>${esc(it.card.word)}</strong>${it.card.reading ? `<small>${esc(it.card.reading)}</small>` : ''}</span>
        <span class="col-meaning" role="cell">${esc(it.card.meaning)}</span>
        <span class="col-deck" role="cell">${esc(it.deck.name)}</span>
        <span class="col-state" role="cell"><span class="sw-state sw-state-${it.st}">${esc(t('study.state.' + it.st))}</span></span>
        <span class="col-due" role="cell">${esc(dueLabel(it.rec, now))}</span>`;
      frag.appendChild(row);
    });
    els.rows.appendChild(frag);
    els.more.classList.toggle('hidden', items.length <= shown);
    const none = items.length === 0;
    els.list.classList.toggle('hidden', none);
    els.empty.classList.toggle('hidden', !none);
    if (none) els.emptyText.textContent = store.decks.length ? t('study.browse.noMatch') : t('study.decks.emptyTitle');
  }

  function rerender() {
    shown = PAGE;
    render();
  }

  function syncUrl() {
    const url = new URL(location.href);
    if (els.deck.value) url.searchParams.set('deck', els.deck.value);
    else url.searchParams.delete('deck');
    history.replaceState(null, '', url.pathname + url.search);
  }

  function init() {
    let wanted = '';
    try {
      wanted = new URLSearchParams(location.search).get('deck') || '';
    } catch (e) {}
    renderDeckOptions(wanted);
    let timer = 0;
    els.search.addEventListener('input', () => {
      clearTimeout(timer);
      timer = setTimeout(rerender, 150);
    });
    els.deck.addEventListener('change', () => {
      syncUrl();
      rerender();
    });
    els.state.addEventListener('change', rerender);
    els.sort.addEventListener('change', rerender);
    els.more.addEventListener('click', () => {
      shown += PAGE;
      render();
    });
    els.rows.addEventListener('click', e => {
      const row = e.target.closest('.sw-browse-row');
      if (!row) return;
      const it = items[Number(row.dataset.i)];
      if (it) C.openCardEditor(it.deck, it.card, () => render());
    });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') render();
    });
    render();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
