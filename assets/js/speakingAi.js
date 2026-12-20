// 🎙️ 말하기 시뮬레이터 — 🤖 AI 답변 평가 (aiCore.js · 내 Gemini API 키)
// - 📋 평가 기준: 문제 목록마다 하나 (1단계 카드 아래). 비우면 기본 기준
// - 결과 화면: 받아쓴 답변(STT)을 기준에 맞춰 문항별 점수 · 잘한 점 · 고칠 점 · 빠진 핵심 · 고쳐 쓴 답변
// - 녹음 파일은 보내지 않음. 글만 보내므로 발음 · 억양 · 유창함은 평가하지 않음
// - 평가 기준은 로그인하면 PC · 모바일 동기화 (speakingSync.js, user_texts kind 'speaking_rubric')
(function () {
  'use strict';

  const STORE = 'swz_speaking_ai_v1';
  const HISTORY_MAX = 5;
  const t = (key, params) => (window.i18n ? window.i18n.t(key, params) : key);
  const H = () => window.SpeakingHooks;
  const AI = () => window.SwzAI;

  function esc(s) {
    return String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  // ===== 저장 =====
  function load() {
    let d = null;
    try {
      d = JSON.parse(localStorage.getItem(STORE) || 'null');
    } catch (e) {}
    d = d && typeof d === 'object' ? d : {};
    d.rubrics = d.rubrics && typeof d.rubrics === 'object' ? d.rubrics : {};
    d.history = d.history && typeof d.history === 'object' ? d.history : {};
    return d;
  }

  const data = load();
  const listeners = new Set();
  let applying = false;

  function save() {
    try {
      localStorage.setItem(STORE, JSON.stringify(data));
    } catch (e) {}
    if (!applying) listeners.forEach(fn => {
      try { fn(); } catch (e) {}
    });
  }

  function getRubric(deckId) {
    const r = data.rubrics[deckId];
    return r && typeof r.text === 'string' ? r.text : '';
  }

  function setRubric(deckId, text) {
    const v = String(text || '').slice(0, 20000);
    if (v.trim()) data.rubrics[deckId] = { text: v, at: Date.now() };
    else delete data.rubrics[deckId];
    save();
  }

  function fnv(str) {
    let h = 0x811c9dc5;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h.toString(36);
  }

  // ===== 📋 평가 기준 칸 (1단계 카드 아래) =====
  const DEFAULT_RUBRIC_KEY = 'speaking.ai.defaultRubric';

  function exampleRubric(groupId) {
    return groupId === 'tour' || groupId === 'pred' ? t('speaking.ai.exampleTour') : t('speaking.ai.exampleGeneric');
  }

  let rubricEls = null;

  function buildRubricBox() {
    const anchor = document.getElementById('parsedPreviewList');
    if (!anchor || document.getElementById('aiRubricBox')) return;
    const box = document.createElement('details');
    box.className = 'speaking-ai-rubric';
    box.id = 'aiRubricBox';
    box.innerHTML = `
      <summary><span class="speaking-ai-rubric-title">${esc(t('speaking.ai.rubricTitle'))}</span><span class="speaking-ai-rubric-state" data-state></span></summary>
      <p class="speaking-ai-desc">${esc(t('speaking.ai.rubricDesc'))}</p>
      <textarea class="question-textarea speaking-ai-rubric-input" rows="7" data-input spellcheck="false"></textarea>
      <div class="speaking-ai-rubric-row">
        <button type="button" class="chip-btn" data-example>${esc(t('speaking.ai.rubricExample'))}</button>
        <span class="speaking-ai-saved" data-saved role="status"></span>
      </div>`;
    anchor.insertAdjacentElement('afterend', box);
    rubricEls = {
      box,
      state: box.querySelector('[data-state]'),
      input: box.querySelector('[data-input]'),
      saved: box.querySelector('[data-saved]'),
    };
    rubricEls.input.placeholder = t('speaking.ai.rubricPlaceholder');
    let timer = 0;
    rubricEls.input.addEventListener('input', () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        const deck = H() && H().getActiveDeck();
        if (!deck) return;
        setRubric(deck.id, rubricEls.input.value);
        rubricEls.saved.textContent = t('speaking.ai.rubricSaved');
        renderRubricState();
      }, 500);
    });
    box.querySelector('[data-example]').addEventListener('click', () => {
      const deck = H() && H().getActiveDeck();
      if (!deck) return;
      if (rubricEls.input.value.trim() && !window.confirm(t('speaking.ai.rubricReplace'))) return;
      rubricEls.input.value = exampleRubric(deck.groupId);
      setRubric(deck.id, rubricEls.input.value);
      rubricEls.saved.textContent = t('speaking.ai.rubricSaved');
      renderRubricState();
    });
    syncRubricBox();
  }

  function renderRubricState() {
    if (!rubricEls) return;
    const deck = H() && H().getActiveDeck();
    const has = deck && getRubric(deck.id).trim();
    rubricEls.state.textContent = has ? t('speaking.ai.rubricCustom', { name: deck.name }) : t('speaking.ai.rubricDefault');
    rubricEls.state.classList.toggle('is-set', Boolean(has));
  }

  function syncRubricBox() {
    if (!rubricEls) return;
    const deck = H() && H().getActiveDeck();
    if (!deck) return;
    if (document.activeElement !== rubricEls.input) rubricEls.input.value = getRubric(deck.id);
    rubricEls.saved.textContent = '';
    renderRubricState();
  }

  // ===== 결과 화면: 🤖 AI 평가 =====
  let evalEls = null;
  let lastResult = null;
  const evals = {}; // 문항 번호 → 평가 결과 (이번 결과 화면에서만)

  function buildEvalBox() {
    const card = document.getElementById('resultCard');
    const review = card && card.querySelector('.result-review-box');
    if (!review || document.getElementById('aiEvalBox')) return;
    const box = document.createElement('section');
    box.className = 'speaking-ai-eval';
    box.id = 'aiEvalBox';
    box.innerHTML = `
      <div class="speaking-ai-eval-head">
        <h3 class="result-review-title">${esc(t('speaking.ai.evalTitle'))}</h3>
      </div>
      <p class="speaking-ai-desc">${esc(t('speaking.ai.evalDesc'))}</p>
      <div class="speaking-ai-eval-actions">
        <button type="button" class="btn-start-exam speaking-ai-eval-btn" data-all></button>
        <button type="button" class="chip-btn" data-rubric>${esc(t('speaking.ai.editRubric'))}</button>
      </div>
      <div class="speaking-ai-inline-rubric" data-rubric-panel hidden>
        <p class="speaking-ai-desc">${esc(t('speaking.ai.inlineRubricDesc'))}</p>
        <textarea class="question-textarea speaking-ai-rubric-input" rows="6" data-rubric-input spellcheck="false"></textarea>
        <div class="speaking-ai-rubric-row">
          <button type="button" class="chip-btn" data-rubric-example>${esc(t('speaking.ai.rubricExample'))}</button>
          <span class="speaking-ai-saved" data-rubric-saved role="status"></span>
        </div>
      </div>
      <p class="speaking-ai-msg" data-msg role="status"></p>
      <div class="speaking-ai-overall hidden" data-overall></div>
      <div class="speaking-ai-items" data-items></div>
      <p class="speaking-ai-disclaimer">${esc(t('speaking.ai.disclaimer'))}</p>`;
    review.insertAdjacentElement('afterend', box);
    evalEls = {
      box,
      all: box.querySelector('[data-all]'),
      msg: box.querySelector('[data-msg]'),
      overall: box.querySelector('[data-overall]'),
      items: box.querySelector('[data-items]'),
    };
    evalEls.all.addEventListener('click', () => evaluate(null));
    // 📋 평가 기준 고치기: 결과 화면을 떠나지 않고 여기서 바로 고침 (이번 결과의 문제 목록 기준으로 저장)
    const panel = box.querySelector('[data-rubric-panel]');
    const rInput = box.querySelector('[data-rubric-input]');
    const rSaved = box.querySelector('[data-rubric-saved]');
    const rubricDeckId = () => (lastResult && lastResult.deckId) || (H() && H().getActiveDeck() && H().getActiveDeck().id);
    const saveInline = () => {
      const id = rubricDeckId();
      if (!id) return;
      setRubric(id, rInput.value);
      rSaved.textContent = t('speaking.ai.rubricSaved');
      syncRubricBox();
    };
    rInput.placeholder = t('speaking.ai.rubricPlaceholder');
    let rTimer = 0;
    rInput.addEventListener('input', () => {
      clearTimeout(rTimer);
      rTimer = setTimeout(saveInline, 400);
    });
    rInput.addEventListener('blur', () => {
      clearTimeout(rTimer);
      saveInline();
    });
    box.querySelector('[data-rubric-example]').addEventListener('click', () => {
      if (rInput.value.trim() && !window.confirm(t('speaking.ai.rubricReplace'))) return;
      const deck = H() && H().getActiveDeck();
      rInput.value = exampleRubric(deck ? deck.groupId : '');
      saveInline();
    });
    const rubricBtn = box.querySelector('[data-rubric]');
    rubricBtn.addEventListener('click', () => {
      const open = panel.hidden;
      panel.hidden = !open;
      rubricBtn.setAttribute('aria-expanded', String(open));
      if (open) {
        rInput.value = getRubric(rubricDeckId() || '');
        rSaved.textContent = '';
        rInput.focus();
      }
    });
    evalEls.rubricPanel = panel;
  }

  function answered(result) {
    return result.questions
      .map((q, i) => ({ i, q, text: String(result.transcripts[i] || '').trim() }))
      .filter(x => x.text);
  }

  function onFinished() {
    buildEvalBox();
    if (!evalEls || !H()) return;
    lastResult = H().getExamResult();
    Object.keys(evals).forEach(k => delete evals[k]);
    evalEls.overall.classList.add('hidden');
    evalEls.items.innerHTML = '';
    if (evalEls.rubricPanel) evalEls.rubricPanel.hidden = true;
    evalEls.msg.classList.remove('is-bad');
    const list = answered(lastResult);
    if (!list.length) {
      evalEls.all.hidden = true;
      evalEls.msg.textContent = lastResult.sttOn ? t('speaking.ai.noTranscript') : t('speaking.ai.sttOff');
      return;
    }
    evalEls.all.hidden = false;
    evalEls.all.disabled = false;
    evalEls.all.textContent = t('speaking.ai.evalAll', { n: list.length });
    evalEls.msg.textContent = '';
  }

  // 점수는 꼭 정수(INTEGER)로: 소수(NUMBER)로 두면 모델이 24.0000002384…처럼 숫자를 끝없이 이어 써서
  // 몇 분씩 멈추는 일이 실제로 있었음. 칸을 모두 '꼭 채움'으로 두지 않으면 큰 모델이 점수만 주고 피드백을 비우기도 함
  const ITEM_FIELDS = ['index', 'score', 'criteria', 'strengths', 'improvements', 'missingPoints', 'improvedAnswer', 'sttNote'];
  const ITEM_SCHEMA = {
    type: 'OBJECT',
    properties: {
      index: { type: 'INTEGER' },
      score: { type: 'INTEGER' },
      criteria: {
        type: 'ARRAY',
        items: {
          type: 'OBJECT',
          properties: { name: { type: 'STRING' }, score: { type: 'INTEGER' }, max: { type: 'INTEGER' }, comment: { type: 'STRING' } },
          required: ['name', 'score', 'max', 'comment'],
          propertyOrdering: ['name', 'score', 'max', 'comment'],
        },
      },
      strengths: { type: 'ARRAY', items: { type: 'STRING' } },
      improvements: { type: 'ARRAY', items: { type: 'STRING' } },
      missingPoints: { type: 'ARRAY', items: { type: 'STRING' } },
      improvedAnswer: { type: 'STRING' },
      sttNote: { type: 'STRING' },
    },
    required: ITEM_FIELDS,
    propertyOrdering: ITEM_FIELDS,
  };
  const OVERALL_SCHEMA = { type: 'OBJECT', properties: { score: { type: 'INTEGER' }, summary: { type: 'STRING' } }, required: ['score', 'summary'], propertyOrdering: ['score', 'summary'] };

  function feedbackLang() {
    const loc = window.i18n ? window.i18n.getLocale() : 'ko';
    return { ko: 'Korean', en: 'English', zh: 'Simplified Chinese' }[loc] || 'Korean';
  }

  async function evaluate(onlyIndex) {
    const ai = AI();
    if (!ai || !ai.ready() || !lastResult) return;
    const deck = H().getActiveDeck();
    const rubric = getRubric(lastResult.deckId).trim() || t(DEFAULT_RUBRIC_KEY);
    const list = answered(lastResult).filter(x => onlyIndex === null || x.i === onlyIndex);
    if (!list.length) return;

    const busyBtn = onlyIndex === null ? evalEls.all : evalEls.items.querySelector(`[data-redo="${onlyIndex}"]`);
    const label = busyBtn ? busyBtn.textContent : '';
    if (busyBtn) {
      busyBtn.disabled = true;
      busyBtn.textContent = t('speaking.ai.evaluating');
    }
    // 기다리는 동안 몇 초째인지 보여 줌 (멈춘 건지 알 수 있게)
    const startedAt = Date.now();
    const tick = setInterval(() => {
      if (busyBtn && document.body.contains(busyBtn)) busyBtn.textContent = t('speaking.ai.evaluatingSec', { s: Math.round((Date.now() - startedAt) / 1000) });
    }, 1000);
    evalEls.msg.classList.remove('is-bad');
    evalEls.msg.textContent = onlyIndex === null ? t('speaking.ai.evaluatingLong') : '';

    try {
      const res = await ai.generate({
        system: [
          'You are an experienced, fair oral-exam examiner and speaking coach.',
          `Write all feedback in ${feedbackLang()}.`,
          'The answers are automatic speech-to-text transcripts of spoken answers. They may contain recognition errors, missing punctuation or wrong homophones.',
          'Never penalize likely transcription errors. If a transcript looks garbled, say so briefly in sttNote.',
          'You cannot hear the audio: do NOT judge pronunciation, intonation, accent or fluency. Judge content, structure, accuracy of grammar and vocabulary, relevance and sufficiency only.',
          'Score strictly by the given criteria. The total score is 0-100 (scale the criteria to 100 if their maximums do not add up to 100).',
          'improvedAnswer: a better model answer in the SAME language the candidate answered in, keeping their ideas, suitable to say within the time limit.',
          'Keep each comment short and concrete.',
        ].join('\n'),
        prompt: [
          `Exam / question list: ${deck.name || lastResult.deckId}`,
          '',
          'Evaluation criteria (written by the learner; may also list key points per question):',
          rubric,
          '',
          'Answers to evaluate (JSON):',
          JSON.stringify(list.map(x => ({
            index: x.i + 1,
            question: x.q,
            answerSeconds: Math.round((lastResult.spentMs[x.i] || 0) / 1000),
            timeLimitSeconds: lastResult.answerLimitSec,
            sttLanguage: lastResult.langs[x.i] || '',
            transcript: x.text,
          }))),
          '',
          'Return one item per answer (index = the given index), plus an overall summary.',
        ].join('\n'),
        schema: onlyIndex === null
          ? {
            type: 'OBJECT',
            properties: { items: { type: 'ARRAY', items: ITEM_SCHEMA }, overall: OVERALL_SCHEMA },
            required: ['items', 'overall'],
            propertyOrdering: ['items', 'overall'],
          }
          : { type: 'OBJECT', properties: { items: { type: 'ARRAY', items: ITEM_SCHEMA } }, required: ['items'] },
        // 받은 답이 쓸 만한지 확인: 피드백이 비었거나 한글이 깨져 있으면 다른 모델로 다시 받음
        validate: r => Boolean(r && Array.isArray(r.items) && r.items.length) && !ai.looksGarbled(JSON.stringify(r)),
        temperature: 0.3,
        maxTokens: 8192,
        // 한 모델이 60초 안에 답하지 않으면 다음 모델로 (전체 2분까지)
        fallback: true,
        attemptMs: 60000,
        timeoutMs: 120000,
        onAttempt: (model, n) => {
          if (n > 0) evalEls.msg.textContent = t('speaking.ai.tryOtherModel', { model });
        },
      });
      (res.items || []).forEach(item => {
        const i = Number(item.index) - 1;
        if (i >= 0 && i < lastResult.questions.length) evals[i] = item;
      });
      if (onlyIndex === null && res.overall) renderOverall(res.overall);
      recordHistory(list);
      renderItems();
      evalEls.msg.textContent = '';
    } catch (err) {
      evalEls.msg.textContent = ai.errorMessage(err);
      // 원인을 알 수 있게 오류 종류 · 모델 · Google이 보낸 설명을 작게 덧붙임
      const info = [err && err.code, err && err.model, err && err.detail ? String(err.detail).slice(0, 200) : ''].filter(Boolean).join(' · ');
      if (info) {
        const small = document.createElement('small');
        small.className = 'speaking-ai-err-detail';
        small.textContent = info;
        evalEls.msg.appendChild(small);
      }
      evalEls.msg.classList.add('is-bad');
    } finally {
      clearInterval(tick);
      if (busyBtn && document.body.contains(busyBtn)) {
        busyBtn.disabled = false;
        busyBtn.textContent = onlyIndex === null ? t('speaking.ai.evalAgain') : label;
      }
    }
  }

  function historyKey(question) {
    return fnv(`${lastResult.deckId}|${question}`);
  }

  // 지난 점수를 먼저 읽고(화면에 '지난번'으로 보여 줌) 이번 점수를 쌓음
  const previous = {};
  function recordHistory(list) {
    list.forEach(x => {
      const ev = evals[x.i];
      if (!ev) return;
      const key = historyKey(x.q);
      const arr = Array.isArray(data.history[key]) ? data.history[key] : [];
      previous[x.i] = arr.length ? arr[arr.length - 1] : null;
      arr.push({ at: Date.now(), score: Number(ev.score) || 0 });
      data.history[key] = arr.slice(-HISTORY_MAX);
    });
    // 기록이 너무 많아지지 않게 (질문 500개까지)
    const keys = Object.keys(data.history);
    if (keys.length > 500) {
      keys.sort((a, b) => lastAt(data.history[a]) - lastAt(data.history[b])).slice(0, keys.length - 500).forEach(k => delete data.history[k]);
    }
    applying = true; // 점수 기록은 동기화하지 않음
    save();
    applying = false;
  }

  function lastAt(arr) {
    return Array.isArray(arr) && arr.length ? arr[arr.length - 1].at || 0 : 0;
  }

  function renderOverall(o) {
    evalEls.overall.classList.remove('hidden');
    evalEls.overall.innerHTML = `
      <div class="speaking-ai-total"><span>${esc(t('speaking.ai.overall'))}</span><strong>${esc(o.score)}</strong><small>/ 100</small></div>
      <p>${esc(o.summary || '')}</p>`;
  }

  function scoreClass(score) {
    const n = Number(score) || 0;
    return n >= 80 ? 'is-good' : n >= 60 ? 'is-mid' : 'is-low';
  }

  function renderItems() {
    const list = (arr, cls) => (Array.isArray(arr) && arr.length ? `<ul class="${cls}">${arr.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : '');
    evalEls.items.innerHTML = Object.keys(evals).map(Number).sort((a, b) => a - b).map(i => {
      const ev = evals[i];
      const prev = previous[i];
      const prevHtml = prev ? `<span class="speaking-ai-prev">${esc(t('speaking.ai.prev', { score: prev.score }))}</span>` : '';
      const criteria = Array.isArray(ev.criteria) ? ev.criteria.map(c => {
        const max = Number(c.max) || 0;
        const pct = max ? Math.max(0, Math.min(100, (Number(c.score) / max) * 100)) : 0;
        return `<div class="speaking-ai-crit">
            <div class="speaking-ai-crit-top"><span>${esc(c.name)}</span><b>${esc(c.score)}${max ? ' / ' + esc(max) : ''}</b></div>
            <div class="speaking-ai-crit-bar"><span style="width:${pct}%"></span></div>
            ${c.comment ? `<p>${esc(c.comment)}</p>` : ''}
          </div>`;
      }).join('') : '';
      return `<article class="speaking-ai-item">
          <header>
            <span class="speaking-ai-q">Q${i + 1}. ${esc(lastResult.questions[i])}</span>
            <span class="speaking-ai-score ${scoreClass(ev.score)}">${esc(ev.score)}<small>${esc(t('speaking.ai.points'))}</small></span>
            ${prevHtml}
          </header>
          ${criteria ? `<div class="speaking-ai-crits">${criteria}</div>` : ''}
          ${ev.strengths && ev.strengths.length ? `<h4>${esc(t('speaking.ai.strengths'))}</h4>${list(ev.strengths, 'speaking-ai-good')}` : ''}
          ${ev.improvements && ev.improvements.length ? `<h4>${esc(t('speaking.ai.improvements'))}</h4>${list(ev.improvements, 'speaking-ai-fix')}` : ''}
          ${ev.missingPoints && ev.missingPoints.length ? `<h4>${esc(t('speaking.ai.missing'))}</h4>${list(ev.missingPoints, 'speaking-ai-miss')}` : ''}
          ${ev.improvedAnswer ? `<h4>${esc(t('speaking.ai.improved'))}</h4><blockquote class="speaking-ai-model">${esc(ev.improvedAnswer)}</blockquote>` : ''}
          ${ev.sttNote ? `<p class="speaking-ai-stt">🎤 ${esc(ev.sttNote)}</p>` : ''}
          <div class="speaking-ai-item-actions">
            ${ev.improvedAnswer ? `<button type="button" class="chip-btn" data-copy="${i}">${esc(t('speaking.ai.copy'))}</button>` : ''}
            <button type="button" class="chip-btn" data-redo="${i}">${esc(t('speaking.ai.redo'))}</button>
          </div>
        </article>`;
    }).join('');
    evalEls.items.querySelectorAll('[data-copy]').forEach(b => {
      b.addEventListener('click', () => {
        const ev = evals[Number(b.dataset.copy)];
        if (!ev || !navigator.clipboard) return;
        navigator.clipboard.writeText(ev.improvedAnswer).then(() => {
          b.textContent = t('speaking.ai.copied');
        }).catch(() => {});
      });
    });
    evalEls.items.querySelectorAll('[data-redo]').forEach(b => {
      b.addEventListener('click', () => evaluate(Number(b.dataset.redo)));
    });
  }

  // ===== 시작 =====
  function init() {
    buildRubricBox();
    document.addEventListener('speaking:deckchange', syncRubricBox);
    document.addEventListener('speaking:finished', onFinished);
  }

  window.SpeakingAI = {
    // 동기화(speakingSync.js)용
    getRubrics: () => Object.fromEntries(Object.entries(data.rubrics).map(([k, v]) => [k, v.text])),
    applyRubrics(changes, removed) {
      applying = true;
      Object.keys(changes || {}).forEach(id => {
        data.rubrics[id] = { text: String(changes[id] || ''), at: Date.now() };
      });
      (removed || []).forEach(id => delete data.rubrics[id]);
      save();
      applying = false;
      syncRubricBox();
    },
    onChange: fn => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
