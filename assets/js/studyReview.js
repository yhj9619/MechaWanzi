// 단어 공부 — 카드 복습 (study/review.html?deck=<id>)
// - Anki 복습 화면처럼: 위 막대(뒤로 · 덱 이름 · 되돌리기 · 고치기 · 설정), 가운데 카드, 아래 남은 수(새+학습+복습)와 버튼
// - 앞면에서 '정답 보기' → 뒷면에서 다시 · 어려움 · 알맞음 · 쉬움 (버튼 위에 다음 복습까지 남은 시간)
// - 휴대폰에서는 메뉴줄을 숨기고 한 화면을 꽉 채움, 카드 내용이 길면 카드 안에서만 스크롤
// - 카드 꾸미기는 카드 서식 에디터의 테마 엔진(AnkiCardCore)을 그대로 사용
(function () {
  'use strict';

  const C = window.StudyCore;
  const core = window.AnkiCardCore;
  const { t, esc, store } = C;
  const $ = id => document.getElementById(id);
  const EDITOR_DESIGN_KEY = 'anki_card_editor_design';
  const EDITOR_THEME_ID = '__editor__';
  const RATINGS = ['again', 'hard', 'good', 'easy'];

  const els = {
    root: $('reviewRoot'),
    canvas: $('liveCardRender'),
    controls: $('controls'),
    deckName: $('deckName'),
    cNew: $('cNew'),
    cLearn: $('cLearn'),
    cReview: $('cReview'),
    btnUndo: $('btnUndo'),
    btnEdit: $('btnEdit'),
    btnOptions: $('btnOptions'),
    panel: $('optionsPanel'),
    backdrop: $('optionsBackdrop'),
  };

  const state = {
    deck: null,
    queue: [],
    qIndex: 0,
    flipped: false,
    undoStack: [],
    shownAt: 0,
  };

  // ===== 카드 꾸미기 =====
  function getEditorDesign() {
    try {
      const d = JSON.parse(localStorage.getItem(EDITOR_DESIGN_KEY) || 'null');
      return d && d.deco && typeof d.deco === 'object' ? d : null;
    } catch (e) {
      return null;
    }
  }

  function getActiveLook() {
    if (store.prefs.theme === EDITOR_THEME_ID) {
      const design = getEditorDesign();
      if (design) {
        const deco = {};
        core.restoreDecoInto(deco, design.deco);
        const base = core.THEMES.find(th => th.id === deco.theme) || core.THEMES[0];
        const styles = Array.isArray(design.fieldStyles) ? design.fieldStyles : [];
        const colors = [0, 1, 2].map(i => core.normalizeHexColor(styles[i] && styles[i].color) || base.colors[i]);
        return { deco, colors, font: core.normalizeCardFontKey(design.cardFont || base.font) };
      }
      store.prefs.theme = 'default';
    }
    const theme = core.THEMES.find(th => th.id === store.prefs.theme) || core.THEMES[0];
    return { deco: Object.assign({}, core.DECO_DEFAULTS, theme.deco, { theme: theme.id }), colors: theme.colors, font: theme.font };
  }

  function getDictHref(text) {
    const lang = C.findLangData(state.deck.lang);
    const base = lang ? core.getLangDictUrl(lang, C.uiLang) : '';
    const query = core.cleanLinkQuery(text);
    return base && query ? base + encodeURIComponent(query) : '';
  }

  function speak(text) {
    if (!text) return;
    core.speakPreviewText({
      text,
      langId: state.deck.lang,
      showToast: C.toast,
      t: key => (key === 'editor.tts.noVoice' ? t('study.review.noVoice') : t(key)),
    });
  }

  function line(text, size, color, cls) {
    if (!text) return '';
    return `<div class="tc-line ${cls || ''}" style="--fs:${size}px;color:${color};">${esc(text)}</div>`;
  }

  // 앞면: 문제만 / 뒷면: 문제 + 구분선(hr#answer) + 정답 — 실제 Anki의 {{FrontSide}}<hr id=answer> 구성
  function buildCardHtml(card, look, isDark) {
    const pLook = core.getDecoLook(isDark, look.deco);
    const isDefault = core.isDecoDefault(look.deco);
    const col = c => (isDark ? (isDefault ? core.getDarkModeColor(c) : pLook.fieldColor(c)) : c);
    const [main, accent, muted] = look.colors.map(col);
    const rev = state.deck.dir === 'rev';
    const hr = core.getPreviewHrHtml(look.deco, isDark);

    const L = state.deck.layout || C.DEFAULT_LAYOUT;
    const exampleBlock = (ex, tr) => (ex || tr ? '<div class="tc-example">' + line(ex, 19, main) + line(tr, 15, muted) + '</div>' : '');

    // 앞면: 덱 옵션에서 고른 것만 함께 (단어 → 뜻: 읽기 · 예문 / 뜻 → 단어: 예문 해석)
    const frontHtml = rev
      ? line(card.meaning, 34, main, 'tc-meaning') + (L.fExample ? exampleBlock('', card.exampleTr) : '')
      : line(card.word, 48, main, 'tc-word') + (L.fReading ? line(card.reading, 18, muted, 'tc-reading') : '') + (L.fExample ? exampleBlock(card.example, '') : '');
    if (!state.flipped) return frontHtml;

    const showReading = L.bReading || (!rev && L.fReading);
    const wordBlock = line(card.word, 44, rev ? accent : main, 'tc-word') + (showReading ? line(card.reading, 18, muted, 'tc-reading') : '');
    const meaningBlock = line(card.meaning, rev ? 34 : 28, rev ? main : accent, 'tc-meaning');
    // 앞면에 이미 보인 예문 · 예문 해석은 뒷면에서도 그대로 보여 줌
    const ex = L.bExample || (!rev && L.fExample) ? card.example : '';
    const tr = L.bExampleTr || (rev && L.fExample) ? card.exampleTr : '';
    let extraBlock = exampleBlock(ex, tr);
    if (L.bExtras) card.extras.forEach(x => { extraBlock += line(x, 16, muted, 'tc-extra'); });

    const dictHref = getDictHref(card.word);
    const actions = `<div class="tc-actions">`
      + `<button type="button" class="tc-mini-btn" data-act="speak">🔊 ${esc(t('study.review.speak'))}</button>`
      + (dictHref ? `<a class="tc-mini-btn" href="${esc(dictHref)}" target="_blank" rel="noopener noreferrer">🌐 ${esc(t('study.review.dict'))}</a>` : '')
      + (window.StudyAI ? `<button type="button" class="tc-mini-btn" data-act="aiMore">🤖 ${esc(t('study.ai.more'))}</button>` : '')
      + `</div>`;
    return rev
      ? `${meaningBlock}${hr}${wordBlock}${actions}${extraBlock}`
      : `${wordBlock}${actions}${hr}${meaningBlock}${extraBlock}`;
  }

  // ===== 대기열 =====
  function currentCard() {
    return state.queue[state.qIndex] || null;
  }

  function rebuildQueue() {
    const s = C.summarizeDeck(state.deck);
    state.queue = s.learning.concat(s.reviews, s.todayNews);
    state.qIndex = 0;
    state.flipped = false;
    state.undoStack = [];
  }

  function kindOf(card) {
    const rec = C.getRecord(state.deck, card);
    if (!rec) return 'new';
    return rec.r === 0 ? 'learn' : 'review';
  }

  function countRemaining() {
    const seen = new Set();
    const counts = { new: 0, learn: 0, review: 0 };
    state.queue.slice(state.qIndex).forEach(card => {
      if (seen.has(card.id)) return;
      seen.add(card.id);
      counts[kindOf(card)] += 1;
    });
    return counts;
  }

  // ===== 그리기 =====
  function renderCounts() {
    const c = countRemaining();
    els.cNew.textContent = c.new;
    els.cLearn.textContent = c.learn;
    els.cReview.textContent = c.review;
    const card = currentCard();
    const kind = card ? kindOf(card) : '';
    els.cNew.classList.toggle('is-current', kind === 'new');
    els.cLearn.classList.toggle('is-current', kind === 'learn');
    els.cReview.classList.toggle('is-current', kind === 'review');
    els.btnUndo.disabled = state.undoStack.length === 0;
    els.btnEdit.disabled = !card;
  }

  function render() {
    const card = currentCard();
    const isDark = Boolean(store.prefs.night);
    document.body.classList.toggle('rv-night', isDark);
    els.controls.innerHTML = '';

    if (!card) {
      core.applyPreviewSurface(els.canvas, renderDoneHtml(), { deco: core.DECO_DEFAULTS, isDark, centerAlign: true });
      els.canvas.classList.add('is-done');
      renderCounts();
      const back = document.createElement('a');
      back.className = 'rv-main-btn';
      back.href = `index.html#deck=${encodeURIComponent(state.deck.id)}`;
      back.textContent = t('study.review.backToDeck');
      els.controls.appendChild(back);
      return;
    }
    els.canvas.classList.remove('is-done');
    const look = getActiveLook();
    core.applyPreviewSurface(els.canvas, `<div class="tc-inner">${buildCardHtml(card, look, isDark)}</div>`, {
      deco: look.deco,
      isDark,
      centerAlign: true,
      cardFontKey: look.font,
    });
    els.canvas.scrollTop = 0;

    if (!state.flipped) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'rv-main-btn';
      btn.textContent = t('study.review.showAnswer');
      btn.addEventListener('click', flip);
      els.controls.appendChild(btn);
    } else {
      const grid = document.createElement('div');
      grid.className = 'rv-rate-grid';
      const prevRec = C.getRecord(state.deck, card);
      RATINGS.forEach((rating, idx) => {
        const preview = C.computeNextSrs(prevRec, rating);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `rv-rate ${rating}`;
        btn.title = `${t('study.rateHelp.' + rating)} (${idx + 1})`;
        btn.innerHTML = `<span class="rv-rate-when">${esc(C.formatInterval(preview.ms))}</span><strong>${esc(t('study.rate.' + rating))}</strong>`;
        btn.addEventListener('click', () => rate(rating));
        grid.appendChild(btn);
      });
      els.controls.appendChild(grid);
    }
    renderCounts();
  }

  function renderDoneHtml() {
    const deck = state.deck;
    const s = C.summarizeDeck(deck);
    const lines = [];
    let title = t('study.review.doneTitle');
    if (!deck.cards.length) {
      title = t('study.review.emptyTitle');
      lines.push(t('study.overview.emptyDeck'));
    } else {
      if (s.daily.c) lines.push(t('study.overview.today', { n: s.daily.c, m: Math.round((s.daily.s || 0) / 60) }));
      const next = C.nextDueInfo(deck);
      if (next.tomorrow) lines.push(t('study.overview.tomorrow', { n: next.tomorrow }));
      else if (next.ms) lines.push(t('study.overview.nextIn', { when: C.formatInterval(next.ms) }));
      if (s.unseen) lines.push(t('study.overview.unseen', { n: s.unseen }));
    }
    const more = deck.cards.length && s.unseen
      ? `<button type="button" class="sw-btn" data-act="moreNew">${esc(t('study.overview.moreNew'))}</button>`
      : '';
    return `<div class="rv-done">
      <div class="rv-done-icon">🎉</div>
      <p class="rv-done-title">${esc(title)}</p>
      ${lines.map(l => `<p class="rv-done-desc">${esc(l)}</p>`).join('')}
      ${more}
    </div>`;
  }

  // ===== 동작 =====
  function flip() {
    const card = currentCard();
    if (!card || state.flipped) return;
    state.flipped = true;
    render();
    if (store.prefs.autoTts && state.deck.dir === 'rev') speak(card.word);
  }

  function rate(rating) {
    const card = currentCard();
    if (!card || !state.flipped) return;
    const deck = state.deck;
    const map = C.srsOf(deck);
    const key = C.srsKey(deck, card);
    const prevRec = map[key] ? Object.assign({}, map[key]) : null;
    const daily = C.getDaily(deck);
    state.undoStack.push({ key, prevRec, queue: state.queue.slice(), qIndex: state.qIndex, daily: Object.assign({}, daily), dayKey: C.todayKey() });
    if (state.undoStack.length > 30) state.undoStack.shift();

    map[key] = C.computeNextSrs(prevRec, rating).record;
    if (!prevRec) daily.n += 1;
    daily.c += 1;
    if (rating === 'again') daily.a = (daily.a || 0) + 1;
    // 한 장에 쓴 시간 (자리를 비운 시간이 쌓이지 않게 한 장당 최대 60초 — Anki와 같은 방식)
    daily.s = (daily.s || 0) + Math.min(60, Math.max(1, Math.round((Date.now() - state.shownAt) / 1000)));

    // '다시'는 1분 뒤에 다시 보는 카드: 실제 Anki처럼 몇 장 뒤에 다시 끼워 넣음
    if (rating === 'again') state.queue.splice(Math.min(state.queue.length, state.qIndex + 4), 0, card);
    state.qIndex += 1;
    state.flipped = false;
    C.save();
    showNext();
  }

  function showNext() {
    state.shownAt = Date.now();
    render();
    const next = currentCard();
    if (next && store.prefs.autoTts && state.deck.dir !== 'rev') speak(next.word);
  }

  function undo() {
    const snap = state.undoStack.pop();
    if (!snap) return;
    const map = C.srsOf(state.deck);
    // 되돌린 기록도 '지금 고친 것'으로 남김 (나중에 다른 기기와 합칠 때 최신으로 보이게)
    if (snap.prevRec) map[snap.key] = Object.assign({}, snap.prevRec, { t: Date.now() });
    else delete map[snap.key];
    const dayMap = store.daily[state.deck.id] || (store.daily[state.deck.id] = {});
    dayMap[snap.dayKey] = snap.daily;
    state.queue = snap.queue;
    state.qIndex = snap.qIndex;
    state.flipped = true;
    state.shownAt = Date.now();
    C.save();
    render();
    C.toast(t('study.review.undone'));
  }

  function editCurrent() {
    const card = currentCard();
    if (!card) return;
    C.openCardEditor(state.deck, card, kind => {
      if (kind === 'delete') {
        state.queue = state.queue.filter((c, i) => i < state.qIndex || c.id !== card.id);
        state.flipped = false;
      } else if (kind === 'reset') {
        state.flipped = false;
      }
      render();
    });
  }

  function studyMoreNew() {
    C.getDaily(state.deck).b += 10;
    C.save();
    rebuildQueue();
    showNext();
  }

  // ===== 보기 설정 =====
  function openOptions() {
    renderThemes();
    $('optNight').checked = Boolean(store.prefs.night);
    $('optTts').checked = Boolean(store.prefs.autoTts);
    els.panel.classList.remove('hidden');
    els.backdrop.classList.remove('hidden');
    $('btnOptionsClose').focus();
  }

  function closeOptions() {
    if (els.panel.classList.contains('hidden')) return;
    els.panel.classList.add('hidden');
    els.backdrop.classList.add('hidden');
    els.btnOptions.focus({ preventScroll: true });
  }

  function renderThemes() {
    const box = $('themeSwatches');
    box.innerHTML = '';
    const onSelect = id => {
      store.prefs.theme = id;
      C.save();
      syncThemeActive();
      render();
    };
    const design = getEditorDesign();
    if (design) {
      const title = document.createElement('div');
      title.className = 'theme-group-title';
      title.textContent = t('study.review.themeMine');
      box.appendChild(title);
      const deco = {};
      core.restoreDecoInto(deco, design.deco);
      const base = core.THEMES.find(th => th.id === deco.theme) || core.THEMES[0];
      const swatch = core.renderThemeSwatchBtn(Object.assign({}, base, { id: EDITOR_THEME_ID, icon: '🎨', deco }), onSelect, t);
      const nameEl = swatch.querySelector('.theme-swatch-name');
      if (nameEl) nameEl.textContent = '🎨 ' + t('study.review.themeMineName');
      swatch.title = t('study.review.themeMineTitle');
      box.appendChild(swatch);
    }
    [
      { key: 'editor.deco.themeGroupBasic', list: core.THEMES.filter(th => th.group !== 'trad') },
      { key: 'editor.deco.themeGroupTrad', list: core.THEMES.filter(th => th.group === 'trad') },
    ].forEach(g => {
      const title = document.createElement('div');
      title.className = 'theme-group-title';
      title.textContent = t(g.key);
      box.appendChild(title);
      g.list.forEach(theme => box.appendChild(core.renderThemeSwatchBtn(theme, onSelect, t)));
    });
    syncThemeActive();
  }

  function syncThemeActive() {
    document.querySelectorAll('#themeSwatches .theme-swatch').forEach(btn => {
      const on = btn.dataset.theme === store.prefs.theme;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }

  // ===== 시작 =====
  function initEvents() {
    els.btnUndo.addEventListener('click', undo);
    els.btnEdit.addEventListener('click', editCurrent);
    els.btnOptions.addEventListener('click', openOptions);
    $('btnOptionsClose').addEventListener('click', closeOptions);
    els.backdrop.addEventListener('click', closeOptions);
    $('optNight').addEventListener('change', e => {
      store.prefs.night = e.target.checked;
      C.save();
      render();
    });
    $('optTts').addEventListener('change', e => {
      store.prefs.autoTts = e.target.checked;
      C.save();
    });
    const fsBtn = $('btnFullscreen');
    if (!document.fullscreenEnabled) fsBtn.classList.add('hidden');
    fsBtn.addEventListener('click', () => {
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
      else document.documentElement.requestFullscreen().catch(() => {});
    });

    // 카드를 누르면 뒤집기 · 🔊 버튼은 읽기 · 완료 화면의 '+10장'
    els.canvas.addEventListener('click', e => {
      const act = e.target.closest('[data-act]');
      if (act) {
        if (act.dataset.act === 'speak') {
          e.preventDefault();
          const card = currentCard();
          if (card) speak(card.word);
        } else if (act.dataset.act === 'moreNew') {
          studyMoreNew();
        } else if (act.dataset.act === 'aiMore') {
          e.preventDefault();
          const card = currentCard();
          if (card && window.StudyAI) window.StudyAI.explain(state.deck, card, () => render());
        }
        return;
      }
      if (e.target.closest('a')) return;
      if (!state.flipped) flip();
    });

    document.addEventListener('keydown', e => {
      if (e.key === 'Escape') {
        closeOptions();
        return;
      }
      if (!els.panel.classList.contains('hidden') || document.querySelector('.sw-modal-backdrop')) return;
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.target && /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) return;
      if (e.target && e.target.closest && e.target.closest('.site-nav')) return;
      const card = currentCard();
      if (e.code === 'Space' || e.key === 'Enter') {
        if (e.target && e.target.tagName === 'BUTTON' && e.key === 'Enter') return;
        if (card && !state.flipped) {
          e.preventDefault();
          flip();
        } else if (card && state.flipped && e.code === 'Space') {
          e.preventDefault();
          rate('good'); // 실제 Anki도 뒷면에서 Space = 알맞음
        }
      } else if (state.flipped && ['1', '2', '3', '4'].includes(e.key)) {
        rate(RATINGS[Number(e.key) - 1]);
      } else if ((e.key === 'r' || e.key === 'R') && card) {
        speak(card.word);
      } else if (e.key === 'z' || e.key === 'Z') {
        undo();
      } else if ((e.key === 'e' || e.key === 'E') && card) {
        e.preventDefault();
        editCurrent();
      }
    });

    // 오래 켜 두었다가 돌아왔을 때(날짜가 바뀌었거나 다른 기기·탭에서 공부) 오늘 목록을 새로
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState !== 'visible') return;
      if (!state.flipped && state.qIndex >= state.queue.length) {
        rebuildQueue();
        showNext();
      }
    });
  }

  function init() {
    let wanted = '';
    try {
      wanted = new URLSearchParams(location.search).get('deck') || '';
    } catch (e) {}
    const deck = C.findDeck(wanted);
    if (!deck) {
      location.replace('index.html');
      return;
    }
    state.deck = deck;
    els.deckName.textContent = deck.name;
    $('btnBack').href = `index.html#deck=${encodeURIComponent(deck.id)}`;
    document.title = `${deck.name} | ${t('study.review.pageTitle')}`;
    initEvents();
    rebuildQueue();
    showNext();
    els.canvas.focus({ preventScroll: true });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
