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
  const FALLBACK_MODEL = 'gemini-2.5-flash';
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
    return read(MODEL_STORE) || FALLBACK_MODEL;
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
    const sep = path.includes('?') ? '&' : '?';
    let res;
    try {
      res = await fetch(`${API}/${path}${sep}key=${encodeURIComponent(k)}`, init);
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

  // ===== 모델 고르기: 쓸 수 있는 모델 중 빠르고 무료 한도가 넉넉한 flash 계열의 가장 새 버전 =====
  function modelRank(name) {
    const n = name.replace(/^models\//, '');
    if (!/^gemini-/.test(n) || !/flash/.test(n)) return -1;
    if (/(image|tts|audio|live|embedding|thinking|exp|8b)/.test(n)) return -1;
    const v = parseFloat((n.match(/gemini-(\d+(?:\.\d+)?)/) || [])[1] || '0');
    let score = v * 100;
    if (/lite/.test(n)) score -= 30;
    if (/preview/.test(n)) score -= 15;
    if (/latest/.test(n)) score -= 5;
    return score;
  }

  async function listModels(key) {
    const body = await call('models?pageSize=200', { method: 'GET' }, key);
    return (body.models || [])
      .filter(m => (m.supportedGenerationMethods || []).includes('generateContent'))
      .map(m => String(m.name).replace(/^models\//, ''))
      .filter(n => modelRank(n) >= 0)
      .sort((a, b) => modelRank(b) - modelRank(a));
  }

  // 키 확인 + 모델 자동 선택. 성공하면 키 · 모델을 저장
  async function connect(key) {
    const models = await listModels(key);
    setKey(key);
    const keep = read(MODEL_STORE);
    setModel(models.includes(keep) ? keep : (models[0] || FALLBACK_MODEL));
    return models;
  }

  // ===== 생성 =====
  // opts: { prompt, system, schema(선택: 있으면 JSON으로 받음), temperature, signal,
  //         timeoutMs(기본 180초: 넘으면 'timeout' 오류), fast(true면 모델의 '생각' 단계를 줄여 빠르게) }
  const DEFAULT_TIMEOUT_MS = 180000;

  // 모델마다 '생각' 줄이는 설정 이름이 다름. 모르는 모델이면 아무것도 안 넣음
  function fastThinking(model) {
    if (/^gemini-2\.5-flash/.test(model)) return { thinkingBudget: 0 };
    if (/^gemini-[3-9]/.test(model)) return { thinkingLevel: 'low' };
    return null;
  }

  async function callWithTimeout(path, body, o) {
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
    }, o.timeoutMs || DEFAULT_TIMEOUT_MS);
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

  async function generate(opts) {
    const o = opts || {};
    const model = getModel();
    const body = {
      contents: [{ role: 'user', parts: [{ text: String(o.prompt || '') }] }],
      generationConfig: { temperature: o.temperature === undefined ? 0.4 : o.temperature },
    };
    if (o.system) body.systemInstruction = { parts: [{ text: String(o.system) }] };
    if (o.schema) {
      body.generationConfig.responseMimeType = 'application/json';
      body.generationConfig.responseSchema = o.schema;
    }
    const thinking = o.fast ? fastThinking(model) : null;
    if (thinking) body.generationConfig.thinkingConfig = thinking;
    const path = `models/${encodeURIComponent(model)}:generateContent`;
    let data;
    try {
      data = await callWithTimeout(path, body, o);
    } catch (err) {
      if (thinking && err.code === 'unknown' && /think/i.test(err.detail)) {
        // 이 모델이 '생각' 설정을 안 받으면 빼고 다시
        delete body.generationConfig.thinkingConfig;
        data = await callWithTimeout(path, body, o);
      } else if (err.code === 'busy') {
        // 잠깐 붐빌 때는 한 번만 다시
        await new Promise(r => setTimeout(r, 2000));
        data = await callWithTimeout(path, body, o);
      } else throw err;
    }
    const cand = data && data.candidates && data.candidates[0];
    if (!cand) throw new AiError(data && data.promptFeedback && data.promptFeedback.blockReason ? 'blocked' : 'empty');
    if (cand.finishReason === 'SAFETY' || cand.finishReason === 'PROHIBITED_CONTENT') throw new AiError('blocked');
    const text = ((cand.content && cand.content.parts) || []).map(p => p.text || '').join('').trim();
    if (!text) throw new AiError(cand.finishReason === 'MAX_TOKENS' ? 'tooLong' : 'empty');
    if (!o.schema) return text;
    try {
      return JSON.parse(text);
    } catch (e) {
      const m = text.match(/[[{][\s\S]*[\]}]/);
      if (m) {
        try {
          return JSON.parse(m[0]);
        } catch (e2) {}
      }
      throw new AiError(cand.finishReason === 'MAX_TOKENS' ? 'tooLong' : 'badJson');
    }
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
    generate, errorMessage, ensureConsent, ready, openSettings,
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
