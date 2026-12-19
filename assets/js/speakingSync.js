// 🎙️ 말하기 시뮬레이터 — 로그인했을 때 PC · 모바일 동기화 (Supabase user_texts 테이블)
//   kind 'speaking_deck'    내 문제 목록 (id = 목록 번호, name = 목록 이름, content = 문제들, sort_order = 탭 순서)
//   kind 'speaking_preset'  예제 목록(관광통역 등)을 고친 내용 (id = 예제 번호)
//   kind 'speaking_rubric'  📋 AI 평가 기준 (id = 목록 번호)
// - 목록 하나가 한 줄. 겹치면 기기에서 더 나중에 고친 쪽이 이김 (sync_push_texts)
// - 지난번 맞춘 뒤 바뀐 줄만 올리고, 서버에서 바뀐 줄만 받음 (단어 공부 studySync.js와 같은 방식)
// - 녹음 · 타이머 같은 기기별 설정은 올리지 않음
(function () {
  'use strict';

  const A = window.SwzAccount;
  if (!A || !A.isReady()) return;

  const META_KEY = 'swz_speaking_sync_v1';
  const KINDS = ['speaking_deck', 'speaking_preset', 'speaking_rubric'];
  const MAX_CONTENT = 1000000; // supabase/schema.sql 의 user_texts 글자 수 한도와 같게
  const PAGE = 500;
  const OVERLAP_MS = 60000;
  const EPOCH = 1000;

  let running = null;
  let again = false;
  let applying = false;
  let timer = 0;

  const H = () => window.SpeakingHooks;
  const R = () => window.SpeakingAI;
  const iso = ms => new Date(ms).toISOString();
  const ms = v => (v ? Date.parse(v) : 0);

  function fnv(str) {
    let h = 0x811c9dc5;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h.toString(36);
  }

  function loadMeta(uid) {
    let m = null;
    try {
      m = JSON.parse(localStorage.getItem(META_KEY) || 'null');
    } catch (e) {}
    if (!m || m.uid !== uid) m = { uid, since: '', h: {} };
    m.h = m.h || {};
    return m;
  }

  function saveMeta(m) {
    try {
      localStorage.setItem(META_KEY, JSON.stringify(m));
    } catch (e) {}
  }

  // 지금 기기의 줄들: 열쇠 'kind|id' → { kind, id, name, content, sort_order }
  function currentRows() {
    const rows = {};
    const lists = H() ? H().getLists() : { custom: [], presets: {} };
    lists.custom.forEach(d => {
      rows[`speaking_deck|${d.id}`] = { kind: 'speaking_deck', id: d.id, name: String(d.name || '').slice(0, 100), content: String(d.content || '').slice(0, MAX_CONTENT), sort_order: d.order };
    });
    Object.keys(lists.presets || {}).forEach(id => {
      const content = String(lists.presets[id] || '');
      if (!content.trim()) return;
      rows[`speaking_preset|${id}`] = { kind: 'speaking_preset', id, name: '', content: content.slice(0, MAX_CONTENT), sort_order: 0 };
    });
    const rubrics = R() ? R().getRubrics() : {};
    Object.keys(rubrics).forEach(id => {
      rows[`speaking_rubric|${id}`] = { kind: 'speaking_rubric', id, name: '', content: String(rubrics[id] || '').slice(0, 20000), sort_order: 0 };
    });
    return rows;
  }

  const sig = r => fnv(JSON.stringify([r.name, r.content, r.sort_order]));

  // 예전 버전의 'deck_1' 같은 번호는 두 기기에서 겹칠 수 있어, 처음 동기화할 때 기기마다 다른 번호로 바꿈
  function fixOldIds(meta) {
    if (meta.fixed || !H()) return;
    H().getLists().custom.forEach(d => {
      if (/^deck_\d{1,6}$/.test(d.id)) {
        const newId = 'deck_' + Date.now() + Math.random().toString(36).slice(2, 6);
        const rubrics = R() ? R().getRubrics() : {};
        H().reidDeck(d.id, newId);
        if (rubrics[d.id] && R()) R().applyRubrics({ [newId]: rubrics[d.id] }, [d.id]);
      }
    });
    meta.fixed = true;
  }

  async function syncOnce() {
    const user = A.getUser();
    if (!user || !H()) return;
    const client = await A.getClient();
    const meta = loadMeta(user.id);
    fixOldIds(meta);
    const first = !Object.keys(meta.h).length;
    const now = Date.now();

    // 올리기: 바뀐 줄 + 없어진 줄(삭제 표시)
    const cur = currentRows();
    const push = [];
    Object.keys(cur).forEach(k => {
      const s = sig(cur[k]);
      if (meta.h[k] !== s) push.push(Object.assign({}, cur[k], { edited_at: iso(first ? EPOCH : now), deleted_at: null }));
    });
    Object.keys(meta.h).forEach(k => {
      if (cur[k]) return;
      const [kind, id] = k.split('|');
      push.push({ kind, id, name: '', content: '', sort_order: 0, edited_at: iso(now), deleted_at: iso(now) });
    });
    for (let i = 0; i < push.length; i += 50) {
      const { error } = await client.rpc('sync_push_texts', { rows: push.slice(i, i + 50) });
      if (error) throw error;
    }
    const pushed = {};
    Object.keys(cur).forEach(k => {
      pushed[k] = sig(cur[k]);
    });
    meta.h = pushed;
    saveMeta(meta);

    // 받기: 지난번 이후 서버에서 바뀐 줄
    const since = meta.since || '1970-01-01T00:00:00Z';
    const rows = [];
    let maxAt = since;
    for (let from = 0; ; from += PAGE) {
      const { data, error } = await client.from('user_texts')
        .select('kind,id,name,content,sort_order,deleted_at,updated_at')
        .in('kind', KINDS)
        .gt('updated_at', since)
        .order('updated_at', { ascending: true })
        .range(from, from + PAGE - 1);
      if (error) throw error;
      data.forEach(r => {
        rows.push(r);
        if (ms(r.updated_at) > ms(maxAt)) maxAt = r.updated_at;
      });
      if (data.length < PAGE) break;
    }

    // 맞추는 동안 이 기기에서 또 고친 줄은 덮어쓰지 않음 (다음 번에 올라감)
    const now2 = currentRows();
    const untouched = k => (now2[k] ? sig(now2[k]) : undefined) === pushed[k];
    const lists = { custom: [], removeCustom: [], presets: {} };
    const rubricChanges = {};
    const rubricRemoved = [];
    rows.forEach(r => {
      const k = `${r.kind}|${r.id}`;
      if (!untouched(k)) return;
      if (r.deleted_at) {
        if (r.kind === 'speaking_deck' && now2[k]) lists.removeCustom.push(r.id);
        if (r.kind === 'speaking_rubric' && now2[k]) rubricRemoved.push(r.id);
        if (r.kind === 'speaking_preset' && now2[k]) lists.presets[r.id] = '';
        delete meta.h[k];
        return;
      }
      const row = { kind: r.kind, id: r.id, name: r.name || '', content: r.content || '', sort_order: r.sort_order || 0 };
      if (now2[k] && sig(now2[k]) === sig(row)) {
        meta.h[k] = sig(row);
        return;
      }
      if (r.kind === 'speaking_deck') lists.custom.push({ id: r.id, name: row.name, content: row.content, order: row.sort_order });
      else if (r.kind === 'speaking_preset') lists.presets[r.id] = row.content;
      else if (r.kind === 'speaking_rubric') rubricChanges[r.id] = row.content;
      meta.h[k] = sig(row);
    });

    applying = true;
    try {
      if (lists.custom.length || lists.removeCustom.length || Object.keys(lists.presets).length) H().applyLists(lists);
      if ((Object.keys(rubricChanges).length || rubricRemoved.length) && R()) R().applyRubrics(rubricChanges, rubricRemoved);
    } finally {
      applying = false;
    }
    // 적용하면서 탭 순서 등이 바뀌었을 수 있어, 지금 모습으로 지문을 다시 맞춤 (받은 줄만)
    const after = currentRows();
    rows.forEach(r => {
      const k = `${r.kind}|${r.id}`;
      if (after[k] && meta.h[k]) meta.h[k] = sig(after[k]);
    });
    meta.since = rows.length ? iso(Math.max(0, ms(maxAt) - OVERLAP_MS)) : since;
    saveMeta(meta);
  }

  function syncNow() {
    if (!A.getUser()) return Promise.resolve();
    if (running) {
      again = true;
      return running;
    }
    running = syncOnce()
      .catch(err => {
        console.warn('[말하기 동기화] 실패:', err && (err.message || err));
        schedule(60000);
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

  const onLocalChange = () => {
    if (applying || !A.getUser()) return;
    schedule(3000);
  };
  document.addEventListener('speaking:saved', onLocalChange);
  const hookRubrics = () => {
    if (!R()) return false;
    R().onChange(onLocalChange);
    return true;
  };
  if (!hookRubrics()) document.addEventListener('DOMContentLoaded', hookRubrics);

  let lastUid = null;
  A.onChange(user => {
    const uid = user ? user.id : null;
    if (uid === lastUid) return;
    lastUid = uid;
    if (uid) schedule(800);
  });
  document.addEventListener('DOMContentLoaded', () => {
    if (A.getUser()) {
      lastUid = A.getUser().id;
      schedule(800);
    }
  });
  document.addEventListener('visibilitychange', () => {
    if (!A.getUser()) return;
    if (document.visibilityState === 'visible') schedule(300);
    else if (timer) {
      clearTimeout(timer);
      timer = 0;
      syncNow();
    }
  });

  window.SpeakingSync = { syncNow };
})();
