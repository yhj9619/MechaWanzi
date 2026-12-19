// 📚 단어 공부 — 🤖 AI 기능 (aiCore.js · 내 Gemini API 키)
// - 빈 칸 채우기: 덱에서 읽기 · 예문 · 예문 해석이 빈 카드를 묶어서 채움 (덱 화면)
// - 더 알려줘: 복습 중 카드 뒷면에서 뉘앙스 · 비슷한 말 · 예문 보기 (같은 단어는 기기에 저장해 다시 요청하지 않음)
(function () {
  'use strict';

  const C = window.StudyCore;
  if (!C) return;
  const { t, esc } = C;

  const FILL_BATCH = 25;
  const EXPLAIN_CACHE = 'swz_study_ai_explain_v1';
  const EXPLAIN_CACHE_MAX = 300;
  const FILL_FIELDS = ['reading', 'example', 'exampleTr'];

  const AI = () => window.SwzAI;

  // 설명을 쓸 언어 = 화면 언어
  function explainLang() {
    const loc = window.i18n ? window.i18n.getLocale() : 'ko';
    return { ko: 'Korean', en: 'English', zh: 'Simplified Chinese' }[loc] || 'Korean';
  }

  function deckLangName(deck) {
    const data = C.findLangData(deck.lang);
    return data && data.name ? `${data.name} (${deck.lang})` : deck.lang;
  }

  // 읽기 칸에 무엇을 넣을지 (언어마다)
  function readingRule(lang) {
    if (lang === 'en') return 'IPA between slashes, e.g. /ˈæp.əl/';
    if (lang === 'ja') return 'the reading in hiragana only, e.g. たべる';
    if (lang === 'zh') return 'Hanyu Pinyin with tone marks, e.g. píngguǒ';
    if (lang === 'ko') return 'leave empty';
    return 'a simple pronunciation guide (romanization or IPA)';
  }

  // ===== 작은 창 =====
  function openModal(title) {
    const prev = document.querySelector('.sw-modal-backdrop');
    if (prev) prev.remove();
    const back = document.createElement('div');
    back.className = 'sw-modal-backdrop';
    back.innerHTML = `
      <div class="sw-modal sw-ai-modal" role="dialog" aria-modal="true" aria-labelledby="swAiTitle">
        <div class="sw-modal-head">
          <h2 id="swAiTitle">${esc(title)}</h2>
          <button type="button" class="sw-icon-btn" data-x aria-label="${esc(t('study.common.close'))}">✕</button>
        </div>
        <div class="sw-modal-body" data-body></div>
        <div class="sw-modal-foot" data-foot></div>
      </div>`;
    document.body.appendChild(back);
    const handlers = [];
    const close = () => {
      back.remove();
      document.removeEventListener('keydown', onKey, true);
      handlers.forEach(fn => {
        try { fn(); } catch (e) {}
      });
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
    return {
      body: back.querySelector('[data-body]'),
      foot: back.querySelector('[data-foot]'),
      close,
      onClose: fn => handlers.push(fn),
      isOpen: () => document.body.contains(back),
    };
  }

  function button(label, cls) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'sw-btn ' + (cls || '');
    b.textContent = label;
    return b;
  }

  // ===== 빈 칸 채우기 =====
  function missing(card, fields) {
    return fields.filter(f => !String(card[f] || '').trim());
  }

  function fillBlanks(deck, onDone) {
    const m = openModal(t('study.ai.fillTitle'));
    const chosen = new Set(deck.lang === 'ko' ? ['example', 'exampleTr'] : FILL_FIELDS);
    let controller = null;
    let running = false;

    const countTargets = () => deck.cards.filter(c => missing(c, [...chosen]).length).length;

    const renderSetup = () => {
      m.body.innerHTML = `
        <p class="sw-note">${esc(t('study.ai.fillDesc', { lang: C.langLabel(deck.lang) }))}</p>
        <div class="sw-chips sw-ai-fields">
          ${FILL_FIELDS.map(f => `<button type="button" class="sw-chip${chosen.has(f) ? ' is-on' : ''}" data-f="${f}" aria-pressed="${chosen.has(f)}">${esc(t('study.ai.field.' + f))}</button>`).join('')}
        </div>
        <p class="sw-ai-count" data-count></p>
        <div class="sw-ai-progress hidden" data-progress><div class="sw-ai-bar"><span data-bar></span></div><p data-ptext></p></div>
        <p class="sw-ai-msg" data-msg role="status"></p>`;
      m.body.querySelectorAll('[data-f]').forEach(chip => {
        chip.addEventListener('click', () => {
          if (running) return;
          const f = chip.dataset.f;
          if (chosen.has(f)) chosen.delete(f);
          else chosen.add(f);
          renderSetup();
        });
      });
      const n = countTargets();
      m.body.querySelector('[data-count]').textContent = chosen.size
        ? (n ? t('study.ai.fillCount', { n, batches: Math.ceil(n / FILL_BATCH) }) : t('study.ai.fillNone'))
        : t('study.ai.fillPick');
      m.foot.innerHTML = '';
      const cancel = button(t('study.common.close'), 'is-ghost');
      cancel.addEventListener('click', () => m.close());
      const start = button(t('study.ai.fillStart'), 'is-primary');
      start.disabled = !n || !chosen.size;
      start.addEventListener('click', () => run());
      const grow = document.createElement('span');
      grow.className = 'sw-grow';
      m.foot.append(grow, cancel, start);
    };

    async function run() {
      const ai = AI();
      if (!ai || !ai.ready()) return;
      const fields = [...chosen];
      const targets = deck.cards.filter(c => missing(c, fields).length);
      if (!targets.length) return;
      running = true;
      controller = new AbortController();
      const progress = m.body.querySelector('[data-progress]');
      const bar = m.body.querySelector('[data-bar]');
      const ptext = m.body.querySelector('[data-ptext]');
      const msg = m.body.querySelector('[data-msg]');
      progress.classList.remove('hidden');
      msg.textContent = '';
      msg.classList.remove('is-bad');
      m.foot.innerHTML = '';
      const stop = button(t('study.ai.stop'), 'is-ghost');
      stop.addEventListener('click', () => controller && controller.abort());
      const grow = document.createElement('span');
      grow.className = 'sw-grow';
      m.foot.append(grow, stop);

      let done = 0;
      let filled = 0;
      const show = () => {
        bar.style.width = `${Math.round((done / targets.length) * 100)}%`;
        ptext.textContent = t('study.ai.fillProgress', { done, total: targets.length });
      };
      show();
      let error = null;
      for (let i = 0; i < targets.length; i += FILL_BATCH) {
        if (!m.isOpen()) break;
        const batch = targets.slice(i, i + FILL_BATCH);
        try {
          const rows = await ai.generate({
            system: `You create vocabulary flashcards for learners of ${deckLangName(deck)}. Be accurate and natural. Never invent meanings: always use the given meaning.`,
            prompt: [
              `For each card below, fill ONLY these fields: ${fields.join(', ')}.`,
              fields.includes('reading') ? `- reading: ${readingRule(deck.lang)}.` : '',
              fields.includes('example') ? `- example: one short, natural sentence (max 15 words) in ${deckLangName(deck)} that uses the word in the given meaning. If the card already has an example, return it unchanged.` : '',
              fields.includes('exampleTr') ? '- exampleTr: a natural translation of the example sentence into the same language as the card\'s "meaning" field.' : '',
              'Return one object per card with the same id. Use an empty string for any field you were not asked to fill.',
              '',
              JSON.stringify(batch.map(c => ({ id: c.id, word: c.word, meaning: c.meaning, reading: c.reading || '', example: c.example || '' }))),
            ].filter(Boolean).join('\n'),
            schema: {
              type: 'ARRAY',
              items: {
                type: 'OBJECT',
                properties: { id: { type: 'STRING' }, reading: { type: 'STRING' }, example: { type: 'STRING' }, exampleTr: { type: 'STRING' } },
                required: ['id'],
              },
            },
            temperature: 0.3,
            signal: controller.signal,
          });
          const byId = new Map((Array.isArray(rows) ? rows : []).map(r => [String(r.id), r]));
          batch.forEach(card => {
            const r = byId.get(card.id);
            if (!r) return;
            let changed = false;
            missing(card, fields).forEach(f => {
              const v = String(r[f] || '').trim().slice(0, 2000);
              if (v) {
                card[f] = v;
                changed = true;
              }
            });
            if (changed) filled += 1;
          });
          C.save();
        } catch (err) {
          error = err;
          break;
        }
        done = Math.min(targets.length, i + batch.length);
        show();
      }
      running = false;
      controller = null;
      if (!m.isOpen()) return;
      if (error) {
        msg.textContent = ai.errorMessage(error) + (filled ? ' ' + t('study.ai.fillPartial', { n: filled }) : '');
        msg.classList.add('is-bad');
      } else {
        msg.textContent = t('study.ai.fillDone', { n: filled });
      }
      m.foot.innerHTML = '';
      const grow2 = document.createElement('span');
      grow2.className = 'sw-grow';
      const close = button(t('study.common.close'), 'is-primary');
      close.addEventListener('click', () => m.close());
      m.foot.append(grow2, close);
      if (onDone) onDone();
    }

    m.onClose(() => {
      if (controller) controller.abort();
      if (onDone) onDone();
    });
    renderSetup();
  }

  // ===== 더 알려줘 =====
  function loadCache() {
    try {
      return JSON.parse(localStorage.getItem(EXPLAIN_CACHE) || '{}') || {};
    } catch (e) {
      return {};
    }
  }

  function saveCache(key, value) {
    const cache = loadCache();
    cache[key] = Object.assign({ at: Date.now() }, value);
    const keys = Object.keys(cache);
    if (keys.length > EXPLAIN_CACHE_MAX) {
      keys.sort((a, b) => (cache[a].at || 0) - (cache[b].at || 0)).slice(0, keys.length - EXPLAIN_CACHE_MAX).forEach(k => delete cache[k]);
    }
    try {
      localStorage.setItem(EXPLAIN_CACHE, JSON.stringify(cache));
    } catch (e) {}
  }

  function explain(deck, card, onCardChange) {
    const key = `${deck.lang}|${explainLang()}|${card.word}|${card.meaning}`;
    const m = openModal(t('study.ai.moreTitle', { word: card.word }));
    let controller = null;
    m.onClose(() => controller && controller.abort());

    const renderResult = r => {
      const list = (arr, fn) => (Array.isArray(arr) && arr.length ? `<ul class="sw-ai-list">${arr.map(fn).join('')}</ul>` : '');
      m.body.innerHTML = `
        ${r.nuance ? `<section class="sw-ai-sec"><h3>${esc(t('study.ai.nuance'))}</h3><p>${esc(r.nuance)}</p></section>` : ''}
        ${r.usage ? `<section class="sw-ai-sec"><h3>${esc(t('study.ai.usage'))}</h3><p>${esc(r.usage)}</p></section>` : ''}
        ${Array.isArray(r.similar) && r.similar.length ? `<section class="sw-ai-sec"><h3>${esc(t('study.ai.similar'))}</h3>${list(r.similar, s => `<li><strong>${esc(s.word || '')}</strong> — ${esc(s.difference || '')}</li>`)}</section>` : ''}
        ${Array.isArray(r.examples) && r.examples.length ? `<section class="sw-ai-sec"><h3>${esc(t('study.ai.examples'))}</h3>${list(r.examples, x => `<li><span class="sw-ai-ex">${esc(x.sentence || '')}</span><small>${esc(x.translation || '')}</small></li>`)}</section>` : ''}
        ${r.tip ? `<section class="sw-ai-sec"><h3>${esc(t('study.ai.tip'))}</h3><p>${esc(r.tip)}</p></section>` : ''}
        <p class="sw-ai-msg" data-msg role="status"></p>`;
      m.foot.innerHTML = '';
      const again = button(t('study.ai.regen'), 'is-ghost');
      again.addEventListener('click', () => request(true));
      const pin = button(t('study.ai.pin'), '');
      const note = r.nuance ? '💡 ' + r.nuance.slice(0, 300) : '';
      const pinned = card.extras.includes(note);
      pin.disabled = !note || pinned || card.extras.length >= 10;
      if (pinned) pin.textContent = t('study.ai.pinned');
      pin.addEventListener('click', () => {
        card.extras.push(note);
        C.save();
        pin.disabled = true;
        pin.textContent = t('study.ai.pinned');
        if (onCardChange) onCardChange();
      });
      const close = button(t('study.common.close'), 'is-primary');
      close.addEventListener('click', () => m.close());
      const grow = document.createElement('span');
      grow.className = 'sw-grow';
      m.foot.append(again, grow, pin, close);
    };

    const renderLoading = () => {
      m.body.innerHTML = `<p class="sw-ai-loading">⏳ ${esc(t('study.ai.thinking'))}</p>`;
      m.foot.innerHTML = '';
    };

    const renderError = err => {
      m.body.innerHTML = `<p class="sw-ai-msg is-bad">${esc(AI().errorMessage(err))}</p>`;
      m.foot.innerHTML = '';
      const retry = button(t('study.ai.retry'), 'is-primary');
      retry.addEventListener('click', () => request(true));
      const grow = document.createElement('span');
      grow.className = 'sw-grow';
      m.foot.append(grow, retry);
    };

    async function request(force) {
      const cached = loadCache()[key];
      if (cached && !force) {
        renderResult(cached);
        return;
      }
      const ai = AI();
      if (!ai || !ai.ready()) {
        m.close();
        return;
      }
      renderLoading();
      controller = new AbortController();
      try {
        const r = await ai.generate({
          system: `You are a friendly, precise language tutor. The learner studies ${deckLangName(deck)}. Write explanations in ${explainLang()}. Keep everything short.`,
          prompt: [
            `Word: ${card.word}`,
            card.reading ? `Reading: ${card.reading}` : '',
            `Meaning on the card: ${card.meaning}`,
            card.example ? `Card example: ${card.example}` : '',
            '',
            'Explain this word for this meaning:',
            '- nuance: when/why natives use it, its feel or register (max 2 sentences)',
            '- usage: common collocations or grammar patterns (max 2 sentences)',
            '- similar: up to 3 similar words with the key difference (one short phrase each)',
            `- examples: 2 new natural example sentences in ${deckLangName(deck)}, each with a translation in the same language as the card meaning`,
            '- tip: one short memory tip',
          ].filter(Boolean).join('\n'),
          schema: {
            type: 'OBJECT',
            properties: {
              nuance: { type: 'STRING' },
              usage: { type: 'STRING' },
              similar: { type: 'ARRAY', items: { type: 'OBJECT', properties: { word: { type: 'STRING' }, difference: { type: 'STRING' } } } },
              examples: { type: 'ARRAY', items: { type: 'OBJECT', properties: { sentence: { type: 'STRING' }, translation: { type: 'STRING' } } } },
              tip: { type: 'STRING' },
            },
            required: ['nuance'],
          },
          temperature: 0.5,
          signal: controller.signal,
        });
        controller = null;
        if (!m.isOpen()) return;
        saveCache(key, r);
        renderResult(r);
      } catch (err) {
        controller = null;
        if (!m.isOpen() || (err && err.code === 'aborted')) return;
        renderError(err);
      }
    }

    request(false);
  }

  window.StudyAI = { fillBlanks, explain };
})();
