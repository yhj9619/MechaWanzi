// 단어 공부 공통 엔진 (study/*.html 모든 페이지가 함께 씀) — window.StudyCore
// - 저장: 이 기기 브라우저 localStorage (나중에 로그인하면 Supabase와 동기화)
// - 간격 반복: OttSub 카드 복습과 같은 SM-2 단순화 규칙, 하루는 Anki처럼 새벽 4시에 바뀜
// - 덱 · 카드 · 복습 기록 · 날짜별 공부량, 단어 파일 읽기, CSV/백업 내보내기, 카드 편집 창
(function () {
  'use strict';

  const i18n = window.i18n;
  const t = (key, params) => i18n.t(key, params);
  const uiLang = i18n.getLocale();

  const STORAGE_KEY = 'swz_study_v1';
  const OLD_TRIAL_KEY = 'swz_anki_trial_v1';
  const STORE_VERSION = 1;
  const DAY_MS = 86400000;
  const DAY_ROLLOVER_MS = 4 * 3600000; // 새벽 4시
  const MAX_IMPORT = 5000;
  const MAX_DECK_CARDS = 20000;
  const MATURE_DAYS = 21; // Anki: 간격 21일 이상이면 '익힘(mature)'
  const DEFAULT_PREFS = { theme: 'default', night: false, autoTts: false };
  const DEFAULT_DECK_OPTS = { newLimit: 20, dir: 'fwd' };

  // ===== 예제 덱 (단어 추가 화면에서 내 덱으로 받아 옴) =====
  // m: 뜻 (UI 언어별), et: 예문 해석 (UI 언어별). 화면 언어와 같은 언어의 예제는 숨김
  const SAMPLE_DECKS = [
    {
      id: 'en', lang: 'en', icon: '🗽', hideFor: 'en',
      cards: [
        { w: 'apple', r: '/ˈæp.əl/', m: { ko: '사과', zh: '苹果' }, e: 'I eat an apple every morning.', et: { ko: '나는 매일 아침 사과를 하나 먹는다.', zh: '我每天早上吃一个苹果。' } },
        { w: 'borrow', r: '/ˈbɑːr.oʊ/', m: { ko: '빌리다', zh: '借（入）' }, e: 'Can I borrow your pen?', et: { ko: '펜 좀 빌려도 될까요?', zh: '我可以借用你的笔吗？' } },
        { w: 'decide', r: '/dɪˈsaɪd/', m: { ko: '결정하다', zh: '决定' }, e: 'We decided to stay home.', et: { ko: '우리는 집에 있기로 했다.', zh: '我们决定待在家里。' } },
        { w: 'journey', r: '/ˈdʒɝː.ni/', m: { ko: '여행, 여정', zh: '旅程' }, e: 'The journey took three days.', et: { ko: '그 여정은 사흘이 걸렸다.', zh: '这段旅程花了三天。' } },
        { w: 'improve', r: '/ɪmˈpruːv/', m: { ko: '나아지다, 향상시키다', zh: '改善；提高' }, e: 'Practice will improve your English.', et: { ko: '연습하면 영어 실력이 늘 거야.', zh: '练习会提高你的英语水平。' } },
        { w: 'honest', r: '/ˈɑː.nɪst/', m: { ko: '정직한, 솔직한', zh: '诚实的' }, e: 'She is always honest with me.', et: { ko: '그녀는 나에게 늘 솔직하다.', zh: '她对我总是很诚实。' } },
        { w: 'remember', r: '/rɪˈmem.bɚ/', m: { ko: '기억하다', zh: '记得' }, e: 'I remember your name.', et: { ko: '네 이름 기억해.', zh: '我记得你的名字。' } },
        { w: 'weather', r: '/ˈweð.ɚ/', m: { ko: '날씨', zh: '天气' }, e: 'The weather is nice today.', et: { ko: '오늘은 날씨가 좋다.', zh: '今天天气很好。' } },
        { w: 'explain', r: '/ɪkˈspleɪn/', m: { ko: '설명하다', zh: '解释' }, e: 'Can you explain this word?', et: { ko: '이 단어를 설명해 줄 수 있어요?', zh: '你能解释一下这个词吗？' } },
        { w: 'quiet', r: '/ˈkwaɪ.ət/', m: { ko: '조용한', zh: '安静的' }, e: 'The library is very quiet.', et: { ko: '도서관은 아주 조용하다.', zh: '图书馆里很安静。' } },
      ],
    },
    {
      id: 'ja', lang: 'ja', icon: '🗻',
      cards: [
        { w: '桜', r: 'さくら', m: { ko: '벚꽃', en: 'cherry blossom', zh: '樱花' }, e: '公園の桜がきれいに咲いています。', et: { ko: '공원의 벚꽃이 예쁘게 피어 있어요.', en: 'The cherry blossoms in the park are in full bloom.', zh: '公园里的樱花开得很美。' } },
        { w: '約束', r: 'やくそく', m: { ko: '약속', en: 'promise; plans', zh: '约定' }, e: '友達と約束があります。', et: { ko: '친구와 약속이 있어요.', en: 'I have plans with a friend.', zh: '我和朋友有约。' } },
        { w: '勉強', r: 'べんきょう', m: { ko: '공부', en: 'study', zh: '学习' }, e: '毎日日本語を勉強しています。', et: { ko: '매일 일본어를 공부하고 있어요.', en: 'I study Japanese every day.', zh: '我每天都在学日语。' } },
        { w: '美味しい', r: 'おいしい', m: { ko: '맛있다', en: 'delicious', zh: '好吃' }, e: 'このラーメンは美味しいです。', et: { ko: '이 라멘은 맛있어요.', en: 'This ramen is delicious.', zh: '这碗拉面很好吃。' } },
        { w: '天気', r: 'てんき', m: { ko: '날씨', en: 'weather', zh: '天气' }, e: '今日はいい天気ですね。', et: { ko: '오늘 날씨 좋네요.', en: 'Nice weather today, isn’t it?', zh: '今天天气真好啊。' } },
        { w: '忘れる', r: 'わすれる', m: { ko: '잊다', en: 'to forget', zh: '忘记' }, e: '傘を忘れました。', et: { ko: '우산을 깜빡했어요.', en: 'I forgot my umbrella.', zh: '我忘带伞了。' } },
        { w: '電車', r: 'でんしゃ', m: { ko: '전철, 기차', en: 'train', zh: '电车' }, e: '電車で会社に行きます。', et: { ko: '전철로 회사에 가요.', en: 'I go to work by train.', zh: '我坐电车去公司。' } },
        { w: '楽しい', r: 'たのしい', m: { ko: '즐겁다', en: 'fun; enjoyable', zh: '开心；愉快' }, e: '旅行はとても楽しかったです。', et: { ko: '여행은 정말 즐거웠어요.', en: 'The trip was really fun.', zh: '旅行非常开心。' } },
        { w: '手紙', r: 'てがみ', m: { ko: '편지', en: 'letter', zh: '信' }, e: '母に手紙を書きました。', et: { ko: '엄마에게 편지를 썼어요.', en: 'I wrote a letter to my mother.', zh: '我给妈妈写了一封信。' } },
        { w: '静か', r: 'しずか', m: { ko: '조용함', en: 'quiet', zh: '安静' }, e: '図書館は静かです。', et: { ko: '도서관은 조용해요.', en: 'The library is quiet.', zh: '图书馆很安静。' } },
      ],
    },
    {
      id: 'zh', lang: 'zh', icon: '🐼', hideFor: 'zh',
      cards: [
        { w: '苹果', r: 'píngguǒ', m: { ko: '사과', en: 'apple' }, e: '我每天吃一个苹果。', et: { ko: '나는 매일 사과를 하나 먹어요.', en: 'I eat an apple every day.' } },
        { w: '朋友', r: 'péngyou', m: { ko: '친구', en: 'friend' }, e: '他是我的好朋友。', et: { ko: '그는 나의 좋은 친구예요.', en: 'He is my good friend.' } },
        { w: '学习', r: 'xuéxí', m: { ko: '공부하다', en: 'to study' }, e: '我在学习汉语。', et: { ko: '저는 중국어를 공부하고 있어요.', en: 'I am studying Chinese.' } },
        { w: '喜欢', r: 'xǐhuan', m: { ko: '좋아하다', en: 'to like' }, e: '我喜欢喝茶。', et: { ko: '저는 차 마시는 걸 좋아해요.', en: 'I like drinking tea.' } },
        { w: '天气', r: 'tiānqì', m: { ko: '날씨', en: 'weather' }, e: '今天天气很好。', et: { ko: '오늘 날씨가 아주 좋아요.', en: 'The weather is great today.' } },
        { w: '认识', r: 'rènshi', m: { ko: '(사람을) 알다', en: 'to know (someone)' }, e: '认识你很高兴。', et: { ko: '만나서 반가워요.', en: 'Nice to meet you.' } },
        { w: '漂亮', r: 'piàoliang', m: { ko: '예쁘다', en: 'pretty' }, e: '这件衣服很漂亮。', et: { ko: '이 옷 정말 예뻐요.', en: 'This outfit is really pretty.' } },
        { w: '时间', r: 'shíjiān', m: { ko: '시간', en: 'time' }, e: '你有时间吗？', et: { ko: '시간 있어요?', en: 'Do you have time?' } },
        { w: '飞机', r: 'fēijī', m: { ko: '비행기', en: 'airplane' }, e: '我坐飞机去北京。', et: { ko: '저는 비행기를 타고 베이징에 가요.', en: 'I’m flying to Beijing.' } },
        { w: '休息', r: 'xiūxi', m: { ko: '쉬다', en: 'to rest' }, e: '你累了，休息一下吧。', et: { ko: '피곤하죠, 좀 쉬세요.', en: 'You’re tired — take a rest.' } },
      ],
    },
    {
      id: 'ko', lang: 'ko', icon: '🌺', hideFor: 'ko',
      cards: [
        { w: '사과', r: 'sagwa', m: { en: 'apple', zh: '苹果' }, e: '아침마다 사과를 먹어요.', et: { en: 'I eat an apple every morning.', zh: '我每天早上吃苹果。' } },
        { w: '친구', r: 'chingu', m: { en: 'friend', zh: '朋友' }, e: '친구랑 영화를 봤어요.', et: { en: 'I watched a movie with a friend.', zh: '我和朋友看了电影。' } },
        { w: '공부하다', r: 'gongbuhada', m: { en: 'to study', zh: '学习' }, e: '도서관에서 공부해요.', et: { en: 'I study at the library.', zh: '我在图书馆学习。' } },
        { w: '맛있다', r: 'masitda', m: { en: 'delicious', zh: '好吃' }, e: '이 김치찌개 정말 맛있어요!', et: { en: 'This kimchi stew is really delicious!', zh: '这个泡菜汤真好吃！' } },
        { w: '날씨', r: 'nalssi', m: { en: 'weather', zh: '天气' }, e: '오늘 날씨가 좋네요.', et: { en: 'Nice weather today.', zh: '今天天气真好。' } },
        { w: '고맙다', r: 'gomapda', m: { en: 'to be thankful', zh: '感谢' }, e: '도와줘서 고마워요.', et: { en: 'Thanks for helping me.', zh: '谢谢你帮我。' } },
        { w: '지하철', r: 'jihacheol', m: { en: 'subway', zh: '地铁' }, e: '지하철로 출근해요.', et: { en: 'I commute by subway.', zh: '我坐地铁上班。' } },
        { w: '예쁘다', r: 'yeppeuda', m: { en: 'pretty', zh: '漂亮' }, e: '꽃이 정말 예뻐요.', et: { en: 'The flowers are really pretty.', zh: '花真漂亮。' } },
        { w: '시간', r: 'sigan', m: { en: 'time', zh: '时间' }, e: '내일 시간 있어요?', et: { en: 'Are you free tomorrow?', zh: '你明天有时间吗？' } },
        { w: '쉬다', r: 'swida', m: { en: 'to rest', zh: '休息' }, e: '주말에는 집에서 쉬어요.', et: { en: 'I rest at home on weekends.', zh: '周末我在家休息。' } },
      ],
    },
  ];

  function pickLocalized(map) {
    if (!map) return '';
    return map[uiLang] || map.ko || map.en || map.zh || '';
  }

  function getSampleDecks() {
    return SAMPLE_DECKS.filter(d => d.hideFor !== uiLang).map(d => ({
      id: d.id,
      lang: d.lang,
      icon: d.icon,
      name: t(`study.sample.${d.id}`),
      cards: d.cards.map(c => ({ word: c.w, reading: c.r, meaning: pickLocalized(c.m), example: c.e, exampleTr: pickLocalized(c.et), extras: [] })),
    }));
  }

  // ===== 날짜 (새벽 4시 기준) =====
  function dayStart(ms) {
    const d = new Date(ms - DAY_ROLLOVER_MS);
    d.setHours(0, 0, 0, 0);
    return d.getTime() + DAY_ROLLOVER_MS;
  }

  // 'YYYY-MM-DD' (서버 trial_daily.day 와 같은 모양)
  function dayKey(ms) {
    const d = new Date(ms - DAY_ROLLOVER_MS);
    const p = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  }

  function todayKey() {
    return dayKey(Date.now());
  }

  // ===== 저장 =====
  // { version, prefs, decks: [{ id, name, lang, createdAt, newLimit, dir, cards: [card] }],
  //   srs: { deckId: { cardId | cardId::rev: { r, iv, e, d, t } } },
  //   daily: { deckId: { 'YYYY-MM-DD': { n, c, a, s, b } } } }
  //   r 반복 수 · iv 간격(일) · e 쉬움 정도 · d 다음 복습 시각 · t 누른 시각
  //   n 새로 본 카드 · c 공부한 수 · a '다시' 수 · s 공부 시간(초) · b '+10장 더' 수
  function normalizeCard(c) {
    if (!c || typeof c !== 'object' || !c.word || !c.id) return null;
    return {
      id: String(c.id),
      word: String(c.word),
      reading: String(c.reading || ''),
      meaning: String(c.meaning || ''),
      example: String(c.example || ''),
      exampleTr: String(c.exampleTr || ''),
      extras: Array.isArray(c.extras) ? c.extras.map(String).filter(Boolean) : [],
    };
  }

  // 카드에 보일 것 (덱마다): 앞면에 함께 보일 읽기 · 예문, 뒷면에 보일 읽기 · 예문 · 예문 해석 · 기타 줄
  const DEFAULT_LAYOUT = { fReading: false, fExample: false, bReading: true, bExample: true, bExampleTr: true, bExtras: true };
  function normalizeLayout(l) {
    const src = l && typeof l === 'object' ? l : {};
    const out = {};
    Object.keys(DEFAULT_LAYOUT).forEach(k => {
      out[k] = typeof src[k] === 'boolean' ? src[k] : DEFAULT_LAYOUT[k];
    });
    return out;
  }

  function normalizeDeck(d) {
    if (!d || !d.id || !Array.isArray(d.cards)) return null;
    const limit = Number(d.newLimit);
    return {
      id: String(d.id),
      name: String(d.name || t('study.deck.untitled')).slice(0, 60),
      lang: String(d.lang || 'en'),
      createdAt: Number(d.createdAt) || Date.now(),
      newLimit: Number.isFinite(limit) && limit >= 0 ? limit : DEFAULT_DECK_OPTS.newLimit,
      dir: d.dir === 'rev' ? 'rev' : 'fwd',
      resetAt: Number(d.resetAt) || 0, // 마지막 '기록 초기화' 시각 (다른 기기에도 초기화를 전하는 데 씀)
      layout: normalizeLayout(d.layout),
      cards: d.cards.map(normalizeCard).filter(Boolean),
    };
  }

  function normalizeStore(raw) {
    const s = raw && typeof raw === 'object' ? raw : {};
    s.prefs = Object.assign({}, DEFAULT_PREFS, s.prefs || {});
    s.decks = Array.isArray(s.decks) ? s.decks.map(normalizeDeck).filter(Boolean) : [];
    s.srs = s.srs && typeof s.srs === 'object' ? s.srs : {};
    s.daily = s.daily && typeof s.daily === 'object' ? s.daily : {};
    s.version = STORE_VERSION;
    return s;
  }

  // 예전 'Anki 체험하기'(swz_anki_trial_v1)에 만든 내 단어장과 기록을 옮겨 옴 (예제 단어장 기록은 버림)
  function migrateFromTrial() {
    let old = null;
    try {
      old = JSON.parse(localStorage.getItem(OLD_TRIAL_KEY) || 'null');
    } catch (e) {}
    if (!old || !Array.isArray(old.decks) || !old.decks.length) return null;
    const prefs = old.prefs || {};
    const s = normalizeStore({
      prefs: { theme: prefs.theme, night: prefs.night, autoTts: prefs.autoTts },
      decks: old.decks.map(d => Object.assign({}, d, { newLimit: prefs.newLimit, dir: prefs.dir })),
    });
    s.decks.forEach(deck => {
      const p = old.progress && old.progress[deck.id];
      if (!p) return;
      if (p.srs) s.srs[deck.id] = p.srs;
      if (p.daily && p.daily.day) {
        const [y, m, d] = String(p.daily.day).split('-').map(Number);
        const key = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
        s.daily[deck.id] = { [key]: { n: p.daily.newDone || 0, c: p.daily.done || 0, a: 0, s: 0, b: p.daily.bonusNew || 0 } };
      }
    });
    return s;
  }

  function loadStore() {
    let raw = null;
    try {
      raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    } catch (e) {}
    if (!raw) {
      const migrated = migrateFromTrial();
      if (migrated) {
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(migrated));
        } catch (e) {}
        return migrated;
      }
    }
    return normalizeStore(raw);
  }

  const store = loadStore();
  const listeners = [];

  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
      listeners.forEach(fn => {
        try { fn(); } catch (e) {}
      });
      return true;
    } catch (e) {
      console.warn('localStorage 저장 실패:', e);
      toast(t('study.toast.saveFailed'));
      return false;
    }
  }

  // 다른 탭에서 저장하면 이 탭도 최신으로
  window.addEventListener('storage', e => {
    if (e.key !== STORAGE_KEY) return;
    const fresh = loadStore();
    Object.keys(store).forEach(k => delete store[k]);
    Object.assign(store, fresh);
    listeners.forEach(fn => {
      try { fn(); } catch (err) {}
    });
  });

  function onChange(fn) {
    listeners.push(fn);
  }

  function requestPersistentStorage() {
    try {
      if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
    } catch (e) {}
  }

  // ===== 덱 · 카드 =====
  function newDeckId() {
    return 'u' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }

  function normText(s) {
    return String(s || '').trim().replace(/\s+/g, ' ').toLowerCase();
  }

  // 짧은 해시(FNV-1a): 앞면 글자가 같으면 언제 넣어도 같은 카드 번호 → 다시 넣어도 공부 기록이 이어짐
  function hashStr(str) {
    let h = 0x811c9dc5;
    for (const ch of str) {
      h ^= ch.codePointAt(0);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h.toString(36);
  }

  function findDeck(id) {
    return store.decks.find(d => d.id === id) || null;
  }

  function createDeck(name, lang) {
    const deck = normalizeDeck({ id: newDeckId(), name: String(name || '').trim() || t('study.deck.defaultName', { n: store.decks.length + 1 }), lang: lang || 'en', cards: [] });
    store.decks.push(deck);
    return deck;
  }

  function deleteDeck(id) {
    store.decks = store.decks.filter(d => d.id !== id);
    delete store.srs[id];
    delete store.daily[id];
  }

  // 새 카드들을 덱에 합침: 같은 앞면이면 내용만 바꾸고(기록 유지), 없으면 추가
  function mergeCards(deck, incoming) {
    const byId = new Map(deck.cards.map(c => [c.id, c]));
    const usedThisRound = new Set();
    let added = 0;
    let updated = 0;
    const room = Math.max(0, MAX_DECK_CARDS - deck.cards.length);
    incoming.forEach(raw => {
      const c = normalizeCard(Object.assign({ id: 'tmp' }, raw));
      if (!c) return;
      let id = 'k' + hashStr(normText(c.word));
      // 같은 파일 안에 앞면이 같은 줄이 또 있으면(동음이의어 등) 뜻까지 묶어 다른 카드로
      if (usedThisRound.has(id)) id = 'k' + hashStr(normText(c.word) + '\u0001' + normText(c.meaning));
      if (usedThisRound.has(id)) return;
      usedThisRound.add(id);
      c.id = id;
      if (byId.has(id)) {
        const old = byId.get(id);
        const changed = old.meaning !== c.meaning || old.reading !== c.reading || old.example !== c.example
          || old.exampleTr !== c.exampleTr || old.extras.join('\u0001') !== c.extras.join('\u0001') || old.word !== c.word;
        Object.assign(old, c);
        if (changed) updated += 1;
      } else if (added < room) {
        deck.cards.push(c);
        byId.set(id, c);
        added += 1;
      }
    });
    return { added, updated };
  }

  function deleteCard(deck, cardId) {
    deck.cards = deck.cards.filter(c => c.id !== cardId);
    const srs = store.srs[deck.id];
    if (srs) {
      delete srs[cardId];
      delete srs[cardId + '::rev'];
    }
  }

  function resetCard(deck, cardId) {
    const srs = store.srs[deck.id];
    if (srs) {
      delete srs[cardId];
      delete srs[cardId + '::rev'];
    }
  }

  function resetDeck(deck) {
    deck.resetAt = Date.now();
    delete store.srs[deck.id];
    delete store.daily[deck.id];
  }

  // ===== 복습 기록 =====
  function srsOf(deck) {
    if (!store.srs[deck.id] || typeof store.srs[deck.id] !== 'object') store.srs[deck.id] = {};
    return store.srs[deck.id];
  }

  function srsKey(deck, card) {
    return deck.dir === 'rev' ? `${card.id}::rev` : String(card.id);
  }

  function getRecord(deck, card) {
    const map = store.srs[deck.id];
    return map ? map[srsKey(deck, card)] || null : null;
  }

  // 카드 상태: new 새 카드 · learn 학습 중(방금 틀렸거나 첫 단계) · young 복습(21일 미만) · mature 익힘
  function cardState(rec) {
    if (!rec) return 'new';
    if (!rec.r) return 'learn';
    return rec.iv >= MATURE_DAYS ? 'mature' : 'young';
  }

  function getDaily(deck, key) {
    const k = key || todayKey();
    if (!store.daily[deck.id] || typeof store.daily[deck.id] !== 'object') store.daily[deck.id] = {};
    const map = store.daily[deck.id];
    if (!map[k]) map[k] = { n: 0, c: 0, a: 0, s: 0, b: 0 };
    return map[k];
  }

  function peekDaily(deckId, key) {
    const map = store.daily[deckId];
    return (map && map[key]) || null;
  }

  // SM-2 (OttSub 카드 복습과 같은 규칙). 하루 이상 간격은 Anki처럼 '날짜'로 잡음
  function computeNextSrs(prevRec, rating, at) {
    const now = at || Date.now();
    const prev = prevRec || { r: 0, iv: 0, e: 2.5, d: 0 };
    let ease = prev.e || 2.5;
    let iv = prev.iv || 0;
    let reps = prev.r || 0;
    let ms = 0;
    let days = 0;
    if (rating === 'again') {
      reps = 0;
      iv = 0;
      ease = Math.max(1.3, ease - 0.2);
      ms = 60000;
    } else if (rating === 'hard') {
      if (reps === 0) {
        iv = 0.5;
        ms = 12 * 3600000;
      } else {
        iv = Math.max(1, Math.round(iv * 1.2));
        days = iv;
      }
      ease = Math.max(1.3, ease - 0.15);
      reps += 1;
    } else if (rating === 'good') {
      reps += 1;
      iv = reps === 1 ? 1 : (reps === 2 ? 3 : Math.max(2, Math.round(iv * ease)));
      days = iv;
    } else {
      reps += 1;
      ease = Math.min(3.0, ease + 0.15);
      iv = reps === 1 ? 4 : Math.max(4, Math.round(iv * ease * 1.3));
      days = iv;
    }
    const due = days ? dayStart(now) + days * DAY_MS : now + ms;
    return { record: { r: reps, iv, e: Number(ease.toFixed(2)), d: due, t: now }, ms: days ? days * DAY_MS : ms };
  }

  function formatInterval(ms) {
    const min = Math.max(1, Math.round(ms / 60000));
    if (min < 60) return t('study.unit.min', { n: min });
    const hours = Math.round(ms / 3600000);
    if (hours < 24) return t('study.unit.hour', { n: hours });
    const days = Math.round(ms / DAY_MS);
    if (days < 30) return t('study.unit.day', { n: days });
    const months = days / 30;
    if (months < 12) return t('study.unit.month', { n: Number(months.toFixed(1)) });
    return t('study.unit.year', { n: Number((days / 365).toFixed(1)) });
  }

  // 덱 하나의 오늘 상황 (Anki 덱 목록의 새 · 학습 · 복습 숫자)
  function summarizeDeck(deck, at) {
    const now = at || Date.now();
    const map = store.srs[deck.id] || {};
    const daily = peekDaily(deck.id, dayKey(now)) || { n: 0, c: 0, b: 0, s: 0, a: 0 };
    const limit = Number(deck.newLimit) || 0;
    const remNew = limit > 0 ? Math.max(0, limit + (daily.b || 0) - (daily.n || 0)) : Infinity;
    const learning = [];
    const reviews = [];
    const news = [];
    deck.cards.forEach(card => {
      const rec = map[srsKey(deck, card)];
      if (!rec) news.push(card);
      else if (!rec.d || rec.d <= now) (rec.r === 0 ? learning : reviews).push(card);
    });
    const todayNews = remNew === Infinity ? news : news.slice(0, remNew);
    return {
      learning,
      reviews,
      todayNews,
      unseen: news.length,
      total: deck.cards.length,
      dueCount: learning.length + reviews.length + todayNews.length,
      daily,
    };
  }

  // 다음에 돌아올 카드까지 남은 시간 · 내일 볼 카드 수
  function nextDueInfo(deck) {
    const map = store.srs[deck.id] || {};
    const now = Date.now();
    const tomorrowEnd = dayStart(now) + 2 * DAY_MS;
    let soonest = Infinity;
    let tomorrow = 0;
    deck.cards.forEach(card => {
      const rec = map[srsKey(deck, card)];
      if (rec && rec.d > now) {
        soonest = Math.min(soonest, rec.d);
        if (rec.d < tomorrowEnd) tomorrow += 1;
      }
    });
    return { tomorrow, ms: soonest === Infinity ? 0 : soonest - now };
  }

  // ===== 단어 파일 읽기 (붙여넣기 · CSV · TSV) =====
  const DELIMS = ['\t', ',', ';'];

  function splitLine(lineText, delim) {
    const cells = [];
    let cur = '';
    let inQuote = false;
    for (let i = 0; i < lineText.length; i++) {
      const ch = lineText[i];
      if (inQuote) {
        if (ch === '"' && lineText[i + 1] === '"') {
          cur += '"';
          i += 1;
        } else if (ch === '"') {
          inQuote = false;
        } else {
          cur += ch;
        }
      } else if (ch === '"' && cur.trim() === '') {
        inQuote = true;
        cur = '';
      } else if (ch === delim) {
        cells.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    cells.push(cur.trim());
    return cells;
  }

  function stripHtml(text) {
    const s = String(text || '');
    if (!/[<&]/.test(s)) return s;
    const doc = new DOMParser().parseFromString(s.replace(/<br\s*\/?>/gi, ' / '), 'text/html');
    return (doc.body.textContent || '').replace(/\s+/g, ' ').trim();
  }

  // ===== 가져오기: 줄 나누기 → 칸마다 무엇인지 정하기 → 카드 만들기 =====
  // 칸 역할: word 단어(앞면) · meaning 뜻 · reading 읽기(발음) · example 예문 · exampleTr 예문 해석 · extra 기타 줄 · skip 안 씀
  const COLUMN_ROLES = ['word', 'meaning', 'reading', 'example', 'exampleTr', 'extra', 'skip'];
  const SINGLE_ROLES = ['word', 'meaning', 'reading', 'example', 'exampleTr'];

  // 칸 이름으로 역할 짐작 (AI 단어장 생성기의 열 이름 · 파일 첫 줄의 제목)
  function roleFromName(name) {
    // '[품사]한국어'처럼 앞의 [ ] 안내는 떼고 봄
    const n = String(name || '').replace(/\s+/g, '').replace(/^\[[^\]]*\]/, '').toLowerCase();
    if (!n) return '';
    if (/예문(병음|발음)|품사|유의어|반의어|synonym|antonym|partofspeech|^pos$|^tags?$/.test(n)) return 'extra';
    if (/예문(해석|번역|뜻)|examplet(r|ranslation)|sentencetranslation|例句翻译|例句解释/.test(n)) return 'exampleTr';
    if (/예문|example|sentence|例句/.test(n)) return 'example';
    if (/발음|병음|후리가나|읽기|표기|pinyin|reading|furigana|ipa|pronunciation|拼音|读音/.test(n)) return 'reading';
    if (/한국어|뜻|의미|meaning|back|definition|translation|korean|意思|释义/.test(n)) return 'meaning';
    if (/단어|word|front|vocab|외국어|单词|词语/.test(n)) return 'word';
    const langs = window.LANGUAGES_DATA || [];
    if (langs.some(l => l.id !== 'ko' && (n === String(l.name).replace(/\s+/g, '') || n === String(l.id).toLowerCase()))) return 'word';
    if (/^(영어|일본어|중국어|english|japanese|chinese|英语|日语|中文)$/.test(n)) return 'word';
    return '';
  }

  function parseWordRows(text) {
    let lines = String(text || '').replace(/^﻿/, '').split(/\r\n|\r|\n/);
    // AI 답변의 복사 상자(```csv … ```) 안쪽만 사용
    if (lines.some(l => /^\s*(```|~~~)/.test(l))) {
      const inside = [];
      let open = false;
      lines.forEach(l => {
        if (/^\s*(```|~~~)/.test(l)) open = !open;
        else if (open) inside.push(l);
      });
      if (inside.some(l => l.trim())) lines = inside;
    }
    let declared = '';
    lines = lines.filter(l => {
      const m = l.match(/^#separator:\s*(\w+)/i);
      if (m) declared = { tab: '\t', comma: ',', semicolon: ';' }[m[1].toLowerCase()] || '';
      return l.trim() && !l.startsWith('#');
    });
    if (!lines.length) return { rows: [], header: null, skipped: 0, truncated: 0, width: 0 };

    let delim = declared;
    if (!delim) {
      let best = -1;
      DELIMS.forEach(d => {
        const score = lines.filter(l => splitLine(l, d).length >= 2).length;
        if (score > best) {
          best = score;
          delim = d;
        }
      });
    }

    let rows = [];
    let skipped = 0;
    lines.forEach(l => {
      const cells = splitLine(l, delim).map(stripHtml);
      while (cells.length && cells[cells.length - 1] === '') cells.pop();
      if (cells.filter(Boolean).length < 2) {
        skipped += 1;
        return;
      }
      rows.push(cells);
    });

    // 첫 줄이 '단어, 뜻, 예문' 같은 제목이면 빼고 칸 이름으로 씀
    let header = null;
    if (rows.length > 1 && rows[0].filter(c => roleFromName(c) && c.length <= 20).length >= 2) header = rows.shift();
    const truncated = Math.max(0, rows.length - MAX_IMPORT);
    rows = rows.slice(0, MAX_IMPORT);
    const width = rows.reduce((m, r) => Math.max(m, r.length), header ? header.length : 0);
    return { rows, header, skipped, truncated, width };
  }

  // 칸 내용으로 역할 짐작 (이름을 모를 때). names 가 있으면 이름이 먼저
  function guessColumns(rows, width, names) {
    const sample = rows.slice(0, 40);
    const stat = idx => {
      const cells = sample.map(r => r[idx] || '').filter(Boolean);
      const joined = cells.join('');
      const letters = joined.replace(/[\s\d\p{P}\p{S}]/gu, '');
      const hangul = letters ? (joined.match(/[가-힣]/g) || []).length / letters.length : 0;
      const avgLen = cells.length ? cells.reduce((a, c) => a + c.length, 0) / cells.length : 0;
      const avgWords = cells.length ? cells.reduce((a, c) => a + c.trim().split(/\s+/).length, 0) / cells.length : 0;
      const phonetic = cells.length
        ? cells.filter(c => /^[\/\[].*[\/\]]$/.test(c.trim()) || /[āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]/.test(c) || /^[぀-ヿー\s・]+$/.test(c.trim())).length / cells.length
        : 0;
      return { filled: cells.length, hangul, avgLen, avgWords, phonetic };
    };
    const stats = Array.from({ length: width }, (_, i) => stat(i));
    const roles = Array.from({ length: width }, (_, i) => roleFromName(names && names[i]));
    const taken = r => roles.includes(r);
    // 이름이 겹치면 앞의 칸만 그 역할
    SINGLE_ROLES.forEach(r => {
      let seen = false;
      roles.forEach((v, i) => {
        if (v !== r) return;
        if (seen) roles[i] = 'extra';
        seen = true;
      });
    });
    const free = i => !roles[i] && stats[i].filled;
    const pick = (role, test) => {
      if (taken(role)) return;
      for (let i = 0; i < width; i++) {
        if (free(i) && test(stats[i], i)) {
          roles[i] = role;
          return;
        }
      }
    };
    pick('meaning', (s, i) => i < 3 && s.hangul > 0.5 && s.avgLen <= 30);
    pick('word', s => s.hangul < 0.2);
    pick('reading', s => s.phonetic >= 0.6 && s.avgLen <= 40);
    pick('example', s => s.hangul < 0.3 && (s.avgWords >= 3 || s.avgLen >= 12));
    pick('exampleTr', s => s.hangul > 0.5 && s.avgLen >= 8);
    // 그래도 못 정했으면 앞 칸부터 단어 · 뜻
    if (!taken('word')) {
      const i = roles.findIndex((v, k) => !v && stats[k].filled);
      if (i >= 0) roles[i] = 'word';
    }
    if (!taken('meaning')) {
      const i = roles.findIndex((v, k) => !v && stats[k].filled);
      if (i >= 0) roles[i] = 'meaning';
    }
    return roles.map((v, i) => v || (stats[i].filled ? 'extra' : 'skip'));
  }

  function rowsToCards(rows, roles) {
    const cards = [];
    let skipped = 0;
    rows.forEach(cells => {
      const c = { word: '', reading: '', meaning: '', example: '', exampleTr: '', extras: [] };
      roles.forEach((role, i) => {
        const v = (cells[i] || '').trim();
        if (!v || role === 'skip') return;
        if (role === 'extra') c.extras.push(v);
        else if (!c[role]) c[role] = v;
        else c.extras.push(v);
      });
      if (!c.word || !c.meaning) {
        skipped += 1;
        return;
      }
      c.extras = c.extras.slice(0, 10);
      cards.push(c);
    });
    return { cards, skipped };
  }

  // 한 번에: 칸 짐작까지 해서 카드로 (names: 알고 있는 칸 이름)
  function parseWordText(text, names) {
    const parsed = parseWordRows(text);
    const roles = guessColumns(parsed.rows, parsed.width, names || parsed.header);
    const built = rowsToCards(parsed.rows, roles);
    return { cards: built.cards, skipped: parsed.skipped + built.skipped, truncated: parsed.truncated, roles, swapped: roles[0] === 'meaning' };
  }

  // ===== 파일 내려받기 =====
  function downloadText(content, fileName, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      URL.revokeObjectURL(url);
      a.remove();
    }, 1000);
  }

  function safeFileName(name) {
    return String(name || 'deck').replace(/[\\/:*?"<>|]+/g, '_').trim().slice(0, 40) || 'deck';
  }

  function stamp() {
    const d = new Date();
    const p = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}`;
  }

  // 진짜 Anki에서도 그대로 가져올 수 있는 CSV (UTF-8 BOM + #separator 머리말)
  function exportDeckCsv(deck) {
    const q = v => (/[",\r\n]/.test(v) || v.startsWith('#') ? `"${v.replace(/"/g, '""')}"` : v);
    const rows = deck.cards.map(c => [c.word, c.meaning, c.reading, c.example, c.exampleTr].concat(c.extras).map(q).join(','));
    downloadText('﻿#separator:Comma\n#html:false\n' + rows.join('\n') + '\n', `${safeFileName(deck.name)}.csv`, 'text/csv;charset=utf-8');
  }

  const BACKUP_APP = 'mecha-wanzi-study';

  function exportBackup() {
    const data = { app: BACKUP_APP, version: STORE_VERSION, exportedAt: new Date().toISOString(), data: store };
    downloadText(JSON.stringify(data), `mecha-wanzi-study-backup-${stamp()}.json`, 'application/json');
    toast(t('study.toast.backupSaved'));
  }

  // 백업 파일을 읽어 지금 기록을 통째로 바꿈 (예전 'Anki 체험하기' 백업도 읽음)
  function importBackup(file, done) {
    const reader = new FileReader();
    reader.onload = () => {
      let parsed = null;
      try {
        parsed = JSON.parse(String(reader.result || ''));
      } catch (e) {}
      let restored = null;
      if (parsed && parsed.app === BACKUP_APP && parsed.data && Array.isArray(parsed.data.decks)) {
        restored = normalizeStore(parsed.data);
      } else if (parsed && parsed.app === 'mecha-wanzi-anki-trial' && parsed.data && Array.isArray(parsed.data.decks)) {
        try {
          localStorage.setItem(OLD_TRIAL_KEY, JSON.stringify(parsed.data));
          restored = migrateFromTrial();
        } catch (e) {}
      }
      if (!restored) {
        toast(t('study.toast.backupInvalid'));
        return;
      }
      if (!window.confirm(t('study.confirm.restore', { n: restored.decks.length }))) return;
      Object.keys(store).forEach(k => delete store[k]);
      Object.assign(store, restored);
      save();
      requestPersistentStorage();
      toast(t('study.toast.backupRestored', { n: restored.decks.length }));
      if (done) done();
    };
    reader.readAsText(file, 'utf-8');
  }

  // ===== 언어 =====
  function findLangData(langId) {
    return (window.LANGUAGES_DATA || []).find(l => l.id === langId) || null;
  }

  function langLabel(langId) {
    const l = findLangData(langId);
    if (l) return i18n.langName(l);
    return langId === 'ko' ? t('study.lang.ko') : langId;
  }

  // <select>에 언어 목록 채우기 (주요 언어 먼저)
  function fillLangSelect(select, value) {
    select.innerHTML = '';
    const langs = (window.LANGUAGES_DATA || []).slice();
    langs.sort((a, b) => i18n.langName(a).localeCompare(i18n.langName(b), uiLang));
    const preferred = ['en', 'ja', 'zh', 'ko', 'es', 'fr', 'de', 'vi'];
    const addOpt = (id, parent) => {
      const opt = document.createElement('option');
      opt.value = id;
      opt.textContent = langLabel(id);
      parent.appendChild(opt);
    };
    const major = document.createElement('optgroup');
    major.label = t('combobox.groupMajor');
    preferred.forEach(id => {
      if (id === 'ko' || langs.some(l => l.id === id)) addOpt(id, major);
    });
    const others = document.createElement('optgroup');
    others.label = t('study.add.otherLangs');
    langs.filter(l => !preferred.includes(l.id)).forEach(l => addOpt(l.id, others));
    select.append(major, others);
    select.value = value || 'en';
  }

  // ===== 작은 화면 도우미 =====
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  }

  let toastEl = null;
  let toastTimer = 0;
  function toast(msg) {
    if (!toastEl) {
      toastEl = document.createElement('div');
      toastEl.className = 'sw-toast';
      toastEl.setAttribute('role', 'status');
      toastEl.setAttribute('aria-live', 'polite');
      document.body.appendChild(toastEl);
    }
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2600);
  }

  // 카드 편집 창 (찾아보기 · 복습 화면이 함께 씀)
  // onDone(kind) — kind: 'save' | 'delete' | 'reset'
  function openCardEditor(deck, card, onDone) {
    const prev = document.querySelector('.sw-modal-backdrop');
    if (prev) prev.remove();
    const back = document.createElement('div');
    back.className = 'sw-modal-backdrop';
    const rec = getRecord(deck, card);
    const stateKey = cardState(rec);
    const due = rec && rec.d ? new Date(rec.d).toLocaleDateString(uiLang) : '—';
    back.innerHTML = `
      <div class="sw-modal" role="dialog" aria-modal="true" aria-labelledby="swEditTitle">
        <div class="sw-modal-head">
          <h2 id="swEditTitle">${esc(t('study.edit.title'))}</h2>
          <button type="button" class="sw-icon-btn" data-x aria-label="${esc(t('study.common.close'))}">✕</button>
        </div>
        <div class="sw-modal-body">
          <p class="sw-edit-meta"><span class="sw-state sw-state-${stateKey}">${esc(t('study.state.' + stateKey))}</span>
            ${esc(t('study.edit.deck', { name: deck.name }))} · ${esc(t('study.edit.due', { date: due }))}</p>
          <label class="sw-field"><span>${esc(t('study.field.word'))}</span><input type="text" data-f="word" maxlength="500"></label>
          <label class="sw-field"><span>${esc(t('study.field.reading'))}</span><input type="text" data-f="reading" maxlength="500"></label>
          <label class="sw-field"><span>${esc(t('study.field.meaning'))}</span><textarea data-f="meaning" rows="2" maxlength="2000"></textarea></label>
          <label class="sw-field"><span>${esc(t('study.field.example'))}</span><textarea data-f="example" rows="2" maxlength="2000"></textarea></label>
          <label class="sw-field"><span>${esc(t('study.field.exampleTr'))}</span><textarea data-f="exampleTr" rows="2" maxlength="2000"></textarea></label>
          <label class="sw-field"><span>${esc(t('study.field.extras'))}</span><textarea data-f="extras" rows="2" placeholder="${esc(t('study.field.extrasHint'))}"></textarea></label>
        </div>
        <div class="sw-modal-foot">
          <button type="button" class="sw-btn is-danger-text" data-del>${esc(t('study.edit.delete'))}</button>
          <button type="button" class="sw-btn is-ghost" data-reset ${rec ? '' : 'disabled'}>${esc(t('study.edit.reset'))}</button>
          <span class="sw-grow"></span>
          <button type="button" class="sw-btn is-ghost" data-x>${esc(t('study.common.cancel'))}</button>
          <button type="button" class="sw-btn is-primary" data-save>${esc(t('study.common.save'))}</button>
        </div>
      </div>`;
    document.body.appendChild(back);
    const field = f => back.querySelector(`[data-f="${f}"]`);
    ['word', 'reading', 'meaning', 'example', 'exampleTr'].forEach(f => { field(f).value = card[f] || ''; });
    field('extras').value = card.extras.join('\n');
    const close = () => {
      back.remove();
      document.removeEventListener('keydown', onKey, true);
    };
    const onKey = e => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        close();
      }
    };
    document.addEventListener('keydown', onKey, true);
    back.addEventListener('click', e => {
      if (e.target === back || e.target.closest('[data-x]')) close();
    });
    back.querySelector('[data-save]').addEventListener('click', () => {
      const word = field('word').value.trim();
      if (!word) {
        field('word').focus();
        return;
      }
      card.word = word;
      ['reading', 'meaning', 'example', 'exampleTr'].forEach(f => { card[f] = field(f).value.trim(); });
      card.extras = field('extras').value.split('\n').map(s => s.trim()).filter(Boolean).slice(0, 10);
      save();
      close();
      toast(t('study.toast.cardSaved'));
      if (onDone) onDone('save');
    });
    back.querySelector('[data-del]').addEventListener('click', () => {
      if (!window.confirm(t('study.confirm.deleteCard', { word: card.word }))) return;
      deleteCard(deck, card.id);
      save();
      close();
      toast(t('study.toast.cardDeleted'));
      if (onDone) onDone('delete');
    });
    back.querySelector('[data-reset]').addEventListener('click', () => {
      if (!window.confirm(t('study.confirm.resetCard', { word: card.word }))) return;
      resetCard(deck, card.id);
      save();
      close();
      toast(t('study.toast.cardReset'));
      if (onDone) onDone('reset');
    });
    setTimeout(() => field('word').focus(), 0);
  }

  // 덱 이름 바꾸기 · 지우기 (덱 목록 · 개요 화면)
  function renameDeckPrompt(deck) {
    const name = window.prompt(t('study.deck.renamePrompt'), deck.name);
    if (name === null || !name.trim()) return false;
    deck.name = name.trim().slice(0, 60);
    save();
    return true;
  }

  function deleteDeckConfirm(deck) {
    if (!window.confirm(t('study.confirm.deleteDeck', { name: deck.name, n: deck.cards.length }))) return false;
    deleteDeck(deck.id);
    save();
    toast(t('study.toast.deckDeleted', { name: deck.name }));
    return true;
  }

  window.StudyCore = {
    t, uiLang, store, save, onChange, requestPersistentStorage,
    normalizeCard, normalizeDeck, normalizeLayout, DEFAULT_LAYOUT,
    COLUMN_ROLES, parseWordRows, guessColumns, rowsToCards,
    DAY_MS, MATURE_DAYS, MAX_IMPORT,
    dayStart, dayKey, todayKey,
    getSampleDecks,
    findDeck, createDeck, deleteDeck, mergeCards, deleteCard, resetCard, resetDeck,
    srsOf, srsKey, getRecord, cardState, getDaily, peekDaily,
    computeNextSrs, formatInterval, summarizeDeck, nextDueInfo,
    parseWordText, exportDeckCsv, exportBackup, importBackup,
    findLangData, langLabel, fillLangSelect,
    esc, toast, openCardEditor, renameDeckPrompt, deleteDeckConfirm,
  };
})();
