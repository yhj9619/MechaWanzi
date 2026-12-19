// 단어 공부 — 덱 목록 · 덱 개요 (study/index.html)
// - 덱 목록: Anki 첫 화면처럼 덱마다 새 카드(파랑) · 학습 중(빨강) · 복습(초록) 숫자
// - 덱을 누르면 개요(주소 #deck=<id>): 오늘 볼 카드 수, 지금 공부하기, 덱 옵션, 덱 관리
(function () {
  'use strict';

  const C = window.StudyCore;
  const { t, esc, store } = C;
  const $ = id => document.getElementById(id);

  const els = {
    listView: $('deckListView'),
    ovView: $('overviewView'),
    rows: $('deckRows'),
    table: $('deckTable'),
    empty: $('deckEmpty'),
    todayLine: $('todayLine'),
  };

  function fmtNum(n, cls) {
    return `<span class="sw-num ${n ? cls : 'is-zero'}">${n}</span>`;
  }

  // 오늘 전체 공부량 (Anki: '오늘 n장을 m분 동안 공부했습니다')
  function todayTotals() {
    const key = C.todayKey();
    let cards = 0;
    let secs = 0;
    store.decks.forEach(d => {
      const day = C.peekDaily(d.id, key);
      if (day) {
        cards += day.c || 0;
        secs += day.s || 0;
      }
    });
    return { cards, mins: Math.round(secs / 60) };
  }

  function closeMenus() {
    document.querySelectorAll('.sw-pop').forEach(m => m.remove());
  }

  function openDeckMenu(deck, anchor) {
    closeMenus();
    const pop = document.createElement('div');
    pop.className = 'sw-pop';
    pop.setAttribute('role', 'menu');
    [
      ['add', '➕', 'study.overview.add'],
      ['browse', '🔍', 'study.overview.browse'],
      ['rename', '✏️', 'study.deck.rename'],
      ['export', '📤', 'study.deck.export'],
      ['delete', '🗑️', 'study.deck.delete'],
    ].forEach(([act, icon, key]) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('role', 'menuitem');
      b.className = act === 'delete' ? 'is-danger' : '';
      b.textContent = `${icon} ${t(key)}`;
      b.addEventListener('click', e => {
        e.stopPropagation();
        closeMenus();
        deckAction(deck, act);
      });
      pop.appendChild(b);
    });
    anchor.parentElement.appendChild(pop);
  }

  function deckAction(deck, act) {
    if (act === 'add') location.href = `add.html?deck=${encodeURIComponent(deck.id)}`;
    else if (act === 'browse') location.href = `browse.html?deck=${encodeURIComponent(deck.id)}`;
    else if (act === 'rename') {
      if (C.renameDeckPrompt(deck)) render();
    } else if (act === 'export') C.exportDeckCsv(deck);
    else if (act === 'delete') {
      if (C.deleteDeckConfirm(deck)) {
        if (location.hash) history.replaceState(null, '', location.pathname);
        render();
      }
    }
  }

  function renderList() {
    els.rows.innerHTML = '';
    const has = store.decks.length > 0;
    els.table.classList.toggle('hidden', !has);
    els.empty.classList.toggle('hidden', has);
    store.decks.forEach(deck => {
      const s = C.summarizeDeck(deck);
      const row = document.createElement('div');
      row.className = 'sw-deck-row';
      row.setAttribute('role', 'row');
      row.innerHTML = `
        <a class="sw-deck-name" role="cell" href="#deck=${encodeURIComponent(deck.id)}">
          <span class="sw-deck-title">${esc(deck.name)}</span>
          <span class="sw-deck-sub">${esc(C.langLabel(deck.lang))} · ${esc(t('study.decks.cardCount', { n: deck.cards.length }))}</span>
        </a>
        ${fmtNum(s.todayNews.length, 'c-new')}${fmtNum(s.learning.length, 'c-learn')}${fmtNum(s.reviews.length, 'c-review')}
        <span class="sw-deck-gear-col"><button type="button" class="sw-gear" aria-haspopup="menu" title="${esc(t('study.decks.menu'))}" aria-label="${esc(t('study.decks.menu'))}">⚙</button></span>`;
      row.querySelector('.sw-gear').addEventListener('click', e => {
        e.stopPropagation();
        const open = row.querySelector('.sw-pop');
        if (open) closeMenus();
        else openDeckMenu(deck, e.currentTarget);
      });
      els.rows.appendChild(row);
    });
    const tot = todayTotals();
    els.todayLine.textContent = has ? t('study.decks.today', { n: tot.cards, m: tot.mins }) : '';
  }

  // ===== 덱 개요 =====
  let current = null;

  function syncDirSeg() {
    document.querySelectorAll('#ovDir .sw-seg-btn').forEach(b => {
      const on = b.dataset.dir === current.dir;
      b.classList.toggle('active', on);
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', on ? 'true' : 'false');
    });
  }

  function renderOverview() {
    const deck = current;
    const s = C.summarizeDeck(deck);
    $('ovLang').textContent = `${C.langLabel(deck.lang)} · ${t('study.decks.cardCount', { n: deck.cards.length })}`;
    $('ovName').textContent = deck.name;
    $('ovNew').textContent = s.todayNews.length;
    $('ovLearn').textContent = s.learning.length;
    $('ovReview').textContent = s.reviews.length;
    const studyLink = $('btnStudyNow');
    studyLink.href = `review.html?deck=${encodeURIComponent(deck.id)}`;
    const done = s.dueCount === 0;
    studyLink.classList.toggle('hidden', done);
    $('ovDone').classList.toggle('hidden', !done);
    if (done) {
      const lines = [];
      if (!deck.cards.length) lines.push(t('study.overview.emptyDeck'));
      else {
        const next = C.nextDueInfo(deck);
        if (next.tomorrow) lines.push(t('study.overview.tomorrow', { n: next.tomorrow }));
        else if (next.ms) lines.push(t('study.overview.nextIn', { when: C.formatInterval(next.ms) }));
        if (s.unseen) lines.push(t('study.overview.unseen', { n: s.unseen }));
      }
      $('ovDoneDesc').textContent = lines.join(' ');
      $('btnMoreNew').classList.toggle('hidden', s.unseen === 0);
    }
    const day = s.daily;
    $('ovToday').textContent = day.c ? t('study.overview.today', { n: day.c, m: Math.round((day.s || 0) / 60) }) : '';
    $('ovNewLimit').value = String(deck.newLimit);
    syncDirSeg();
    document.querySelectorAll('#layoutFront .sw-chip, #layoutBack .sw-chip').forEach(chip => {
      const on = Boolean(deck.layout && deck.layout[chip.dataset.key]);
      chip.classList.toggle('is-on', on);
      chip.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    const q = `?deck=${encodeURIComponent(deck.id)}`;
    $('ovAdd').href = 'add.html' + q;
    $('ovBrowse').href = 'browse.html' + q;
    $('ovStats').href = 'stats.html' + q;
    $('ovReset').disabled = !store.srs[deck.id] || !Object.keys(store.srs[deck.id]).length;
    document.title = `${deck.name} | ${t('study.decks.pageTitleShort')}`;
  }

  function route() {
    closeMenus();
    const m = location.hash.match(/^#deck=(.+)$/);
    current = m ? C.findDeck(decodeURIComponent(m[1])) : null;
    els.listView.classList.toggle('hidden', Boolean(current));
    els.ovView.classList.toggle('hidden', !current);
    if (current) renderOverview();
    else {
      document.title = t('study.decks.pageTitle');
      renderList();
    }
    window.scrollTo(0, 0);
  }

  function render() {
    if (current && !C.findDeck(current.id)) current = null;
    if (current) renderOverview();
    else renderList();
  }

  function init() {
    $('btnCreateDeck').addEventListener('click', () => {
      const name = window.prompt(t('study.decks.createPrompt'), '');
      if (name === null) return;
      const deck = C.createDeck(name, C.uiLang === 'en' ? 'ja' : 'en');
      C.save();
      C.requestPersistentStorage();
      location.href = `add.html?deck=${encodeURIComponent(deck.id)}`;
    });
    $('btnExportBackup').addEventListener('click', C.exportBackup);
    $('btnImportBackup').addEventListener('click', () => $('backupFile').click());
    $('backupFile').addEventListener('change', () => {
      const file = $('backupFile').files && $('backupFile').files[0];
      $('backupFile').value = '';
      if (file) C.importBackup(file, render);
    });

    $('btnOvBack').addEventListener('click', () => {
      if (history.state && history.state.fromList) history.back();
      else location.hash = '';
    });
    els.rows.addEventListener('click', e => {
      const link = e.target.closest('a.sw-deck-name');
      if (!link) return;
      e.preventDefault();
      history.pushState({ fromList: true }, '', link.getAttribute('href'));
      route();
    });
    $('btnMoreNew').addEventListener('click', () => {
      C.getDaily(current).b += 10;
      C.save();
      location.href = `review.html?deck=${encodeURIComponent(current.id)}`;
    });
    $('ovNewLimit').addEventListener('change', () => {
      current.newLimit = Number($('ovNewLimit').value) || 0;
      C.save();
      renderOverview();
    });
    document.querySelectorAll('#ovDir .sw-seg-btn').forEach(b => {
      b.addEventListener('click', () => {
        current.dir = b.dataset.dir;
        C.save();
        renderOverview();
      });
    });
    // 카드에 보일 것 (덱마다)
    document.querySelectorAll('#layoutFront .sw-chip, #layoutBack .sw-chip').forEach(chip => {
      chip.addEventListener('click', () => {
        current.layout = C.normalizeLayout(current.layout);
        current.layout[chip.dataset.key] = !current.layout[chip.dataset.key];
        C.save();
        renderOverview();
      });
    });
    $('ovAiFill').addEventListener('click', () => {
      if (window.StudyAI) window.StudyAI.fillBlanks(current, renderOverview);
    });
    $('ovRename').addEventListener('click', () => {
      if (C.renameDeckPrompt(current)) renderOverview();
    });
    $('ovExport').addEventListener('click', () => C.exportDeckCsv(current));
    $('ovReset').addEventListener('click', () => {
      if (!window.confirm(t('study.confirm.resetDeck', { name: current.name }))) return;
      C.resetDeck(current);
      C.save();
      C.toast(t('study.toast.deckReset'));
      renderOverview();
    });
    $('ovDelete').addEventListener('click', () => {
      if (!C.deleteDeckConfirm(current)) return;
      history.replaceState(null, '', location.pathname);
      route();
    });

    document.addEventListener('click', e => {
      if (!e.target.closest('.sw-pop, .sw-gear')) closeMenus();
    });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape') closeMenus();
    });
    window.addEventListener('popstate', route);
    window.addEventListener('hashchange', route);
    // 다른 탭에서 공부하고 돌아왔거나, 날짜가 바뀐 뒤 다시 열었을 때 숫자를 새로
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') render();
    });
    C.onChange(() => {
      if (!document.hidden) render();
    });
    // 로그인 안내: 안 했으면 '이 기기에만 저장' + 로그인 버튼, 했으면 동기화 상태 + 지금 맞추기
    const renderSyncNudge = () => {
      const acc = window.SwzAccount;
      const user = acc && acc.getUser();
      const box = $('syncNudge');
      if (!box) return;
      const sync = window.StudySync;
      const st = sync ? sync.status().state : 'idle';
      box.classList.toggle('is-signed-in', Boolean(user));
      box.classList.toggle('is-error', Boolean(user) && st === 'error');
      let text = t('study.sync.local');
      if (user) {
        text = t('study.sync.signedIn', { email: user.email || '' });
        if (st === 'syncing') text += ' ' + t('study.sync.syncing');
        else if (st === 'ok') text += ' ' + t('study.sync.synced');
        else if (st === 'error') text = t('study.sync.error');
      }
      $('syncNudgeText').textContent = text;
      const btn = $('syncNudgeBtn');
      if (user) {
        btn.removeAttribute('data-account-open');
        btn.textContent = t('study.sync.now');
        btn.disabled = st === 'syncing' || !sync;
      } else {
        btn.setAttribute('data-account-open', '');
        btn.textContent = t('study.sync.login');
        btn.disabled = false;
      }
    };
    $('syncNudgeBtn').addEventListener('click', () => {
      if (window.SwzAccount && window.SwzAccount.getUser() && window.StudySync) window.StudySync.syncNow();
    });
    if (window.SwzAccount) window.SwzAccount.onChange(renderSyncNudge);
    if (window.StudySync) window.StudySync.onStatus(renderSyncNudge);
    renderSyncNudge();
    route();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
