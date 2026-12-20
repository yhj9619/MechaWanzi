// 다국어(UI 언어) 지원 공용 모듈
// - 문구는 assets/i18n/<언어>/<페이지>.js 에서 i18nRegister('<언어>', { 키: 문구 }) 로 등록
// - HTML: data-i18n="키"(텍스트), data-i18n-html="키"(HTML), data-i18n-attr="placeholder:키; title:키2"(속성)
// - JS: i18n.t('키', { 이름: 값 }) → 문구 안의 {이름} 치환. 현재 언어에 없으면 한국어 → 키 순으로 대체
// - 언어 전환 시 페이지를 새로고침해 JS가 만드는 문구까지 모두 다시 그림
// - 공유 링크: 주소 끝에 ?lang=en / ?lang=zh 를 붙이면 그 언어로 열림
(function () {
  const STORAGE_KEY = 'swz_ui_lang';
  const DEFAULT_LOCALE = 'ko';
  const LOCALES = [
    { id: 'ko', label: '한국어', htmlLang: 'ko' },
    { id: 'en', label: 'English', htmlLang: 'en' },
    { id: 'zh', label: '中文', htmlLang: 'zh-CN' },
  ];

  const messages = {};
  let deferredInstallPrompt = null;
  // 이 파일의 주소 (같은 폴더의 aiCore.js를 불러올 때 씀)
  const SELF_SRC = (document.currentScript && document.currentScript.src) || '';
  const AI_CORE_VERSION = '20261221m';
  const ICONS_VERSION = '20261221c';

  // 화면 이모지 → 직접 만든 아이콘 그림 (swzIcons.js, 같은 폴더). 메뉴줄보다 먼저 들어오게 바로 넣음
  (function loadIcons() {
    if (!SELF_SRC || window.SwzIcons) return;
    const s = document.createElement('script');
    s.src = SELF_SRC.replace(/i18n\.js(\?.*)?$/, 'swzIcons.js?v=' + ICONS_VERSION);
    document.head.appendChild(s);
  })();

  function isStandaloneApp() {
    try {
      return Boolean(
        (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
        window.navigator.standalone
      );
    } catch (e) {
      return false;
    }
  }

  function updateInstallButtons() {
    const canInstall = Boolean(deferredInstallPrompt) && !isStandaloneApp();
    document.querySelectorAll('.site-nav-install-btn').forEach(btn => {
      btn.classList.toggle('hidden', !canInstall);
    });
  }

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    updateInstallButtons();
  });

  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    updateInstallButtons();
  });

  function register(locale, dict) {
    messages[locale] = Object.assign(messages[locale] || {}, dict);
  }

  // 조기 로드된 번역 큐 처리 및 전역 등록 함수 즉시 노출
  // 모든 페이지 맨 아래(.app-footer)에 개인정보처리방침 · 이용약관 링크
  function renderFooterLinks() {
    const isSub = Boolean(document.querySelector('link[href*="../assets"], script[src*="../assets"]'));
    const root = isSub ? '../' : '';
    document.querySelectorAll('.app-footer').forEach(footer => {
      if (footer.querySelector('.app-footer-links')) return;
      const p = document.createElement('p');
      p.className = 'app-footer-links';
      [['privacy.html', 'common.footerPrivacy'], ['terms.html', 'common.footerTerms']].forEach(([file, key], i) => {
        if (i) p.appendChild(document.createTextNode(' · '));
        const a = document.createElement('a');
        a.href = root + file;
        a.textContent = t(key);
        p.appendChild(a);
      });
      footer.appendChild(p);
    });
  }

  window.i18nRegister = register;
  if (window.__i18n_queue && Array.isArray(window.__i18n_queue)) {
    window.__i18n_queue.forEach(item => {
      if (Array.isArray(item)) register(item[0], item[1]);
    });
    window.__i18n_queue = [];
  }

  // 우선순위: 주소의 ?lang=zh (공유 링크용, 선택값으로 저장) → 저장된 선택 → 한국어
  function getLocale() {
    try {
      const fromUrl = new URLSearchParams(location.search).get('lang');
      if (LOCALES.some(l => l.id === fromUrl)) {
        try {
          localStorage.setItem(STORAGE_KEY, fromUrl);
        } catch (e) {}
        return fromUrl;
      }
    } catch (e) {}
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (LOCALES.some(l => l.id === saved)) return saved;
    } catch (e) {}
    return DEFAULT_LOCALE;
  }

  const currentLocale = getLocale();

  function t(key, params) {
    const dict = messages[currentLocale] || {};
    let text = Object.prototype.hasOwnProperty.call(dict, key) ? dict[key] : undefined;
    if (text === undefined && messages[DEFAULT_LOCALE]) text = messages[DEFAULT_LOCALE][key];
    if (text === undefined) return key;
    if (params) {
      text = text.replace(/\{(\w+)\}/g, (m, name) => (params[name] !== undefined ? params[name] : m));
    }
    return text;
  }

  // 언어 데이터(languages.js)의 언어 이름을 현재 UI 언어로 (번역이 없으면 원래 한국어 이름)
  function langName(lang) {
    if (!lang) return '';
    const key = `lang.${lang.id}`;
    const translated = t(key);
    return translated === key ? lang.name : translated;
  }

  function apply(root) {
    const scope = root || document;
    // 번역이 없으면(t가 키를 그대로 돌려주면) 덮어쓰지 않고 HTML의 한국어 원문을 그대로 둠
    // — 브라우저가 예전 문구 파일을 캐시해 새 키가 없을 때 화면에 키 이름이 보이지 않게
    scope.querySelectorAll('[data-i18n]').forEach(el => {
      const key = el.getAttribute('data-i18n');
      const text = t(key);
      if (text !== key) el.textContent = text;
    });
    scope.querySelectorAll('[data-i18n-html]').forEach(el => {
      const key = el.getAttribute('data-i18n-html');
      const html = t(key);
      if (html !== key) el.innerHTML = html;
    });
    scope.querySelectorAll('[data-i18n-attr]').forEach(el => {
      el.getAttribute('data-i18n-attr').split(';').forEach(pair => {
        const [attr, key] = pair.split(':').map(s => s && s.trim());
        if (!attr || !key) return;
        const value = t(key);
        if (value !== key) el.setAttribute(attr, value);
      });
    });
  }

  function setLocale(locale) {
    if (!LOCALES.some(l => l.id === locale) || locale === currentLocale) return;
    let saved = false;
    try {
      localStorage.setItem(STORAGE_KEY, locale);
      saved = localStorage.getItem(STORAGE_KEY) === locale;
    } catch (e) {}
    // 주소에 ?lang= 이 있거나 저장소를 쓸 수 없으면(사생활 보호 모드 등) ?lang=새 언어 로 이동
    // 저장에 성공했고 주소에 ?lang= 이 없으면 주소를 깔끔하게 둔 채 새로고침
    const url = new URL(location.href);
    if (!saved || url.searchParams.has('lang')) {
      url.searchParams.set('lang', locale);
      location.href = url.toString();
    } else {
      location.reload();
    }
  }

  // 머리글의 언어 전환 버튼 (<div data-i18n-switcher></div> 자리에 그림)
  function renderSwitchers() {
    document.querySelectorAll('[data-i18n-switcher]').forEach(container => {
      container.classList.add('ui-lang-switcher');
      container.setAttribute('role', 'group');
      container.setAttribute('aria-label', t('common.uiLanguage'));
      container.innerHTML = '';
      LOCALES.forEach(l => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'ui-lang-btn' + (l.id === currentLocale ? ' active' : '');
        btn.textContent = l.label;
        btn.setAttribute('aria-pressed', l.id === currentLocale ? 'true' : 'false');
        btn.addEventListener('click', () => setLocale(l.id));
        container.appendChild(btn);
      });
    });
  }

  // 모든 페이지 맨 위 공통 메뉴줄 (<nav data-site-nav="editor"></nav> 자리에 그림, 값 = 지금 페이지)
  // PC/모바일 공통: 홈 | [🃏 Anki 도구 ▾] | [🎙️ 말하기 도구 ▾] 두 대분류만 두고, 누르면 상세 메뉴가 펼쳐짐
  function getResolvedPaths() {
    const isSub = Boolean(document.querySelector('link[href*="../assets"], script[src*="../assets"]'));
    const inAnki = isSub && (location.pathname.includes('/anki/') || document.querySelector('[data-site-nav="editor"], [data-site-nav="ottsub"], [data-site-nav="guide"], [data-site-nav="prompt"], [data-site-nav="manual"], [data-site-nav="anki-home"], [data-journey]'));
    const inSpeaking = isSub && (location.pathname.includes('/speaking/') || document.querySelector('[data-site-nav^="speaking"]'));
    const inStudy = isSub && (location.pathname.includes('/study/') || document.querySelector('[data-site-nav^="study"]'));

    const rootHref = isSub ? '../index.html' : 'index.html';
    const ankiPrefix = inAnki ? '' : (isSub ? '../anki/' : 'anki/');
    const speakingPrefix = inSpeaking ? '' : (isSub ? '../speaking/' : 'speaking/');
    const studyPrefix = inStudy ? '' : (isSub ? '../study/' : 'study/');

    const navGroups = [
      {
        groupId: 'anki',
        key: 'common.navAnkiHome',
        titleKey: 'common.navAnkiHomeTitle',
        items: [
          { id: 'anki-home', href: ankiPrefix + 'index.html', rootPath: 'anki/index.html', key: 'common.navAnkiHubItem', titleKey: 'common.navAnkiHomeTitle', isHub: true },
          { id: 'editor', href: ankiPrefix + 'ankiEditor.html', rootPath: 'anki/ankiEditor.html', key: 'common.navEditor', titleKey: 'common.navEditorTitle' },
          // OttSub 카드 에디터는 메뉴에서만 숨김 (anki/ottSubEditor.html 파일은 그대로 두어 주소로는 계속 열림)
          // { id: 'ottsub', href: ankiPrefix + 'ottSubEditor.html', rootPath: 'anki/ottSubEditor.html', key: 'common.navOttSub', titleKey: 'common.navOttSubTitle' },
          { id: 'prompt', href: ankiPrefix + 'ankiPrompt.html', rootPath: 'anki/ankiPrompt.html', key: 'common.navPrompt', titleKey: 'common.navPromptTitle' },
          { id: 'guide', href: ankiPrefix + 'ankiGuide.html', rootPath: 'anki/ankiGuide.html', key: 'common.navGuide', titleKey: 'common.navGuideTitle' },
          { id: 'manual', href: ankiPrefix + 'ankiManual.html', rootPath: 'anki/ankiManual.html', key: 'common.navManual', titleKey: 'common.navManualTitle' },
        ]
      },
      {
        // 단어 공부: Anki 설정 없이 여기서 덱을 만들고 Anki처럼 매일 복습 (복습 화면 study/review.html은 메뉴에 두지 않음)
        groupId: 'study',
        key: 'common.navStudyHome',
        titleKey: 'common.navStudyHomeTitle',
        items: [
          { id: 'study-home', href: studyPrefix + 'index.html', rootPath: 'study/index.html', key: 'common.navStudyHubItem', titleKey: 'common.navStudyHomeTitle', isHub: true },
          { id: 'study-add', href: studyPrefix + 'add.html', rootPath: 'study/add.html', key: 'common.navStudyAdd', titleKey: 'common.navStudyAddTitle' },
          // Anki 도구의 AI 단어장 생성기와 같은 페이지 — ?to=study 로 열면 '단어 공부에 넣기'를 앞세움
          { id: 'study-prompt', href: ankiPrefix + 'ankiPrompt.html?to=study', key: 'common.navStudyPrompt', titleKey: 'common.navStudyPromptTitle' },
          { id: 'study-browse', href: studyPrefix + 'browse.html', rootPath: 'study/browse.html', key: 'common.navStudyBrowse', titleKey: 'common.navStudyBrowseTitle' },
          { id: 'study-stats', href: studyPrefix + 'stats.html', rootPath: 'study/stats.html', key: 'common.navStudyStats', titleKey: 'common.navStudyStatsTitle' },
          { id: 'study-manual', href: studyPrefix + 'manual.html', rootPath: 'study/manual.html', key: 'common.navStudyManual', titleKey: 'common.navStudyManualTitle' },
        ]
      },
      {
        groupId: 'speaking',
        key: 'common.navSpeakingHome',
        titleKey: 'common.navSpeakingHomeTitle',
        items: [
          { id: 'speaking', href: speakingPrefix + 'index.html', rootPath: 'speaking/index.html', key: 'common.navSpeakingHubItem', titleKey: 'common.navSpeakingHomeTitle', isHub: true },
          { id: 'speaking-sim', href: speakingPrefix + 'speakingSimulator.html', rootPath: 'speaking/speakingSimulator.html', key: 'common.navSpeakingSim', titleKey: 'common.navSpeakingSimTitle' },
          { id: 'speaking-shadow', href: speakingPrefix + 'speakingShadowing.html', rootPath: 'speaking/speakingShadowing.html', key: 'common.navSpeakingShadow', titleKey: 'common.navSpeakingShadowTitle' },
          { id: 'speaking-manual', href: speakingPrefix + 'speakingManual.html', rootPath: 'speaking/speakingManual.html', key: 'common.navSpeakingManual', titleKey: 'common.navSpeakingManualTitle' },
        ]
      }
    ];

    return {
      homeHref: rootHref,
      faviconHref: isSub ? '../assets/favicon.svg?v=3' : 'assets/favicon.svg?v=3',
      navGroups,
      journeySteps: [
        { key: 'common.journey.step1', href: ankiPrefix + 'ankiGuide.html#fields' },
        { key: 'common.journey.step2', href: ankiPrefix + 'ankiEditor.html' },
        { key: 'common.journey.step3', href: ankiPrefix + 'ankiPrompt.html' },
        { key: 'common.journey.step4', href: ankiPrefix + 'ankiGuide.html#learning' },
      ]
    };
  }

  // ===== 시작 화면 설정 =====
  // 저장값: { id, path } — path는 사이트 맨 위(index.html 기준) 상대 경로. 메인(home)이면 저장값을 지움
  // index.html 머리말의 작은 스크립트가 이 값을 읽어, 앱/사이트를 처음 열 때만 그 화면으로 옮겨 줌
  const START_PAGE_KEY = 'swz_start_page';
  const START_PAGE_PATH_RE = /^(anki|speaking|study)\/[A-Za-z]+\.html$/;

  function getStartPage() {
    try {
      const saved = JSON.parse(localStorage.getItem(START_PAGE_KEY) || 'null');
      if (saved && saved.id && START_PAGE_PATH_RE.test(saved.path || '')) return saved;
    } catch (e) {}
    return { id: 'home', path: '' };
  }

  function setStartPage(id, path) {
    try {
      if (id === 'home' || !START_PAGE_PATH_RE.test(path || '')) localStorage.removeItem(START_PAGE_KEY);
      else localStorage.setItem(START_PAGE_KEY, JSON.stringify({ id, path }));
      return true;
    } catch (e) {
      return false;
    }
  }

  // 메뉴줄의 ⚙️ 설정 버튼 + 작은 설정 창 (지금은 시작 화면 고르기)

  // ===== ⚙️ 설정 안의 🤖 AI 기능 (Gemini API 키) =====
  function loadAiCore() {
    if (window.SwzAI) return Promise.resolve(window.SwzAI);
    if (loadAiCore._p) return loadAiCore._p;
    loadAiCore._p = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = SELF_SRC ? SELF_SRC.replace(/i18n\.js(\?.*)?$/, 'aiCore.js?v=' + AI_CORE_VERSION) : 'aiCore.js';
      s.onload = () => (window.SwzAI ? resolve(window.SwzAI) : reject(new Error('aiCore')));
      s.onerror = () => {
        loadAiCore._p = null;
        reject(new Error('aiCore'));
      };
      document.head.appendChild(s);
    });
    return loadAiCore._p;
  }

  function buildAiSettings() {
    const box = document.createElement('div');
    box.className = 'site-nav-ai';
    const el = (tag, cls, text) => {
      const n = document.createElement(tag);
      if (cls) n.className = cls;
      if (text !== undefined) n.textContent = text;
      return n;
    };

    const head = el('div', 'site-nav-settings-label', t('common.ai.title'));
    const state = el('p', 'site-nav-ai-state');
    const row = el('div', 'site-nav-ai-row');
    const input = el('input', 'site-nav-settings-select site-nav-ai-input');
    input.type = 'password';
    input.id = 'siteNavAiKey';
    input.autocomplete = 'off';
    input.spellcheck = false;
    input.placeholder = t('common.ai.keyPlaceholder');
    input.setAttribute('aria-label', t('common.ai.keyLabel'));
    const save = el('button', 'site-nav-ai-save', t('common.ai.connect'));
    save.type = 'button';
    row.append(input, save);

    const modelRow = el('label', 'site-nav-ai-model');
    const modelLabel = el('span', '', t('common.ai.model'));
    const modelSel = el('select', 'site-nav-settings-select');
    const modelDesc = el('small', 'site-nav-ai-model-desc');
    const modelHint = el('small', 'site-nav-ai-model-hint', t('common.ai.modelHint'));
    modelRow.append(modelLabel, modelSel, modelDesc, modelHint);
    modelRow.hidden = true;

    const status = el('p', 'site-nav-settings-status site-nav-ai-status');
    status.setAttribute('role', 'status');
    const help = el('p', 'site-nav-settings-help');
    help.innerHTML = t('common.ai.help', { link: '<a href="https://aistudio.google.com/app/apikey" target="_blank" rel="noopener noreferrer">' + t('common.ai.getKey') + '</a>' });
    const remove = el('button', 'site-nav-ai-remove', t('common.ai.remove'));
    remove.type = 'button';

    const render = () => {
      const AI = window.SwzAI;
      const has = AI && AI.hasKey();
      state.textContent = has ? t('common.ai.connected', { model: AI.getModel() }) : t('common.ai.none');
      state.classList.toggle('is-on', Boolean(has));
      remove.hidden = !has;
      input.value = '';
      input.placeholder = has ? t('common.ai.keySaved') : t('common.ai.keyPlaceholder');
      // 키가 있으면 모델 고르기를 항상 보여 줌 (목록이 없으면 Google에서 한 번 받아 옴)
      if (!has) {
        modelRow.hidden = true;
        return;
      }
      const list = AI.getModels ? AI.getModels() : [];
      if (list.length) fillModels(list, AI.getModel());
      else if (AI.refreshModels) AI.refreshModels().then(() => {
        if (AI.hasKey()) fillModels(AI.getModels(), AI.getModel());
      });
    };

    // 모델 이름만 보고는 차이를 알기 어려우므로 종류별로 짧은 꼬리표 · 설명을 붙임
    // (순서 · 종류는 aiCore.js가 정함. 맨 위 모델 = 가장 알맞은 모델)
    const modelKind = (name, models) => {
      if (name === models[0]) return 'best';
      return window.SwzAI && window.SwzAI.modelKind ? window.SwzAI.modelKind(name) : 'flash';
    };
    const modelLabelText = (name, models) => `${name} · ${t('common.ai.mdl.tag.' + modelKind(name, models))}`;
    let modelList = [];
    const describeModel = () => {
      const name = modelSel.value;
      modelDesc.textContent = name ? t('common.ai.mdl.desc.' + modelKind(name, modelList)) : '';
    };

    const fillModels = (models, current) => {
      modelSel.innerHTML = '';
      modelList = models.slice();
      models.forEach(m => {
        const o = document.createElement('option');
        o.value = m;
        o.textContent = modelLabelText(m, models);
        modelSel.appendChild(o);
      });
      if (current && !models.includes(current)) {
        const o = document.createElement('option');
        o.value = current;
        o.textContent = current;
        modelSel.prepend(o);
      }
      modelSel.value = current;
      modelRow.hidden = modelSel.options.length < 2;
      describeModel();
    };

    save.addEventListener('click', () => {
      const key = input.value.trim();
      if (!key) {
        input.focus();
        return;
      }
      save.disabled = true;
      status.classList.remove('is-bad');
      status.textContent = t('common.ai.checking');
      loadAiCore()
        .then(AI => AI.connect(key).then(models => {
          fillModels(models, AI.getModel());
          status.textContent = t('common.ai.ok', { model: AI.getModel() });
          render();
        }))
        .catch(err => {
          status.classList.add('is-bad');
          status.textContent = window.SwzAI ? window.SwzAI.errorMessage(err) : t('common.ai.err.unknown');
        })
        .then(() => {
          save.disabled = false;
        });
    });
    input.addEventListener('keydown', e => {
      if (e.key === 'Enter') save.click();
    });
    modelSel.addEventListener('change', () => {
      if (window.SwzAI) window.SwzAI.setModel(modelSel.value);
      describeModel();
      render();
    });
    remove.addEventListener('click', () => {
      if (!window.confirm(t('common.ai.removeConfirm'))) return;
      if (window.SwzAI) window.SwzAI.setKey('');
      modelRow.hidden = true;
      status.textContent = '';
      render();
    });

    box.append(head, state, row, modelRow, status, help, remove);
    return {
      box,
      input,
      sync: () => {
        status.textContent = '';
        status.classList.remove('is-bad');
        loadAiCore().then(render).catch(() => {});
      },
    };
  }

  function buildSettingsMenu(navPaths, current, onOpen) {
    const wrap = document.createElement('div');
    wrap.className = 'site-nav-settings';

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'site-nav-settings-btn';
    btn.textContent = t('common.settings.button');
    btn.title = t('common.settings.buttonTitle');
    btn.setAttribute('aria-expanded', 'false');
    btn.setAttribute('aria-haspopup', 'dialog');

    const panel = document.createElement('div');
    panel.className = 'site-nav-settings-panel';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', t('common.settings.title'));
    panel.hidden = true;

    const title = document.createElement('div');
    title.className = 'site-nav-settings-title';
    title.textContent = t('common.settings.title');

    const label = document.createElement('label');
    label.className = 'site-nav-settings-label';
    label.htmlFor = 'siteNavStartPage';
    label.textContent = t('common.settings.startLabel');

    const select = document.createElement('select');
    select.id = 'siteNavStartPage';
    select.className = 'site-nav-settings-select';

    const pages = [{ id: 'home', rootPath: '', key: 'common.settings.startHome' }];
    const homeOpt = document.createElement('option');
    homeOpt.value = 'home';
    homeOpt.textContent = t('common.settings.startHome');
    select.appendChild(homeOpt);
    navPaths.navGroups.forEach(group => {
      const og = document.createElement('optgroup');
      og.label = t(group.key);
      group.items.forEach(item => {
        if (!item.rootPath) return;
        pages.push(item);
        const opt = document.createElement('option');
        opt.value = item.id;
        opt.textContent = t(item.key);
        og.appendChild(opt);
      });
      select.appendChild(og);
    });

    const help = document.createElement('p');
    help.className = 'site-nav-settings-help';
    help.textContent = t('common.settings.startHelp');

    const hereBtn = document.createElement('button');
    hereBtn.type = 'button';
    hereBtn.className = 'site-nav-settings-here';

    const status = document.createElement('p');
    status.className = 'site-nav-settings-status';
    status.setAttribute('role', 'status');

    const herePage = pages.find(p => p.id === current) || (current === 'home' ? pages[0] : null);

    const sync = () => {
      const saved = getStartPage();
      select.value = pages.some(p => p.id === saved.id) ? saved.id : 'home';
      if (herePage && herePage.id !== select.value) {
        hereBtn.hidden = false;
        hereBtn.textContent = herePage.id === 'home'
          ? t('common.settings.startBackHome')
          : t('common.settings.startHere');
      } else {
        hereBtn.hidden = true;
      }
    };

    const apply = id => {
      const page = pages.find(p => p.id === id) || pages[0];
      const ok = setStartPage(page.id, page.rootPath);
      status.textContent = ok
        ? t('common.settings.startSaved', { name: t(page.key) })
        : t('common.settings.startFailed');
      sync();
    };

    select.addEventListener('change', () => apply(select.value));
    hereBtn.addEventListener('click', () => herePage && apply(herePage.id));

    const ai = buildAiSettings();
    panel.append(title, label, select, hereBtn, help, status, ai.box);

    const close = () => {
      if (panel.hidden) return;
      panel.hidden = true;
      wrap.classList.remove('open');
      btn.setAttribute('aria-expanded', 'false');
    };
    btn.addEventListener('click', e => {
      e.stopPropagation();
      if (!panel.hidden) {
        close();
        return;
      }
      openPanel();
      select.focus();
    });
    const openPanel = () => {
      if (onOpen) onOpen();
      sync();
      ai.sync();
      status.textContent = '';
      panel.hidden = false;
      wrap.classList.add('open');
      btn.setAttribute('aria-expanded', 'true');
    };

    wrap.append(btn, panel);
    return {
      wrap,
      close,
      // section === 'ai' 이면 AI 키 칸으로 바로
      open: section => {
        openPanel();
        if (section === 'ai') {
          ai.box.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
          ai.input.focus({ preventScroll: true });
        }
      },
    };
  }


  // ☁️ 로그인 (선택) — Supabase 구글 로그인
  // 로그인하지 않으면 지금처럼 이 기기(브라우저)에만 저장. 로그인하면 PC·모바일에서 이어서 보기
  // key에는 Supabase의 Publishable key(sb_publishable_...)만 넣을 것 — secret / service_role 키는 절대 넣지 않음
  const ACCOUNT = {
    url: 'https://ejiynahssxilddepmrgq.supabase.co',
    key: 'sb_publishable__O-3Zmp3OnTI2duinxE1DQ_JKkQjRpw',
    lib: 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.min.js',
  };
  const account = { user: null, error: '' };
  const accountListeners = new Set();
  let supabasePromise = null;

  function accountReady() {
    return Boolean(ACCOUNT.key);
  }

  function notifyAccount() {
    accountListeners.forEach(fn => {
      try { fn(account.user); } catch (e) {}
    });
  }

  function setAccountUser(user) {
    const before = account.user && account.user.id;
    account.user = user || null;
    if (before !== (account.user && account.user.id)) notifyAccount();
  }

  // 로그인 기록이 있거나 구글에서 막 돌아왔을 때만 라이브러리를 받음 (로그인 안 쓰는 사람은 추가 다운로드 없음)
  function hasStoredSession() {
    try {
      return Object.keys(localStorage).some(k => k.startsWith('sb-') && k.endsWith('-auth-token'));
    } catch (e) {
      return false;
    }
  }

  function urlHasAuthReturn() {
    try {
      const q = new URLSearchParams(location.search);
      return q.has('code') || q.has('error_description') || /access_token=/.test(location.hash);
    } catch (e) {
      return false;
    }
  }

  function cleanAuthParams() {
    try {
      const url = new URL(location.href);
      let changed = false;
      ['code', 'error', 'error_code', 'error_description'].forEach(k => {
        if (url.searchParams.has(k)) {
          url.searchParams.delete(k);
          changed = true;
        }
      });
      if (changed) history.replaceState(history.state, '', url.toString());
    } catch (e) {}
  }

  function loadSupabase() {
    if (!accountReady()) return Promise.reject(new Error('not-ready'));
    if (supabasePromise) return supabasePromise;
    supabasePromise = new Promise((resolve, reject) => {
      const done = () => {
        try {
          const client = window.supabase.createClient(ACCOUNT.url, ACCOUNT.key, {
            auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce' },
          });
          client.auth.onAuthStateChange((event, session) => {
            setAccountUser(session ? session.user : null);
          });
          resolve(client);
        } catch (err) {
          reject(err);
        }
      };
      if (window.supabase && window.supabase.createClient) return done();
      const s = document.createElement('script');
      s.src = ACCOUNT.lib;
      s.async = true;
      s.onload = done;
      s.onerror = () => {
        supabasePromise = null;
        reject(new Error('load-failed'));
      };
      document.head.appendChild(s);
    });
    return supabasePromise;
  }

  function initAccount() {
    if (!accountReady()) return;
    const returning = urlHasAuthReturn();
    if (!returning && !hasStoredSession()) return;
    loadSupabase()
      .then(client => client.auth.getSession())
      .then(res => {
        setAccountUser(res && res.data && res.data.session ? res.data.session.user : null);
        if (returning) cleanAuthParams();
      })
      .catch(() => {
        if (returning) {
          account.error = t('common.account.failed');
          notifyAccount();
          cleanAuthParams();
        }
      });
  }

  // 로그인하러 Supabase로 넘어가기 전에 서버가 살아 있는지 확인
  // (무료 플랜은 7일 동안 요청이 없으면 일시 정지됨 → 넘어가면 Supabase 오류 화면이 떠서 사이트가 고장난 것처럼 보임)
  // 응답이 오면(상태 코드와 상관없이 4xx 포함) 살아 있는 것으로 봄. 응답이 없거나 5xx · 540 이면 멈춘 것으로 봄
  function checkServer() {
    const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = setTimeout(() => ctrl && ctrl.abort(), 6000);
    return fetch(ACCOUNT.url + '/auth/v1/health', { headers: { apikey: ACCOUNT.key }, cache: 'no-store', signal: ctrl ? ctrl.signal : undefined })
      .then(res => res.status < 500)
      .catch(() => false)
      .then(ok => {
        clearTimeout(timer);
        return ok;
      });
  }

  function signIn() {
    account.error = '';
    return checkServer()
      .then(ok => {
        if (!ok) {
          const err = new Error('server-down');
          err.down = true;
          throw err;
        }
        return loadSupabase();
      })
      .then(client => {
        const back = new URL(location.href);
        ['code', 'error', 'error_code', 'error_description'].forEach(k => back.searchParams.delete(k));
        return client.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: back.toString() } });
      })
      .then(res => {
        if (res && res.error) throw res.error;
      })
      .catch(err => {
        account.error = t(err && err.down ? 'common.account.serverDown' : 'common.account.failed');
        notifyAccount();
      });
  }

  function signOut() {
    account.error = '';
    return loadSupabase()
      .then(client => client.auth.signOut())
      .catch(() => {})
      .then(() => setAccountUser(null));
  }

  // 계정 삭제: 서버의 내 계정 · 동기화 데이터를 모두 지움 (supabase/schema.sql 의 delete_my_account)
  // 이 기기 브라우저에 저장된 학습 데이터는 그대로 둠 (로그인 없이 계속 쓸 수 있게)
  function deleteAccount() {
    if (!account.user) return Promise.resolve(false);
    const word = t('common.account.deleteWord');
    const typed = window.prompt(t('common.account.deleteConfirm', { word }));
    if (typed === null) return Promise.resolve(false);
    if (typed.trim() !== word) {
      window.alert(t('common.account.deleteMismatch'));
      return Promise.resolve(false);
    }
    account.error = '';
    return loadSupabase()
      .then(client => client.rpc('delete_my_account').then(res => {
        if (res && res.error) throw res.error;
        return client.auth.signOut({ scope: 'local' }).catch(() => {});
      }))
      .then(() => {
        // 다음에 새 계정으로 로그인하면 처음부터 다시 맞추도록 동기화 기록을 지움
        ['swz_study_sync_v1', 'swz_speaking_sync_v1'].forEach(k => {
          try { localStorage.removeItem(k); } catch (e) {}
        });
        setAccountUser(null);
        window.alert(t('common.account.deleteDone'));
        return true;
      })
      .catch(() => {
        account.error = t('common.account.deleteFailed');
        notifyAccount();
        return false;
      });
  }

  function siteRoot() {
    return document.querySelector('link[href*="../assets"], script[src*="../assets"]') ? '../' : '';
  }

  function buildAccountMenu(onOpen) {
    const wrap = document.createElement('div');
    wrap.className = 'site-nav-settings site-nav-account';

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'site-nav-settings-btn site-nav-account-btn';
    btn.setAttribute('aria-expanded', 'false');
    btn.setAttribute('aria-haspopup', 'dialog');

    const panel = document.createElement('div');
    panel.className = 'site-nav-settings-panel site-nav-account-panel';
    panel.setAttribute('role', 'dialog');
    panel.hidden = true;

    const el = (tag, cls, text) => {
      const n = document.createElement(tag);
      if (cls) n.className = cls;
      if (text !== undefined) n.textContent = text;
      return n;
    };

    const render = () => {
      const user = account.user;
      btn.textContent = user ? t('common.account.buttonIn') : t('common.account.button');
      btn.title = user ? t('common.account.buttonInTitle') : t('common.account.buttonTitle');
      btn.classList.toggle('is-signed-in', Boolean(user));
      panel.setAttribute('aria-label', user ? t('common.account.titleIn') : t('common.account.title'));
      panel.innerHTML = '';

      if (user) {
        panel.appendChild(el('div', 'site-nav-settings-title', t('common.account.titleIn')));
        const box = el('div', 'site-nav-account-box is-synced');
        box.appendChild(el('strong', '', t('common.account.signedInAs')));
        box.appendChild(el('span', 'site-nav-account-email', user.email || ''));
        panel.appendChild(box);
        panel.appendChild(el('p', 'site-nav-settings-help', t('common.account.syncedDesc')));
        const out = el('button', 'site-nav-account-secondary', t('common.account.signOut'));
        out.type = 'button';
        out.addEventListener('click', () => signOut());
        panel.appendChild(out);
        const del = el('button', 'site-nav-account-delete', t('common.account.delete'));
        del.type = 'button';
        del.addEventListener('click', () => {
          del.disabled = true;
          deleteAccount().then(() => {
            del.disabled = false;
          });
        });
        panel.appendChild(del);
      } else {
        panel.appendChild(el('div', 'site-nav-settings-title', t('common.account.title')));
        const box = el('div', 'site-nav-account-box');
        box.appendChild(el('strong', '', t('common.account.localTitle')));
        box.appendChild(el('span', '', t('common.account.localDesc')));
        panel.appendChild(box);

        panel.appendChild(el('div', 'site-nav-account-benefits-title', t('common.account.benefitsTitle')));
        const ul = el('ul', 'site-nav-account-benefits');
        ['common.account.benefit1', 'common.account.benefit2', 'common.account.benefit3'].forEach(k => ul.appendChild(el('li', '', t(k))));
        panel.appendChild(ul);

        const google = el('button', 'site-nav-account-google');
        google.type = 'button';
        const g = el('span', 'site-nav-account-g', 'G');
        g.setAttribute('aria-hidden', 'true');
        google.append(g, document.createTextNode(t('common.account.google')));
        if (!accountReady()) {
          google.disabled = true;
          panel.appendChild(google);
          panel.appendChild(el('p', 'site-nav-account-soon', t('common.account.soon')));
        } else {
          google.addEventListener('click', () => {
            google.disabled = true;
            google.lastChild.textContent = t('common.account.going');
            signIn().then(() => {
              google.disabled = false;
            });
          });
          panel.appendChild(google);
        }

        const root = siteRoot();
        const consent = el('p', 'site-nav-settings-help site-nav-account-consent');
        consent.innerHTML = t('common.account.consent', {
          terms: `<a href="${root}terms.html">${t('common.footerTerms')}</a>`,
          privacy: `<a href="${root}privacy.html">${t('common.footerPrivacy')}</a>`,
        });
        panel.appendChild(consent);
      }

      if (account.error) {
        const err = el('p', 'site-nav-account-error', account.error);
        err.setAttribute('role', 'alert');
        panel.appendChild(err);
      }
    };

    const close = () => {
      if (panel.hidden) return;
      panel.hidden = true;
      wrap.classList.remove('open');
      btn.setAttribute('aria-expanded', 'false');
    };
    const open = () => {
      if (onOpen) onOpen();
      render();
      panel.hidden = false;
      wrap.classList.add('open');
      btn.setAttribute('aria-expanded', 'true');
      const first = panel.querySelector('button:not([disabled]), a');
      if (first) first.focus({ preventScroll: true });
    };
    btn.addEventListener('click', e => {
      e.stopPropagation();
      if (!panel.hidden) close();
      else open();
    });
    accountListeners.add(() => render());

    render();
    wrap.append(btn, panel);
    return { wrap, close, open };
  }

  function renderSiteNavs() {
    const navPaths = getResolvedPaths();
    document.querySelectorAll('[data-site-nav]').forEach(nav => {
      const current = nav.getAttribute('data-site-nav');
      nav.classList.add('site-nav');
      nav.setAttribute('aria-label', t('common.navMenu'));
      nav.innerHTML = '';

      const inner = document.createElement('div');
      inner.className = 'site-nav-inner';

      const home = document.createElement('a');
      home.className = 'site-nav-home';
      home.href = navPaths.homeHref;
      home.title = t('common.backToHubTitle');

      const logoImg = document.createElement('img');
      logoImg.src = navPaths.faviconHref;
      logoImg.alt = '';
      logoImg.className = 'site-nav-logo-img';
      logoImg.width = 22;
      logoImg.height = 22;

      const brandText = document.createElement('span');
      brandText.className = 'site-nav-brand-text';
      brandText.textContent = 'Mecha Wanzi';

      home.append(logoImg, brandText);
      if (current === 'home') home.setAttribute('aria-current', 'page');

      const menuId = 'siteNavMenu';
      const toggle = document.createElement('button');
      toggle.type = 'button';
      toggle.className = 'site-nav-toggle';
      toggle.setAttribute('aria-controls', menuId);
      toggle.setAttribute('aria-expanded', 'false');
      toggle.setAttribute('aria-label', t('common.navMenu'));
      toggle.textContent = '☰';

      const menu = document.createElement('div');
      menu.className = 'site-nav-menu';
      menu.id = menuId;

      const groupWrappers = [];
      const closeAllDropdowns = (exceptWrap) => {
        groupWrappers.forEach(w => {
          if (w !== exceptWrap) {
            w.classList.remove('dropdown-open');
            const btn = w.querySelector('.site-nav-group-btn');
            if (btn) btn.setAttribute('aria-expanded', 'false');
          }
        });
      };

      navPaths.navGroups.forEach(group => {
        const activeItem = group.items.find(item => item.id === current);
        const isGroupActive = Boolean(activeItem);

        const groupWrap = document.createElement('div');
        groupWrap.className = 'site-nav-group' + (isGroupActive ? ' active-group' : '');

        const groupBtn = document.createElement('button');
        groupBtn.type = 'button';
        groupBtn.className = 'site-nav-group-btn' + (isGroupActive ? ' current' : '');
        groupBtn.title = t(group.titleKey);
        groupBtn.setAttribute('aria-expanded', 'false');
        groupBtn.setAttribute('aria-haspopup', 'true');

        const labelSpan = document.createElement('span');
        labelSpan.className = 'site-nav-group-label';
        labelSpan.textContent = t(group.key);
        groupBtn.appendChild(labelSpan);

        // 현재 서브 도구가 선택된 상태라면 대분류 버튼 옆에 작은 배지로 현재 위치를 표시
        if (activeItem && !activeItem.isHub) {
          const subBadge = document.createElement('span');
          subBadge.className = 'site-nav-group-sublabel';
          subBadge.textContent = t(activeItem.key);
          groupBtn.appendChild(subBadge);
        }

        const caret = document.createElement('span');
        caret.className = 'site-nav-group-caret';
        caret.setAttribute('aria-hidden', 'true');
        caret.textContent = '▾';
        groupBtn.appendChild(caret);

        const dropdown = document.createElement('div');
        dropdown.className = 'site-nav-dropdown';
        dropdown.setAttribute('role', 'menu');

        group.items.forEach(page => {
          const a = document.createElement('a');
          const isCurrent = page.id === current;
          a.className = 'site-nav-dropdown-link' + (isCurrent ? ' current' : '') + (page.isHub ? ' is-hub-link' : '');
          a.href = page.href;
          a.title = t(page.titleKey);
          a.setAttribute('role', 'menuitem');
          if (isCurrent) a.setAttribute('aria-current', 'page');

          const textSpan = document.createElement('span');
          textSpan.textContent = t(page.key);
          a.appendChild(textSpan);

          if (isCurrent) {
            const checkSpan = document.createElement('span');
            checkSpan.className = 'site-nav-dropdown-check';
            checkSpan.setAttribute('aria-hidden', 'true');
            checkSpan.textContent = '✓';
            a.appendChild(checkSpan);
          }

          dropdown.appendChild(a);
        });

        groupBtn.addEventListener('click', e => {
          e.stopPropagation();
          const willOpen = !groupWrap.classList.contains('dropdown-open');
          closeAllDropdowns(groupWrap);
          groupWrap.classList.toggle('dropdown-open', willOpen);
          groupBtn.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
        });

        groupWrap.append(groupBtn, dropdown);
        menu.appendChild(groupWrap);
        groupWrappers.push(groupWrap);
      });

      const utilsWrap = document.createElement('div');
      utilsWrap.className = 'site-nav-utils';

      const installBtn = document.createElement('button');
      installBtn.type = 'button';
      installBtn.className = 'site-nav-install-btn hidden';
      installBtn.textContent = t('common.installApp');
      installBtn.title = t('common.installAppTitle');
      installBtn.addEventListener('click', async () => {
        if (!deferredInstallPrompt) return;
        const promptEvent = deferredInstallPrompt;
        deferredInstallPrompt = null;
        updateInstallButtons();
        try {
          promptEvent.prompt();
          await promptEvent.userChoice;
        } catch (err) {}
      });

      const switcher = document.createElement('div');
      switcher.setAttribute('data-i18n-switcher', '');
      let accountMenu = null;
      const settings = buildSettingsMenu(navPaths, current, () => {
        closeAllDropdowns(null);
        if (accountMenu) accountMenu.close();
      });
      accountMenu = buildAccountMenu(() => {
        closeAllDropdowns(null);
        settings.close();
      });
      const closePopovers = () => {
        settings.close();
        accountMenu.close();
      };
      utilsWrap.append(installBtn, accountMenu.wrap, settings.wrap, switcher);
      menu.appendChild(utilsWrap);
      // 대분류 드롭다운을 열면 설정 · 로그인 창은 닫기
      groupWrappers.forEach(w => {
        const btn = w.querySelector('.site-nav-group-btn');
        if (btn) btn.addEventListener('click', closePopovers);
      });

      const setOpen = open => {
        nav.classList.toggle('open', open);
        toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
        toggle.textContent = open ? '✕' : '☰';
        if (open) {
          // 모바일에서 ☰를 열었을 때 현재 속한 대분류 그룹은 자동으로 펼쳐 둠
          groupWrappers.forEach(w => {
            const shouldOpen = w.classList.contains('active-group');
            w.classList.toggle('dropdown-open', shouldOpen);
            const btn = w.querySelector('.site-nav-group-btn');
            if (btn) btn.setAttribute('aria-expanded', shouldOpen ? 'true' : 'false');
          });
        } else {
          closeAllDropdowns(null);
        }
      };
      toggle.addEventListener('click', () => setOpen(!nav.classList.contains('open')));
      // 메뉴 밖을 누르거나 Esc를 누르면 닫기
      document.addEventListener('click', e => {
        if (!settings.wrap.contains(e.target)) settings.close();
        const fromOpener = Boolean(e.target.closest && e.target.closest('[data-account-open]'));
        if (!accountMenu.wrap.contains(e.target) && !fromOpener) accountMenu.close();
        if (!nav.contains(e.target) && !fromOpener) {
          closeAllDropdowns(null);
          if (nav.classList.contains('open')) setOpen(false);
        }
      });
      document.addEventListener('keydown', e => {
        if (e.key === 'Escape') {
          closePopovers();
          closeAllDropdowns(null);
          if (nav.classList.contains('open')) {
            setOpen(false);
            toggle.focus();
          }
        }
      });

      // 페이지 안의 '로그인' 안내 버튼(data-account-open)에서 이 창을 열 때 — 휴대폰에서는 ☰ 메뉴를 먼저 펼침
      nav._swzOpenSettings = section => {
        if (getComputedStyle(toggle).display !== 'none') setOpen(true);
        accountMenu.close();
        settings.open(section);
      };
      nav._swzOpenAccount = () => {
        if (getComputedStyle(toggle).display !== 'none') setOpen(true);
        accountMenu.open();
        accountMenu.wrap.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      };

      inner.append(home, toggle, menu);
      nav.appendChild(inner);
    });
    updateInstallButtons();
  }

  function renderJourneys() {
    const navPaths = getResolvedPaths();
    document.querySelectorAll('[data-journey]').forEach(nav => {
      const current = parseInt(nav.getAttribute('data-journey'), 10) || 0;
      nav.classList.add('journey-bar');
      nav.setAttribute('aria-label', t('common.journey.ariaLabel'));
      nav.innerHTML = '';

      const ol = document.createElement('ol');
      ol.className = 'journey-steps';
      navPaths.journeySteps.forEach((step, idx) => {
        const num = idx + 1;
        const li = document.createElement('li');
        li.className = 'journey-step' + (num < current ? ' done' : '') + (num === current ? ' current' : '');
        const a = document.createElement('a');
        a.href = step.href;
        if (num === current) a.setAttribute('aria-current', 'step');
        const badge = document.createElement('span');
        badge.className = 'journey-num';
        badge.textContent = num < current ? '✓' : String(num);
        const label = document.createElement('span');
        label.className = 'journey-label';
        label.textContent = t(step.key);
        a.append(badge, label);
        li.appendChild(a);
        ol.appendChild(li);
      });
      nav.appendChild(ol);

      const next = navPaths.journeySteps[current];
      if (current >= 1 && next) {
        const a = document.createElement('a');
        a.className = 'journey-next';
        a.href = next.href;
        a.textContent = t('common.journey.next', { step: t(next.key) });
        nav.appendChild(a);
      }
    });
  }

  window.i18nRegister = register;
  window.i18n = { t, apply, langName, getLocale: () => currentLocale, setLocale, LOCALES };
  window.SwzAccount = {
    isReady: accountReady,
    getUser: () => account.user,
    onChange: fn => {
      accountListeners.add(fn);
      return () => accountListeners.delete(fn);
    },
    getClient: loadSupabase,
    signIn,
    signOut,
    deleteAccount,
    open: () => {
      const nav = document.querySelector('.site-nav');
      if (nav && nav._swzOpenAccount && nav.offsetParent !== null) nav._swzOpenAccount();
    },
  };

  // 페이지 어디서든 data-account-open 을 붙인 버튼을 누르면 로그인 창 열기
  document.addEventListener('click', e => {
    const opener = e.target.closest && e.target.closest('[data-account-open]');
    if (!opener) return;
    e.preventDefault();
    e.stopPropagation();
    window.SwzAccount.open();
  });

  // 페이지 스크립트보다 먼저 로드되므로, 페이지 스크립트의 DOMContentLoaded 처리 전에 정적 문구가 적용됨
  document.addEventListener('DOMContentLoaded', () => {
    const info = LOCALES.find(l => l.id === currentLocale);
    if (info) document.documentElement.lang = info.htmlLang;
    apply(document);
    renderSiteNavs(); // 메뉴 안에 언어 전환 자리를 만들므로 언어 버튼보다 먼저
    renderSwitchers();
    renderJourneys();
    renderFooterLinks();
    initAccount();
    loadAiCore().catch(() => {}); // AI 버튼이 있는 화면에서 바로 쓸 수 있게 (작은 파일)
  });
})();
