// 단어 공부 — 통계 (study/stats.html?deck=<id>)
// - 오늘 요약 숫자, 최근 30일 공부량 막대, 앞으로 30일 복습 예정 막대, 카드 상태(새 · 학습 중 · 복습 중 · 익힘)
// - 막대에 마우스를 올리거나 누르면 그날 숫자, '표로 보기'로 같은 숫자를 표로
(function () {
  'use strict';

  const C = window.StudyCore;
  const { t, esc, store } = C;
  const $ = id => document.getElementById(id);
  const DAYS = 30;
  const STATES = ['new', 'learn', 'young', 'mature'];

  const tip = $('chartTip');

  function selectedDecks() {
    const id = $('deckFilter').value;
    return id ? store.decks.filter(d => d.id === id) : store.decks;
  }

  function keyOffset(offset) {
    return C.dayKey(Date.now() + offset * C.DAY_MS);
  }

  function shortDate(offset) {
    const d = new Date(Date.now() - 4 * 3600000 + offset * C.DAY_MS);
    return d.toLocaleDateString(C.uiLang, { month: 'numeric', day: 'numeric' });
  }

  function sumDay(decks, key) {
    const out = { n: 0, c: 0, a: 0, s: 0 };
    decks.forEach(d => {
      const day = C.peekDaily(d.id, key);
      if (!day) return;
      out.n += day.n || 0;
      out.c += day.c || 0;
      out.a += day.a || 0;
      out.s += day.s || 0;
    });
    return out;
  }

  // ===== 오늘 요약 =====
  function renderTiles(decks) {
    const today = sumDay(decks, keyOffset(0));
    $('tCards').textContent = today.c;
    $('tMins').textContent = Math.round(today.s / 60);
    $('tRate').textContent = today.c ? `${Math.round(((today.c - today.a) / today.c) * 100)}%` : '—';
    // 연속 공부 일수: 오늘(아직 안 했으면 어제)부터 거꾸로
    let streak = 0;
    let off = sumDay(decks, keyOffset(0)).c ? 0 : -1;
    while (streak < 3650 && sumDay(decks, keyOffset(off)).c) {
      streak += 1;
      off -= 1;
    }
    $('tStreak').textContent = streak;
  }

  // ===== 막대 그래프 (한 계열) =====
  // points: [{ label, value, tip }]
  function renderBars(host, points, ariaLabel) {
    const max = Math.max(1, ...points.map(p => p.value));
    const nice = niceMax(max);
    host.innerHTML = '';
    host.setAttribute('role', 'img');
    host.setAttribute('aria-label', ariaLabel);
    const plot = document.createElement('div');
    plot.className = 'sw-chart-plot';
    plot.innerHTML = `<div class="sw-chart-grid"><span data-v="${nice}"></span><span data-v="${Math.round(nice / 2)}"></span><span data-v="0"></span></div>`;
    const cols = document.createElement('div');
    cols.className = 'sw-chart-cols';
    points.forEach(p => {
      const col = document.createElement('div');
      col.className = 'sw-chart-col';
      col.dataset.tip = p.tip;
      const bar = document.createElement('span');
      bar.className = 'sw-chart-bar';
      bar.style.height = p.value ? `max(2px, ${(p.value / nice) * 100}%)` : '0';
      col.appendChild(bar);
      cols.appendChild(col);
    });
    plot.appendChild(cols);
    host.appendChild(plot);
    const axis = document.createElement('div');
    axis.className = 'sw-chart-x';
    const mid = Math.floor(points.length / 2);
    axis.innerHTML = `<span>${esc(points[0].label)}</span><span>${esc(points[mid].label)}</span><span>${esc(points[points.length - 1].label)}</span>`;
    host.appendChild(axis);
  }

  function niceMax(v) {
    const steps = [2, 4, 6, 10, 20, 30, 40, 50, 60, 80, 100, 150, 200, 300, 400, 500, 1000, 2000, 5000];
    return steps.find(s => s >= v) || Math.ceil(v / 1000) * 1000;
  }

  function renderTable(host, head, rows) {
    host.innerHTML = `<table class="sw-table"><thead><tr>${head.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead>`
      + `<tbody>${rows.map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  }

  function renderPast(decks) {
    const points = [];
    const rows = [];
    let total = 0;
    let active = 0;
    for (let off = -(DAYS - 1); off <= 0; off++) {
      const day = sumDay(decks, keyOffset(off));
      const label = off === 0 ? t('study.stats.todayShort') : shortDate(off);
      total += day.c;
      if (day.c) active += 1;
      points.push({ label, value: day.c, tip: t('study.stats.pastTip', { date: label, n: day.c, fresh: day.n, m: Math.round(day.s / 60) }) });
      rows.push([label, day.c, day.n, Math.round(day.s / 60)]);
    }
    $('pastSub').textContent = t('study.stats.pastSub', { total, days: active });
    renderBars($('pastChart'), points, t('study.stats.pastTitle'));
    renderTable($('pastTable'), [t('study.stats.colDate'), t('study.stats.colCards'), t('study.stats.colNew'), t('study.stats.colMins')], rows.reverse());
  }

  function renderFuture(decks) {
    const now = Date.now();
    const start = C.dayStart(now);
    const counts = new Array(DAYS).fill(0);
    decks.forEach(deck => {
      deck.cards.forEach(card => {
        const rec = C.getRecord(deck, card);
        if (!rec) return;
        const idx = rec.d <= now ? 0 : Math.floor((rec.d - start) / C.DAY_MS);
        if (idx >= 0 && idx < DAYS) counts[idx] += 1;
      });
    });
    const points = counts.map((n, i) => {
      const label = i === 0 ? t('study.stats.todayShort') : (i === 1 ? t('study.browse.dueTomorrow') : shortDate(i));
      return { label, value: n, tip: t('study.stats.futureTip', { date: label, n }) };
    });
    const week = counts.slice(0, 7).reduce((a, b) => a + b, 0);
    $('futureSub').textContent = t('study.stats.futureSub', { n: week });
    renderBars($('futureChart'), points, t('study.stats.futureTitle'));
    renderTable($('futureTable'), [t('study.stats.colDate'), t('study.stats.colCards')], points.map(p => [p.label, p.value]));
  }

  function renderStates(decks) {
    const counts = { new: 0, learn: 0, young: 0, mature: 0 };
    decks.forEach(deck => deck.cards.forEach(card => { counts[C.cardState(C.getRecord(deck, card))] += 1; }));
    const total = STATES.reduce((a, k) => a + counts[k], 0);
    const bar = $('statesBar');
    bar.innerHTML = '';
    bar.setAttribute('aria-label', STATES.map(k => `${t('study.state.' + k)} ${counts[k]}`).join(', '));
    STATES.forEach(k => {
      if (!counts[k]) return;
      const seg = document.createElement('span');
      seg.className = `sw-seg-${k}`;
      seg.style.flexGrow = String(counts[k]);
      seg.dataset.tip = `${t('study.state.' + k)} ${counts[k]} (${Math.round((counts[k] / total) * 100)}%)`;
      bar.appendChild(seg);
    });
    $('statesLegend').innerHTML = STATES.map(k => `<li><span class="sw-swatch sw-seg-${k}"></span>`
      + `<span class="sw-legend-name">${esc(t('study.state.' + k))}</span>`
      + `<b>${counts[k]}</b><small>${total ? Math.round((counts[k] / total) * 100) : 0}%</small></li>`).join('');
  }

  // ===== 마우스 올림 · 눌렀을 때 숫자 =====
  function showTip(target, x, y) {
    tip.textContent = target.dataset.tip;
    tip.classList.remove('hidden');
    const w = tip.offsetWidth;
    const h = tip.offsetHeight;
    tip.style.left = `${Math.min(window.innerWidth - w - 8, Math.max(8, x - w / 2))}px`;
    tip.style.top = `${Math.max(8, y - h - 12)}px`;
    document.querySelectorAll('.is-hover').forEach(el => el.classList.remove('is-hover'));
    target.classList.add('is-hover');
  }

  function hideTip() {
    tip.classList.add('hidden');
    document.querySelectorAll('.is-hover').forEach(el => el.classList.remove('is-hover'));
  }

  function initTips() {
    const onMove = e => {
      const target = e.target.closest('[data-tip]');
      if (!target) return hideTip();
      showTip(target, e.clientX, e.clientY);
    };
    document.addEventListener('pointermove', e => {
      if (e.pointerType === 'mouse') onMove(e);
    });
    document.addEventListener('pointerdown', e => {
      if (e.pointerType !== 'mouse') onMove(e);
    });
    window.addEventListener('scroll', hideTip, { passive: true });
  }

  function render() {
    const has = store.decks.length > 0;
    $('statsEmpty').classList.toggle('hidden', has);
    $('statsBody').classList.toggle('hidden', !has);
    if (!has) return;
    const decks = selectedDecks();
    renderTiles(decks);
    renderPast(decks);
    renderFuture(decks);
    renderStates(decks);
  }

  function init() {
    let wanted = '';
    try {
      wanted = new URLSearchParams(location.search).get('deck') || '';
    } catch (e) {}
    const sel = $('deckFilter');
    sel.innerHTML = `<option value="">${esc(t('study.browse.allDecks'))}</option>`
      + store.decks.map(d => `<option value="${esc(d.id)}">${esc(d.name)}</option>`).join('');
    sel.value = wanted && C.findDeck(wanted) ? wanted : '';
    sel.addEventListener('change', () => {
      const url = new URL(location.href);
      if (sel.value) url.searchParams.set('deck', sel.value);
      else url.searchParams.delete('deck');
      history.replaceState(null, '', url.pathname + url.search);
      render();
    });
    initTips();
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') render();
    });
    render();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
