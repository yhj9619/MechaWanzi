// OttSub 카드 서식 에디터 - 메인 로직
// 공용 꾸미기 · 테마 · 사전/TTS · 미리보기 바탕 · 붙여넣기 도우미는 AnkiCardCore(ankiCardCore.js)를 공유합니다.
document.addEventListener('DOMContentLoaded', () => {
  const C = window.AnkiCardCore;
  const t = (key, params) => i18n.t(key, params);

  // ===== 1. 공용 UI 마운트 (DOM 조회 전에 먼저 실행) =====
  const tsvMappingHtml = `
    <details class="ott-tsv-guide" id="ottTsvGuide">
      <summary data-i18n="ottsub.tsv.summary">📥 OttSub 단어장(.tsv) 가져올 때 칸 연결 순서 보기 (1~7열)</summary>
      <p class="ott-tsv-desc" data-i18n-html="ottsub.tsv.desc">Anki에서 [파일 → 가져오기]로 OttSub .tsv 파일을 고른 뒤, 칸 나누는 기호를 <strong>탭(Tab)</strong>으로 맞추고 아래 순서대로 연결해 주세요.</p>
      <div class="ott-tsv-table-wrap">
        <table class="ott-tsv-table">
          <thead>
            <tr>
              <th data-i18n="ottsub.tsv.colHeader">파일 열</th>
              <th data-i18n="ottsub.tsv.meaningHeader">담긴 내용</th>
              <th data-i18n="ottsub.tsv.fieldHeader">연결할 Anki 칸 이름</th>
            </tr>
          </thead>
          <tbody id="ottTsvMappingBody"></tbody>
        </table>
      </div>
    </details>`;

  const decoPanel = C.mountDecoPanel(document.getElementById('decoPanelMount'), { includeFrontOnBack: false, t });
  const pasteHelper = C.mountPasteHelper(document.getElementById('pasteHelperMount'), {
    fieldNoteKey: 'ottsub.paste.fieldNameNote',
    extraHtml: tsvMappingHtml,
    t,
  });

  // ===== 2. DOM 요소 참조 & 공용 별칭 =====
  const currentUiLang = (window.i18n && typeof window.i18n.getLocale === 'function')
    ? window.i18n.getLocale()
    : 'ko';

  const DEFAULT_LANG_ID = 'zh'; // OttSub 기본 학습 언어 (중국어/영어 등 자유 변경 가능)
  const DEFAULT_WIKI_URL = C.getDefaultWikiUrl(currentUiLang);
  const DEFAULT_SUB_DICT_URL = C.getDefaultSubDictUrl(currentUiLang);

  const {
    LINK_BTN_DECLS,
    ICON_POSITIONS,
    DEFAULT_ICON_POSITION,
    TTS_SPEEDS,
    DEFAULT_TTS_SPEED,
    DEFAULT_CARD_FONT,
    SIZE_MIN,
    SIZE_MAX,
    LINE_HEIGHT_MIN,
    LINE_HEIGHT_MAX,
    WEIGHT_VALUES,
    DECO_DEFAULTS,
    THEMES,
    escapeHtml,
    normalizeHexColor,
    clampNumber,
    isHttpUrl,
    normalizeCardFontKey,
    normalizeFieldFontKey,
    getFontFamilyCss,
  } = C;

  const languageSelect = document.getElementById('languageSelect');
  const langSelectContainer = document.getElementById('langSelectContainer');
  const langSearchInput = document.getElementById('langSearchInput');
  const langClearBtn = document.getElementById('langClearBtn');
  const langToggleBtn = document.getElementById('langToggleBtn');
  const langDropdownWrapper = document.getElementById('langDropdownWrapper');
  const langDropdownList = document.getElementById('langDropdownList');
  const filteredLangCount = document.getElementById('filteredLangCount');

  const dictUrlInput = document.getElementById('dictUrlInput');
  const resetDictUrlBtn = document.getElementById('resetDictUrlBtn');
  const dictNameTag = document.getElementById('dictNameTag');
  const dictUrlWarn = document.getElementById('dictUrlWarn');
  const subDictUrlInput = document.getElementById('subDictUrlInput');
  const resetSubDictUrlBtn = document.getElementById('resetSubDictUrlBtn');
  const subDictUrlWarn = document.getElementById('subDictUrlWarn');
  const wikiUrlInput = document.getElementById('wikiUrlInput');
  const resetWikiUrlBtn = document.getElementById('resetWikiUrlBtn');
  const wikiUrlWarn = document.getElementById('wikiUrlWarn');
  const rtlNotice = document.getElementById('rtlNotice');
  const linkNewTab = document.getElementById('linkNewTab');
  const linkCleanQuery = document.getElementById('linkCleanQuery');
  const editorAdvancedSettings = document.getElementById('editorAdvancedSettings');

  if (subDictUrlInput) subDictUrlInput.placeholder = DEFAULT_SUB_DICT_URL;
  if (wikiUrlInput) wikiUrlInput.placeholder = DEFAULT_WIKI_URL;

  const studyModeButtons = Array.from(document.querySelectorAll('#ottStudyModeGroup .ott-mode-btn'));
  const exampleBoxStyleSelect = document.getElementById('ottExampleBoxStyle');
  const frontReadingModeSelect = document.getElementById('ottFrontReadingMode');
  const frontSentenceModeSelect = document.getElementById('ottFrontSentenceMode');
  const frontSentenceModeLabel = document.getElementById('ottFrontSentenceModeLabel');
  const frontSentenceContextNote = document.getElementById('ottFrontSentenceContextNote');
  const highlightWordCheck = document.getElementById('ottHighlightWord');
  const highlightStyleWrap = document.getElementById('ottHighlightStyleWrap');
  const highlightStyleSelect = document.getElementById('ottHighlightStyle');
  const collapseDictCheck = document.getElementById('ottCollapseDict');
  const showBadgeCheck = document.getElementById('ottShowBadge');

  const wordDictCheck = document.getElementById('ottWordDictLink');
  const wordWikiCheck = document.getElementById('ottWordWikiLink');
  const wordTtsCheck = document.getElementById('ottWordTts');
  const sentTtsCheck = document.getElementById('ottSentTts');
  const koreanSubDictCheck = document.getElementById('ottKoreanSubDictLink');

  const ttsInfoBox = document.getElementById('ttsInfoBox');
  const ttsInfoBody = document.getElementById('ttsInfoBody');
  const ttsUnsupportedNote = document.getElementById('ttsUnsupportedNote');
  const previewTtsNote = document.getElementById('previewTtsNote');

  const tagsSampleInput = document.getElementById('ott_tags_sample');
  const tsvMappingBody = document.getElementById('ottTsvMappingBody');

  // 공용 꾸미기 패널 컨트롤
  const iconPositionSelect = document.getElementById('iconPosition');
  const ttsSpeedSelect = document.getElementById('ttsSpeed');
  const showHrAnswer = document.getElementById('showHrAnswer');
  const centerAlign = document.getElementById('centerAlign');
  const rtlForce = document.getElementById('rtlForce');
  const cardBaseFont = document.getElementById('cardBaseFont');
  const cardLineHeight = document.getElementById('cardLineHeight');
  const cardLineHeightNum = document.getElementById('cardLineHeightNum');
  const cardLineHeightVal = document.getElementById('cardLineHeightVal');

  // 미리보기 & 복사 DOM
  const tabFrontPreview = document.getElementById('tabFrontPreview');
  const tabBackPreview = document.getElementById('tabBackPreview');
  const flipCardBtn = document.getElementById('flipCardBtn');
  const toggleDarkModeBtn = document.getElementById('toggleDarkModeBtn');
  const ankiCardWrapper = document.getElementById('ankiCardWrapper');
  const liveCardRender = document.getElementById('liveCardRender');
  const currentCardSideBadge = document.getElementById('currentCardSideBadge');
  const { codeFrontText, codeBackText, codeCssText } = pasteHelper;

  // 글씨 꾸미기 Inspector
  const inspectorFieldName = document.getElementById('inspectorFieldName');
  const inspectorHiddenNotice = document.getElementById('inspectorHiddenNotice');
  const inspectorFieldChips = document.getElementById('inspectorFieldChips');
  const inspectorSize = document.getElementById('inspectorSize');
  const inspectorSizeNum = document.getElementById('inspectorSizeNum');
  const inspectorSizeVal = document.getElementById('inspectorSizeVal');
  const inspectorWeight = document.getElementById('inspectorWeight');
  const inspectorFont = document.getElementById('inspectorFont');
  const inspectorColor = document.getElementById('inspectorColor');
  const inspectorColorText = document.getElementById('inspectorColorText');
  const inspectorPresets = document.getElementById('inspectorPresets');

  const saveStatusIndicator = document.getElementById('saveStatusIndicator');
  const toastCtrl = C.createToastController(document.getElementById('toastNotification'));
  const showToast = msg => toastCtrl.showToast(msg);

  // ===== 3. OttSub 6개 고정 칸 & 상태 =====
  const SLOT_DEFS = [
    { id: 'word', col: 1, defaultName: 'Word', labelKey: 'ottsub.slot.word', role: 'accent', defaultSize: 30, defaultWeight: 'bold' },
    { id: 'reading', col: 2, defaultName: 'Reading', labelKey: 'ottsub.slot.reading', role: 'muted', defaultSize: 17, defaultWeight: 'normal' },
    { id: 'korean', col: 3, defaultName: 'Korean', labelKey: 'ottsub.slot.korean', role: 'main', defaultSize: 24, defaultWeight: 'bold' },
    { id: 'dictionary', col: 4, defaultName: 'Dictionary', labelKey: 'ottsub.slot.dictionary', role: 'muted', defaultSize: 15, defaultWeight: 'normal' },
    { id: 'sentenceOrig', col: 5, defaultName: 'Sentence_Original', labelKey: 'ottsub.slot.sentenceOrig', role: 'main', defaultSize: 18, defaultWeight: 'normal' },
    { id: 'sentenceKo', col: 6, defaultName: 'Sentence_KO', labelKey: 'ottsub.slot.sentenceKo', role: 'muted', defaultSize: 15, defaultWeight: 'normal' },
  ];

  // 언어별 OTT 자막 미리보기 예시
  const OTT_SAMPLES = {
    zh: {
      word: '认真',
      reading: 'rèn zhēn',
      korean: '진지하다, 성실하다',
      dictionary: 'conscientious; earnest; serious; to take seriously',
      sentenceOrig: '你认真的时候其实挺好看的。',
      sentenceKo: '네가 진지할 때는 사실 꽤 멋있어.',
      tags: 'OttSub lang_zh OttSub_창란결',
    },
    en: {
      word: 'procrastinate',
      reading: '/prəˈkræs.tɪ.neɪt/',
      korean: '미루다, 꾸물거리다',
      dictionary: 'to delay doing something that you should do, usually because you do not want to do it',
      sentenceOrig: "Stop procrastinating and just tell me what happened.",
      sentenceKo: '미루지 말고 무슨 일이 있었는지 그냥 말해 줘.',
      tags: 'OttSub lang_en OttSub_Stranger_Things',
    },
    ja: {
      word: '思い出す',
      reading: 'おもいだす (omoidasu)',
      korean: '떠올리다, 기억해 내다',
      dictionary: 'to recall; to remember; to call to mind',
      sentenceOrig: 'あの日の約束を今でもよく思い出す。',
      sentenceKo: '그날의 약속을 지금도 자주 떠올려.',
      tags: 'OttSub lang_ja OttSub_First_Love',
    },
    es: {
      word: 'atrevido',
      reading: 'a·tre·vi·do',
      korean: '대담한, 용감한',
      dictionary: 'bold; daring; audacious',
      sentenceOrig: 'Fue un plan muy atrevido, pero funcionó.',
      sentenceKo: '정말 대담한 계획이었지만 결국 통했어.',
      tags: 'OttSub lang_es OttSub_La_Casa_de_Papel',
    },
    fr: {
      word: 'bouleverser',
      reading: 'bul·vɛʁ·se',
      korean: '큰 충격을 주다, 뒤흔들다',
      dictionary: 'to deeply move; to upset; to turn upside down',
      sentenceOrig: 'Cette nouvelle a complètement bouleversé sa vie.',
      sentenceKo: '그 소식이 그녀의 삶을 완전히 뒤흔들어 놓았다.',
      tags: 'OttSub lang_fr OttSub_Lupin',
    },
    de: {
      word: 'vertrauen',
      reading: 'fɛɐ̯ˈtʁaʊ̯ən',
      korean: '신뢰하다, 믿다',
      dictionary: 'to trust; to have confidence in',
      sentenceOrig: 'Du musst mir einfach vertrauen.',
      sentenceKo: '넌 그냥 나를 믿어야 해.',
      tags: 'OttSub lang_de OttSub_Dark',
    },
    it: {
      word: 'indimenticabile',
      reading: 'in·di·men·ti·ˈka·bi·le',
      korean: '잊을 수 없는',
      dictionary: 'unforgettable; memorable',
      sentenceOrig: 'È stata una serata davvero indimenticabile.',
      sentenceKo: '정말 잊을 수 없는 저녁이었어.',
      tags: 'OttSub lang_it OttSub_Suburra',
    },
    ru: {
      word: 'надеяться',
      reading: 'naˈdʲeɪt͡sə',
      korean: '바라다, 기대하다',
      dictionary: 'to hope; to rely on',
      sentenceOrig: 'Я буду надеяться, что всё получится.',
      sentenceKo: '모든 게 잘 되기를 바랄게.',
      tags: 'OttSub lang_ru OttSub_OttSub_Show',
    },
    th: {
      word: 'ตั้งใจ',
      reading: 'tâng-jai',
      korean: '마음을 먹다, 집중하다',
      dictionary: 'to intend; to be determined; to pay attention',
      sentenceOrig: 'ฉันตั้งใจจะพูดความจริงกับเธอวันนี้',
      sentenceKo: '오늘 너에게 진실을 말하려고 마음먹었어.',
      tags: 'OttSub lang_th OttSub_Girl_From_Nowhere',
    },
    vi: {
      word: 'quyết định',
      reading: 'kwiət̚˧˦ ɗïŋ̟˧ˀ˨ʔ',
      korean: '결정하다, 결심',
      dictionary: 'to decide; decision',
      sentenceOrig: 'Tôi đã quyết định không bỏ cuộc.',
      sentenceKo: '나는 포기하지 않기로 결정했어.',
      tags: 'OttSub lang_vi OttSub_OttSub_Drama',
    },
    ar: {
      word: 'شجاعة',
      reading: 'shajāʻa',
      korean: '용기, 담력',
      dictionary: 'courage; bravery',
      sentenceOrig: 'تحتاج إلى شجاعة كبيرة لتبدأ من جديد.',
      sentenceKo: '다시 시작하려면 큰 용기가 필요해.',
      tags: 'OttSub lang_ar OttSub_AlRawabi',
    },
  };

  const deco = { ...DECO_DEFAULTS };
  let studyMode = 'word_to_ko'; // word_to_ko | context_to_ko | ko_to_word
  let currentPreviewSide = 'front';
  let selectedSlotIndex = 0;
  let langCombobox = null;

  const slots = SLOT_DEFS.map(def => {
    const theme0 = THEMES[0];
    const color = def.role === 'accent'
      ? theme0.colors[1]
      : (def.role === 'muted' ? theme0.colors[2] : theme0.colors[0]);
    return {
      ...def,
      nameInput: document.getElementById(`ott_${def.id}_name`),
      nameWarnEl: document.getElementById(`ott_${def.id}_warn`),
      sampleInput: document.getElementById(`ott_${def.id}_sample`),
      rowEl: document.querySelector(`[data-ott-slot-row="${def.id}"]`),
      style: {
        size: String(def.defaultSize),
        weight: def.defaultWeight,
        font: 'inherit',
        color,
      },
    };
  });

  // ===== 4. 언어 · 사전 · TTS · 예시 도우미 =====
  function getSelectedLanguage() {
    const list = window.LANGUAGES_DATA || [];
    return list.find(lang => lang.id === languageSelect.value) || list[0];
  }

  function getOttSampleForLang(lang) {
    if (!lang) return OTT_SAMPLES.zh;
    if (OTT_SAMPLES[lang.id]) return OTT_SAMPLES[lang.id];
    const s = lang.sample || {};
    const word = s.field2 || lang.name || 'Word';
    return {
      word,
      reading: lang.id === 'zh' ? (s.field3 || 'nǐ hǎo') : `/${word}/`,
      korean: s.field1 || '한국어 뜻',
      dictionary: `definition of ${word}`,
      sentenceOrig: s.field3 || `${word} ...`,
      sentenceKo: '자막 한국어 번역 예시입니다.',
      tags: `OttSub lang_${lang.id} OttSub_Sample_Show`,
    };
  }

  function isUntouchedOttSample(slotId, value) {
    const v = String(value || '').trim();
    if (!v) return true;
    if (Object.values(OTT_SAMPLES).some(entry => String(entry[slotId] || '').trim() === v)) return true;
    const list = window.LANGUAGES_DATA || [];
    return list.some(l => {
      const generated = getOttSampleForLang(l);
      return String(generated[slotId] || '').trim() === v;
    });
  }

  function applySampleForLanguage(lang, onlyUntouched = true) {
    const sample = getOttSampleForLang(lang);
    slots.forEach(slot => {
      if (!slot.sampleInput) return;
      if (!onlyUntouched || isUntouchedOttSample(slot.id, slot.sampleInput.value)) {
        slot.sampleInput.value = sample[slot.id] || '';
      }
    });
    if (tagsSampleInput && (!onlyUntouched || isUntouchedOttSample('tags', tagsSampleInput.value))) {
      tagsSampleInput.value = sample.tags || 'OttSub';
    }
  }

  const getLangDictUrl = lang => C.getLangDictUrl(lang, currentUiLang);
  const getLangDictName = lang => C.getLangDictName(lang, currentUiLang);
  const getTtsLangCode = () => C.getTtsLangCode(languageSelect.value);
  const isTtsSupported = () => C.isTtsSupported(languageSelect.value);

  function getTtsSpeed() {
    const val = ttsSpeedSelect ? ttsSpeedSelect.value : DEFAULT_TTS_SPEED;
    return TTS_SPEEDS.includes(val) ? val : DEFAULT_TTS_SPEED;
  }

  function getIconPosition() {
    const val = iconPositionSelect ? iconPositionSelect.value : DEFAULT_ICON_POSITION;
    return ICON_POSITIONS.includes(val) ? val : DEFAULT_ICON_POSITION;
  }

  function getSubDictName() { return t('editor.subDict.ko'); }
  function getSubDictLabel() { return `📘 ${getSubDictName()}`; }
  function getWikiDictName() { return t('editor.subDict.wiki'); }
  function getWikiDictLabel() { return `📖 ${getWikiDictName()}`; }

  function updateSubDictLabels() {
    document.querySelectorAll('.sub-dict-label').forEach(el => { el.textContent = getSubDictLabel(); });
    document.querySelectorAll('.wiki-dict-label').forEach(el => { el.textContent = getWikiDictLabel(); });
  }

  function getSlotById(id) {
    return slots.find(s => s.id === id);
  }

  function getAnkiFieldName(slotOrId) {
    const slot = typeof slotOrId === 'string' ? getSlotById(slotOrId) : slotOrId;
    if (!slot) return '';
    return C.sanitizeAnkiFieldName(slot.nameInput ? slot.nameInput.value : '', slot.defaultName);
  }

  function getSlotDisplayName(slot) {
    const raw = slot && slot.nameInput ? slot.nameInput.value.trim() : '';
    return raw || slot.defaultName;
  }

  function getSlotSample(slotOrId) {
    const slot = typeof slotOrId === 'string' ? getSlotById(slotOrId) : slotOrId;
    if (!slot) return '';
    const v = slot.sampleInput ? slot.sampleInput.value.trim() : '';
    return v || getSlotDisplayName(slot);
  }

  function updateFieldNameWarning(slot) {
    if (!slot || !slot.nameWarnEl || !slot.nameInput) return;
    const issue = C.getFieldNameIssue(slot.nameInput.value, t);
    slot.nameWarnEl.textContent = issue;
    slot.nameWarnEl.classList.toggle('hidden', !issue);
  }

  function renderTsvMappingTable() {
    if (!tsvMappingBody) return;
    const rows = slots.map(slot => `
      <tr>
        <td>${slot.col}</td>
        <td>${escapeHtml(t(slot.labelKey))}</td>
        <td><code>${escapeHtml(getAnkiFieldName(slot))}</code></td>
      </tr>`).join('');
    tsvMappingBody.innerHTML = rows + `
      <tr>
        <td>7</td>
        <td>${escapeHtml(t('ottsub.tsv.tagsMeaning'))}</td>
        <td><code>${escapeHtml(t('ottsub.tsv.tagsTarget'))}</code></td>
      </tr>`;
  }

  function updateTtsUi() {
    const supported = isTtsSupported();
    [wordTtsCheck, sentTtsCheck].forEach(chk => {
      if (!chk) return;
      chk.disabled = !supported;
      const label = chk.closest('label');
      if (label) {
        label.classList.toggle('is-disabled', !supported);
        label.title = supported ? t('editor.field.ttsTitle') : t('editor.field.ttsUnsupportedTitle');
      }
    });
    const anyOn = supported && Boolean((wordTtsCheck && wordTtsCheck.checked) || (sentTtsCheck && sentTtsCheck.checked));
    if (ttsInfoBox) ttsInfoBox.classList.toggle('hidden', supported && !anyOn);
    if (ttsInfoBody) ttsInfoBody.classList.toggle('hidden', !supported);
    if (ttsUnsupportedNote) ttsUnsupportedNote.classList.toggle('hidden', supported);
    if (previewTtsNote) previewTtsNote.classList.toggle('hidden', !anyOn);
  }

  function updateLinkUrlWarnings() {
    const check = (warnEl, url, isUsed) => {
      if (!warnEl) return;
      const value = String(url || '').trim();
      let msg = '';
      if (isUsed && !value) msg = t('editor.step1.urlEmptyWarning');
      else if (value && !isHttpUrl(value)) msg = t('editor.step1.urlInvalidWarning');
      warnEl.textContent = msg;
      warnEl.classList.toggle('hidden', !msg);
    };
    check(dictUrlWarn, dictUrlInput.value, Boolean(wordDictCheck && wordDictCheck.checked));
    check(subDictUrlWarn, subDictUrlInput ? subDictUrlInput.value : '', Boolean(koreanSubDictCheck && koreanSubDictCheck.checked));
    check(wikiUrlWarn, wikiUrlInput ? wikiUrlInput.value : '', Boolean(wordWikiCheck && wordWikiCheck.checked));

    const hasWarning = [dictUrlWarn, subDictUrlWarn, wikiUrlWarn].some(el => el && !el.classList.contains('hidden'));
    if (hasWarning && editorAdvancedSettings && !editorAdvancedSettings.open) editorAdvancedSettings.open = true;
  }

  function updateModeControlsUi() {
    studyModeButtons.forEach(btn => {
      const active = btn.dataset.mode === studyMode;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });

    if (highlightStyleWrap && highlightWordCheck) {
      highlightStyleWrap.classList.toggle('hidden', !highlightWordCheck.checked);
    }

    const isContext = studyMode === 'context_to_ko';
    const isKoToWord = studyMode === 'ko_to_word';

    if (frontSentenceModeLabel) {
      frontSentenceModeLabel.textContent = t(isKoToWord ? 'ottsub.layout.frontSentenceKoLabel' : 'ottsub.layout.frontSentenceLabel');
    }
    if (frontSentenceModeSelect) {
      frontSentenceModeSelect.disabled = isContext;
    }
    if (frontSentenceContextNote) {
      frontSentenceContextNote.classList.toggle('hidden', !isContext);
    }
  }

  // ===== 5. 언어 변경 & 테마 적용 =====
  function onLanguageChange(isUserManualChange = true, shouldSave = true, opts = {}) {
    const lang = getSelectedLanguage();
    dictUrlInput.value = getLangDictUrl(lang);
    dictNameTag.textContent = getLangDictName(lang);

    rtlNotice.classList.toggle('hidden', !lang.isRTL);
    if (opts.prevLang) {
      if (rtlForce.checked === Boolean(opts.prevLang.isRTL)) rtlForce.checked = Boolean(lang.isRTL);
    } else if (isUserManualChange) {
      rtlForce.checked = Boolean(lang.isRTL);
    }

    if (isUserManualChange) {
      applySampleForLanguage(lang, true);
    }

    updateTtsUi();
    updateAll(shouldSave);
  }

  function getDefaultSlotStyle(slotIdx, themeId) {
    const slot = slots[slotIdx] || slots[0];
    const theme = THEMES.find(th => th.id === themeId) || THEMES[0];
    const color = slot.role === 'accent'
      ? theme.colors[1]
      : (slot.role === 'muted' ? theme.colors[2] : theme.colors[0]);
    return {
      size: String(slot.defaultSize),
      weight: slot.defaultWeight,
      font: 'inherit',
      color,
    };
  }

  function applyTheme(themeId) {
    const theme = THEMES.find(th => th.id === themeId) || THEMES[0];
    Object.assign(deco, DECO_DEFAULTS, theme.deco, { theme: theme.id });
    if (cardBaseFont) cardBaseFont.value = theme.font;
    slots.forEach((slot, idx) => {
      const defStyle = getDefaultSlotStyle(idx, theme.id);
      slot.style.color = defStyle.color;
    });
    decoPanel.syncControls(deco);
    updateAll();
    showToast(t('editor.deco.themeApplied', { name: t(`editor.theme.${theme.id}`) }));
  }

  // ===== 6. 슬롯 가시성 · Inspector · TTS 미리듣기 =====
  function isSlotVisibleOnSide(slotId, side) {
    const readMode = frontReadingModeSelect ? frontReadingModeSelect.value : 'hide';
    const sentMode = frontSentenceModeSelect ? frontSentenceModeSelect.value : 'hint';
    if (side === 'front') {
      if (studyMode === 'word_to_ko') {
        if (slotId === 'word') return true;
        if (slotId === 'reading') return readMode !== 'hide';
        if (slotId === 'sentenceOrig') return sentMode !== 'hide';
        return false;
      }
      if (studyMode === 'context_to_ko') {
        if (slotId === 'word' || slotId === 'sentenceOrig') return true;
        if (slotId === 'reading') return readMode !== 'hide';
        return false;
      }
      // ko_to_word
      if (slotId === 'korean') return true;
      if (slotId === 'sentenceKo') return sentMode !== 'hide';
      return false;
    }
    // back
    return true;
  }

  function selectSlot(idx) {
    selectedSlotIndex = Math.max(0, Math.min(idx, slots.length - 1));
    renderPreview();
  }

  function syncInspector() {
    if (!inspectorSize) return;
    const slot = slots[selectedSlotIndex];
    if (!slot) return;

    inspectorFieldName.textContent = `${slot.col}. ${t(slot.labelKey)} (${getSlotDisplayName(slot)})`;
    inspectorHiddenNotice.classList.toggle('hidden', isSlotVisibleOnSide(slot.id, currentPreviewSide));

    const setIfIdle = (el, val) => {
      if (el && document.activeElement !== el) el.value = val;
    };
    setIfIdle(inspectorSize, slot.style.size);
    setIfIdle(inspectorSizeNum, slot.style.size);
    inspectorSizeVal.textContent = slot.style.size;
    setIfIdle(inspectorWeight, slot.style.weight);
    setIfIdle(inspectorFont, slot.style.font);
    setIfIdle(inspectorColor, slot.style.color);
    setIfIdle(inspectorColorText, slot.style.color);

    inspectorFieldChips.innerHTML = '';
    slots.forEach((s, idx) => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'inspector-chip' + (idx === selectedSlotIndex ? ' active' : '');
      chip.textContent = `${idx + 1}. ${t(s.labelKey)}`;
      chip.addEventListener('click', () => selectSlot(idx));
      inspectorFieldChips.appendChild(chip);
    });

    slots.forEach((s, idx) => {
      if (s.rowEl) s.rowEl.classList.toggle('is-selected', idx === selectedSlotIndex);
    });
  }

  function initInspectorEvents() {
    if (!inspectorSize) return;
    const currentSlot = () => slots[selectedSlotIndex];

    inspectorSize.addEventListener('input', (e) => {
      const s = currentSlot();
      if (!s) return;
      s.style.size = String(e.target.value);
      inspectorSizeNum.value = s.style.size;
      inspectorSizeVal.textContent = s.style.size;
      updateAll();
    });

    inspectorSizeNum.addEventListener('input', (e) => {
      const s = currentSlot();
      if (!s) return;
      const val = Math.round(clampNumber(e.target.value, SIZE_MIN, SIZE_MAX, s.defaultSize));
      s.style.size = String(val);
      inspectorSize.value = val;
      inspectorSizeVal.textContent = val;
      updateAll();
    });

    inspectorSizeNum.addEventListener('change', () => {
      const s = currentSlot();
      if (!s) return;
      inspectorSizeNum.value = s.style.size;
      inspectorSizeVal.textContent = s.style.size;
    });

    inspectorWeight.addEventListener('change', () => {
      const s = currentSlot();
      if (!s) return;
      s.style.weight = inspectorWeight.value;
      updateAll();
    });

    inspectorFont.addEventListener('change', () => {
      const s = currentSlot();
      if (!s) return;
      s.style.font = inspectorFont.value;
      updateAll();
    });

    const applyColor = (color) => {
      const s = currentSlot();
      if (!s) return;
      s.style.color = color;
      inspectorColor.value = color;
      inspectorColorText.value = color;
      updateAll();
    };

    inspectorColor.addEventListener('input', () => applyColor(inspectorColor.value));

    inspectorColorText.addEventListener('input', (e) => {
      let val = e.target.value.trim();
      if (/^[0-9A-Fa-f]{6}$/.test(val)) val = '#' + val;
      if (/^#[0-9A-Fa-f]{6}$/.test(val)) applyColor(val.toLowerCase());
    });

    inspectorColorText.addEventListener('change', (e) => {
      const norm = normalizeHexColor(e.target.value);
      if (norm) applyColor(norm);
      const s = currentSlot();
      if (s) inspectorColorText.value = s.style.color;
    });

    inspectorPresets.querySelectorAll('.preset-dot').forEach(btn => {
      btn.addEventListener('click', () => {
        if (btn.dataset.color) applyColor(btn.dataset.color);
      });
    });

    liveCardRender.addEventListener('click', (e) => {
      const ttsBtn = e.target.closest('.preview-tts-btn');
      if (ttsBtn) {
        const slotId = ttsBtn.dataset.ttsSlot;
        C.speakPreviewText({
          text: getSlotSample(slotId),
          langId: languageSelect.value,
          speed: getTtsSpeed(),
          showToast,
          t,
        });
        return;
      }
      if (e.target.closest('a, summary')) return;
      const targetEl = e.target.closest('[data-ott-slot]');
      if (!targetEl) return;
      const idx = slots.findIndex(s => s.id === targetEl.dataset.ottSlot);
      if (idx !== -1 && idx !== selectedSlotIndex) selectSlot(idx);
    });
  }

  // ===== 7. 링크 / TTS / 하이라이트 / 배지 빌더 =====
  function getLinkTargetsForSlot(slotId) {
    const targets = [];
    if (slotId === 'word') {
      if (wordDictCheck && wordDictCheck.checked) {
        targets.push({ cls: 'dict-btn', icon: '🌐', title: t('editor.link.dictTitle'), url: dictUrlInput.value.trim() });
      }
      if (wordWikiCheck && wordWikiCheck.checked) {
        targets.push({ cls: 'wiki-btn', icon: '📖', title: t('editor.link.wikiTitle'), url: wikiUrlInput ? wikiUrlInput.value.trim() : DEFAULT_WIKI_URL });
      }
    } else if (slotId === 'korean') {
      if (koreanSubDictCheck && koreanSubDictCheck.checked) {
        targets.push({ cls: 'subdict-btn', icon: '📘', title: t('editor.link.subDictTitle', { name: getSubDictName() }), url: subDictUrlInput ? subDictUrlInput.value.trim() : DEFAULT_SUB_DICT_URL });
      }
    }
    return targets.filter(target => isHttpUrl(target.url));
  }

  function slotHasTts(slotId) {
    if (!isTtsSupported()) return false;
    if (slotId === 'word') return Boolean(wordTtsCheck && wordTtsCheck.checked);
    if (slotId === 'sentenceOrig') return Boolean(sentTtsCheck && sentTtsCheck.checked);
    return false;
  }

  function buildAnkiTtsTag(slotId) {
    if (!slotHasTts(slotId)) return '';
    const code = getTtsLangCode();
    if (!code) return '';
    const speed = getTtsSpeed();
    const opts = speed === DEFAULT_TTS_SPEED ? code : `${code} speed=${speed}`;
    return `<span class="tts-btn">{{tts ${opts}:${getAnkiFieldName(slotId)}}}</span>`;
  }

  function buildPreviewTtsBtn(slotId) {
    if (!slotHasTts(slotId)) return '';
    const title = escapeHtml(t('editor.tts.previewTitle'));
    return `<button type="button" class="preview-tts-btn" data-tts-slot="${slotId}" title="${title}" aria-label="${title}" style="${LINK_BTN_DECLS.join(' ')}">🔊</button>`;
  }

  function buildPreviewLinkButtons(slotId, sampleText) {
    const targets = getLinkTargetsForSlot(slotId);
    if (!targets.length) return '';
    const targetAttr = linkNewTab.checked ? ' target="_blank"' : '';
    const shouldClean = Boolean(linkCleanQuery && linkCleanQuery.checked);
    const cleaned = shouldClean ? C.cleanLinkQuery(sampleText) : sampleText;
    const query = (cleaned || String(sampleText || '')).trim();
    return targets.map(target =>
      `<a class="link-btn ${target.cls}" href="${escapeHtml(target.url + encodeURIComponent(query))}"${targetAttr} title="${escapeHtml(target.title)}" style="${LINK_BTN_DECLS.join(' ')}">${target.icon}</a>`
    ).join('');
  }

  function wrapPreviewIcons(iconsHtml) {
    if (!iconsHtml) return '';
    const decls = C.getFieldIconsDecls(getIconPosition(), centerAlign.checked).join(' ');
    return `<span class="field-icons" style="${escapeHtml(decls)}">${iconsHtml}</span>`;
  }

  function buildAnkiFieldInner(slotId, withTts = true, innerSpanClass = '') {
    const name = getAnkiFieldName(slotId);
    const targets = getLinkTargetsForSlot(slotId);
    const tts = withTts ? buildAnkiTtsTag(slotId) : '';
    const targetAttr = linkNewTab.checked ? ' target="_blank"' : '';
    const buttons = targets.map(target => {
      const base = escapeHtml(target.url);
      return `<a class="link-btn ${target.cls}" href="${base}{{text:${name}}}" data-base="${base}"${targetAttr} title="${escapeHtml(target.title)}">${target.icon}</a>`;
    }).join('');

    const rawToken = innerSpanClass
      ? `<span class="${innerSpanClass}">{{${name}}}</span>`
      : `{{${name}}}`;
    const valueHtml = targets.length
      ? `<span class="link-src">${rawToken}</span>`
      : rawToken;
    const iconsHtml = (buttons || tts)
      ? `{{#${name}}}<span class="field-icons">${buttons}${tts}</span>{{/${name}}}`
      : '';
    return valueHtml + iconsHtml;
  }

  function highlightTextHtml(sentence, word, hlCssText) {
    const text = String(sentence || '');
    const target = String(word || '').trim();
    if (!target || !highlightWordCheck || !highlightWordCheck.checked) return escapeHtml(text);
    const escapedRe = target.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(escapedRe, 'gi');
    let last = 0;
    let out = '';
    let m;
    while ((m = re.exec(text)) !== null) {
      if (m.index > last) out += escapeHtml(text.slice(last, m.index));
      out += `<span class="ott-hl" style="${escapeHtml(hlCssText)}">${escapeHtml(m[0])}</span>`;
      last = m.index + m[0].length;
      if (m[0].length === 0) break;
    }
    if (last < text.length) out += escapeHtml(text.slice(last));
    return out || escapeHtml(text);
  }

  function parseOttShowTitles(tagsStr) {
    return String(tagsStr || '')
      .split(/\s+/)
      .map(tok => tok.trim())
      .filter(tok => tok.indexOf('OttSub_') === 0 && tok.length > 7)
      .map(tok => tok.slice(7).replace(/_/g, ' '));
  }

  // ===== 8. OttSub Anki 앞면 · 뒷면 · CSS 생성 =====
  function buildOttCardScript(opts) {
    const parts = [];
    if (opts.hasLinkSrc) {
      const shouldClean = Boolean(linkCleanQuery && linkCleanQuery.checked);
      parts.push(`  var clean = ${shouldClean ? 'true' : 'false'};
  var stripRe = /\\[[^\\]]*\\]|［[^］]*］|【[^】]*】|〔[^〕]*〕|\\([^)]*\\)|（[^）]*）|<[^>]*>|〈[^〉]*〉|《[^》]*》/g;
  var splitRe = /[,;，、；/]/;
  var punctRe = /^[:\\-~·/\\s]+/;
  var fallbackRe = /[\\[［【〔(（<〈《]([^\\]］】〕)）>〉》]+)[\\]］】〕)）>〉》]/;
  function updateLinks() {
    each(document.querySelectorAll('.link-src'), function (src) {
      var copy = src.cloneNode(true);
      each(copy.querySelectorAll('.replay-button, audio, script, style'), function (el) { el.parentNode.removeChild(el); });
      each(copy.querySelectorAll('br, div, p, li'), function (el) { el.parentNode.insertBefore(document.createTextNode(' '), el); });
      var raw = copy.textContent.replace(/\\s+/g, ' ').trim();
      var q = raw;
      if (clean) {
        var stripped = raw.replace(stripRe, '').split(splitRe)[0].replace(punctRe, '').trim();
        if (!stripped) {
          var m = raw.match(fallbackRe);
          stripped = m ? m[1].trim() : raw;
        }
        q = stripped || raw;
      }
      var parent = src.parentNode;
      if (parent) {
        each(parent.querySelectorAll('.link-btn[data-base]'), function (a) {
          a.setAttribute('href', a.getAttribute('data-base') + encodeURIComponent(q));
        });
      }
    });
  }
  updateLinks();
  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest ? e.target.closest('.link-btn[data-base]') : null;
    if (a) { updateLinks(); }
  }, true);`);
    }

    if (opts.hasHighlight) {
      parts.push(`  function highlightTargets() {
    each(document.querySelectorAll('.ott-sent-orig-text[data-word]'), function (el) {
      if (el.getAttribute('data-ott-hl') === '1') return;
      var word = (el.getAttribute('data-word') || '').trim();
      if (!word) return;
      el.setAttribute('data-ott-hl', '1');
      var re = new RegExp(word.replace(/[.*+?^$()|[\\]\\\\{}]/g, '\\\\$&'), 'gi');
      var nodes = [];
      (function walk(node) {
        for (var c = node.firstChild; c; c = c.nextSibling) {
          if (c.nodeType === 3) nodes.push(c);
          else if (c.nodeType === 1 && !/^(SCRIPT|STYLE)$/i.test(c.tagName)) walk(c);
        }
      })(el);
      each(nodes, function (textNode) {
        var val = textNode.nodeValue;
        re.lastIndex = 0;
        if (!re.test(val)) return;
        re.lastIndex = 0;
        var frag = document.createDocumentFragment();
        var last = 0, m;
        while ((m = re.exec(val)) !== null) {
          if (m.index > last) frag.appendChild(document.createTextNode(val.slice(last, m.index)));
          var span = document.createElement('span');
          span.className = 'ott-hl';
          span.textContent = m[0];
          frag.appendChild(span);
          last = m.index + m[0].length;
          if (m[0].length === 0) break;
        }
        if (last < val.length) frag.appendChild(document.createTextNode(val.slice(last)));
        textNode.parentNode.replaceChild(frag, textNode);
      });
    });
  }
  highlightTargets();`);
    }

    if (opts.hasBadge) {
      parts.push(`  function renderShowBadges() {
    each(document.querySelectorAll('.ott-show-badge[data-tags]'), function (el) {
      var tags = (el.getAttribute('data-tags') || '').split(/\\s+/);
      var shows = [];
      each(tags, function (tok) {
        if (tok.indexOf('OttSub_') === 0 && tok.length > 7) {
          shows.push(tok.slice(7).replace(/_/g, ' '));
        }
      });
      if (shows.length) {
        el.textContent = '🎬 ' + shows.join(' · ');
        el.style.display = 'inline-block';
      }
    });
  }
  renderShowBadges();`);
    }

    if (!parts.length) return '';
    return `<script>
(function () {
  var each = function (list, fn) { Array.prototype.forEach.call(list, fn); };
  function runAll() {
${parts.join('\n')}
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', runAll);
  } else {
    runAll();
  }
})();
</script>`;
  }

  function buildAnkiShowBadgeHtml() {
    if (!showBadgeCheck || !showBadgeCheck.checked) return '';
    return '<div class="ott-show-badge" data-tags="{{Tags}}" style="display:none;"></div>';
  }

  function buildAnkiReadingHtml(withHintWrapper) {
    const name = getAnkiFieldName('reading');
    const inner = `<div class="ott-slot-reading ott-reading">{{${name}}}</div>`;
    if (withHintWrapper) {
      return `{{#${name}}}<details class="ott-hint-details"><summary>${escapeHtml(t('ottsub.card.readingHintBtn'))}</summary>${inner}</details>{{/${name}}}`;
    }
    return `{{#${name}}}${inner}{{/${name}}}`;
  }

  function buildAnkiWordGroupHtml(withTts, readingOnFront) {
    const wordInner = buildAnkiFieldInner('word', withTts);
    const parts = [`<div class="ott-slot-word ott-word-block">${wordInner}</div>`];
    if (readingOnFront === 'show') parts.push(buildAnkiReadingHtml(false));
    else if (readingOnFront === 'hint') parts.push(buildAnkiReadingHtml(true));
    else if (readingOnFront === 'back') parts.push(buildAnkiReadingHtml(false));
    return `<div class="ott-word-group">\n  ${parts.join('\n  ')}\n</div>`;
  }

  function buildAnkiExampleBoxHtml(opts) {
    const boxStyle = exampleBoxStyleSelect ? exampleBoxStyleSelect.value : 'card';
    const wordName = getAnkiFieldName('word');
    const origName = getAnkiFieldName('sentenceOrig');
    const koName = getAnkiFieldName('sentenceKo');
    const hlAttr = highlightWordCheck && highlightWordCheck.checked ? ` data-word="{{text:${wordName}}}"` : '';

    const origInner = `<span class="ott-sent-orig-text"${hlAttr}>{{${origName}}}</span>`;
    const origTargets = getLinkTargetsForSlot('sentenceOrig'); // currently empty
    const origTts = opts.withOrigTts ? buildAnkiTtsTag('sentenceOrig') : '';
    const origContent = origTargets.length
      ? `<span class="link-src">${origInner}</span>{{#${origName}}}<span class="field-icons">${origTts}</span>{{/${origName}}}`
      : (origTts ? `${origInner}{{#${origName}}}<span class="field-icons">${origTts}</span>{{/${origName}}}` : origInner);

    const lines = [];
    if (opts.includeOrig) {
      lines.push(`{{#${origName}}}<div class="ott-slot-sentenceOrig ott-sent-orig">${origContent}</div>{{/${origName}}}`);
    }
    if (opts.includeKo) {
      lines.push(`{{#${koName}}}<div class="ott-slot-sentenceKo ott-sent-ko">{{${koName}}}</div>{{/${koName}}}`);
    }
    if (!lines.length) return '';

    const guardField = opts.includeOrig && opts.includeKo ? '' : (opts.includeOrig ? origName : koName);
    const boxHtml = `<div class="ott-example-box is-${boxStyle}">\n  ${lines.join('\n  ')}\n</div>`;
    return guardField ? `{{#${guardField}}}${boxHtml}{{/${guardField}}}` : boxHtml;
  }

  function generateFrontTemplate() {
    const parts = [];
    const badge = buildAnkiShowBadgeHtml();
    if (badge) parts.push(badge);

    const readMode = frontReadingModeSelect ? frontReadingModeSelect.value : 'hide';
    const sentMode = frontSentenceModeSelect ? frontSentenceModeSelect.value : 'hint';

    if (studyMode === 'word_to_ko') {
      parts.push(buildAnkiWordGroupHtml(true, readMode));
      if (sentMode === 'show') {
        parts.push(buildAnkiExampleBoxHtml({ includeOrig: true, includeKo: false, withOrigTts: true }));
      } else if (sentMode === 'hint') {
        const origName = getAnkiFieldName('sentenceOrig');
        const box = buildAnkiExampleBoxHtml({ includeOrig: true, includeKo: false, withOrigTts: true });
        parts.push(`{{#${origName}}}<details class="ott-hint-details"><summary>${escapeHtml(t('ottsub.card.sentenceHintBtn'))}</summary>${box}</details>{{/${origName}}}`);
      }
    } else if (studyMode === 'context_to_ko') {
      parts.push(buildAnkiWordGroupHtml(true, readMode));
      parts.push(buildAnkiExampleBoxHtml({ includeOrig: true, includeKo: false, withOrigTts: true }));
    } else {
      // ko_to_word
      const koName = getAnkiFieldName('korean');
      parts.push(`<div class="ott-slot-korean ott-korean">${buildAnkiFieldInner('korean', false)}</div>`);
      if (sentMode === 'show') {
        parts.push(buildAnkiExampleBoxHtml({ includeOrig: false, includeKo: true, withOrigTts: false }));
      } else if (sentMode === 'hint') {
        const sentKoName = getAnkiFieldName('sentenceKo');
        const box = buildAnkiExampleBoxHtml({ includeOrig: false, includeKo: true, withOrigTts: false });
        parts.push(`{{#${sentKoName}}}<details class="ott-hint-details"><summary>${escapeHtml(t('ottsub.card.sentenceKoHintBtn'))}</summary>${box}</details>{{/${sentKoName}}}`);
      }
      // keep koName referenced cleanly
      void koName;
    }

    const wrapped = C.wrapCardBox(parts.join('\n\n'), deco);
    const script = buildOttCardScript({
      hasLinkSrc: wrapped.includes('class="link-src"'),
      hasHighlight: Boolean(highlightWordCheck && highlightWordCheck.checked && wrapped.includes('ott-sent-orig-text')),
      hasBadge: Boolean(showBadgeCheck && showBadgeCheck.checked),
    });
    return script ? `${wrapped}\n\n${script}` : wrapped;
  }

  function generateBackTemplate() {
    const parts = [];
    const badge = buildAnkiShowBadgeHtml();
    if (badge) parts.push(badge);

    const dictName = getAnkiFieldName('dictionary');
    const hrTag = showHrAnswer.checked ? '<hr id="answer">' : '';

    if (studyMode === 'ko_to_word') {
      parts.push(`<div class="ott-slot-korean ott-korean">${buildAnkiFieldInner('korean', false)}</div>`);
      if (hrTag) parts.push(hrTag);
      parts.push(buildAnkiWordGroupHtml(true, 'back'));
    } else {
      parts.push(buildAnkiWordGroupHtml(false, 'back'));
      if (hrTag) parts.push(hrTag);
      parts.push(`<div class="ott-slot-korean ott-korean">${buildAnkiFieldInner('korean', false)}</div>`);
    }

    const exBox = buildAnkiExampleBoxHtml({
      includeOrig: true,
      includeKo: true,
      withOrigTts: studyMode === 'ko_to_word',
    });
    if (exBox) parts.push(exBox);

    if (collapseDictCheck && collapseDictCheck.checked) {
      parts.push(`{{#${dictName}}}<details class="ott-dict-details"><summary>${escapeHtml(t('ottsub.card.dictToggleBtn'))}</summary><div class="ott-slot-dictionary ott-dict-body">{{${dictName}}}</div></details>{{/${dictName}}}`);
    } else {
      parts.push(`{{#${dictName}}}<div class="ott-slot-dictionary ott-dict-body">{{${dictName}}}</div>{{/${dictName}}}`);
    }

    const wrapped = C.wrapCardBox(parts.join('\n\n'), deco);
    const script = buildOttCardScript({
      hasLinkSrc: wrapped.includes('class="link-src"'),
      hasHighlight: Boolean(highlightWordCheck && highlightWordCheck.checked && wrapped.includes('ott-sent-orig-text')),
      hasBadge: Boolean(showBadgeCheck && showBadgeCheck.checked),
    });
    return script ? `${wrapped}\n\n${script}` : wrapped;
  }

  // ===== 9. OttSub 전용 CSS (공용 골격 + 예문 박스/배지/하이라이트/접기) =====
  function getSlotStyleDecls(slot, colorOverride) {
    const decls = [`font-size: ${slot.style.size}px;`];
    if (slot.style.font && slot.style.font !== 'inherit') {
      decls.push(`font-family: ${getFontFamilyCss(slot.style.font)};`);
    }
    if (slot.style.weight && slot.style.weight !== 'normal') {
      decls.push(`font-weight: ${slot.style.weight};`);
    }
    decls.push(`color: ${colorOverride || slot.style.color};`);
    return decls;
  }

  function getOttPalette(isNight) {
    const look = C.getDecoLook(isNight, deco);
    const surface = look.hasBox ? look.boxColor : C.getBackgroundColor(look, deco);
    const accentBase = look.fieldColor(getSlotById('word').style.color);
    const darkSurface = C.isDarkColor(surface);
    const hlStyle = highlightStyleSelect ? highlightStyleSelect.value : 'tint';

    let hlBg = 'transparent';
    let hlColor = accentBase;
    let hlBorder = 'none';
    if (hlStyle === 'tint') {
      hlBg = C.hexToRgba(accentBase, darkSurface ? 0.24 : 0.14);
      hlColor = darkSurface ? C.ensureContrast(accentBase, surface, 4.5) : accentBase;
    } else if (hlStyle === 'underline') {
      hlBorder = `2px solid ${accentBase}`;
      hlColor = look.text;
    } else {
      hlColor = accentBase;
    }

    return {
      look,
      surface,
      accentBase,
      darkSurface,
      badgeBg: C.mixHex(surface, accentBase, darkSurface ? 0.24 : 0.12),
      badgeColor: darkSurface ? C.ensureContrast(accentBase, surface, 4.5) : accentBase,
      exBg: C.mixHex(surface, look.text, darkSurface ? 0.08 : 0.04),
      exBorder: C.mixHex(surface, look.text, darkSurface ? 0.2 : 0.14),
      exQuoteBorder: accentBase,
      chipBg: C.mixHex(surface, look.text, darkSurface ? 0.12 : 0.06),
      chipBorder: C.mixHex(surface, look.text, darkSurface ? 0.24 : 0.18),
      chipText: look.fieldColor(deco.mutedColor),
      hlBg,
      hlColor,
      hlBorder,
    };
  }

  function generateCssTemplate() {
    const lightPal = getOttPalette(false);
    const nightPal = getOttPalette(true);
    const isRtl = rtlForce.checked;
    const exAlign = isRtl ? 'right' : 'left';

    let slotLightCss = '';
    let slotNightCss = '';
    slots.forEach(slot => {
      const darkColor = nightPal.look.fieldColor(slot.style.color);
      slotLightCss += `\n.ott-slot-${slot.id} {\n  ${getSlotStyleDecls(slot).join('\n  ')}\n}`;
      slotNightCss += `\n.nightMode .ott-slot-${slot.id},\n.night_mode .ott-slot-${slot.id},\n.nightMode .ott-slot-${slot.id} a,\n.night_mode .ott-slot-${slot.id} a {\n  color: ${darkColor} !important;\n}`;
    });

    const extraLightCss = `

/* OttSub 전용 구성 요소 */
.ott-show-badge {
  display: inline-block;
  font-size: 12px;
  font-weight: 700;
  padding: 3px 10px;
  border-radius: 999px;
  margin-bottom: 10px;
  background-color: ${lightPal.badgeBg};
  color: ${lightPal.badgeColor};
}

.ott-word-group {
  margin-bottom: 10px;
}

.ott-word-block {
  margin-bottom: 4px;
}

.ott-reading {
  margin-top: 2px;
  margin-bottom: 8px;
}

.ott-korean {
  margin-bottom: 8px;
}

.ott-example-box {
  margin: 12px auto;
  max-width: 100%;
  box-sizing: border-box;
}

.ott-example-box.is-card {
  padding: 12px 14px;
  border-radius: 12px;
  background-color: ${lightPal.exBg};
  border: 1px solid ${lightPal.exBorder};
}

.ott-example-box.is-quote {
  padding: 8px 12px;
  text-align: ${exAlign};
  border-${isRtl ? 'right' : 'left'}: 4px solid ${lightPal.exQuoteBorder};
}

.ott-example-box.is-plain {
  padding: 6px 4px;
}

.ott-sent-orig {
  margin-bottom: 4px;
}

.ott-sent-ko {
  margin-top: 4px;
  margin-bottom: 0;
}

.ott-hl {
  font-weight: 700;
  color: ${lightPal.hlColor};
  background-color: ${lightPal.hlBg};
  border-bottom: ${lightPal.hlBorder};
  padding: ${lightPal.hlBg === 'transparent' ? '0' : '1px 4px'};
  border-radius: ${lightPal.hlBg === 'transparent' ? '0' : '4px'};
}

.ott-hint-details,
.ott-dict-details {
  margin: 8px auto;
}

.ott-hint-details > summary,
.ott-dict-details > summary {
  display: inline-block;
  list-style: none;
  cursor: pointer;
  font-size: 13px;
  font-weight: 600;
  padding: 4px 12px;
  border-radius: 999px;
  background-color: ${lightPal.chipBg};
  border: 1px solid ${lightPal.chipBorder};
  color: ${lightPal.chipText};
}

.ott-hint-details > summary::-webkit-details-marker,
.ott-dict-details > summary::-webkit-details-marker {
  display: none;
}

.ott-dict-body {
  margin-top: 8px;
}

/* ${t('editor.cssComment.fieldStyles')} */${slotLightCss}`;

    const extraNightCss = `

.nightMode .ott-show-badge,
.night_mode .ott-show-badge {
  background-color: ${nightPal.badgeBg};
  color: ${nightPal.badgeColor};
}

.nightMode .ott-example-box.is-card,
.night_mode .ott-example-box.is-card {
  background-color: ${nightPal.exBg};
  border-color: ${nightPal.exBorder};
}

.nightMode .ott-example-box.is-quote,
.night_mode .ott-example-box.is-quote {
  border-${isRtl ? 'right' : 'left'}-color: ${nightPal.exQuoteBorder};
}

.nightMode .ott-hl,
.night_mode .ott-hl {
  color: ${nightPal.hlColor};
  background-color: ${nightPal.hlBg};
  border-bottom: ${nightPal.hlBorder};
}

.nightMode .ott-hint-details > summary,
.night_mode .ott-hint-details > summary,
.nightMode .ott-dict-details > summary,
.night_mode .ott-dict-details > summary {
  background-color: ${nightPal.chipBg};
  border-color: ${nightPal.chipBorder};
  color: ${nightPal.chipText};
}

/* ${t('editor.cssComment.nightModeFields')} */${slotNightCss}`;

    return C.generateBaseCardCss({
      deco,
      isRtl,
      centerAlign: centerAlign.checked,
      cardFontKey: cardBaseFont ? cardBaseFont.value : DEFAULT_CARD_FONT,
      cardLineHeight: cardLineHeight ? cardLineHeight.value : '1.5',
      iconPosition: getIconPosition(),
      hasTts: slotHasTts('word') || slotHasTts('sentenceOrig'),
      t,
      extraLightCss,
      extraNightCss,
    });
  }

  // ===== 10. 실시간 미리보기 렌더링 =====
  function renderPreview() {
    const isFront = (currentPreviewSide === 'front');
    currentCardSideBadge.textContent = isFront ? t('editor.preview.sideFront') : t('editor.preview.sideBack');

    const isDark = Boolean(ankiCardWrapper && ankiCardWrapper.classList.contains('dark-mode'));
    const pal = getOttPalette(isDark);
    const isRtl = rtlForce.checked;
    const hrHtml = C.getPreviewHrHtml(deco, isDark);

    const hlCssText = [
      'font-weight: 700;',
      `color: ${pal.hlColor};`,
      `background-color: ${pal.hlBg};`,
      `border-bottom: ${pal.hlBorder};`,
      `padding: ${pal.hlBg === 'transparent' ? '0' : '1px 4px'};`,
      `border-radius: ${pal.hlBg === 'transparent' ? '0' : '4px'};`,
    ].join(' ');

    const slotStyleStr = (slotId) => {
      const slot = getSlotById(slotId);
      const darkSafe = pal.look.fieldColor(slot.style.color);
      return getSlotStyleDecls(slot, darkSafe).join(' ');
    };

    const summaryStyleStr = `background-color: ${pal.chipBg}; border: 1px solid ${pal.chipBorder}; color: ${pal.chipText};`;

    const buildPreviewBadge = () => {
      if (!showBadgeCheck || !showBadgeCheck.checked) return '';
      const shows = parseOttShowTitles(tagsSampleInput ? tagsSampleInput.value : '');
      if (!shows.length) return '';
      return `<div class="ott-show-badge" style="background-color: ${escapeHtml(pal.badgeBg)}; color: ${escapeHtml(pal.badgeColor)};">🎬 ${escapeHtml(shows.join(' · '))}</div>`;
    };

    const buildPreviewWordGroup = (withTts, readingMode) => {
      const wordText = getSlotSample('word');
      const icons = wrapPreviewIcons(buildPreviewLinkButtons('word', wordText) + (withTts ? buildPreviewTtsBtn('word') : ''));
      const wordHtml = `<div class="ott-word-block" data-ott-slot="word" style="${escapeHtml(slotStyleStr('word'))}">${escapeHtml(wordText)}${icons}</div>`;

      const readText = getSlotSample('reading');
      let readHtml = '';
      if (readingMode !== 'hide' && readText) {
        const inner = `<div class="ott-reading" data-ott-slot="reading" style="${escapeHtml(slotStyleStr('reading'))}">${escapeHtml(readText)}</div>`;
        readHtml = readingMode === 'hint'
          ? `<details class="ott-hint-details"><summary style="${escapeHtml(summaryStyleStr)}">${escapeHtml(t('ottsub.card.readingHintBtn'))}</summary>${inner}</details>`
          : inner;
      }
      return `<div class="ott-word-group">${wordHtml}${readHtml}</div>`;
    };

    const buildPreviewKorean = () => {
      const koText = getSlotSample('korean');
      const icons = wrapPreviewIcons(buildPreviewLinkButtons('korean', koText));
      return `<div class="ott-korean" data-ott-slot="korean" style="${escapeHtml(slotStyleStr('korean'))}">${escapeHtml(koText)}${icons}</div>`;
    };

    const buildPreviewExampleBox = (opts) => {
      const boxStyle = exampleBoxStyleSelect ? exampleBoxStyleSelect.value : 'card';
      let boxInline = '';
      if (boxStyle === 'card') {
        boxInline = `background-color: ${pal.exBg}; border: 1px solid ${pal.exBorder};`;
      } else if (boxStyle === 'quote') {
        boxInline = `border-${isRtl ? 'right' : 'left'}: 4px solid ${pal.exQuoteBorder}; text-align: ${isRtl ? 'right' : 'left'};`;
      }

      const lines = [];
      if (opts.includeOrig) {
        const sentText = getSlotSample('sentenceOrig');
        const wordText = getSlotSample('word');
        const icons = wrapPreviewIcons(opts.withOrigTts ? buildPreviewTtsBtn('sentenceOrig') : '');
        lines.push(`<div class="ott-sent-orig" data-ott-slot="sentenceOrig" style="${escapeHtml(slotStyleStr('sentenceOrig'))}">${highlightTextHtml(sentText, wordText, hlCssText)}${icons}</div>`);
      }
      if (opts.includeKo) {
        const koSentText = getSlotSample('sentenceKo');
        lines.push(`<div class="ott-sent-ko" data-ott-slot="sentenceKo" style="${escapeHtml(slotStyleStr('sentenceKo'))}">${escapeHtml(koSentText)}</div>`);
      }
      if (!lines.length) return '';
      return `<div class="ott-example-box is-${boxStyle}" style="${escapeHtml(boxInline)}">${lines.join('')}</div>`;
    };

    const parts = [];
    const badgeHtml = buildPreviewBadge();
    if (badgeHtml) parts.push(badgeHtml);

    if (isFront) {
      const readMode = frontReadingModeSelect ? frontReadingModeSelect.value : 'hide';
      const sentMode = frontSentenceModeSelect ? frontSentenceModeSelect.value : 'hint';
      if (studyMode === 'word_to_ko') {
        parts.push(buildPreviewWordGroup(true, readMode));
        if (sentMode === 'show') {
          parts.push(buildPreviewExampleBox({ includeOrig: true, includeKo: false, withOrigTts: true }));
        } else if (sentMode === 'hint') {
          const box = buildPreviewExampleBox({ includeOrig: true, includeKo: false, withOrigTts: true });
          parts.push(`<details class="ott-hint-details"><summary style="${escapeHtml(summaryStyleStr)}">${escapeHtml(t('ottsub.card.sentenceHintBtn'))}</summary>${box}</details>`);
        }
      } else if (studyMode === 'context_to_ko') {
        parts.push(buildPreviewWordGroup(true, readMode));
        parts.push(buildPreviewExampleBox({ includeOrig: true, includeKo: false, withOrigTts: true }));
      } else {
        parts.push(buildPreviewKorean());
        if (sentMode === 'show') {
          parts.push(buildPreviewExampleBox({ includeOrig: false, includeKo: true, withOrigTts: false }));
        } else if (sentMode === 'hint') {
          const box = buildPreviewExampleBox({ includeOrig: false, includeKo: true, withOrigTts: false });
          parts.push(`<details class="ott-hint-details"><summary style="${escapeHtml(summaryStyleStr)}">${escapeHtml(t('ottsub.card.sentenceKoHintBtn'))}</summary>${box}</details>`);
        }
      }
    } else {
      if (studyMode === 'ko_to_word') {
        parts.push(buildPreviewKorean());
        if (showHrAnswer.checked) parts.push(hrHtml);
        parts.push(buildPreviewWordGroup(true, 'show'));
      } else {
        parts.push(buildPreviewWordGroup(false, 'show'));
        if (showHrAnswer.checked) parts.push(hrHtml);
        parts.push(buildPreviewKorean());
      }
      parts.push(buildPreviewExampleBox({
        includeOrig: true,
        includeKo: true,
        withOrigTts: studyMode === 'ko_to_word',
      }));
      const dictSample = getSlotSample('dictionary');
      if (dictSample) {
        const dictEl = `<div class="ott-dict-body" data-ott-slot="dictionary" style="${escapeHtml(slotStyleStr('dictionary'))}">${escapeHtml(dictSample)}</div>`;
        if (collapseDictCheck && collapseDictCheck.checked) {
          parts.push(`<details class="ott-dict-details"><summary style="${escapeHtml(summaryStyleStr)}">${escapeHtml(t('ottsub.card.dictToggleBtn'))}</summary>${dictEl}</details>`);
        } else {
          parts.push(dictEl);
        }
      }
    }

    C.applyPreviewSurface(liveCardRender, parts.join('\n'), {
      deco,
      isDark,
      isRtl,
      centerAlign: centerAlign.checked,
      cardFontKey: cardBaseFont ? cardBaseFont.value : DEFAULT_CARD_FONT,
      cardLineHeight: cardLineHeight ? cardLineHeight.value : '1.5',
    });

    const activeSlot = slots[selectedSlotIndex];
    if (activeSlot) {
      const selectedEl = liveCardRender.querySelector(`[data-ott-slot="${activeSlot.id}"]`);
      if (selectedEl) selectedEl.classList.add('is-selected');
    }
    syncInspector();
    C.refreshSteppers();
  }

  // ===== 11. 전체 동기화 & localStorage 저장/복원/초기화 =====
  const CONTENT_STORAGE_KEY = 'anki_ottsub_editor_content';
  const DESIGN_STORAGE_KEY = 'anki_ottsub_editor_design';
  const STORAGE_VERSION = 1;

  let saveTimer = null;
  function updateSaveIndicator(text = t('common.autoSaved')) {
    if (!saveStatusIndicator) return;
    saveStatusIndicator.textContent = text;
    saveStatusIndicator.classList.add('active');
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => saveStatusIndicator.classList.remove('active'), 1800);
  }

  function saveSettingsToStorage() {
    try {
      const content = {
        version: STORAGE_VERSION,
        uiLang: currentUiLang,
        savedAt: new Date().toISOString(),
        langId: languageSelect.value,
        dictUrl: dictUrlInput.value,
        subDictUrl: subDictUrlInput ? subDictUrlInput.value : DEFAULT_SUB_DICT_URL,
        wikiUrl: wikiUrlInput ? wikiUrlInput.value : DEFAULT_WIKI_URL,
        linkNewTab: linkNewTab.checked,
        linkCleanQuery: linkCleanQuery ? linkCleanQuery.checked : true,
        studyMode,
        exampleBoxStyle: exampleBoxStyleSelect ? exampleBoxStyleSelect.value : 'card',
        frontReadingMode: frontReadingModeSelect ? frontReadingModeSelect.value : 'hide',
        frontSentenceMode: frontSentenceModeSelect ? frontSentenceModeSelect.value : 'hint',
        highlightWord: highlightWordCheck ? highlightWordCheck.checked : true,
        highlightStyle: highlightStyleSelect ? highlightStyleSelect.value : 'tint',
        collapseDict: collapseDictCheck ? collapseDictCheck.checked : true,
        showBadge: showBadgeCheck ? showBadgeCheck.checked : true,
        wordDictLink: wordDictCheck ? wordDictCheck.checked : true,
        wordWikiLink: wordWikiCheck ? wordWikiCheck.checked : false,
        wordTts: wordTtsCheck ? wordTtsCheck.checked : true,
        sentTts: sentTtsCheck ? sentTtsCheck.checked : true,
        koreanSubDictLink: koreanSubDictCheck ? koreanSubDictCheck.checked : false,
        tagsSample: tagsSampleInput ? tagsSampleInput.value : '',
        fields: slots.map(s => ({
          id: s.id,
          name: s.nameInput ? s.nameInput.value : s.defaultName,
          sample: s.sampleInput ? s.sampleInput.value : '',
        })),
        templates: {
          front: codeFrontText.textContent,
          back: codeBackText.textContent,
          css: codeCssText.textContent,
        },
      };

      const design = {
        version: STORAGE_VERSION,
        savedAt: content.savedAt,
        showHrAnswer: showHrAnswer.checked,
        centerAlign: centerAlign.checked,
        rtlForce: rtlForce.checked,
        cardBaseFont: cardBaseFont ? cardBaseFont.value : DEFAULT_CARD_FONT,
        cardLineHeight: cardLineHeight ? cardLineHeight.value : '1.5',
        ttsSpeed: getTtsSpeed(),
        iconPosition: getIconPosition(),
        deco: { ...deco },
        slotStyles: slots.map(s => ({ ...s.style })),
      };

      localStorage.setItem(CONTENT_STORAGE_KEY, JSON.stringify(content));
      localStorage.setItem(DESIGN_STORAGE_KEY, JSON.stringify(design));
      updateSaveIndicator(t('common.autoSaved'));
    } catch (err) {
      console.warn('localStorage 저장 실패:', err);
    }
  }

  let storedDesign = null;

  function loadSettingsFromStorage() {
    try {
      const parse = key => {
        try {
          const v = JSON.parse(localStorage.getItem(key) || 'null');
          return v && typeof v === 'object' ? v : null;
        } catch (e) {
          return null;
        }
      };
      const content = parse(CONTENT_STORAGE_KEY);
      const design = parse(DESIGN_STORAGE_KEY);
      storedDesign = design;
      if (!content && !design) return false;

      if (content) {
        if (content.langId) {
          languageSelect.value = content.langId;
          const lang = getSelectedLanguage();
          if (langSearchInput) langSearchInput.value = i18n.langName(lang);
          if (dictNameTag) dictNameTag.textContent = getLangDictName(lang);
        }

        const activeLang = getSelectedLanguage();
        if (!content.dictUrl || C.isDefaultDictUrl(content.dictUrl, activeLang, currentUiLang)) {
          dictUrlInput.value = getLangDictUrl(activeLang);
        } else {
          dictUrlInput.value = content.dictUrl;
        }

        if (subDictUrlInput) {
          subDictUrlInput.value = (content.subDictUrl && !C.isDefaultSubDictUrl(content.subDictUrl))
            ? content.subDictUrl
            : DEFAULT_SUB_DICT_URL;
        }
        if (wikiUrlInput) {
          wikiUrlInput.value = (content.wikiUrl && !C.isDefaultWikiUrl(content.wikiUrl))
            ? content.wikiUrl
            : DEFAULT_WIKI_URL;
        }
        if (content.linkNewTab !== undefined) linkNewTab.checked = Boolean(content.linkNewTab);
        if (content.linkCleanQuery !== undefined && linkCleanQuery) linkCleanQuery.checked = Boolean(content.linkCleanQuery);

        if (['word_to_ko', 'context_to_ko', 'ko_to_word'].includes(content.studyMode)) {
          studyMode = content.studyMode;
        }
        if (exampleBoxStyleSelect && ['card', 'quote', 'plain'].includes(content.exampleBoxStyle)) {
          exampleBoxStyleSelect.value = content.exampleBoxStyle;
        }
        if (frontReadingModeSelect && ['hide', 'hint', 'show'].includes(content.frontReadingMode)) {
          frontReadingModeSelect.value = content.frontReadingMode;
        }
        if (frontSentenceModeSelect && ['hide', 'hint', 'show'].includes(content.frontSentenceMode)) {
          frontSentenceModeSelect.value = content.frontSentenceMode;
        }
        if (highlightWordCheck && content.highlightWord !== undefined) highlightWordCheck.checked = Boolean(content.highlightWord);
        if (highlightStyleSelect && ['tint', 'underline', 'bold'].includes(content.highlightStyle)) {
          highlightStyleSelect.value = content.highlightStyle;
        }
        if (collapseDictCheck && content.collapseDict !== undefined) collapseDictCheck.checked = Boolean(content.collapseDict);
        if (showBadgeCheck && content.showBadge !== undefined) showBadgeCheck.checked = Boolean(content.showBadge);
        if (wordDictCheck && content.wordDictLink !== undefined) wordDictCheck.checked = Boolean(content.wordDictLink);
        if (wordWikiCheck && content.wordWikiLink !== undefined) wordWikiCheck.checked = Boolean(content.wordWikiLink);
        if (wordTtsCheck && content.wordTts !== undefined) wordTtsCheck.checked = Boolean(content.wordTts);
        if (sentTtsCheck && content.sentTts !== undefined) sentTtsCheck.checked = Boolean(content.sentTts);
        if (koreanSubDictCheck && content.koreanSubDictLink !== undefined) koreanSubDictCheck.checked = Boolean(content.koreanSubDictLink);
        if (tagsSampleInput && content.tagsSample !== undefined) tagsSampleInput.value = String(content.tagsSample);

        if (Array.isArray(content.fields)) {
          content.fields.forEach(item => {
            if (!item || !item.id) return;
            const slot = getSlotById(item.id);
            if (!slot) return;
            if (slot.nameInput && item.name !== undefined) slot.nameInput.value = String(item.name);
            if (slot.sampleInput && item.sample !== undefined) slot.sampleInput.value = String(item.sample);
          });
        }
      }

      if (design) {
        if (design.showHrAnswer !== undefined) showHrAnswer.checked = Boolean(design.showHrAnswer);
        if (design.centerAlign !== undefined) centerAlign.checked = Boolean(design.centerAlign);
        if (design.rtlForce !== undefined) rtlForce.checked = Boolean(design.rtlForce);
        if (design.cardBaseFont !== undefined && cardBaseFont) cardBaseFont.value = normalizeCardFontKey(design.cardBaseFont);
        if (design.cardLineHeight !== undefined && cardLineHeight) {
          cardLineHeight.value = clampNumber(design.cardLineHeight, LINE_HEIGHT_MIN, LINE_HEIGHT_MAX, 1.5);
          if (cardLineHeightNum) cardLineHeightNum.value = cardLineHeight.value;
          if (cardLineHeightVal) cardLineHeightVal.textContent = cardLineHeight.value;
        }
        if (ttsSpeedSelect) ttsSpeedSelect.value = TTS_SPEEDS.includes(design.ttsSpeed) ? design.ttsSpeed : DEFAULT_TTS_SPEED;
        if (iconPositionSelect) iconPositionSelect.value = ICON_POSITIONS.includes(design.iconPosition) ? design.iconPosition : DEFAULT_ICON_POSITION;
        C.restoreDecoInto(deco, design.deco);
        decoPanel.syncControls(deco);

        if (Array.isArray(design.slotStyles)) {
          slots.forEach((slot, idx) => {
            const st = design.slotStyles[idx];
            if (!st || typeof st !== 'object') return;
            if (st.size !== undefined) slot.style.size = String(Math.round(clampNumber(st.size, SIZE_MIN, SIZE_MAX, slot.defaultSize)));
            if (WEIGHT_VALUES.includes(String(st.weight))) slot.style.weight = String(st.weight);
            if (st.font !== undefined) slot.style.font = normalizeFieldFontKey(st.font);
            const normColor = normalizeHexColor(st.color);
            if (normColor) slot.style.color = normColor;
          });
        }
      }

      slots.forEach(updateFieldNameWarning);
      const currentLang = getSelectedLanguage();
      rtlNotice.classList.toggle('hidden', !(currentLang.isRTL || (design && design.rtlForce)));
      return Boolean(content);
    } catch (err) {
      console.warn('localStorage 복원 실패:', err);
      return false;
    }
  }

  function applyContentDefaults() {
    const prevLang = getSelectedLanguage();
    langCombobox.setValue(DEFAULT_LANG_ID);
    langCombobox.clearSharedLanguage();
    const lang = getSelectedLanguage();

    dictUrlInput.value = getLangDictUrl(lang);
    dictNameTag.textContent = getLangDictName(lang);
    if (subDictUrlInput) subDictUrlInput.value = DEFAULT_SUB_DICT_URL;
    if (wikiUrlInput) wikiUrlInput.value = DEFAULT_WIKI_URL;
    linkNewTab.checked = true;
    if (linkCleanQuery) linkCleanQuery.checked = true;

    if (rtlForce.checked === Boolean(prevLang.isRTL)) rtlForce.checked = Boolean(lang.isRTL);
    rtlNotice.classList.toggle('hidden', !lang.isRTL);

    studyMode = 'word_to_ko';
    if (exampleBoxStyleSelect) exampleBoxStyleSelect.value = 'card';
    if (frontReadingModeSelect) frontReadingModeSelect.value = 'hide';
    if (frontSentenceModeSelect) frontSentenceModeSelect.value = 'hint';
    if (highlightWordCheck) highlightWordCheck.checked = true;
    if (highlightStyleSelect) highlightStyleSelect.value = 'tint';
    if (collapseDictCheck) collapseDictCheck.checked = true;
    if (showBadgeCheck) showBadgeCheck.checked = true;

    if (wordDictCheck) wordDictCheck.checked = true;
    if (wordWikiCheck) wordWikiCheck.checked = false;
    if (wordTtsCheck) wordTtsCheck.checked = true;
    if (sentTtsCheck) sentTtsCheck.checked = true;
    if (koreanSubDictCheck) koreanSubDictCheck.checked = false;

    slots.forEach(slot => {
      if (slot.nameInput) slot.nameInput.value = slot.defaultName;
      updateFieldNameWarning(slot);
    });
    applySampleForLanguage(lang, false);
  }

  function applyDesignDefaults() {
    const lang = getSelectedLanguage();
    showHrAnswer.checked = true;
    centerAlign.checked = true;
    rtlForce.checked = Boolean(lang.isRTL);

    if (cardBaseFont) cardBaseFont.value = DEFAULT_CARD_FONT;
    if (cardLineHeight) {
      cardLineHeight.value = 1.5;
      if (cardLineHeightNum) cardLineHeightNum.value = 1.5;
      if (cardLineHeightVal) cardLineHeightVal.textContent = '1.5';
    }
    if (ttsSpeedSelect) ttsSpeedSelect.value = DEFAULT_TTS_SPEED;
    if (iconPositionSelect) iconPositionSelect.value = DEFAULT_ICON_POSITION;

    Object.assign(deco, DECO_DEFAULTS);
    decoPanel.syncControls(deco);

    slots.forEach((slot, idx) => {
      slot.style = getDefaultSlotStyle(idx, DECO_DEFAULTS.theme);
    });
  }

  function finishReset(toastKey) {
    updateModeControlsUi();
    updateTtsUi();
    updateAll(false);
    saveSettingsToStorage();
    updateSaveIndicator(t('common.resetDone'));
    showToast(t(toastKey));
  }

  function resetContentSettings() {
    if (!confirm(t('ottsub.confirm.resetContent'))) return;
    applyContentDefaults();
    finishReset('ottsub.toast.resetContentDone');
  }

  function resetDesignSettings() {
    if (!confirm(t('ottsub.confirm.resetDesign'))) return;
    applyDesignDefaults();
    finishReset('ottsub.toast.resetDesignDone');
  }

  function resetAllSettings() {
    if (!confirm(t('ottsub.confirm.resetAll'))) return;
    try {
      localStorage.removeItem(CONTENT_STORAGE_KEY);
      localStorage.removeItem(DESIGN_STORAGE_KEY);
    } catch (e) {}
    applyContentDefaults();
    applyDesignDefaults();
    finishReset('ottsub.toast.resetDone');
  }

  function updateAll(shouldSave = true) {
    updateModeControlsUi();
    updateTtsUi();
    renderTsvMappingTable();

    codeFrontText.textContent = generateFrontTemplate();
    codeBackText.textContent = generateBackTemplate();
    codeCssText.textContent = generateCssTemplate();

    pasteHelper.refreshPasteSteps();
    updateLinkUrlWarnings();
    renderPreview();

    if (shouldSave) {
      saveSettingsToStorage();
    }
  }

  // ===== 12. 이벤트 연결 & 초기화 =====
  function initEventListeners() {
    languageSelect.addEventListener('change', () => onLanguageChange(true));

    resetDictUrlBtn.addEventListener('click', () => {
      const lang = getSelectedLanguage();
      dictUrlInput.value = getLangDictUrl(lang);
      dictNameTag.textContent = getLangDictName(lang);
      updateAll();
    });
    dictUrlInput.addEventListener('input', () => updateAll());
    dictUrlInput.addEventListener('change', () => updateAll());

    if (subDictUrlInput) {
      subDictUrlInput.addEventListener('input', () => updateAll());
      subDictUrlInput.addEventListener('change', () => updateAll());
    }
    if (resetSubDictUrlBtn) {
      resetSubDictUrlBtn.addEventListener('click', () => {
        if (subDictUrlInput) subDictUrlInput.value = DEFAULT_SUB_DICT_URL;
        updateAll();
      });
    }

    if (wikiUrlInput) {
      wikiUrlInput.addEventListener('input', () => updateAll());
      wikiUrlInput.addEventListener('change', () => updateAll());
    }
    if (resetWikiUrlBtn) {
      resetWikiUrlBtn.addEventListener('click', () => {
        if (wikiUrlInput) wikiUrlInput.value = DEFAULT_WIKI_URL;
        updateAll();
      });
    }

    linkNewTab.addEventListener('change', () => updateAll());
    if (linkCleanQuery) linkCleanQuery.addEventListener('change', () => updateAll());

    studyModeButtons.forEach(btn => {
      btn.addEventListener('click', () => {
        if (studyMode === btn.dataset.mode) return;
        studyMode = btn.dataset.mode;
        updateAll();
      });
    });

    [exampleBoxStyleSelect, frontReadingModeSelect, frontSentenceModeSelect, highlightStyleSelect].forEach(el => {
      if (el) el.addEventListener('change', () => updateAll());
    });
    [highlightWordCheck, collapseDictCheck, showBadgeCheck, wordDictCheck, wordWikiCheck, wordTtsCheck, sentTtsCheck, koreanSubDictCheck].forEach(el => {
      if (el) el.addEventListener('change', () => updateAll());
    });

    slots.forEach((slot, idx) => {
      if (slot.nameInput) {
        const onName = () => {
          updateFieldNameWarning(slot);
          updateAll();
        };
        slot.nameInput.addEventListener('input', onName);
        slot.nameInput.addEventListener('change', onName);
      }
      if (slot.sampleInput) {
        slot.sampleInput.addEventListener('input', () => updateAll());
        slot.sampleInput.addEventListener('change', () => updateAll());
      }
      if (slot.rowEl) {
        slot.rowEl.addEventListener('click', () => {
          if (selectedSlotIndex !== idx) selectSlot(idx);
        });
      }
    });

    if (tagsSampleInput) {
      tagsSampleInput.addEventListener('input', () => updateAll());
      tagsSampleInput.addEventListener('change', () => updateAll());
    }

    if (ttsSpeedSelect) ttsSpeedSelect.addEventListener('change', () => updateAll());
    const ttsSpeedPreviewBtn = document.getElementById('ttsSpeedPreviewBtn');
    if (ttsSpeedPreviewBtn) {
      ttsSpeedPreviewBtn.addEventListener('click', () => {
        const useSentence = (!wordTtsCheck || !wordTtsCheck.checked) && (sentTtsCheck && sentTtsCheck.checked);
        C.speakPreviewText({
          text: getSlotSample(useSentence ? 'sentenceOrig' : 'word'),
          langId: languageSelect.value,
          speed: getTtsSpeed(),
          showToast,
          t,
        });
      });
    }

    if (iconPositionSelect) iconPositionSelect.addEventListener('change', () => updateAll());
    decoPanel.bindDecoControlEvents(deco, () => updateAll());

    showHrAnswer.addEventListener('change', () => updateAll());
    centerAlign.addEventListener('change', () => updateAll());
    rtlForce.addEventListener('change', () => updateAll());
    if (cardBaseFont) cardBaseFont.addEventListener('change', () => updateAll());
    if (cardLineHeight) {
      cardLineHeight.addEventListener('input', (e) => {
        if (cardLineHeightNum) cardLineHeightNum.value = e.target.value;
        if (cardLineHeightVal) cardLineHeightVal.textContent = e.target.value;
        updateAll();
      });
      cardLineHeight.addEventListener('change', () => updateAll());
    }
    if (cardLineHeightNum) {
      cardLineHeightNum.addEventListener('input', (e) => {
        const val = clampNumber(e.target.value, LINE_HEIGHT_MIN, LINE_HEIGHT_MAX, 1.5);
        if (cardLineHeight) cardLineHeight.value = val;
        if (cardLineHeightVal) cardLineHeightVal.textContent = cardLineHeight ? cardLineHeight.value : val;
        updateAll();
      });
      cardLineHeightNum.addEventListener('change', () => {
        if (cardLineHeight) {
          cardLineHeightNum.value = cardLineHeight.value;
          if (cardLineHeightVal) cardLineHeightVal.textContent = cardLineHeight.value;
        }
        updateAll();
      });
    }

    tabFrontPreview.addEventListener('click', () => {
      currentPreviewSide = 'front';
      tabFrontPreview.classList.add('active');
      tabBackPreview.classList.remove('active');
      renderPreview();
    });

    tabBackPreview.addEventListener('click', () => {
      currentPreviewSide = 'back';
      tabBackPreview.classList.add('active');
      tabFrontPreview.classList.remove('active');
      renderPreview();
    });

    flipCardBtn.addEventListener('click', () => {
      if (currentPreviewSide === 'front') {
        currentPreviewSide = 'back';
        tabBackPreview.classList.add('active');
        tabFrontPreview.classList.remove('active');
      } else {
        currentPreviewSide = 'front';
        tabFrontPreview.classList.add('active');
        tabBackPreview.classList.remove('active');
      }
      renderPreview();
    });

    toggleDarkModeBtn.addEventListener('click', () => {
      ankiCardWrapper.classList.toggle('dark-mode');
      const isDark = ankiCardWrapper.classList.contains('dark-mode');
      toggleDarkModeBtn.textContent = isDark ? '☀️' : '🌙';
      toggleDarkModeBtn.title = isDark ? t('editor.preview.toLightMode') : t('editor.preview.toDarkMode');
      renderPreview();
    });

    pasteHelper.bindCopyButtons(showToast, t);
    C.initMobileViewSwitcher();

    const resetAllSettingsBtn = document.getElementById('resetAllSettingsBtn');
    if (resetAllSettingsBtn) resetAllSettingsBtn.addEventListener('click', resetAllSettings);
    const resetContentBtn = document.getElementById('resetContentBtn');
    if (resetContentBtn) resetContentBtn.addEventListener('click', resetContentSettings);
    const resetDesignBtn = document.getElementById('resetDesignBtn');
    if (resetDesignBtn) resetDesignBtn.addEventListener('click', resetDesignSettings);
  }

  // 언어 콤보박스 초기화
  langCombobox = window.createLangCombobox({
    container: langSelectContainer,
    select: languageSelect,
    input: langSearchInput,
    clearBtn: langClearBtn,
    toggleBtn: langToggleBtn,
    dropdown: langDropdownWrapper,
    list: langDropdownList,
    countEl: filteredLangCount,
    languages: window.LANGUAGES_DATA || [],
    onSelect: () => onLanguageChange(true),
  });
  langCombobox.setValue(DEFAULT_LANG_ID);

  updateSubDictLabels();
  decoPanel.renderSwatches(applyTheme);
  decoPanel.syncControls(deco);
  document.querySelectorAll('.slider-with-number').forEach(el => C.enhanceStepper(el, t));
  initEventListeners();
  initInspectorEvents();

  const sharedLangId = langCombobox.getSharedLanguage();
  const restored = loadSettingsFromStorage();
  if (!restored) {
    if (sharedLangId) langCombobox.setValue(sharedLangId);
    const lang = getSelectedLanguage();
    dictUrlInput.value = getLangDictUrl(lang);
    dictNameTag.textContent = getLangDictName(lang);
    if (subDictUrlInput) subDictUrlInput.value = DEFAULT_SUB_DICT_URL;
    if (wikiUrlInput) wikiUrlInput.value = DEFAULT_WIKI_URL;
    applySampleForLanguage(lang, false);
    if (!storedDesign) {
      rtlForce.checked = Boolean(lang.isRTL);
    }
    rtlNotice.classList.toggle('hidden', !(lang.isRTL || (storedDesign && storedDesign.rtlForce)));
  } else if (sharedLangId && sharedLangId !== languageSelect.value) {
    const prevLang = getSelectedLanguage();
    langCombobox.setValue(sharedLangId);
    onLanguageChange(true, true, { prevLang });
  }

  updateAll(false);
});
