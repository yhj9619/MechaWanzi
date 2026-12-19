// 📚 단어 공부 — 로그인했을 때 PC · 모바일 동기화 (Supabase)
// - 기록은 늘 이 기기(localStorage)에 먼저 저장하고, 서버는 기기끼리 맞추기 위한 사본
// - 지난번 맞춘 뒤의 모습(행마다 짧은 지문)을 기억해 두고, 달라진 행만 올림 → 서버에서 바뀐 행만 받음
// - 겹치면: 덱 · 카드는 나중에 고친 쪽, 복습 상태는 나중에 누른 쪽, 날짜별 공부량은 큰 값이 이김
// - 테이블 · 함수: supabase/schema.sql
(function () {
  'use strict';

  const C = window.StudyCore;
  const A = window.SwzAccount;
  if (!C || !A || !A.isReady()) return;

  const META_KEY = 'swz_study_sync_v1';
  const PREFS_KV = 'swz_study_prefs';
  const PUSH_CHUNK = 500;
  const PAGE = 1000;
  const OVERLAP_MS = 60000; // 받기 시작 시각을 1분 앞당겨, 같은 순간에 올라온 행을 놓치지 않게
  const EPOCH = 1000; // 처음 맞출 때 이 기기 내용의 '고친 시각' → 서버에 같은 것이 있으면 서버 쪽이 이김

  const store = C.store;
  const listeners = new Set();
  const status = { state: 'idle', at: 0, error: '' };
  let running = null;
  let again = false;
  let applying = false;
  let timer = 0;

  // ===== 상태 알림 (화면에 '동기화 중… / 방금 맞췄어요') =====
  function setStatus(state, error) {
    status.state = state;
    status.error = error || '';
    if (state === 'ok') status.at = Date.now();
    listeners.forEach(fn => {
      try { fn(status); } catch (e) {}
    });
  }

  // ===== 지난번 맞춘 모습 =====
  function loadMeta(uid) {
    let m = null;
    try {
      m = JSON.parse(localStorage.getItem(META_KEY) || 'null');
    } catch (e) {}
    if (!m || m.uid !== uid) m = { uid, since: {}, h: {} };
    m.since = m.since || {};
    m.h = m.h || {};
    return m;
  }

  function saveMeta(m) {
    try {
      localStorage.setItem(META_KEY, JSON.stringify(m));
    } catch (e) {}
  }

  function fnv(str) {
    let h = 0x811c9dc5;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h.toString(36);
  }

  const iso = ms => new Date(ms).toISOString();
  const ms = v => (v ? Date.parse(v) : 0);

  // 행 하나 = 열쇠 + 지문. 열쇠 모양: d|덱 · c|덱|카드 · s|덱|카드|방향 · y|덱|날짜 · p
  const deckSig = d => fnv(JSON.stringify([d.name, d.lang, d.newLimit, d.dir, d.resetAt || 0, d.layout || null]));
  const cardSig = c => fnv(JSON.stringify([c.word, c.reading, c.meaning, c.example, c.exampleTr, c.extras]));
  const stateSig = r => fnv(JSON.stringify([r.r || 0, r.iv || 0, r.e || 2.5, r.d || 0, r.t || 0]));
  const dailySig = v => fnv(JSON.stringify([v.n || 0, v.c || 0, v.a || 0, v.s || 0, v.b || 0]));
  const prefsSig = p => fnv(JSON.stringify([p.theme, Boolean(p.night), Boolean(p.autoTts)]));

  function splitSrsKey(k) {
    return k.endsWith('::rev') ? [k.slice(0, -5), 'rev'] : [k, 'fwd'];
  }

  // 지금 기기의 모든 행 지문
  function snapshot() {
    const out = { p: prefsSig(store.prefs) };
    store.decks.forEach(deck => {
      out['d|' + deck.id] = deckSig(deck);
      deck.cards.forEach(c => {
        out[`c|${deck.id}|${c.id}`] = cardSig(c);
      });
      const ids = new Set(deck.cards.map(c => c.id));
      const srs = store.srs[deck.id] || {};
      Object.keys(srs).forEach(k => {
        const [cid, dir] = splitSrsKey(k);
        // 카드가 없는 기록은 올리지 않음 (서버에서 카드를 가리켜야 해서)
        if (srs[k] && ids.has(cid)) out[`s|${deck.id}|${cid}|${dir}`] = stateSig(srs[k]);
      });
      const daily = store.daily[deck.id] || {};
      Object.keys(daily).forEach(day => {
        out[`y|${deck.id}|${day}`] = dailySig(daily[day]);
      });
    });
    return out;
  }

  // ===== 올리기 =====
  const cut = (v, n) => String(v || '').slice(0, n);

  function deckRow(deck, editedAt, deletedAt) {
    return {
      id: deck.id,
      name: cut(deck.name, 100) || '-',
      lang: cut(deck.lang, 10) || 'en',
      new_limit: Math.max(0, Math.min(9999, Number(deck.newLimit) || 0)),
      dir: deck.dir === 'rev' ? 'rev' : 'fwd',
      created_at: iso(deck.createdAt || Date.now()),
      edited_at: iso(editedAt),
      deleted_at: deletedAt ? iso(deletedAt) : null,
      reset_at: deck.resetAt ? iso(deck.resetAt) : null,
      layout: deck.layout || null,
    };
  }

  function cardRow(deckId, c, editedAt) {
    return {
      deck_id: deckId,
      id: c.id,
      word: cut(c.word, 500) || '-',
      reading: cut(c.reading, 500),
      meaning: cut(c.meaning, 2000),
      example: cut(c.example, 2000),
      example_tr: cut(c.exampleTr, 2000),
      extras: (c.extras || []).slice(0, 10).map(x => cut(x, 2000)),
      edited_at: iso(editedAt),
      deleted_at: null,
    };
  }

  function stateRow(deckId, cardId, dir, r) {
    return {
      deck_id: deckId,
      card_id: cardId,
      dir,
      reps: Math.max(0, Math.min(32000, r.r || 0)),
      interval_days: Math.max(0, r.iv || 0),
      ease: Math.max(1.3, Math.min(3, r.e || 2.5)),
      due_at: iso(r.d || r.t || Date.now()),
      reviewed_at: iso(r.t || EPOCH),
      cleared: false,
    };
  }

  function dailyRow(deckId, day, v) {
    return {
      deck_id: deckId,
      day,
      new_done: v.n || 0,
      done: v.c || 0,
      bonus_new: v.b || 0,
      correct: Math.max(0, (v.c || 0) - (v.a || 0)),
      again: v.a || 0,
      seconds: Math.round(v.s || 0),
    };
  }

  async function rpc(client, fn, rows) {
    for (let i = 0; i < rows.length; i += PUSH_CHUNK) {
      const { error } = await client.rpc(fn, { rows: rows.slice(i, i + PUSH_CHUNK) });
      if (error) throw error;
    }
  }

  async function push(client, meta, cur) {
    const now = Date.now();
    const first = !Object.keys(meta.h).length;
    const changed = k => cur[k] !== undefined && cur[k] !== meta.h[k];
    const gone = k => cur[k] === undefined && meta.h[k] !== undefined;
    const decks = [];
    const cards = [];
    const states = [];
    const daily = [];
    const resets = [];
    const liveDecks = new Set(store.decks.map(d => d.id));

    store.decks.forEach(deck => {
      const dk = 'd|' + deck.id;
      if (changed(dk)) {
        decks.push(deckRow(deck, first ? deck.createdAt || EPOCH : now));
        const oldReset = meta.resetAt && meta.resetAt[deck.id];
        if (deck.resetAt && deck.resetAt !== oldReset) resets.push(deck);
      }
      deck.cards.forEach(c => {
        if (changed(`c|${deck.id}|${c.id}`)) cards.push(cardRow(deck.id, c, first ? deck.createdAt || EPOCH : now));
      });
      const srs = store.srs[deck.id] || {};
      Object.keys(srs).forEach(k => {
        const [cid, dir] = splitSrsKey(k);
        if (changed(`s|${deck.id}|${cid}|${dir}`)) states.push(stateRow(deck.id, cid, dir, srs[k]));
      });
      const dm = store.daily[deck.id] || {};
      Object.keys(dm).forEach(day => {
        if (changed(`y|${deck.id}|${day}`)) daily.push(dailyRow(deck.id, day, dm[day]));
      });
    });

    // 이 기기에서 없어진 것: 덱 삭제 · 카드 삭제 · 카드 기록 초기화
    Object.keys(meta.h).forEach(k => {
      if (!gone(k)) return;
      const [kind, deckId, id, dir] = k.split('|');
      if (kind === 'd') {
        decks.push({ id: deckId, name: '-', lang: 'en', new_limit: 20, dir: 'fwd', layout: null, created_at: iso(now), edited_at: iso(now), deleted_at: iso(now), reset_at: null });
      } else if (!liveDecks.has(deckId)) {
        // 덱째로 지웠으면 그 안의 카드 · 기록은 따로 올리지 않음
      } else if (kind === 'c') {
        cards.push({ deck_id: deckId, id, word: '-', reading: '', meaning: '', example: '', example_tr: '', extras: [], edited_at: iso(now), deleted_at: iso(now) });
      } else if (kind === 's') {
        const deck = store.decks.find(d => d.id === deckId);
        // 덱 전체 초기화는 study_reset_deck 이 한 번에 처리
        if (deck && resets.includes(deck)) return;
        states.push({ deck_id: deckId, card_id: id, dir, reps: 0, interval_days: 0, ease: 2.5, due_at: iso(now), reviewed_at: iso(now), cleared: true });
      }
    });

    let prefsRow = null;
    if (changed('p')) {
      prefsRow = { key: PREFS_KV, value: store.prefs, edited_at: iso(first ? EPOCH : now) };
    }

    // 순서: 덱 → 초기화 → 카드 → 복습 상태 · 공부량 (카드 · 상태가 덱 · 카드를 가리키므로)
    await rpc(client, 'study_push_decks', decks);
    // 지운 덱은 카드 내용 · 복습 기록 · 공부량을 서버에서 바로 지움 (덱 줄에는 '삭제됨' 표시만 남김 — 개인정보처리방침)
    for (const d of decks) {
      if (!d.deleted_at) continue;
      for (const table of ['trial_cards', 'trial_daily']) {
        const { error } = await client.from(table).delete().eq('deck_id', d.id);
        if (error) throw error;
      }
    }
    for (const deck of resets) {
      const { error } = await client.rpc('study_reset_deck', { p_deck: deck.id, p_at: iso(deck.resetAt) });
      if (error) throw error;
    }
    await rpc(client, 'study_push_cards', cards);
    await rpc(client, 'study_push_states', states);
    await rpc(client, 'study_push_daily', daily);
    if (prefsRow) await rpc(client, 'sync_push_kv', [prefsRow]);

    meta.resetAt = meta.resetAt || {};
    store.decks.forEach(d => {
      if (d.resetAt) meta.resetAt[d.id] = d.resetAt;
    });
  }

  // ===== 받기 =====
  async function pullTable(client, meta, table, columns, extra) {
    const since = meta.since[table] || '1970-01-01T00:00:00Z';
    const rows = [];
    let maxAt = since;
    for (let from = 0; ; from += PAGE) {
      let q = client.from(table).select(columns).gt('updated_at', since).order('updated_at', { ascending: true }).range(from, from + PAGE - 1);
      if (extra) q = extra(q);
      const { data, error } = await q;
      if (error) throw error;
      data.forEach(r => {
        rows.push(r);
        if (ms(r.updated_at) > ms(maxAt)) maxAt = r.updated_at;
      });
      if (data.length < PAGE) break;
    }
    return { rows, next: rows.length ? iso(Math.max(0, ms(maxAt) - OVERLAP_MS)) : since };
  }

  function findDeck(id) {
    return store.decks.find(d => d.id === id) || null;
  }

  // 다른 기기에서 덱 기록을 초기화했을 때: 그보다 앞선 기록을 지우고, 지문도 지워 다시 올리지 않게
  function wipeDeckRecords(meta, deck, resetAt) {
    const srs = store.srs[deck.id];
    if (srs) {
      Object.keys(srs).forEach(k => {
        if (!srs[k] || (srs[k].t || 0) <= resetAt) {
          delete srs[k];
          const [cid, dir] = splitSrsKey(k);
          delete meta.h[`s|${deck.id}|${cid}|${dir}`];
        }
      });
    }
    delete store.daily[deck.id];
    Object.keys(meta.h).forEach(k => {
      if (k.startsWith(`y|${deck.id}|`)) delete meta.h[k];
    });
  }

  async function pull(client, meta, before) {
    // before: 올리기 직전의 지문. 맞추는 동안 이 기기에서 또 바뀐 행은 덮어쓰지 않고 다음 번에 올림
    const untouched = k => snapshotKey(k) === before[k];
    const next = {};

    // 덱
    const decks = await pullTable(client, meta, 'trial_decks', 'id,name,lang,new_limit,dir,layout,created_at,deleted_at,reset_at,updated_at');
    next.trial_decks = decks.next;
    decks.rows.forEach(r => {
      const key = 'd|' + r.id;
      if (!untouched(key)) return;
      let deck = findDeck(r.id);
      if (r.deleted_at) {
        if (deck) C.deleteDeck(r.id);
        Object.keys(meta.h).forEach(k => {
          if (k === key || k.startsWith(`c|${r.id}|`) || k.startsWith(`s|${r.id}|`) || k.startsWith(`y|${r.id}|`)) delete meta.h[k];
        });
        return;
      }
      const resetAt = ms(r.reset_at);
      if (!deck) {
        deck = C.normalizeDeck({ id: r.id, name: r.name, lang: r.lang, createdAt: ms(r.created_at), newLimit: r.new_limit, dir: r.dir, layout: r.layout, resetAt, cards: [] });
        store.decks.push(deck);
      } else {
        if (resetAt > (deck.resetAt || 0)) wipeDeckRecords(meta, deck, resetAt);
        Object.assign(deck, { name: String(r.name).slice(0, 60), lang: r.lang, newLimit: r.new_limit, dir: r.dir === 'rev' ? 'rev' : 'fwd', layout: C.normalizeLayout(r.layout), resetAt: Math.max(deck.resetAt || 0, resetAt) });
      }
      meta.resetAt = meta.resetAt || {};
      if (deck.resetAt) meta.resetAt[deck.id] = deck.resetAt;
      meta.h[key] = deckSig(deck);
    });

    // 카드
    const cards = await pullTable(client, meta, 'trial_cards', 'deck_id,id,word,reading,meaning,example,example_tr,extras,deleted_at,updated_at');
    next.trial_cards = cards.next;
    const deckCardIndex = new Map();
    const cardsOf = deck => {
      if (!deckCardIndex.has(deck.id)) deckCardIndex.set(deck.id, new Map(deck.cards.map(c => [c.id, c])));
      return deckCardIndex.get(deck.id);
    };
    const removedCards = new Map();
    cards.rows.forEach(r => {
      const key = `c|${r.deck_id}|${r.id}`;
      const deck = findDeck(r.deck_id);
      if (!deck || !untouched(key)) return;
      const map = cardsOf(deck);
      if (r.deleted_at) {
        if (map.has(r.id)) {
          map.delete(r.id);
          if (!removedCards.has(deck)) removedCards.set(deck, new Set());
          removedCards.get(deck).add(r.id);
        }
        delete meta.h[key];
        return;
      }
      const c = C.normalizeCard({ id: r.id, word: r.word, reading: r.reading, meaning: r.meaning, example: r.example, exampleTr: r.example_tr, extras: r.extras });
      if (!c) return;
      const old = map.get(r.id);
      if (old) Object.assign(old, c);
      else {
        deck.cards.push(c);
        map.set(c.id, c);
      }
      meta.h[key] = cardSig(c);
    });
    removedCards.forEach((ids, deck) => {
      deck.cards = deck.cards.filter(c => !ids.has(c.id));
    });

    // 복습 상태
    const states = await pullTable(client, meta, 'trial_card_states', 'deck_id,card_id,dir,reps,interval_days,ease,due_at,reviewed_at,cleared,updated_at');
    next.trial_card_states = states.next;
    states.rows.forEach(r => {
      const key = `s|${r.deck_id}|${r.card_id}|${r.dir}`;
      const deck = findDeck(r.deck_id);
      if (!deck || !untouched(key)) return;
      const srs = C.srsOf(deck);
      const lk = r.dir === 'rev' ? `${r.card_id}::rev` : r.card_id;
      if (r.cleared) {
        delete srs[lk];
        delete meta.h[key];
        return;
      }
      const rec = { r: r.reps, iv: Number(r.interval_days), e: Number(Number(r.ease).toFixed(2)), d: ms(r.due_at), t: ms(r.reviewed_at) };
      const local = srs[lk];
      // 이 기기에서 더 나중에 누른 기록이 있으면 그대로 (다음 번에 올라감)
      if (local && (local.t || 0) > rec.t) return;
      srs[lk] = rec;
      meta.h[key] = stateSig(rec);
    });

    // 날짜별 공부량 (큰 값)
    const daily = await pullTable(client, meta, 'trial_daily', 'deck_id,day,new_done,done,bonus_new,again,seconds,updated_at');
    next.trial_daily = daily.next;
    daily.rows.forEach(r => {
      const deck = findDeck(r.deck_id);
      if (!deck) return;
      if (!store.daily[deck.id] || typeof store.daily[deck.id] !== 'object') store.daily[deck.id] = {};
      const map = store.daily[deck.id];
      const v = map[r.day] || { n: 0, c: 0, a: 0, s: 0, b: 0 };
      const server = { n: r.new_done, c: r.done, a: r.again, s: r.seconds, b: r.bonus_new };
      map[r.day] = {
        n: Math.max(v.n || 0, server.n || 0),
        c: Math.max(v.c || 0, server.c || 0),
        a: Math.max(v.a || 0, server.a || 0),
        s: Math.max(v.s || 0, server.s || 0),
        b: Math.max(v.b || 0, server.b || 0),
      };
      meta.h[`y|${deck.id}|${r.day}`] = dailySig(server);
    });

    // 화면 설정 (테마 · 야간 모드 · 자동 발음)
    const { data: kv, error: kvErr } = await client.from('user_kv').select('value,updated_at').eq('key', PREFS_KV).gt('updated_at', meta.since.prefs || '1970-01-01T00:00:00Z');
    if (kvErr) throw kvErr;
    if (kv && kv[0]) {
      next.prefs = kv[0].updated_at;
      if (untouched('p') && kv[0].value && typeof kv[0].value === 'object') {
        Object.assign(store.prefs, kv[0].value);
        meta.h.p = prefsSig(store.prefs);
      }
    }

    Object.assign(meta.since, next);
  }

  // pull 하는 동안 바뀐 행인지 보려고, 그 행 하나의 지금 지문을 계산
  function snapshotKey(k) {
    if (k === 'p') return prefsSig(store.prefs);
    const [kind, deckId, id, dir] = k.split('|');
    const deck = findDeck(deckId);
    if (!deck) return undefined;
    if (kind === 'd') return deckSig(deck);
    if (kind === 'c') {
      const c = deck.cards.find(x => x.id === id);
      return c ? cardSig(c) : undefined;
    }
    if (kind === 's') {
      const srs = store.srs[deckId] || {};
      const r = srs[dir === 'rev' ? `${id}::rev` : id];
      return r ? stateSig(r) : undefined;
    }
    return undefined;
  }

  // ===== 한 번 맞추기 =====
  async function syncOnce() {
    const user = A.getUser();
    if (!user) return;
    const client = await A.getClient();
    const meta = loadMeta(user.id);
    setStatus('syncing');

    const cur = snapshot();
    await push(client, meta, cur);
    // 올린 것까지 반영된 모습을 기준으로 삼음 (없어진 행은 지문에서 뺌)
    meta.h = Object.assign({}, cur);
    saveMeta(meta);

    const before = snapshot();
    await pull(client, meta, before);
    // pull 이 못 건드린(맞추는 동안 바뀐) 행은 지문을 그대로 두어 다음 번에 올라가게
    saveMeta(meta);

    // 받아 온 것이 있을 때만 저장 (화면을 괜히 다시 그리지 않게)
    if (JSON.stringify(snapshot()) !== JSON.stringify(before)) {
      applying = true;
      try {
        C.save();
      } finally {
        applying = false;
      }
    }
  }

  function syncNow() {
    if (!A.getUser()) return Promise.resolve();
    if (running) {
      again = true;
      return running;
    }
    running = syncOnce()
      .then(() => setStatus('ok'))
      .catch(err => {
        console.warn('[단어 공부 동기화] 실패:', err && (err.message || err));
        setStatus('error', (err && err.message) || String(err));
        schedule(60000); // 1분 뒤 다시
      })
      .finally(() => {
        running = null;
        if (again) {
          again = false;
          schedule(500);
        }
      });
    return running;
  }

  function schedule(delay) {
    clearTimeout(timer);
    timer = setTimeout(syncNow, delay);
  }

  // 이 기기에서 저장할 때마다 몇 초 모아서 올림
  C.onChange(() => {
    if (applying || !A.getUser()) return;
    schedule(3000);
  });

  // 로그인 · 로그아웃
  let lastUid = null;
  A.onChange(user => {
    const uid = user ? user.id : null;
    if (uid === lastUid) return;
    lastUid = uid;
    if (uid) syncNow();
    else setStatus('idle');
  });
  if (A.getUser()) {
    lastUid = A.getUser().id;
    syncNow();
  }

  // 다른 기기에서 공부하고 돌아왔을 때 받아 오기
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && A.getUser()) schedule(300);
    // 창을 닫거나 다른 앱으로 갈 때 기다리던 것을 바로 올림
    if (document.visibilityState === 'hidden' && timer && A.getUser()) {
      clearTimeout(timer);
      timer = 0;
      syncNow();
    }
  });

  window.StudySync = {
    syncNow,
    status: () => status,
    onStatus: fn => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
})();
