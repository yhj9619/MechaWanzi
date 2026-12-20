// 🤖 AI 기능 공용 모듈 (Google Gemini API · 사용자가 직접 넣은 키)
// - 키는 이 기기(localStorage)에만 저장하고 동기화하지 않음
// - 요청은 브라우저에서 Google로 바로 보냄 (Mecha Wanzi 서버 · Supabase를 거치지 않음)
// - AI 버튼을 처음 누를 때 '입력한 글이 Google로 전송된다'는 안내를 한 번 보여 줌
// - 쓰는 곳: ⚙️ 설정(키 입력) · AI 단어장 생성기(바로 만들기) · 단어 공부(빈 칸 채우기 · 더 알려줘) · 말하기 시뮬레이터(AI 평가)
(function () {
  'use strict';
  if (window.SwzAI) return;

  const KEY_STORE = 'swz_gemini_key';
  const MODEL_STORE = 'swz_gemini_model';
  const CONSENT_STORE = 'swz_ai_consent_v1';
  const API = 'https://generativelanguage.googleapis.com/v1beta';
  // 모델 목록을 못 받았을 때 쓰는 기본값 (Google이 모델 이름을 자주 바꾸므로 보통은 목록에서 자동으로 고름)
  const FALLBACK_MODEL = 'gemini-flash-lite-latest';
  const KEY_PAGE = 'https://aistudio.google.com/app/apikey';

  const t = (key, params) => (window.i18n ? window.i18n.t(key, params) : key);

  function read(k) {
    try {
      return localStorage.getItem(k) || '';
    } catch (e) {
      return '';
    }
  }

  function write(k, v) {
    try {
      if (v) localStorage.setItem(k, v);
      else localStorage.removeItem(k);
      return true;
    } catch (e) {
      return false;
    }
  }

  const listeners = new Set();
  function notify() {
    listeners.forEach(fn => {
      try { fn(); } catch (e) {}
    });
  }

  function getKey() {
    return read(KEY_STORE).trim();
  }

  function setKey(key) {
    const ok = write(KEY_STORE, String(key || '').trim());
    notify();
    return ok;
  }

  function getModel() {
    const m = read(MODEL_STORE);
    // 목록에서 뺀 모델(2.x 등)을 골라 두었던 사람은 목록 맨 위 모델로
    if (m && modelRank(m) < 0) return storedModels()[0] || FALLBACK_MODEL;
    return m || FALLBACK_MODEL;
  }

  function setModel(model) {
    write(MODEL_STORE, model || '');
    notify();
  }

  // ===== 오류 =====
  class AiError extends Error {
    constructor(code, detail) {
      super(code);
      this.code = code;
      this.detail = detail || '';
    }
  }

  function errorMessage(err) {
    const code = err && err.code ? err.code : 'unknown';
    const msg = t('common.ai.err.' + code);
    return msg === 'common.ai.err.' + code ? t('common.ai.err.unknown') : msg;
  }

  async function call(path, init, key) {
    const k = key || getKey();
    if (!k) throw new AiError('noKey');
    let res;
    // 키는 주소(?key=)가 아니라 헤더로 보냄: 주소에 넣으면 개발자 도구 · 오류 기록 등에 키가 그대로 찍힘
    const headers = Object.assign({}, (init && init.headers) || {}, { 'x-goog-api-key': k });
    try {
      res = await fetch(`${API}/${path}`, Object.assign({}, init, { headers }));
    } catch (e) {
      if (e && e.name === 'AbortError') throw new AiError('aborted');
      throw new AiError('network', e && e.message);
    }
    let body = null;
    try {
      body = await res.json();
    } catch (e) {}
    if (!res.ok) {
      const status = body && body.error ? String(body.error.status || '') : '';
      const message = body && body.error ? String(body.error.message || '') : '';
      if (/api key not valid|API_KEY_INVALID/i.test(message) || (res.status === 400 && /key/i.test(message))) throw new AiError('badKey', message);
      if (res.status === 429 || status === 'RESOURCE_EXHAUSTED') throw new AiError('quota', message);
      if (res.status === 403 || status === 'PERMISSION_DENIED') throw new AiError('denied', message);
      if (res.status === 404) throw new AiError('noModel', message);
      if (res.status >= 500 || status === 'UNAVAILABLE') throw new AiError('busy', message);
      throw new AiError('unknown', message || String(res.status));
    }
    return body;
  }

  // ===== 모델 고르기 =====
  // 실제 무료 키로 재 본 결과(2026-12): lite 모델은 평가 한 번에 2~3초, 큰 flash 모델은 20초~1분 넘게 걸리거나 멈췄고
  // 무료 한도도 큰 모델은 하루 20번뿐이었음. 그래서 정식 lite 모델을 먼저, 그다음 정식 flash, preview는 맨 뒤
  const MODELS_STORE = 'swz_gemini_models';
  const RANK_VER_STORE = 'swz_gemini_rank_v';
  const RANK_VER = '3';

  // 모델 종류 (설정 화면의 순서 · 설명에 씀)
  //  lite: 정식 lite · liteLatest: lite 자동 최신 · flash: 정식 큰 모델 · flashLatest: 큰 모델 자동 최신
  //  preview: 미리보기 · legacy: 2.x 이하 → 새 키에서 '쓸 수 없음' 오류가 나서 목록에서 아예 뺌
  function modelKind(name) {
    const n = String(name).replace(/^models\//, '');
    const v = parseFloat((n.match(/gemini-(\d+(?:\.\d+)?)/) || [])[1] || '0');
    if (/preview|exp/.test(n)) return 'preview';
    if (/latest/.test(n)) return /lite/.test(n) ? 'liteLatest' : 'flashLatest';
    if (v && v < 3) return 'legacy';
    return /lite/.test(n) ? 'lite' : 'flash';
  }

  // 알맞은 순서: 정식 lite(새 버전 먼저) → lite 자동 최신 → 정식 큰 모델 → 큰 모델 자동 최신 → 미리보기
  const KIND_BASE = { lite: 6000, liteLatest: 5000, flash: 4000, flashLatest: 3000, preview: 2000 };
  function modelRank(name) {
    const n = String(name).replace(/^models\//, '');
    if (!/^gemini-/.test(n) || !/flash/.test(n)) return -1;
    if (/(image|tts|audio|live|embedding|thinking|8b|omni)/.test(n)) return -1;
    const v = parseFloat((n.match(/gemini-(\d+(?:\.\d+)?)/) || [])[1] || '0');
    if (!v && !/latest/.test(n)) return -1;
    if (modelKind(n) === 'legacy') return -1;
    return KIND_BASE[modelKind(n)] + v * 100 + (/lite/.test(n) ? 10 : 0);
  }

  async function listModels(key) {
    const body = await call('models?pageSize=200', { method: 'GET' }, key);
    return (body.models || [])
      .filter(m => (m.supportedGenerationMethods || []).includes('generateContent'))
      .map(m => String(m.name).replace(/^models\//, ''))
      .filter(n => modelRank(n) >= 0)
      .sort((a, b) => modelRank(b) - modelRank(a));
  }

  function storedModels() {
    try {
      const list = JSON.parse(read(MODELS_STORE) || '[]');
      // 저장된 목록도 늘 지금 기준의 순서로
      return Array.isArray(list) ? list.filter(n => typeof n === 'string' && modelRank(n) >= 0).sort((a, b) => modelRank(b) - modelRank(a)) : [];
    } catch (e) {
      return [];
    }
  }

  function saveModels(models) {
    write(MODELS_STORE, JSON.stringify(models.slice(0, 20)));
    write(RANK_VER_STORE, RANK_VER);
  }

  // 키 확인 + 모델 자동 선택. 성공하면 키 · 모델을 저장
  async function connect(key) {
    const models = await listModels(key);
    setKey(key);
    saveModels(models);
    const keep = read(MODEL_STORE);
    setModel(models.includes(keep) ? keep : (models[0] || FALLBACK_MODEL));
    return models;
  }

  // 예전 방식으로 고른 모델(preview 우선)을 쓰던 사람은 한 번 다시 고름. 실패해도 그대로 진행
  let refreshing = null;
  function refreshModels(force) {
    if (!force && read(RANK_VER_STORE) === RANK_VER && storedModels().length) return Promise.resolve();
    if (!refreshing) {
      refreshing = listModels().then(models => {
        if (!models.length) return;
        const cur = read(MODEL_STORE);
        saveModels(models);
        // 고르는 기준이 바뀌었으면 한 번 새 추천 모델로 (그 뒤로는 사용자가 고른 대로)
        setModel(models[0]);
        if (cur && cur !== models[0]) console.info('[SwzAI] model', cur, '->', models[0]);
      }).catch(() => {}).then(() => {
        refreshing = null;
      });
    }
    return refreshing;
  }

  // ===== 생성 =====
  // opts: { prompt, system, schema(선택: 있으면 JSON으로 받음), temperature, signal,
  //         timeoutMs(기본 180초: 넘으면 'timeout' 오류), fast(true면 모델의 '생각' 단계를 줄여 빠르게), maxTokens(답 길이 상한),
  //         fallback(true면 느리거나 실패할 때 다른 모델로 다시: 최대 3개 모델, 모델마다 attemptMs), attemptMs, onAttempt(model, n),
  //         validate(result → true/false: false면 그 답을 버리고 다른 모델로) }
  const DEFAULT_TIMEOUT_MS = 180000;
  // 이런 오류면 다른 모델로 바꿔 볼 만함 (키 · 권한 · 차단 · 네트워크 문제는 모델을 바꿔도 같음)
  const RETRY_OTHER_MODEL = ['timeout', 'busy', 'quota', 'noModel', 'tooLong', 'badJson', 'empty', 'garbled'];

  // '생각' 줄이기: gemini-2.5만 확실히 빨라짐. 3.x에 thinkingLevel 'low'를 주면 오히려 2분 넘게 멈추는 일이 있어 넣지 않음
  function fastThinking(model) {
    if (/^gemini-2\.5-flash/.test(model)) return { thinkingBudget: 0 };
    return null;
  }

  // 한글이 깨졌는지: 정상 한국어는 거의 다 KS X 1001 상용 한글 2,350자 안에 들어감.
  // 모델이 가끔 '관긝들엕', '로섒'처럼 거의 안 쓰는 글자로 바꿔 쓰는 일이 있어 그런 글자가 2개 넘으면 깨진 것으로 봄
  let commonHangul = null;
  function looksGarbled(text) {
    const str = String(text || '');
    if (!/[\uAC00-\uD7A3]/.test(str)) return false;
    if (!commonHangul) {
      try {
        const dec = new TextDecoder('euc-kr');
        const set = new Set();
        for (let a = 0xb0; a <= 0xc8; a++) {
          for (let b = 0xa1; b <= 0xfe; b++) set.add(dec.decode(new Uint8Array([a, b])));
        }
        commonHangul = set.size > 2000 ? set : new Set();
      } catch (e) {
        commonHangul = new Set();
      }
    }
    if (!commonHangul.size) return false;
    let rare = 0;
    for (const ch of str) {
      if (ch >= '\uAC00' && ch <= '\uD7A3' && !commonHangul.has(ch) && ++rare > 2) return true;
    }
    return false;
  }

  async function callWithTimeout(path, body, o, ms) {
    const ctrl = new AbortController();
    let timedOut = false;
    const onAbort = () => ctrl.abort();
    if (o.signal) {
      if (o.signal.aborted) ctrl.abort();
      else o.signal.addEventListener('abort', onAbort);
    }
    const timer = setTimeout(() => {
      timedOut = true;
      ctrl.abort();
    }, ms);
    try {
      return await call(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: ctrl.signal });
    } catch (err) {
      if (timedOut && err.code === 'aborted') throw new AiError('timeout');
      throw err;
    } finally {
      clearTimeout(timer);
      if (o.signal) o.signal.removeEventListener('abort', onAbort);
    }
  }

  // 모델 하나로 한 번 해 봄 (붐빔이면 같은 모델로 한 번 더)
  async function generateWith(model, o, ms) {
    const body = {
      contents: [{ role: 'user', parts: [{ text: String(o.prompt || '') }] }],
      generationConfig: { temperature: o.temperature === undefined ? 0.4 : o.temperature },
    };
    if (o.system) body.systemInstruction = { parts: [{ text: String(o.system) }] };
    if (o.schema) {
      body.generationConfig.responseMimeType = 'application/json';
      body.generationConfig.responseSchema = o.schema;
    }
    // 답 길이 상한: JSON 답을 끝없이 이어 쓰는 경우가 있어 막아 둠 ('생각' 토큰도 여기에 포함될 수 있음)
    if (o.maxTokens) body.generationConfig.maxOutputTokens = o.maxTokens;
    const thinking = o.fast ? fastThinking(model) : null;
    if (thinking) body.generationConfig.thinkingConfig = thinking;
    const path = `models/${encodeURIComponent(model)}:generateContent`;
    let data;
    const started = Date.now();
    const log = (what, extra) => {
      // 느릴 때 원인을 찾을 수 있게 개발자 도구(콘솔)에 남김 (키 · 내용은 남기지 않음)
      try {
        console.info('[SwzAI]', model, `${((Date.now() - started) / 1000).toFixed(1)}s`, what, extra || '');
      } catch (e) {}
    };
    try {
      try {
        data = await callWithTimeout(path, body, o, ms);
      } catch (err) {
        if (thinking && err.code === 'unknown' && /think/i.test(err.detail)) {
          // 이 모델이 '생각' 설정을 안 받으면 빼고 다시
          delete body.generationConfig.thinkingConfig;
          data = await callWithTimeout(path, body, o, ms);
        } else if (err.code === 'busy' && !o.fallback && Date.now() - started < ms / 2) {
          // 잠깐 붐빌 때는 한 번만 다시 (다른 모델로 넘어갈 수 있으면 기다리지 않고 바로 넘어감)
          await new Promise(r => setTimeout(r, 2000));
          data = await callWithTimeout(path, body, o, Math.max(5000, ms - (Date.now() - started)));
        } else throw err;
      }
    } catch (err) {
      log('error:' + err.code, err.detail);
      err.model = model;
      throw err;
    }
    const cand = data && data.candidates && data.candidates[0];
    const u = (data && data.usageMetadata) || {};
    log(cand ? cand.finishReason : 'no-candidate', { prompt: u.promptTokenCount, output: u.candidatesTokenCount, thinking: u.thoughtsTokenCount });
    const fail = code => Object.assign(new AiError(code, cand ? 'finishReason=' + cand.finishReason : ''), { model });
    if (!cand) throw fail(data && data.promptFeedback && data.promptFeedback.blockReason ? 'blocked' : 'empty');
    if (cand.finishReason === 'SAFETY' || cand.finishReason === 'PROHIBITED_CONTENT') throw fail('blocked');
    const text = ((cand.content && cand.content.parts) || []).map(p => p.text || '').join('').trim();
    if (!text) throw fail(cand.finishReason === 'MAX_TOKENS' ? 'tooLong' : 'empty');
    let result = text;
    if (o.schema) {
      try {
        result = JSON.parse(text);
      } catch (e) {
        const m = text.match(/[[{][\s\S]*[\]}]/);
        result = undefined;
        if (m) {
          try {
            result = JSON.parse(m[0]);
          } catch (e2) {}
        }
        if (result === undefined) throw fail(cand.finishReason === 'MAX_TOKENS' ? 'tooLong' : 'badJson');
      }
    }
    // 부른 쪽이 준 확인 함수가 false면 (빈 답 · 깨진 글자 등) 다른 모델로 다시 받을 수 있게 오류로
    if (typeof o.validate === 'function' && !o.validate(result)) {
      log('rejected by validate');
      throw fail(looksGarbled(typeof result === 'string' ? result : JSON.stringify(result)) ? 'garbled' : 'empty');
    }
    return result;
  }

  async function generate(opts) {
    const o = opts || {};
    await refreshModels();
    const first = getModel();
    const total = o.timeoutMs || DEFAULT_TIMEOUT_MS;
    if (!o.fallback) return generateWith(first, o, total);

    const models = [first].concat(storedModels().filter(m => m !== first)).slice(0, 3);
    const deadline = Date.now() + total;
    let lastErr = null;
    for (let n = 0; n < models.length; n++) {
      const left = deadline - Date.now();
      if (left < 5000) break;
      if (typeof o.onAttempt === 'function') {
        try {
          o.onAttempt(models[n], n);
        } catch (e) {}
      }
      try {
        return await generateWith(models[n], o, Math.min(o.attemptMs || total, left));
      } catch (err) {
        lastErr = err;
        if (!RETRY_OTHER_MODEL.includes(err.code)) throw err;
      }
    }
    throw lastErr || new AiError('timeout');
  }

  // ===== 처음 쓸 때 안내 (한 번만) =====
  function ensureConsent() {
    if (read(CONSENT_STORE)) return true;
    const ok = window.confirm(t('common.ai.consent'));
    if (ok) write(CONSENT_STORE, String(Date.now()));
    return ok;
  }

  // 키가 없으면 안내하고 ⚙️ 설정의 AI 칸을 열어 줌. 쓸 준비가 됐으면 true
  function ready() {
    if (!getKey()) {
      window.alert(t('common.ai.needKey'));
      openSettings();
      return false;
    }
    return ensureConsent();
  }

  function openSettings() {
    // 누른 클릭이 끝난 뒤에 엶 (메뉴 바깥 클릭으로 닫히는 처리와 겹치지 않게)
    setTimeout(() => {
      const nav = document.querySelector('.site-nav');
      if (nav && typeof nav._swzOpenSettings === 'function' && getComputedStyle(nav).display !== 'none') {
        nav._swzOpenSettings('ai');
      } else {
        window.alert(t('common.ai.whereSettings'));
      }
    }, 0);
  }

  window.SwzAI = {
    KEY_PAGE,
    getKey, setKey, hasKey: () => Boolean(getKey()),
    getModel, setModel, listModels, connect,
    getModels: storedModels, refreshModels: () => refreshModels(true), modelKind,
    generate, errorMessage, ensureConsent, ready, openSettings, looksGarbled,
    onChange: fn => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };

  // 다른 탭에서 키를 바꿨을 때
  window.addEventListener('storage', e => {
    if (e.key === KEY_STORE || e.key === MODEL_STORE) notify();
  });
})();
