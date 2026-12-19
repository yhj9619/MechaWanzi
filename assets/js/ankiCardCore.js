// Anki 카드 서식 에디터 공용 코어 모듈 (테마 · 꾸미기 · 사전/TTS · 미리보기 바탕 · 붙여넣기 도우미 · 조절기 · 모바일 전환)
// anki/ankiEditor.html (app.js) 과 anki/ottSubEditor.html (ottSubEditor.js) 가 함께 사용합니다.
(function (global) {
  'use strict';

  // ===== 1. 공용 상수 =====
  const WIKI_URL_BY_LANG = {
    ko: 'https://ko.wikipedia.org/w/index.php?search=',
    en: 'https://en.wikipedia.org/w/index.php?search=',
    zh: 'https://zh.wikipedia.org/w/index.php?search=',
  };
  const LEGACY_WIKI_URLS = [
    'https://ko.wikipedia.org/wiki/',
    'https://en.wikipedia.org/wiki/',
    'https://zh.wikipedia.org/wiki/',
  ];
  const SUB_DICT_URL_BY_LANG = {
    ko: 'https://ko.dict.naver.com/#/search?query=',
    zh: 'https://korean.dict.naver.com/kozhdict/#/search?query=',
    en: 'https://en.dict.naver.com/#/search?query=',
  };

  const ICON_BTN_DECLS = [
    'display: inline-flex;', 'align-items: center;', 'justify-content: center;', 'box-sizing: border-box;',
    'min-width: 1.6em;', 'min-height: 1.6em;', 'padding: 0.15em;', 'margin: 0 0.2em;', 'border-radius: 0.45em;', 'line-height: 1;',
  ];
  const LINK_BTN_DECLS = [...ICON_BTN_DECLS, 'font-size: 0.85em;', 'text-decoration: none;', 'opacity: 0.8;'];
  const ICON_HOVER_BG = 'rgba(127, 127, 127, 0.16)';
  const ICON_POSITIONS = ['beside', 'below'];
  const DEFAULT_ICON_POSITION = 'below';
  const LEGACY_ICON_POSITION = 'beside';

  const TTS_LANG_CODES = {
    en: 'en_US', ja: 'ja_JP', zh: 'zh_CN', fr: 'fr_FR', de: 'de_DE', es: 'es_ES', ru: 'ru_RU', it: 'it_IT',
    th: 'th_TH', vi: 'vi_VN', id: 'id_ID', ar: 'ar_SA', ne: 'ne_NP', lo: 'lo_LA', mn: 'mn_MN', my: 'my_MM',
    sw: 'sw_KE', ur: 'ur_PK', uz: 'uz_UZ', kk: 'kk_KZ', km: 'km_KH', tl: 'fil_PH', fa: 'fa_IR', ha: 'ha_NG',
    he: 'he_IL', hi: 'hi_IN', el: 'el_GR', nl: 'nl_NL', no: 'nb_NO', da: 'da_DK', ro: 'ro_RO', sv: 'sv_SE',
    sq: 'sq_AL', uk: 'uk_UA', ka: 'ka_GE', cs: 'cs_CZ', hr: 'hr_HR', tr: 'tr_TR', pt: 'pt_BR', pl: 'pl_PL',
    fi: 'fi_FI', hu: 'hu_HU',
  };
  const TTS_SPEEDS = ['1.0', '0.8', '0.6'];
  const DEFAULT_TTS_SPEED = '1.0';

  const FONT_PRESETS = {
    'gothic': {
      css: "-apple-system, BlinkMacSystemFont, 'Apple SD Gothic Neo', 'Malgun Gothic', 'Noto Sans CJK KR', 'Noto Sans KR', 'PingFang SC', 'Microsoft YaHei', 'Hiragino Sans', 'Yu Gothic', Roboto, 'Segoe UI', sans-serif"
    },
    'serif': {
      css: "'AppleMyungjo', 'Batang', 'Noto Serif CJK KR', 'Noto Serif KR', 'Songti SC', 'SimSun', 'Hiragino Mincho ProN', 'Yu Mincho', Georgia, 'Times New Roman', serif"
    },
    'mono': {
      css: "Menlo, Consolas, 'Droid Sans Mono', 'Courier New', 'Malgun Gothic', monospace"
    }
  };
  const DEFAULT_CARD_FONT = 'gothic';

  const LEGACY_FONT_MAP = {
    'system': 'gothic',
    'noto-sans-kr': 'gothic',
    'nanum-gothic': 'gothic',
    'inter': 'gothic',
    'noto-sans-jp': 'gothic',
    'noto-sans-sc': 'gothic',
    'office': 'gothic',
    'cursive': 'gothic',
    'custom': 'gothic',
    'noto-serif-kr': 'serif',
    'monospace': 'mono',
  };

  const FIELD_NAME_FORBIDDEN_RE = /[:{}"]/g;
  const FIELD_NAME_LEADING_RE = /^[#^/\s]+/;
  const LINK_QUERY_STRIP_RE = String.raw`\[[^\]]*\]|［[^］]*］|【[^】]*】|〔[^〕]*〕|\([^)]*\)|（[^）]*）|<[^>]*>|〈[^〉]*〉|《[^》]*》`;
  const LINK_QUERY_SPLIT_RE = String.raw`[,;，、；/]`;

  const SIZE_MIN = 10;
  const SIZE_MAX = 80;
  const LINE_HEIGHT_MIN = 1.0;
  const LINE_HEIGHT_MAX = 3.0;
  const WEIGHT_VALUES = ['normal', 'bold', '600'];

  const DECO_DEFAULTS = {
    theme: 'default',
    bgType: 'solid',
    bgColor: '#ffffff',
    bgColor2: '#dbeafe',
    bgDir: 'down',
    bgPattern: 'dots',
    box: 'none',
    boxColor: '#ffffff',
    border: 'none',
    borderColor: '#cbd5e1',
    divider: 'solid',
    dividerColor: '#cbd5e1',
    ornament: 'none',
    textColor: '#202124',
    mutedColor: '#64748b',
  };
  const DECO_CHOICES = {
    bgType: ['solid', 'gradient', 'pattern'],
    bgDir: ['down', 'right', 'diagonal'],
    bgPattern: ['dots', 'grid', 'lines', 'fiber', 'jogakbo', 'munsal'],
    box: ['none', 'round', 'shadow', 'sheet'],
    border: ['none', 'thin', 'thick', 'left', 'obang', 'dancheong', 'najeon', 'bangwi'],
    divider: ['solid', 'dashed', 'double', 'obang', 'dancheong', 'najeon'],
    ornament: ['none', 'taegeuk', 'irworobong'],
  };
  const DECO_COLOR_KEYS = ['bgColor', 'bgColor2', 'boxColor', 'borderColor', 'dividerColor', 'textColor', 'mutedColor'];
  const BG_DIR_CSS = { down: 'to bottom', right: 'to right', diagonal: '135deg' };

  const STRIPE_COLORS = {
    obang: ['#1f4e9c', '#c8102e', '#f2b705', '#e3dccb', '#1a1a1a'],
    dancheong: ['#1d3f8f', '#f4efe4', '#2e7d5b', '#e8b51a', '#b8321f', '#e8b51a', '#2e7d5b', '#f4efe4', '#1d3f8f'],
    najeon: ['#e9f3f1', '#bfe3e6', '#d9c9ef', '#f3d6e4', '#c9eadb', '#f6efd9', '#c4d7f2'],
  };

  const TAEGEUK_RED = '#cd2e3a';
  const TAEGEUK_BLUE = '#0047a0';
  const TAEGEUK_ANGLE = 33.7;
  const TAEGEUK_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='-50 -50 100 100'><g transform='rotate(${TAEGEUK_ANGLE})'><circle r='50' fill='${TAEGEUK_BLUE}'/><path fill='${TAEGEUK_RED}' d='M-50 0A50 50 0 0 1 50 0A25 25 0 0 0 0 0A25 25 0 0 1-50 0Z'/></g></svg>`;
  const TAEGEUK_DATA_URI = `url("data:image/svg+xml,${encodeURIComponent(TAEGEUK_SVG)}")`;
  const TRIGRAMS = [
    { bars: [1, 1, 1], x: 'left', y: 'top' },
    { bars: [0, 1, 0], x: 'right', y: 'top' },
    { bars: [1, 0, 1], x: 'left', y: 'bottom' },
    { bars: [0, 0, 0], x: 'right', y: 'bottom' },
  ];
  const NIGHT_BLACK = '#777777';
  const BANGWI_COLORS = { top: '#1a1a1a', right: '#1f4e9c', bottom: '#c8102e', left: '#fbfaf5' };
  const IRWOROBONG_BAND = 120;
  const SHEET_COL = 80;
  const SHEET_ROW = 24;
  const SHEET_HEAD = 40;

  const THEMES = [
    { id: 'default', icon: '🤍', font: 'gothic', colors: ['#202124', '#1a73e8', '#5f6368'], sizes: [26, 26, 22], deco: {} },
    {
      id: 'flashcard', icon: '🏷️', font: 'gothic', colors: ['#0f172a', '#2563eb', '#64748b'],
      deco: { bgType: 'pattern', bgColor: '#f8f7f2', bgColor2: '#e2e8f0', bgPattern: 'lines', box: 'shadow', boxColor: '#ffffff', border: 'thin', borderColor: '#e2e8f0', divider: 'solid', dividerColor: '#cbd5e1', textColor: '#0f172a', mutedColor: '#64748b' },
    },
    {
      id: 'sticky', icon: '🟨', font: 'gothic', colors: ['#292524', '#b45309', '#78716c'],
      deco: { bgType: 'solid', bgColor: '#f4f4f5', box: 'shadow', boxColor: '#fef9c3', border: 'none', borderColor: '#fde047', divider: 'dashed', dividerColor: '#ca8a04', textColor: '#292524', mutedColor: '#78716c' },
    },
    {
      id: 'forest', icon: '🌿', font: 'gothic', colors: ['#1b382b', '#2d6a4f', '#52796f'],
      deco: { bgType: 'solid', bgColor: '#edf3ee', box: 'round', boxColor: '#ffffff', border: 'thin', borderColor: '#b7d5bf', divider: 'solid', dividerColor: '#a3c9ad', textColor: '#1b382b', mutedColor: '#52796f' },
    },
    {
      id: 'paper', icon: '📒', font: 'gothic', colors: ['#3a3631', '#2f6496', '#6f6658'],
      deco: { bgType: 'pattern', bgColor: '#fcf7ea', bgColor2: '#d3e0ec', bgPattern: 'lines', border: 'left', borderColor: '#eba9a3', divider: 'dashed', dividerColor: '#c8bba2', textColor: '#3a3631', mutedColor: '#6f6658' },
    },
    {
      id: 'pastel', icon: '🌸', font: 'gothic', colors: ['#4a4358', '#b83d70', '#6b6480'],
      deco: { bgType: 'gradient', bgColor: '#fde4ec', bgColor2: '#dcebfd', bgDir: 'diagonal', box: 'shadow', boxColor: '#ffffff', divider: 'dashed', dividerColor: '#f1bfd0', textColor: '#4a4358', mutedColor: '#6b6480' },
    },
    {
      id: 'dark', icon: '🖤', font: 'serif', colors: ['#f2ead8', '#e2bf68', '#a9aec0'],
      deco: { bgType: 'gradient', bgColor: '#161c2f', bgColor2: '#0b0f1b', bgDir: 'down', box: 'shadow', boxColor: '#1c2339', border: 'thin', borderColor: '#9c8240', divider: 'double', dividerColor: '#b8954a', textColor: '#f2ead8', mutedColor: '#a9aec0' },
    },
    {
      id: 'hanji', group: 'trad', icon: '📜', font: 'serif', colors: ['#1f1a16', '#9e2a2b', '#6b5d4f'],
      deco: { bgType: 'pattern', bgColor: '#faf6ec', bgColor2: '#a08560', bgPattern: 'fiber', border: 'thin', borderColor: '#ddd0b6', divider: 'double', dividerColor: '#9e2a2b', textColor: '#1f1a16', mutedColor: '#6b5d4f' },
    },
    {
      id: 'obang', group: 'trad', icon: '🌈', font: 'gothic', colors: ['#1f4e9c', '#c8102e', '#8a6100'],
      deco: { bgType: 'solid', bgColor: '#fbf8f1', border: 'none', borderColor: '#1f4e9c', divider: 'obang', dividerColor: '#c8102e', textColor: '#1a1a1a', mutedColor: '#6b6252' },
    },
    {
      id: 'bangwi', group: 'trad', icon: '🧭', font: 'gothic', colors: ['#1f4e9c', '#c8102e', '#8a6100'],
      deco: { bgType: 'solid', bgColor: '#e8e2d2', box: 'round', boxColor: '#fdf6d6', border: 'bangwi', borderColor: '#1f4e9c', divider: 'solid', dividerColor: '#e0c35a', textColor: '#1a1a1a', mutedColor: '#6b6252' },
    },
    {
      id: 'irworobong', group: 'trad', icon: '🌄', font: 'serif', colors: ['#2b2118', '#b8321f', '#1d3f8f'],
      deco: { bgType: 'solid', bgColor: '#23406e', box: 'shadow', boxColor: '#f8f3e6', border: 'thin', borderColor: '#c9a24a', ornament: 'irworobong', divider: 'double', dividerColor: '#c9a24a', textColor: '#2b2118', mutedColor: '#6b5d4f' },
    },
    {
      id: 'dancheong', group: 'trad', icon: '🖌️', font: 'serif', colors: ['#2b2118', '#b8321f', '#1d3f8f'],
      deco: { bgType: 'solid', bgColor: '#2b5547', box: 'round', boxColor: '#f6efe0', border: 'dancheong', borderColor: '#b8321f', divider: 'dancheong', dividerColor: '#b8321f', textColor: '#2b2118', mutedColor: '#6b5d4f' },
    },
    {
      id: 'taegeuk', group: 'trad', icon: '☯️', font: 'gothic', colors: ['#cd2e3a', '#0047a0', '#444444'],
      deco: { bgType: 'solid', bgColor: '#ffffff', border: 'thin', borderColor: '#d5d9e0', ornament: 'taegeuk', divider: 'solid', dividerColor: '#9fb3d1', textColor: '#1a1a1a', mutedColor: '#5f6368' },
    },
    {
      id: 'jogakbo', group: 'trad', icon: '🧵', font: 'gothic', colors: ['#3b3330', '#b5446e', '#5f7d6b'],
      deco: { bgType: 'pattern', bgColor: '#f7f2e8', bgColor2: '#ffffff', bgPattern: 'jogakbo', box: 'shadow', boxColor: '#fffdf8', divider: 'dashed', dividerColor: '#e7a9b4', textColor: '#3b3330', mutedColor: '#7a6d66' },
    },
    {
      id: 'celadon', group: 'trad', icon: '🏺', font: 'serif', colors: ['#1f3a31', '#2e6b5a', '#5d7a6e'],
      deco: { bgType: 'gradient', bgColor: '#d7e8de', bgColor2: '#a8c9b6', bgDir: 'down', box: 'shadow', boxColor: '#f3f8f3', border: 'thin', borderColor: '#86ad99', divider: 'double', dividerColor: '#86ad99', textColor: '#1f3a31', mutedColor: '#5d7a6e' },
    },
    {
      id: 'najeon', group: 'trad', icon: '🐚', font: 'serif', colors: ['#f1ece4', '#f0b7c9', '#a9c7cf'],
      deco: { bgType: 'solid', bgColor: '#141216', box: 'shadow', boxColor: '#1c1a1f', border: 'najeon', borderColor: '#c4d7f2', divider: 'najeon', dividerColor: '#c4d7f2', textColor: '#f1ece4', mutedColor: '#a9a4b0' },
    },
    {
      id: 'munsal', group: 'trad', icon: '🪟', font: 'serif', colors: ['#2b2118', '#8a3b1f', '#6b5d4f'],
      deco: { bgType: 'pattern', bgColor: '#efe3c8', bgColor2: '#8a5a36', bgPattern: 'munsal', box: 'round', boxColor: '#f8f2e4', border: 'thick', borderColor: '#7a5230', divider: 'solid', dividerColor: '#b08a5f', textColor: '#2b2118', mutedColor: '#6b5d4f' },
    },
    {
      id: 'minhwa', group: 'trad', icon: '🌺', font: 'gothic', colors: ['#3d2b2b', '#c43d6b', '#4f7a3a'],
      deco: { bgType: 'gradient', bgColor: '#fbe1e7', bgColor2: '#e9f3d6', bgDir: 'diagonal', box: 'shadow', boxColor: '#fffaf5', divider: 'dashed', dividerColor: '#e79bb1', textColor: '#3d2b2b', mutedColor: '#7a6a62' },
    },
    {
      id: 'chalk', icon: '🟩', font: 'gothic', colors: ['#f3f1e7', '#f6d76b', '#b9c8bc'],
      deco: { bgType: 'pattern', bgColor: '#2c4a3e', bgColor2: '#e8f0e8', bgPattern: 'fiber', border: 'thick', borderColor: '#8a5a36', divider: 'dashed', dividerColor: '#d9d6c4', textColor: '#f3f1e7', mutedColor: '#b9c8bc' },
    },
    {
      id: 'ocean', icon: '🌊', font: 'gothic', colors: ['#12324a', '#0b7a8a', '#587386'],
      deco: { bgType: 'gradient', bgColor: '#b5e3ec', bgColor2: '#4f8fc0', bgDir: 'down', box: 'shadow', boxColor: '#ffffff', divider: 'solid', dividerColor: '#a7d3e2', textColor: '#12324a', mutedColor: '#587386' },
    },
    {
      id: 'sheet', icon: '📊', font: 'gothic', colors: ['#1f1f1f', '#1f1f1f', '#595959'], sizes: [16, 16, 14],
      deco: { bgType: 'solid', bgColor: '#ffffff', box: 'sheet', boxColor: '#ffffff', border: 'none', borderColor: '#217346', divider: 'solid', dividerColor: '#d4d4d4', textColor: '#1f1f1f', mutedColor: '#595959' },
    },
  ];

  // ===== 2. 기본 유틸 & 사전/TTS 도우미 =====
  function escapeHtml(str) {
    if (str === null || str === undefined || str === '') return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function normalizeHexColor(val) {
    let v = String(val || '').trim();
    if (/^[0-9A-Fa-f]{3}$/.test(v) || /^[0-9A-Fa-f]{6}$/.test(v)) v = '#' + v;
    if (/^#[0-9A-Fa-f]{3}$/.test(v)) {
      v = '#' + v[1] + v[1] + v[2] + v[2] + v[3] + v[3];
    }
    return /^#[0-9A-Fa-f]{6}$/.test(v) ? v.toLowerCase() : null;
  }

  function clampNumber(val, min, max, fallback) {
    const n = parseFloat(val);
    if (!isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, n));
  }

  function isHttpUrl(url) {
    const value = String(url || '').trim();
    return /^https?:\/\/[^\s"'<>`]+$/i.test(value) && !/\{\{|\}\}/.test(value);
  }

  function normalizeCardFontKey(key) {
    const val = String(key || '');
    if (FONT_PRESETS[val]) return val;
    return LEGACY_FONT_MAP[val] || DEFAULT_CARD_FONT;
  }

  function normalizeFieldFontKey(key) {
    const val = String(key || '');
    if (val === 'inherit' || FONT_PRESETS[val]) return val;
    return LEGACY_FONT_MAP[val] || 'inherit';
  }

  function getFontFamilyCss(key) {
    return FONT_PRESETS[normalizeCardFontKey(key)].css;
  }

  function getDefaultWikiUrl(uiLang) {
    return WIKI_URL_BY_LANG[uiLang] || WIKI_URL_BY_LANG.ko;
  }

  function getDefaultSubDictUrl(uiLang) {
    return SUB_DICT_URL_BY_LANG[uiLang] || SUB_DICT_URL_BY_LANG.ko;
  }

  function getLangDictUrl(lang, uiLang) {
    if (!lang) return '';
    if (uiLang === 'zh') {
      return 'https://dict.youdao.com/w/';
    }
    if (uiLang === 'en') {
      return lang.id === 'en'
        ? 'https://dictionary.cambridge.org/dictionary/english/'
        : 'https://en.wiktionary.org/wiki/';
    }
    return lang.dictUrl;
  }

  function getLangDictName(lang, uiLang) {
    if (!lang) return '';
    if (uiLang === 'zh') {
      return '有道词典 (Youdao)';
    }
    if (uiLang === 'en') {
      return lang.id === 'en' ? 'Cambridge Dictionary' : 'Wiktionary';
    }
    return lang.dictName;
  }

  function isDefaultDictUrl(url, lang, uiLang) {
    if (!url) return true;
    const trimmed = String(url).trim();
    if (trimmed === getLangDictUrl(lang, uiLang)) return true;
    if (trimmed === 'https://dict.youdao.com/w/') return true;
    if (trimmed === 'https://en.wiktionary.org/wiki/') return true;
    if (trimmed === 'https://dictionary.cambridge.org/dictionary/english/') return true;
    const list = global.LANGUAGES_DATA || [];
    return list.some(l => l.dictUrl === trimmed);
  }

  function isDefaultSubDictUrl(url) {
    if (!url) return true;
    const trimmed = String(url).trim();
    return Object.values(SUB_DICT_URL_BY_LANG).includes(trimmed);
  }

  function isDefaultWikiUrl(url) {
    if (!url) return true;
    const trimmed = String(url).trim();
    return Object.values(WIKI_URL_BY_LANG).includes(trimmed) || LEGACY_WIKI_URLS.includes(trimmed);
  }

  function getTtsLangCode(langId) {
    return TTS_LANG_CODES[langId] || '';
  }

  function isTtsSupported(langId) {
    return Boolean(getTtsLangCode(langId));
  }

  function getFieldNameIssue(rawName, t) {
    const name = String(rawName || '').trim();
    if (!name) return '';
    if (/[:{}"]/.test(name)) return t('editor.field.nameInvalidChars');
    if (/^[#^/]/.test(name)) return t('editor.field.nameInvalidStart');
    return '';
  }

  function sanitizeAnkiFieldName(rawName, fallback) {
    const cleaned = String(rawName || '')
      .replace(FIELD_NAME_FORBIDDEN_RE, '')
      .trim()
      .replace(FIELD_NAME_LEADING_RE, '')
      .trim();
    return cleaned || fallback;
  }

  function cleanLinkQuery(text) {
    let cleaned = String(text || '')
      .replace(new RegExp(LINK_QUERY_STRIP_RE, 'g'), '')
      .split(new RegExp(LINK_QUERY_SPLIT_RE))[0]
      .replace(/^[:\-~·/\s]+/, '')
      .trim();
    if (!cleaned) {
      const m = String(text || '').match(/[\[［【〔(（<〈《]([^\]］】〕)）>〉》]+)[\]］】〕)）>〉》]/);
      cleaned = m ? m[1].trim() : String(text || '').trim();
    }
    return cleaned;
  }

  function buildLinkQueryScript(shouldClean) {
    return `<script>
(function () {
  var clean = ${shouldClean ? 'true' : 'false'};
  var stripRe = /\\[[^\\]]*\\]|［[^］]*］|【[^】]*】|〔[^〕]*〕|\\([^)]*\\)|（[^）]*）|<[^>]*>|〈[^〉]*〉|《[^》]*》/g;
  var splitRe = /[,;，、；/]/;
  var punctRe = /^[:\\-~·/\\s]+/;
  var fallbackRe = /[\\[［【〔(（<〈《]([^\\]］】〕)）>〉》]+)[\\]］】〕)）>〉》]/;
  var each = function (list, fn) { Array.prototype.forEach.call(list, fn); };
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
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', updateLinks);
  }
  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest ? e.target.closest('.link-btn[data-base]') : null;
    if (a) { updateLinks(); }
  }, true);
})();
</script>`;
  }

  function getFieldIconsDecls(iconPosition, isCenter) {
    if (iconPosition === 'below') {
      return ['display: flex;', 'flex-wrap: wrap;', 'align-items: center;',
        `justify-content: ${isCenter ? 'center' : 'flex-start'};`, 'margin-top: 0.3em;'];
    }
    return ['display: inline-flex;', 'align-items: center;', 'vertical-align: middle;', 'white-space: nowrap;', 'margin: 0 0.25em;'];
  }

  // ===== 3. 색상 · 다크모드 · 꾸미기 엔진 =====
  function hslToHex(h, s, l) {
    const c = (1 - Math.abs(2 * l - 1)) * s;
    const x = c * (1 - Math.abs((h / 60) % 2 - 1));
    const m = l - c / 2;
    let r = 0, g = 0, b = 0;

    if (0 <= h && h < 60) { r = c; g = x; b = 0; }
    else if (60 <= h && h < 120) { r = x; g = c; b = 0; }
    else if (120 <= h && h < 180) { r = 0; g = c; b = x; }
    else if (180 <= h && h < 240) { r = 0; g = x; b = c; }
    else if (240 <= h && h < 300) { r = x; g = 0; b = c; }
    else if (300 <= h && h < 360) { r = c; g = 0; b = x; }

    const toHex = val => {
      const hex = Math.round((val + m) * 255).toString(16);
      return hex.length === 1 ? '0' + hex : hex;
    };

    return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
  }

  function getDarkModeColor(hexColor) {
    if (!hexColor || typeof hexColor !== 'string') return '#f8fafc';
    let hex = hexColor.trim().replace('#', '');
    if (hex.length === 3) {
      hex = hex[0] + hex[0] + hex[1] + hex[1] + hex[2] + hex[2];
    }
    if (hex.length !== 6) return '#f8fafc';

    const r = parseInt(hex.substring(0, 2), 16);
    const g = parseInt(hex.substring(2, 4), 16);
    const b = parseInt(hex.substring(4, 6), 16);

    const luminance = (0.299 * r + 0.587 * g + 0.114 * b);
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const saturation = max === 0 ? 0 : (max - min) / max;

    if (luminance < 75) {
      return '#f8fafc';
    }
    if (saturation < 0.2) {
      return luminance < 140 ? '#e2e8f0' : '#f1f5f9';
    }

    const rNorm = r / 255, gNorm = g / 255, bNorm = b / 255;
    const cMax = Math.max(rNorm, gNorm, bNorm);
    const cMin = Math.min(rNorm, gNorm, bNorm);
    const delta = cMax - cMin;

    let h = 0;
    if (delta !== 0) {
      if (cMax === rNorm) h = ((gNorm - bNorm) / delta) % 6;
      else if (cMax === gNorm) h = (bNorm - rNorm) / delta + 2;
      else h = (rNorm - gNorm) / delta + 4;
      h = Math.round(h * 60);
      if (h < 0) h += 360;
    }

    const l = (cMax + cMin) / 2;
    const s = delta === 0 ? 0 : delta / (1 - Math.abs(2 * l - 1));
    const targetL = Math.max(l, 0.68);
    const targetS = Math.min(Math.max(s, 0.65), 0.95);

    return hslToHex(h, targetS, targetL);
  }

  function hexToRgb(hex) {
    const v = normalizeHexColor(hex) || '#ffffff';
    return [parseInt(v.slice(1, 3), 16), parseInt(v.slice(3, 5), 16), parseInt(v.slice(5, 7), 16)];
  }

  function getLuminance(hex) {
    const [r, g, b] = hexToRgb(hex);
    return 0.299 * r + 0.587 * g + 0.114 * b;
  }

  function isDarkColor(hex) {
    return getLuminance(hex) < 128;
  }

  function mixHex(a, b, ratio) {
    const ca = hexToRgb(a);
    const cb = hexToRgb(b);
    return '#' + ca.map((v, i) => Math.round(v + (cb[i] - v) * ratio).toString(16).padStart(2, '0')).join('');
  }

  function hexToRgba(hex, alpha) {
    const [r, g, b] = hexToRgb(hex);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }

  function getContrastRatio(a, b) {
    const lum = hex => {
      const [r, g, b2] = hexToRgb(hex).map(v => {
        const c = v / 255;
        return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b2;
    };
    const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
  }

  function ensureContrast(color, background, minRatio) {
    let result = color;
    for (let i = 1; i <= 10 && getContrastRatio(result, background) < minRatio; i++) {
      result = mixHex(color, '#ffffff', i * 0.1);
    }
    return result;
  }

  function toNightTone(hex, lightness, maxSat = 0.35) {
    const [r, g, b] = hexToRgb(hex).map(v => v / 255);
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const delta = max - min;
    const l = (max + min) / 2;
    const s = delta === 0 ? 0 : delta / (1 - Math.abs(2 * l - 1));
    let h = 0;
    if (delta !== 0) {
      if (max === r) h = ((g - b) / delta) % 6;
      else if (max === g) h = (b - r) / delta + 2;
      else h = (r - g) / delta + 4;
      h = Math.round(h * 60);
      if (h < 0) h += 360;
      if (h >= 360) h -= 360;
    }
    return hslToHex(h, Math.min(s, maxSat), lightness);
  }

  function getNightFieldColor(hex) {
    if (getLuminance(hex) >= 150) return normalizeHexColor(hex) || '#f8fafc';
    const [r, g, b] = hexToRgb(hex).map(v => v / 255);
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const l = (max + min) / 2;
    const s = max === min ? 0 : (max - min) / (1 - Math.abs(2 * l - 1));
    return toNightTone(hex, s < 0.25 ? 0.8 : 0.72, s < 0.25 ? 0.15 : 0.85);
  }

  function isStripe(value) {
    return Object.prototype.hasOwnProperty.call(STRIPE_COLORS, value);
  }

  function getStripeImage(kind, seg = 12, night = false) {
    const colors = STRIPE_COLORS[kind].map(c => (night && c === '#1a1a1a' ? NIGHT_BLACK : c));
    if (kind === 'obang') {
      const pct = i => `${i * (100 / colors.length)}%`;
      return `linear-gradient(90deg, ${colors.map((c, i) => `${c} ${pct(i)} ${pct(i + 1)}`).join(', ')})`;
    }
    return `repeating-linear-gradient(90deg, ${colors.map((c, i) => `${c} ${i * seg}px ${(i + 1) * seg}px`).join(', ')})`;
  }

  function getIrworobongFullLayers() {
    const SUN = '#d23a2f';
    const MOON = '#f3efe2';
    const WATER = '#3f78ad';
    const MOUNTAIN = '#2f7a6a';
    const layers = [
      { img: `radial-gradient(circle 30px at 76% 50%, ${SUN} 29px, transparent 30px)`, pos: '0 0', size: '100% 100%' },
      { img: `radial-gradient(circle 27px at 24% 50%, ${MOON} 26px, transparent 27px)`, pos: '0 0', size: '100% 100%' },
      { img: `radial-gradient(circle at 50% 100%, ${MOON} 0 11px, ${WATER} 11px 16px, transparent 16px)`, pos: 'left 0 bottom 14px', size: '34px 17px', repeat: 'repeat-x' },
      { img: `linear-gradient(${WATER}, ${WATER})`, pos: 'left bottom', size: '100% 15px' },
    ];
    const peaks = [
      { cx: 50, w: 30, h: 46, color: mixHex(MOUNTAIN, '#000000', 0.15) },
      { cx: 27, w: 28, h: 36, color: MOUNTAIN },
      { cx: 73, w: 28, h: 36, color: MOUNTAIN },
      { cx: 8, w: 26, h: 26, color: mixHex(MOUNTAIN, '#ffffff', 0.12) },
      { cx: 92, w: 26, h: 26, color: mixHex(MOUNTAIN, '#ffffff', 0.12) },
    ];
    const posX = (left, tile) => `${Number((left / (100 - tile) * 100).toFixed(2))}%`;
    peaks.forEach(pk => {
      layers.push({ img: `radial-gradient(ellipse 50% 100% at 50% 100%, ${pk.color} 99%, transparent 100%)`, pos: `${posX(pk.cx - pk.w / 2, pk.w)} 100%`, size: `${pk.w}% ${pk.h}%` });
    });
    return layers;
  }

  function getIrworobongLayers(s = 1) {
    const px = n => `${Number((n * s).toFixed(2))}px`;
    const band = px(IRWOROBONG_BAND);
    const SKY = '#23406e';
    const SUN = '#d23a2f';
    const MOON = '#f3efe2';
    const WATER = '#3f78ad';
    const MOUNTAIN = '#2f7a6a';
    const layers = [
      { img: `radial-gradient(circle ${px(15)} at 77% ${px(32)}, ${SUN} ${px(14)}, transparent ${px(15)})`, pos: 'left bottom', size: `100% ${band}` },
      { img: `radial-gradient(circle ${px(13)} at 23% ${px(32)}, ${MOON} ${px(12)}, transparent ${px(13)})`, pos: 'left bottom', size: `100% ${band}` },
      { img: `radial-gradient(circle at 50% 100%, ${MOON} 0 ${px(7)}, ${WATER} ${px(7)} ${px(10)}, transparent ${px(10)})`, pos: `left 0 bottom ${px(9)}`, size: `${px(22)} ${px(11)}`, repeat: 'repeat-x' },
      { img: `linear-gradient(${WATER}, ${WATER})`, pos: 'left bottom', size: `100% ${px(10)}` },
    ];
    const peaks = [
      { cx: 50, w: 30, h: 88, color: mixHex(MOUNTAIN, '#000000', 0.15) },
      { cx: 27, w: 28, h: 62, color: MOUNTAIN },
      { cx: 73, w: 28, h: 62, color: MOUNTAIN },
      { cx: 8, w: 26, h: 42, color: mixHex(MOUNTAIN, '#ffffff', 0.12) },
      { cx: 92, w: 26, h: 42, color: mixHex(MOUNTAIN, '#ffffff', 0.12) },
    ];
    const posX = (left, tile) => `${Number((left / (100 - tile) * 100).toFixed(2))}%`;
    peaks.forEach(pk => {
      layers.push({ img: `radial-gradient(ellipse 50% 100% at 50% 100%, ${pk.color} 99%, transparent 100%)`, pos: `${posX(pk.cx - pk.w / 2, pk.w)} bottom`, size: `${pk.w}% ${px(pk.h)}` });
    });
    layers.push({ img: `linear-gradient(${SKY}, ${SKY})`, pos: 'left bottom', size: `100% ${band}` });
    return layers;
  }

  function getOrnamentLayers(kind, lineColor, s = 1) {
    if (kind === 'irworobong') return getIrworobongLayers(s);
    if (kind !== 'taegeuk') return [];
    const px = n => `${Number((n * s).toFixed(2))}px`;
    const R = 13;
    const mini = s < 1;
    const top = mini ? 3 : 12;
    const at = y => (mini ? `right ${px(3 / s)} top ${px(y)}` : `center top ${px(y)}`);
    const layers = [
      { img: TAEGEUK_DATA_URI, pos: at(top), size: `${px(R * 2)} ${px(R * 2)}` },
    ];
    if (mini) return layers;
    const W = 18, H = 3, GAP = 3, INSET = 12, HALF = 7;
    const bar = `linear-gradient(${lineColor}, ${lineColor})`;
    TRIGRAMS.forEach(tg => {
      tg.bars.forEach((solid, row) => {
        const offY = tg.y === 'top' ? INSET + row * (H + GAP) : INSET + (2 - row) * (H + GAP);
        const segs = solid ? [{ off: 0, w: W }] : [{ off: 0, w: HALF }, { off: W - HALF, w: HALF }];
        segs.forEach(seg => {
          const offX = tg.x === 'left' ? INSET + seg.off : INSET + (W - seg.off - seg.w);
          layers.push({ img: bar, pos: `${tg.x} ${px(offX)} ${tg.y} ${px(offY)}`, size: `${px(seg.w)} ${px(H)}` });
        });
      });
    });
    return layers;
  }

  function isDecoDefault(d) {
    return Object.keys(DECO_DEFAULTS).every(key => key === 'theme' || d[key] === DECO_DEFAULTS[key]);
  }

  function getDecoLook(isNight, d) {
    const hasBox = d.box !== 'none';
    const bgAvg = d.bgType === 'gradient' ? mixHex(d.bgColor, d.bgColor2, 0.5) : d.bgColor;
    const surfaceDark = isDarkColor(hasBox ? d.boxColor : bgAvg);

    let text = d.textColor;
    if (surfaceDark && isDarkColor(text)) text = '#f1f5f9';
    if (!surfaceDark && !isDarkColor(text)) text = '#202124';

    const look = {
      hasBox,
      hasWrapper: hasBox || d.border !== 'none' || d.ornament !== 'none',
      surfaceDark,
      text,
      bgColor: d.bgColor,
      bgColor2: d.bgColor2,
      boxColor: d.boxColor,
      borderColor: d.borderColor,
      dividerColor: d.dividerColor,
      isNight,
      shadow: '0 6px 24px rgba(15, 23, 42, 0.12)',
      ornamentLine: surfaceDark ? 'rgba(255, 255, 255, 0.45)' : 'rgba(0, 0, 0, 0.55)',
      fieldColor: color => color,
    };
    if (!isNight) return look;

    if (!isDarkColor(bgAvg)) {
      look.bgColor = (d.bgType === 'solid' && d.bgColor === '#ffffff')
        ? '#2f2f31'
        : toNightTone(d.bgColor, d.bgType === 'gradient' ? 0.14 : 0.13);
      if (d.bgType === 'gradient') look.bgColor2 = toNightTone(d.bgColor2, 0.09);
      else if (d.bgType === 'pattern') look.bgColor2 = d.bgPattern === 'fiber' ? toNightTone(d.bgColor2, 0.7, 0.3) : toNightTone(d.bgColor2, 0.3, 0.3);
    }
    if (hasBox && !isDarkColor(d.boxColor)) {
      look.boxColor = d.box === 'sheet'
        ? toNightTone(d.boxColor, 0.12, 0.05)
        : toNightTone(mixHex(d.boxColor, bgAvg, 0.5), 0.18);
      look.shadow = '0 6px 24px rgba(0, 0, 0, 0.45)';
    }
    if (!surfaceDark) {
      const nightSurface = hasBox ? look.boxColor : look.bgColor;
      const nightLine = color => (getLuminance(color) >= 140
        ? mixHex(color, nightSurface, 0.6)
        : mixHex(getDarkModeColor(color), nightSurface, 0.3));
      look.text = '#f8fafc';
      look.ornamentLine = 'rgba(255, 255, 255, 0.45)';
      look.fieldColor = isDecoDefault(d)
        ? color => getDarkModeColor(color)
        : color => ensureContrast(getNightFieldColor(color), nightSurface, 4.5);
      look.borderColor = nightLine(d.borderColor);
      look.dividerColor = d.dividerColor === DECO_DEFAULTS.dividerColor ? '#4b5563' : nightLine(d.dividerColor);
    }
    return look;
  }

  function getPatternCss(pattern, color, base = '#ffffff') {
    switch (pattern) {
      case 'jogakbo': {
        const dark = isDarkColor(base);
        const [p1, p2, p3, p4] = ['#f3c9cf', '#cfe5da', '#f5e4ab', '#d8cfe8'].map(c => mixHex(c, base, dark ? 0.72 : 0.08));
        return {
          image: [
            `linear-gradient(90deg, ${color} 0 2px, transparent 2px 35px, ${color} 35px 37px, transparent 37px)`,
            `linear-gradient(${color} 0 2px, transparent 2px 43px, ${color} 43px 45px, transparent 45px)`,
            `conic-gradient(from 90deg at 36px 44px, ${p1} 0 25%, ${p2} 0 50%, ${p3} 0 75%, ${p4} 0)`,
          ].join(', '),
          size: '96px 72px',
        };
      }
      case 'munsal':
        return { image: `linear-gradient(${color} 3px, transparent 3px), linear-gradient(90deg, ${color} 3px, transparent 3px)`, size: '28px 40px' };
      case 'grid':
        return { image: `linear-gradient(${color} 1px, transparent 1px), linear-gradient(90deg, ${color} 1px, transparent 1px)`, size: '22px 22px' };
      case 'lines':
        return { image: `linear-gradient(transparent 31px, ${color} 31px)`, size: '100% 32px' };
      case 'fiber':
        return {
          image: [
            `repeating-linear-gradient(115deg, ${hexToRgba(color, 0.06)} 0 1px, transparent 1px 7px)`,
            `repeating-linear-gradient(35deg, ${hexToRgba(color, 0.05)} 0 1px, transparent 1px 11px)`,
            `radial-gradient(circle at 25% 20%, ${hexToRgba(color, 0.1)}, transparent 45%)`,
            `radial-gradient(circle at 80% 75%, ${hexToRgba(color, 0.08)}, transparent 50%)`,
          ].join(', '),
          size: '',
        };
      default:
        return { image: `radial-gradient(${color} 1.2px, transparent 1.6px)`, size: '18px 18px' };
    }
  }

  function getBackgroundColor(look, d) {
    return d.bgType === 'gradient' ? look.bgColor2 : look.bgColor;
  }

  function getBackgroundImageDecls(look, d, forAnki = true) {
    if (d.bgType === 'gradient') {
      const decls = [`background-image: linear-gradient(${BG_DIR_CSS[d.bgDir] || 'to bottom'}, ${look.bgColor}, ${look.bgColor2});`];
      if (forAnki) decls.push('background-attachment: fixed;', 'background-repeat: no-repeat;');
      return decls;
    }
    if (d.bgType === 'pattern') {
      const p = getPatternCss(d.bgPattern, look.bgColor2, look.bgColor);
      return p.size ? [`background-image: ${p.image};`, `background-size: ${p.size};`] : [`background-image: ${p.image};`];
    }
    return [];
  }

  function getDividerCss(color, d) {
    const line = { solid: '1px solid', dashed: '2px dashed', double: '3px double' }[d.divider] || '1px solid';
    return `${line} ${color}`;
  }

  function getDividerDecls(color, d, night = false) {
    if (isStripe(d.divider)) return ['border: none;', 'height: 5px;', `background-image: ${getStripeImage(d.divider, 12, night)};`];
    return ['border: none;', `border-top: ${getDividerCss(color, d)};`];
  }

  function getSheetColors(look) {
    const box = look.boxColor;
    const dark = isDarkColor(box);
    return {
      line: dark ? mixHex(box, '#ffffff', 0.12) : mixHex(box, '#000000', 0.12),
      head: dark ? mixHex(box, '#ffffff', 0.07) : mixHex(box, '#000000', 0.045),
      headText: dark ? '#a3a3a3' : '#666666',
    };
  }

  function getSheetGridImage(line) {
    return `linear-gradient(${line} 1px, transparent 1px), linear-gradient(90deg, ${line} 1px, transparent 1px)`;
  }

  function getSheetCss(look, prefixes, withLayout) {
    const c = getSheetColors(look);
    const sel = suffix => prefixes.map(pre => `${pre}.card-box${suffix}`).join(',\n');
    const rules = [];
    if (withLayout) {
      const cols = 'A B C D E F G H I J K L M N';
      const rows = Array.from({ length: 60 }, (_, i) => i + 1).join('\\A ');
      rules.push(`${sel('::before')},
${sel('::after')} {
  position: absolute;
  box-sizing: border-box;
  direction: ltr;
  font-family: 'Segoe UI', 'Malgun Gothic', sans-serif;
  font-size: 11px;
  font-weight: normal;
  font-style: normal;
  overflow: hidden;
  white-space: pre;
  pointer-events: none;
  -webkit-user-select: none;
  user-select: none;
}`);
      rules.push(`${sel('::before')} {
  content: "${cols}";
  top: 0;
  left: 0;
  right: 0;
  height: ${SHEET_ROW}px;
  line-height: ${SHEET_ROW - 1}px;
  text-align: left;
  padding-left: ${SHEET_HEAD + SHEET_COL / 2 - 4}px;
  word-spacing: ${SHEET_COL - 11}px;
  background-size: ${SHEET_COL}px 100%;
  background-position: ${SHEET_HEAD}px 0;
  border-bottom: 1px solid;
}`);
      rules.push(`${sel('::after')} {
  content: "${rows}";
  top: ${SHEET_ROW}px;
  left: 0;
  bottom: 0;
  width: ${SHEET_HEAD}px;
  line-height: ${SHEET_ROW}px;
  text-align: center;
  background-size: 100% ${SHEET_ROW}px;
  border-right: 1px solid;
}`);
    }
    rules.push(`${sel('::before')} {
  background-color: ${c.head};
  background-image: linear-gradient(90deg, ${c.line} 1px, transparent 1px);
  color: ${c.headText};
  border-color: ${c.line};
}`);
    rules.push(`${sel('::after')} {
  background-color: ${c.head};
  background-image: linear-gradient(${c.line} 1px, transparent 1px);
  color: ${c.headText};
  border-color: ${c.line};
}`);
    return rules.join('\n\n');
  }

  function getBangwiBorderDecls(width, night = false) {
    const c = BANGWI_COLORS;
    const top = night ? NIGHT_BLACK : c.top;
    return ['border-style: solid;', `border-width: ${width}px;`, `border-color: ${top} ${c.right} ${c.bottom} ${c.left};`];
  }

  function getBoxLayers(look, d, s = 1) {
    const layers = getOrnamentLayers(d.ornament, look.ornamentLine, s);
    if (isStripe(d.border)) {
      const img = getStripeImage(d.border, s < 1 ? 4 : 12, look.isNight);
      const h = `${Math.max(2, Math.round(6 * s))}px`;
      layers.push({ img, pos: 'left top', size: `100% ${h}` }, { img, pos: 'left bottom', size: `100% ${h}` });
    }
    return layers;
  }

  function getBoxLayerDecls(look, d, s = 1) {
    const layers = getBoxLayers(look, d, s);
    if (!layers.length) return [];
    return [
      `background-image: ${layers.map(l => l.img).join(', ')};`,
      `background-position: ${layers.map(l => l.pos).join(', ')};`,
      `background-size: ${layers.map(l => l.size).join(', ')};`,
      `background-repeat: ${layers.map(l => l.repeat || 'no-repeat').join(', ')};`,
    ];
  }

  function getCardBoxDecls(look, d) {
    if (d.box === 'sheet') {
      const c = getSheetColors(look);
      const decls = [
        'box-sizing: border-box;', 'position: relative;', 'max-width: 720px;', 'min-height: 192px;', 'margin: 0.8rem auto;',
        `padding: ${SHEET_ROW + 10}px 14px 14px ${SHEET_HEAD + 14}px;`, 'overflow: hidden;',
        `background-color: ${look.boxColor};`, `background-image: ${getSheetGridImage(c.line)};`,
        `background-size: ${SHEET_COL}px ${SHEET_ROW}px;`, `background-position: ${SHEET_HEAD}px ${SHEET_ROW}px;`,
        `border: 1px solid ${c.line};`,
      ];
      if (d.border === 'thin') decls.push(`outline: 1px solid ${look.borderColor};`);
      if (d.border === 'thick') decls.push(`outline: 3px solid ${look.borderColor};`);
      if (d.border === 'left') decls.push(`border-left: 6px solid ${look.borderColor};`);
      return decls;
    }
    const decls = ['box-sizing: border-box;', 'max-width: 560px;', 'margin: 0.8rem auto;'];
    if (look.hasBox) {
      decls.push('padding: 1.5rem 1.25rem;', 'border-radius: 16px;', `background-color: ${look.boxColor};`);
      if (d.box === 'shadow') decls.push(`box-shadow: ${look.shadow};`);
    } else {
      decls.push('padding: 1rem 1.25rem;');
      if (d.border === 'thin' || d.border === 'thick') decls.push('border-radius: 6px;');
    }
    if (d.border === 'thin') decls.push(`border: 1px solid ${look.borderColor};`);
    if (d.border === 'thick') decls.push(`border: 3px solid ${look.borderColor};`);
    if (d.border === 'left') decls.push(`border-left: 6px solid ${look.borderColor};`);
    if (d.border === 'bangwi') decls.push(...getBangwiBorderDecls(7, look.isNight), 'border-radius: 4px;');
    if (d.ornament === 'taegeuk') decls.push('padding-top: 3.25rem;');
    if (d.ornament === 'irworobong') decls.push(`padding-bottom: ${IRWOROBONG_BAND + 20}px;`);
    return decls.concat(getBoxLayerDecls(look, d));
  }

  function wrapCardBox(content, d) {
    return getDecoLook(false, d).hasWrapper ? `<div class="card-box">\n${content}\n</div>` : content;
  }

  function restoreDecoInto(targetDeco, saved) {
    Object.assign(targetDeco, DECO_DEFAULTS);
    if (!saved || typeof saved !== 'object') return;
    if (THEMES.some(th => th.id === saved.theme)) targetDeco.theme = saved.theme;
    Object.keys(DECO_CHOICES).forEach(key => {
      if (DECO_CHOICES[key].includes(saved[key])) targetDeco[key] = saved[key];
    });
    DECO_COLOR_KEYS.forEach(key => {
      const color = normalizeHexColor(saved[key]);
      if (color) targetDeco[key] = color;
    });
  }

  // ===== 4. 공용 Anki CSS 골격 & 미리보기 바탕 =====
  function generateBaseCardCss(opts) {
    const deco = opts.deco;
    const isRtl = Boolean(opts.isRtl);
    const centerAlign = Boolean(opts.centerAlign);
    const align = centerAlign ? 'center' : (isRtl ? 'right' : 'left');
    const cardFontCss = getFontFamilyCss(opts.cardFontKey || DEFAULT_CARD_FONT);
    const cardLineHeightVal = opts.cardLineHeight || '1.5';
    const iconPosition = ICON_POSITIONS.includes(opts.iconPosition) ? opts.iconPosition : DEFAULT_ICON_POSITION;
    const hasTts = Boolean(opts.hasTts);
    const t = opts.t;
    const extraLightCss = opts.extraLightCss || '';
    const extraNightCss = opts.extraNightCss || '';

    const look = getDecoLook(false, deco);
    const night = getDecoLook(true, deco);
    const indentDecls = decls => decls.map(decl => `  ${decl}\n`).join('');
    const bgImageLines = indentDecls(getBackgroundImageDecls(look, deco));
    const nightBgImageDecls = getBackgroundImageDecls(night, deco).filter(decl => decl.startsWith('background-image'));
    const nightBgImageLines = (deco.bgType !== 'solid' && nightBgImageDecls.join() !== getBackgroundImageDecls(look, deco).filter(decl => decl.startsWith('background-image')).join())
      ? indentDecls(nightBgImageDecls)
      : '';

    let decoSections = '';
    let nightDecoSections = '';
    if (look.hasWrapper) {
      decoSections += `\n\n/* ${t('editor.cssComment.cardBox')} */
.card-box {
${indentDecls(getCardBoxDecls(look, deco))}}`;
      const nightBoxDecls = [];
      if (deco.box === 'sheet') {
        decoSections += `\n\n${getSheetCss(look, [''], true)}`;
        const nightLine = getSheetColors(night).line;
        nightBoxDecls.push(`background-color: ${night.boxColor};`, `background-image: ${getSheetGridImage(nightLine)};`, `border-color: ${nightLine};`);
        if (deco.border === 'left') nightBoxDecls.push(`border-left-color: ${night.borderColor};`);
        if (deco.border === 'thin' || deco.border === 'thick') nightBoxDecls.push(`outline-color: ${night.borderColor};`);
      } else {
        if (look.hasBox && night.boxColor !== look.boxColor) nightBoxDecls.push(`background-color: ${night.boxColor};`);
        if (deco.border !== 'none' && deco.border !== 'bangwi' && night.borderColor !== look.borderColor) nightBoxDecls.push(`border-color: ${night.borderColor};`);
        if (deco.box === 'shadow' && night.shadow !== look.shadow) nightBoxDecls.push(`box-shadow: ${night.shadow};`);
        if ((deco.ornament === 'taegeuk' && night.ornamentLine !== look.ornamentLine) || deco.border === 'obang') nightBoxDecls.push(getBoxLayerDecls(night, deco)[0]);
        if (deco.border === 'bangwi') nightBoxDecls.push(`border-top-color: ${NIGHT_BLACK};`);
      }
      if (deco.box === 'sheet' && night.boxColor !== look.boxColor) {
        nightDecoSections += `\n\n${getSheetCss(night, ['.nightMode ', '.night_mode '], false)}`;
      }
      if (nightBoxDecls.length && !(deco.box === 'sheet' && night.boxColor === look.boxColor)) {
        nightDecoSections += `\n\n.nightMode .card-box,
.night_mode .card-box {
${indentDecls(nightBoxDecls)}}`;
      }
      if (deco.ornament === 'irworobong' && deco.box !== 'sheet') {
        const full = getIrworobongFullLayers();
        const rest = getBoxLayerDecls(look, { ...deco, ornament: 'none' });
        decoSections += `\n\n@media (orientation: portrait) {
  html {
    min-height: 100%;
  }

  body.card {
    background-image: ${full.map(l => l.img).join(', ')};
    background-position: ${full.map(l => l.pos).join(', ')};
    background-size: ${full.map(l => l.size).join(', ')};
    background-repeat: ${full.map(l => l.repeat || 'no-repeat').join(', ')};
    background-attachment: fixed;
  }

  body.card .card-box {
${(rest.length ? rest : ['background-image: none;']).map(decl => `    ${decl}`).join('\n')}
    padding-bottom: 1.5rem;
  }
}`;
      }
    }

    if (hasTts) {
      decoSections += `\n\n/* ${t('editor.cssComment.tts')} */
.tts-btn {
  display: inline-flex;
  white-space: nowrap;
}

.tts-btn .replay-button {
${indentDecls(LINK_BTN_DECLS)}}

.tts-btn .replay-button:hover,
.tts-btn .replay-button:active {
  background-color: ${ICON_HOVER_BG};
  opacity: 1;
}

.tts-btn .replay-button svg {
  display: none !important;
}

.tts-btn .replay-button::before {
  content: '🔊';
}`;
    }

    return `.card {
  font-family: ${cardFontCss};
  font-size: 20px;
  text-align: ${align};
${isRtl ? '  direction: rtl;\n' : ''}  color: ${look.text};
  background-color: ${getBackgroundColor(look, deco)};
${bgImageLines}  line-height: ${cardLineHeightVal};
}

.field-item {
  margin-bottom: 8px;
}

hr#answer {
${indentDecls([...getDividerDecls(look.dividerColor, deco), 'margin: 1.25rem 0;', 'width: 100%;'])}}

a {
  color: inherit;
  text-decoration: none;
  cursor: pointer;
}

/* ${t('editor.cssComment.linkButtons')} */
.field-icons {
${indentDecls(getFieldIconsDecls(iconPosition, centerAlign))}}

.link-btn {
${indentDecls(LINK_BTN_DECLS)}}

.link-btn:hover,
.link-btn:active {
  opacity: 1;
  background-color: ${ICON_HOVER_BG};
}${decoSections}${extraLightCss}

/* =======================================
   ${t('editor.cssComment.nightMode')}
   ======================================= */
.card.nightMode,
.card.night_mode {
  color: ${night.text};
  background-color: ${getBackgroundColor(night, deco)};
${nightBgImageLines}}

.nightMode hr#answer,
.night_mode hr#answer {
${indentDecls(deco.divider === 'obang' ? [getDividerDecls(night.dividerColor, deco, true)[2]] : [`border-top-color: ${night.dividerColor};`])}}${nightDecoSections}${extraNightCss}
`;
  }

  function getPreviewHrHtml(deco, isDark) {
    if (isDecoDefault(deco)) return '<hr id="answer">';
    const pLook = getDecoLook(isDark, deco);
    return `<hr id="answer" style="${escapeHtml(getDividerDecls(pLook.dividerColor, deco, isDark).join(' '))}">`;
  }

  function applyPreviewSurface(liveCardRenderEl, innerHtml, opts) {
    if (!liveCardRenderEl) return;
    const deco = opts.deco;
    const isDark = Boolean(opts.isDark);
    const isRtl = Boolean(opts.isRtl);
    const centerAlign = Boolean(opts.centerAlign);

    liveCardRenderEl.style.direction = isRtl ? 'rtl' : 'ltr';
    liveCardRenderEl.style.textAlign = centerAlign ? 'center' : (isRtl ? 'right' : 'left');
    liveCardRenderEl.style.fontFamily = getFontFamilyCss(opts.cardFontKey || DEFAULT_CARD_FONT);
    liveCardRenderEl.style.lineHeight = opts.cardLineHeight || '1.5';

    const decoOn = !isDecoDefault(deco);
    const pLook = getDecoLook(isDark, deco);
    const cardStyle = liveCardRenderEl.style;
    cardStyle.backgroundColor = decoOn ? getBackgroundColor(pLook, deco) : '';
    cardStyle.backgroundImage = '';
    cardStyle.backgroundSize = '';
    cardStyle.backgroundPosition = '';
    cardStyle.backgroundRepeat = '';
    cardStyle.color = decoOn ? pLook.text : '';
    if (decoOn) {
      getBackgroundImageDecls(pLook, deco, false).forEach(decl => {
        const m = decl.match(/^([a-z-]+):\s*(.+);$/);
        if (m) cardStyle.setProperty(m[1], m[2]);
      });
    }

    let html = innerHtml;
    if (pLook.hasWrapper) {
      const boxStyle = [...getCardBoxDecls(pLook, deco), 'width: 100%;'].join(' ');
      html = `<div class="card-box" style="${escapeHtml(boxStyle)}">${html}</div>`;
      if (deco.box === 'sheet') html = `<style>${getSheetCss(pLook, ['#liveCardRender '], true)}</style>${html}`;
    }

    liveCardRenderEl.innerHTML = html;
  }

  // ===== 5. 공용 UI 마운트: 🎨 더 꾸미기 패널 =====
  function renderThemeSwatchBtn(theme, onSelectTheme, t) {
    const d = { ...DECO_DEFAULTS, ...theme.deco };
    const look = getDecoLook(false, d);
    const bgStyle = [`background-color: ${getBackgroundColor(look, d)};`, ...getBackgroundImageDecls(look, d, false)];
    if (d.bgType === 'pattern' && d.bgPattern === 'lines') bgStyle.push('background-size: 100% 12px;');
    const boxStyle = [];
    if (look.hasBox) boxStyle.push(`background-color: ${look.boxColor};`, 'border-radius: 6px;');
    if (d.box === 'shadow') boxStyle.push('box-shadow: 0 2px 6px rgba(15, 23, 42, 0.18);');
    if (!look.hasBox && (d.border === 'thin' || d.border === 'thick')) boxStyle.push('border-radius: 4px;');
    if (d.border === 'thin') boxStyle.push(`border: 1px solid ${look.borderColor};`);
    if (d.border === 'thick') boxStyle.push(`border: 2px solid ${look.borderColor};`);
    if (d.border === 'left') boxStyle.push(`border-left: 3px solid ${look.borderColor};`);
    if (d.box === 'sheet') {
      const c = getSheetColors(look);
      boxStyle.push(`background-image: ${getSheetGridImage(c.line)};`, 'background-size: 16px 8px;', 'border-radius: 0;',
        `box-shadow: inset 0 6px 0 ${c.head}, inset 7px 0 0 ${c.head};`, `outline: 1px solid ${c.line};`);
    }
    if (d.border === 'bangwi') boxStyle.push(...getBangwiBorderDecls(3), 'border-radius: 3px;');
    if (d.box !== 'sheet') boxStyle.push(...getBoxLayerDecls(look, d, 0.45));

    const lineStyle = isStripe(d.divider)
      ? `height: 3px; background-image: ${getStripeImage(d.divider, 4)};`
      : `border-top: ${{ solid: '1px solid', dashed: '1px dashed', double: '3px double' }[d.divider]} ${look.dividerColor};`;
    const name = t(`editor.theme.${theme.id}`);

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'theme-swatch';
    btn.dataset.theme = theme.id;
    btn.title = t('editor.deco.themeApplyTitle', { name });
    btn.innerHTML = `<span class="theme-swatch-card" style="${escapeHtml(bgStyle.join(' '))}">`
      + `<span class="theme-swatch-box" style="${escapeHtml(boxStyle.join(' '))} font-family: ${escapeHtml(getFontFamilyCss(theme.font))}; --swatch-main: ${theme.colors[0]}; --swatch-accent: ${theme.colors[1]};">`
      + `<span class="theme-swatch-line" style="${escapeHtml(lineStyle)}"></span>`
      + `</span></span><span class="theme-swatch-name"><span class="theme-swatch-ico" data-theme-ico="${escapeHtml(theme.id)}">${theme.icon}</span> ${escapeHtml(name)}</span>`;
    btn.addEventListener('click', () => onSelectTheme(theme.id));
    return btn;
  }

  function mountDecoPanel(mountEl, opts = {}) {
    if (!mountEl) return null;
    const includeFrontOnBack = opts.includeFrontOnBack !== false;
    const t = opts.t || (key => (global.i18n ? global.i18n.t(key) : key));

    const frontOnBackHtml = includeFrontOnBack ? `
                <label class="custom-checkbox">
                  <input type="checkbox" id="keepFrontOnBack" checked>
                  <span data-i18n-html="editor.step3.keepFrontHtml">뒷면 위쪽에 문제(앞면)도 보여주기</span>
                </label>

                <div id="frontOnBackSettings" class="sub-setting-card" style="margin: 0.25rem 0 0.85rem 1.6rem; padding: 0.75rem 0.9rem; background: #f1f5f9; border-radius: var(--radius-sm); border: 1px solid #cbd5e1;">
                  <div style="display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 0.5rem; margin-bottom: 0.4rem;">
                    <label for="frontOnBackSizeNum" class="sub-label" style="font-size: 0.82rem; margin: 0; color: #1e293b;">
                      <span data-i18n="editor.step3.frontOnBackSizeLabel">뒷면에 보이는 문제 글씨 크기</span><span class="stepper-label-val"> <strong id="frontOnBackSizeVal" style="color: var(--primary);">24px</strong></span>
                    </label>
                    <label class="custom-checkbox" style="font-size: 0.78rem; margin: 0; white-space: nowrap;">
                      <input type="checkbox" id="syncFrontSizeWithF1" checked>
                      <span data-i18n="editor.step3.syncFrontSize">1번째 필드 글씨 크기에 맞추기</span>
                    </label>
                  </div>
                  <div class="slider-with-number">
                    <input type="range" id="frontOnBackSize" min="10" max="80" value="24" class="form-range">
                    <input type="number" id="frontOnBackSizeNum" min="10" max="80" value="24" class="num-input">
                  </div>
                  <div style="margin-top: 0.45rem;">
                    <label class="custom-checkbox" style="font-size: 0.78rem; margin: 0;">
                      <input type="checkbox" id="frontOnBackKeepStyle" checked>
                      <span data-i18n="editor.step3.frontOnBackKeepStyle">1번째 필드와 같은 색·굵기로 보여주기 (끄면 연한 회색)</span>
                    </label>
                  </div>
                </div>` : '';

    mountEl.innerHTML = `
          <!-- 🎨 더 꾸미기 (기본 접힘): 테마 · 배경 · 카드 상자 · 테두리 · 구분선 — 미리보기 바로 아래라서 바꾸면서 바로 확인 -->
          <details class="advanced-settings deco-settings" id="decoSettings">
            <summary><span data-i18n="editor.deco.title">🎨 더 꾸미기</span> <span class="advanced-hint" data-i18n="editor.deco.hint">테마 · 배경 · 카드 모양</span></summary>
            <div class="advanced-body">
              <p class="deco-desc" data-i18n="editor.deco.desc">테마를 누르면 배경·글자색·글꼴이 한 번에 바뀌어요. 고른 뒤에 아래에서 하나씩 더 바꿔도 돼요. 어두운 화면(🌙)에서도 잘 보이게 자동으로 맞춰요.</p>

              <h3 class="advanced-group-title" data-i18n="editor.deco.themesTitle">한 번에 꾸미기 (테마)</h3>
              <div class="theme-swatches" id="themeSwatches" role="group" data-i18n-attr="aria-label:editor.deco.themesTitle" aria-label="한 번에 꾸미기 (테마)">
                <!-- JS에서 테마 목록에 맞춰 동적으로 생성 -->
              </div>

              <h3 class="advanced-group-title" data-i18n="editor.deco.detailTitle">하나씩 바꾸기</h3>
              <div class="deco-grid">
                <!-- 배경 -->
                <div class="deco-item">
                  <label for="decoBgType" class="form-label" data-i18n="editor.deco.bgTitle">배경</label>
                  <select id="decoBgType" class="form-select small-select">
                    <option value="solid" data-i18n="editor.deco.bgSolid">단색</option>
                    <option value="gradient" data-i18n="editor.deco.bgGradient">그라데이션 (두 색이 이어짐)</option>
                    <option value="pattern" data-i18n="editor.deco.bgPattern">은은한 무늬</option>
                  </select>
                  <div class="deco-sub" id="decoBgDirRow">
                    <label for="decoBgDir" class="sub-label" data-i18n="editor.deco.dirLabel">방향</label>
                    <select id="decoBgDir" class="form-select small-select">
                      <option value="down" data-i18n="editor.deco.dirDown">위 → 아래</option>
                      <option value="right" data-i18n="editor.deco.dirRight">왼쪽 → 오른쪽</option>
                      <option value="diagonal" data-i18n="editor.deco.dirDiagonal">대각선</option>
                    </select>
                  </div>
                  <div class="deco-sub" id="decoBgPatternRow">
                    <label for="decoBgPattern" class="sub-label" data-i18n="editor.deco.patternLabel">무늬</label>
                    <select id="decoBgPattern" class="form-select small-select">
                      <option value="dots" data-i18n="editor.deco.patternDots">점</option>
                      <option value="grid" data-i18n="editor.deco.patternGrid">격자 (모눈종이)</option>
                      <option value="lines" data-i18n="editor.deco.patternLines">줄노트</option>
                      <option value="fiber" data-i18n="editor.deco.patternFiber">한지 결</option>
                      <option value="jogakbo" data-i18n="editor.deco.patternJogakbo">조각보</option>
                      <option value="munsal" data-i18n="editor.deco.patternMunsal">문살 (한옥 창살)</option>
                    </select>
                  </div>
                  <div class="deco-colors">
                    <label class="deco-color">
                      <input type="color" id="decoBgColor" value="#ffffff" class="form-color">
                      <span data-i18n="editor.deco.bgColor">배경 색</span>
                    </label>
                    <label class="deco-color" id="decoBgColor2Row">
                      <input type="color" id="decoBgColor2" value="#dbeafe" class="form-color">
                      <span id="decoBgColor2LabelGradient" data-i18n="editor.deco.bgColor2">두 번째 색</span>
                      <span id="decoBgColor2LabelPattern" data-i18n="editor.deco.patternColor">무늬 색</span>
                    </label>
                  </div>
                </div>

                <!-- 카드 상자 -->
                <div class="deco-item">
                  <label for="decoBox" class="form-label" data-i18n="editor.deco.boxTitle">카드 상자</label>
                  <select id="decoBox" class="form-select small-select">
                    <option value="none" data-i18n="editor.deco.boxNone">없음</option>
                    <option value="round" data-i18n="editor.deco.boxRound">둥근 카드</option>
                    <option value="shadow" data-i18n="editor.deco.boxShadow">둥근 카드 + 그림자</option>
                    <option value="sheet" data-i18n="editor.deco.boxSheet">표 모양 (스프레드시트)</option>
                  </select>
                  <div class="deco-colors" id="decoBoxColorRow">
                    <label class="deco-color">
                      <input type="color" id="decoBoxColor" value="#ffffff" class="form-color">
                      <span data-i18n="editor.deco.boxColor">상자 색</span>
                    </label>
                  </div>
                </div>

                <!-- 테두리 -->
                <div class="deco-item">
                  <label for="decoBorder" class="form-label" data-i18n="editor.deco.borderTitle">테두리</label>
                  <select id="decoBorder" class="form-select small-select">
                    <option value="none" data-i18n="editor.deco.borderNone">없음</option>
                    <option value="thin" data-i18n="editor.deco.borderThin">얇은 선</option>
                    <option value="thick" data-i18n="editor.deco.borderThick">두꺼운 선</option>
                    <option value="left" data-i18n="editor.deco.borderLeft">왼쪽 강조 띠</option>
                    <option value="obang" data-i18n="editor.deco.borderObang">오방색 띠 (위·아래)</option>
                    <option value="dancheong" data-i18n="editor.deco.borderDancheong">단청 띠 (위·아래)</option>
                    <option value="najeon" data-i18n="editor.deco.borderNajeon">자개 띠 (위·아래)</option>
                    <option value="bangwi" data-i18n="editor.deco.borderBangwi">방위 오방색 (위 북·오른쪽 동)</option>
                  </select>
                  <div class="deco-colors" id="decoBorderColorRow">
                    <label class="deco-color">
                      <input type="color" id="decoBorderColor" value="#cbd5e1" class="form-color">
                      <span data-i18n="editor.deco.borderColor">테두리 색</span>
                    </label>
                  </div>
                </div>

                <!-- 구분선 모양 (뒷면의 정답 구분선) -->
                <div class="deco-item">
                  <label for="decoDivider" class="form-label" data-i18n="editor.deco.dividerTitle">구분선 모양</label>
                  <select id="decoDivider" class="form-select small-select">
                    <option value="solid" data-i18n="editor.deco.dividerSolid">실선</option>
                    <option value="dashed" data-i18n="editor.deco.dividerDashed">점선</option>
                    <option value="double" data-i18n="editor.deco.dividerDouble">이중선</option>
                    <option value="obang" data-i18n="editor.deco.dividerObang">오방색 띠</option>
                    <option value="dancheong" data-i18n="editor.deco.dividerDancheong">단청 띠</option>
                    <option value="najeon" data-i18n="editor.deco.dividerNajeon">자개 띠</option>
                  </select>
                  <div class="deco-colors" id="decoDividerColorRow">
                    <label class="deco-color">
                      <input type="color" id="decoDividerColor" value="#cbd5e1" class="form-color">
                      <span data-i18n="editor.deco.dividerColor">구분선 색</span>
                    </label>
                  </div>
                </div>

                <!-- 장식 (태극 문양 + 건곤감리) -->
                <div class="deco-item">
                  <label for="decoOrnament" class="form-label" data-i18n="editor.deco.ornamentTitle">장식</label>
                  <select id="decoOrnament" class="form-select small-select">
                    <option value="none" data-i18n="editor.deco.ornamentNone">없음</option>
                    <option value="taegeuk" data-i18n="editor.deco.ornamentTaegeuk">태극 문양 + 건곤감리</option>
                    <option value="irworobong" data-i18n="editor.deco.ornamentIrworobong">일월오봉도 그림 (판 아래)</option>
                  </select>
                </div>

                <!-- 아이콘 위치 -->
                <div class="deco-item">
                  <label for="iconPosition" class="form-label" data-i18n="editor.deco.iconPosTitle">아이콘 위치</label>
                  <select id="iconPosition" class="form-select small-select">
                    <option value="beside" data-i18n="editor.deco.iconPosBeside">글자 옆</option>
                    <option value="below" selected data-i18n="editor.deco.iconPosBelow">글자 아래 (따로 한 줄)</option>
                  </select>
                  <p class="deco-note" data-i18n="editor.deco.iconPosHint">🌐 사전 · 📘 보조 사전 · 🔊 읽어주기 아이콘을 놓을 자리예요. 따로 한 줄에 두면 잘못 누를 일이 줄어요.</p>
                </div>
              </div>

              <!-- 카드 모양 -->
              <h3 class="advanced-group-title" data-i18n="editor.step3.title">🎨 카드 모양</h3>
              <div class="card-global-style-box">
                <div class="grid-2-col">
                  <div class="form-group">
                    <label for="cardBaseFont" class="form-label" data-i18n="editor.step3.baseFontLabel">카드 글꼴</label>
                    <select id="cardBaseFont" class="form-select">
                      <option value="gothic" selected data-i18n="editor.font.gothic">기본 고딕 (추천)</option>
                      <option value="serif" data-i18n="editor.font.serif">명조 (바탕체 느낌)</option>
                      <option value="mono" data-i18n="editor.font.mono">타자기체 (영문·숫자 폭이 일정)</option>
                    </select>
                    <p class="helper-text font-help" data-i18n="editor.step3.baseFontHelp">모든 글꼴은 기기에 들어 있는 글꼴이라 PC·폰 어디서나, 인터넷 없이도 보여요. 기기마다 모양은 조금 달라요. 타자기체는 영문·숫자에만 적용되고, 한글은 고딕으로 보여요.</p>
                  </div>

                  <div class="form-group">
                    <label for="cardLineHeightNum" class="form-label"><span data-i18n="editor.step3.lineHeightLabel">줄 간격</span><span class="stepper-label-val"> <span id="cardLineHeightVal">1.5</span><span data-i18n="editor.step3.lineHeightUnit">배</span></span></label>
                    <div class="slider-with-number" style="margin-top: 0.35rem;">
                      <input type="range" id="cardLineHeight" min="1.0" max="3.0" step="0.1" value="1.5" class="form-range">
                      <input type="number" id="cardLineHeightNum" min="1.0" max="3.0" step="0.1" value="1.5" class="num-input">
                    </div>
                  </div>
                </div>
              </div>

              <div class="checkbox-list">
                <label class="custom-checkbox">
                  <input type="checkbox" id="showHrAnswer" checked>
                  <span data-i18n-html="editor.step3.showHrHtml">뒷면에 구분선 넣기</span>
                </label>${frontOnBackHtml}
                <label class="custom-checkbox">
                  <input type="checkbox" id="centerAlign" checked>
                  <span data-i18n-html="editor.step3.centerAlignHtml">가운데 정렬</span>
                </label>
                <label class="custom-checkbox">
                  <input type="checkbox" id="rtlForce">
                  <span data-i18n-html="editor.step3.rtlForceHtml">오른쪽에서 왼쪽으로 쓰기 (아랍어·히브리어 등)</span>
                </label>
              </div>
            </div>
          </details>`;

    if (global.i18n && typeof global.i18n.apply === 'function') {
      global.i18n.apply(mountEl);
    }

    const controls = {
      bgType: document.getElementById('decoBgType'),
      bgColor: document.getElementById('decoBgColor'),
      bgColor2: document.getElementById('decoBgColor2'),
      bgDir: document.getElementById('decoBgDir'),
      bgPattern: document.getElementById('decoBgPattern'),
      box: document.getElementById('decoBox'),
      boxColor: document.getElementById('decoBoxColor'),
      border: document.getElementById('decoBorder'),
      borderColor: document.getElementById('decoBorderColor'),
      divider: document.getElementById('decoDivider'),
      dividerColor: document.getElementById('decoDividerColor'),
      ornament: document.getElementById('decoOrnament'),
    };
    const themeSwatches = document.getElementById('themeSwatches');

    function renderSwatches(onSelectTheme) {
      if (!themeSwatches) return;
      themeSwatches.innerHTML = '';
      const groups = [['basic', THEMES.filter(th => !th.group)], ['trad', THEMES.filter(th => th.group === 'trad')]];
      groups.forEach(([groupId, list]) => {
        const title = document.createElement('div');
        title.className = 'theme-group-title';
        title.textContent = t(groupId === 'trad' ? 'editor.deco.themeGroupTrad' : 'editor.deco.themeGroupBasic');
        themeSwatches.appendChild(title);
        list.forEach(theme => themeSwatches.appendChild(renderThemeSwatchBtn(theme, onSelectTheme, t)));
      });
    }

    function syncControls(deco) {
      Object.keys(controls).forEach(key => {
        const el = controls[key];
        if (el && document.activeElement !== el) el.value = deco[key];
      });
      const toggleRow = (id, show) => {
        const el = document.getElementById(id);
        if (el) el.classList.toggle('hidden', !show);
      };
      toggleRow('decoBgColor2Row', deco.bgType !== 'solid');
      toggleRow('decoBgColor2LabelGradient', deco.bgType === 'gradient');
      toggleRow('decoBgColor2LabelPattern', deco.bgType === 'pattern');
      toggleRow('decoBgDirRow', deco.bgType === 'gradient');
      toggleRow('decoBgPatternRow', deco.bgType === 'pattern');
      toggleRow('decoBoxColorRow', deco.box !== 'none');
      toggleRow('decoBorderColorRow', deco.border !== 'none' && deco.border !== 'bangwi' && !isStripe(deco.border));
      toggleRow('decoDividerColorRow', !isStripe(deco.divider));
      if (themeSwatches) {
        themeSwatches.querySelectorAll('.theme-swatch').forEach(btn => {
          const active = btn.dataset.theme === deco.theme;
          btn.classList.toggle('active', active);
          btn.setAttribute('aria-pressed', active ? 'true' : 'false');
        });
      }
    }

    function bindDecoControlEvents(deco, onChangeDone) {
      Object.keys(controls).forEach(key => {
        const el = controls[key];
        if (!el) return;
        const onChange = () => {
          if (el.type === 'color') {
            const color = normalizeHexColor(el.value);
            if (!color) return;
            deco[key] = color;
          } else if (DECO_CHOICES[key] && DECO_CHOICES[key].includes(el.value)) {
            deco[key] = el.value;
          }
          syncControls(deco);
          onChangeDone();
        };
        el.addEventListener('change', onChange);
        if (el.type === 'color') el.addEventListener('input', onChange);
      });
    }

    return { controls, themeSwatches, renderSwatches, syncControls, bindDecoControlEvents };
  }

  // ===== 6. 공용 UI 마운트: ③ 카드 서식 복사 도우미 =====
  function mountPasteHelper(mountEl, opts = {}) {
    if (!mountEl) return null;
    const fieldNoteKey = opts.fieldNoteKey || 'editor.paste.fieldNameNote';
    const extraHtml = opts.extraHtml || '';

    mountEl.innerHTML = `
        <div class="card-section paste-helper" id="pasteHelper">
          <div class="section-title">
            <span class="step-num">3</span>
            <h2 data-i18n="editor.paste.title">카드 서식 복사해서 Anki에 붙여넣기</h2>
          </div>
          <p class="section-desc" data-i18n="editor.paste.desc">Anki의 [카드 유형] 창을 열어 두고, 아래 ①②③을 차례로 복사해서 붙여넣으세요.</p>

          <div class="paste-where">
            <strong class="paste-where-title" data-i18n="editor.paste.whereTitle">🔎 [카드 유형] 창은 어디 있나요?</strong>
            <ul class="paste-where-list">
              <li data-i18n-html="editor.paste.wherePcHtml"><strong>💻 PC:</strong> [탐색] ➔ 카드 하나 선택 ➔ [카드...]</li>
              <li data-i18n-html="editor.paste.whereDroidHtml"><strong>🤖 AnkiDroid:</strong> 카드 추가(+) 화면 맨 아래 [카드: Card 1]</li>
              <li data-i18n-html="editor.paste.whereIosHtml"><strong>🍎 AnkiMobile:</strong> 공부 화면 [도구] ➔ Card Template</li>
            </ul>
            <a href="ankiGuide.html#templates" class="paste-guide-link" data-i18n="editor.paste.guideLink">📖 그림으로 자세히 보기 (Anki 가이드)</a>
            <p class="paste-sync-tip" data-i18n-html="editor.paste.syncTipHtml">💡 <strong>PC에서 붙여넣고 동기화하면 폰에도 적용돼요.</strong></p>
          </div>

          <ol class="paste-steps">
            <li class="paste-step" id="pasteStepFront" data-step="front">
              <div class="paste-step-head">
                <span class="paste-step-num" aria-hidden="true">1</span>
                <div class="paste-step-text">
                  <strong class="paste-step-title" data-i18n="editor.paste.step1Title">앞면 서식</strong>
                  <p class="paste-step-desc" data-i18n-html="editor.paste.step1Html">Anki [카드 유형] 창의 <strong>[앞면 서식]</strong> 칸 내용을 모두 지우고 붙여넣으세요.</p>
                </div>
              </div>
              <div class="paste-step-actions">
                <button type="button" class="btn-copy btn-copy-step" id="copyFrontBtn" data-i18n="editor.code.copyFront">📋 앞면 서식 복사</button>
                <span class="paste-step-done" data-i18n="editor.paste.done">✓ 복사했어요</span>
              </div>
              <details class="paste-code">
                <summary data-i18n="editor.paste.showCode">붙여넣을 내용 보기</summary>
                <pre class="code-block"><code id="codeFrontText"></code></pre>
              </details>
            </li>

            <li class="paste-step" id="pasteStepBack" data-step="back">
              <div class="paste-step-head">
                <span class="paste-step-num" aria-hidden="true">2</span>
                <div class="paste-step-text">
                  <strong class="paste-step-title" data-i18n="editor.paste.step2Title">뒷면 서식</strong>
                  <p class="paste-step-desc" data-i18n-html="editor.paste.step2Html">Anki [카드 유형] 창의 <strong>[뒷면 서식]</strong> 칸 내용을 모두 지우고 붙여넣으세요.</p>
                </div>
              </div>
              <div class="paste-step-actions">
                <button type="button" class="btn-copy btn-copy-step" id="copyBackBtn" data-i18n="editor.code.copyBack">📋 뒷면 서식 복사</button>
                <span class="paste-step-done" data-i18n="editor.paste.done">✓ 복사했어요</span>
              </div>
              <details class="paste-code">
                <summary data-i18n="editor.paste.showCode">붙여넣을 내용 보기</summary>
                <pre class="code-block"><code id="codeBackText"></code></pre>
              </details>
            </li>

            <li class="paste-step" id="pasteStepCss" data-step="css">
              <div class="paste-step-head">
                <span class="paste-step-num" aria-hidden="true">3</span>
                <div class="paste-step-text">
                  <strong class="paste-step-title" data-i18n="editor.paste.step3Title">스타일</strong>
                  <p class="paste-step-desc" data-i18n-html="editor.paste.step3Html">Anki [카드 유형] 창의 <strong>[스타일]</strong> 칸 내용을 모두 지우고 붙여넣으세요.</p>
                </div>
              </div>
              <div class="paste-step-actions">
                <button type="button" class="btn-copy btn-copy-step" id="copyCssBtn" data-i18n="editor.code.copyCss">📋 스타일 복사</button>
                <span class="paste-step-done" data-i18n="editor.paste.done">✓ 복사했어요</span>
              </div>
              <details class="paste-code">
                <summary data-i18n="editor.paste.showCode">붙여넣을 내용 보기</summary>
                <pre class="code-block"><code id="codeCssText"></code></pre>
              </details>
            </li>
          </ol>

          <p class="paste-all-done hidden" id="pasteAllDone" role="status" data-i18n="editor.paste.allDone">🎉 세 칸 모두 복사했어요! Anki에서 저장하면(PC는 창 닫기) 카드에 바로 적용돼요.</p>
          <p class="paste-field-note" data-i18n="${escapeHtml(fieldNoteKey)}">⚠️ Anki 노트의 필드 이름이 ②에서 적은 필드 이름과 똑같아야 해요 (영문 대소문자까지). 다르면 카드에 내용이 안 나와요.</p>${extraHtml}
        </div>`;

    if (global.i18n && typeof global.i18n.apply === 'function') {
      global.i18n.apply(mountEl);
    }

    const codeFrontText = document.getElementById('codeFrontText');
    const codeBackText = document.getElementById('codeBackText');
    const codeCssText = document.getElementById('codeCssText');
    const copyFrontBtn = document.getElementById('copyFrontBtn');
    const copyBackBtn = document.getElementById('copyBackBtn');
    const copyCssBtn = document.getElementById('copyCssBtn');
    const pasteAllDone = document.getElementById('pasteAllDone');
    const pasteSteps = [
      { stepEl: document.getElementById('pasteStepFront'), codeEl: codeFrontText, copiedText: null },
      { stepEl: document.getElementById('pasteStepBack'), codeEl: codeBackText, copiedText: null },
      { stepEl: document.getElementById('pasteStepCss'), codeEl: codeCssText, copiedText: null },
    ];

    function refreshPasteSteps() {
      let doneCount = 0;
      pasteSteps.forEach((step, idx) => {
        if (!step.stepEl) return;
        if (step.copiedText !== null && step.copiedText !== step.codeEl.textContent) step.copiedText = null;
        const isDone = step.copiedText !== null;
        if (isDone) doneCount += 1;
        step.stepEl.classList.toggle('is-done', isDone);
        const num = step.stepEl.querySelector('.paste-step-num');
        if (num) num.textContent = isDone ? '✓' : String(idx + 1);
      });
      if (pasteAllDone) pasteAllDone.classList.toggle('hidden', doneCount < pasteSteps.length);
    }

    function bindCopyButtons(showToast, t) {
      const bindCopy = (btn, step, labelKey) => {
        if (!btn) return;
        btn.addEventListener('click', () => {
          const text = step.codeEl.textContent;
          copyToClipboard(text, t(labelKey), showToast, t, () => {
            step.copiedText = text;
            refreshPasteSteps();
          });
        });
      };
      bindCopy(copyFrontBtn, pasteSteps[0], 'editor.code.copyFrontLabel');
      bindCopy(copyBackBtn, pasteSteps[1], 'editor.code.copyBackLabel');
      bindCopy(copyCssBtn, pasteSteps[2], 'editor.code.copyCssLabel');
    }

    return {
      pasteSteps,
      pasteAllDone,
      codeFrontText,
      codeBackText,
      codeCssText,
      copyFrontBtn,
      copyBackBtn,
      copyCssBtn,
      refreshPasteSteps,
      bindCopyButtons,
    };
  }

  // ===== 7. 스텝퍼 · 모바일 화면 전환 · 토스트 · 클립보드 · TTS 미리듣기 =====
  const steppers = [];
  const STEPPER_HOLD_DELAY = 400;
  const STEPPER_HOLD_REPEAT = 80;

  function enhanceStepper(container, t) {
    if (!container || container.dataset.stepper) return;
    const range = container.querySelector('input[type="range"]');
    const num = container.querySelector('input[type="number"]');
    if (!range || !num) return;
    container.dataset.stepper = '1';
    container.classList.add('stepper');

    const isLineHeight = range.id === 'cardLineHeight';
    const step = parseFloat(range.getAttribute('step')) || 1;
    const decimals = isLineHeight ? 1 : 0;
    const factor = Math.pow(10, decimals);

    const makeBtn = (dir) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `stepper-btn stepper-${dir < 0 ? 'down' : 'up'}`;
      btn.textContent = dir < 0 ? '−' : '+';
      const label = t(`editor.stepper.${isLineHeight ? 'line' : 'size'}${dir < 0 ? 'Down' : 'Up'}`);
      btn.setAttribute('aria-label', label);
      btn.title = label;
      return btn;
    };
    const minus = makeBtn(-1);
    const plus = makeBtn(1);
    container.insertBefore(minus, num);
    num.insertAdjacentElement('afterend', plus);
    const unit = document.createElement('span');
    unit.className = 'stepper-unit';
    unit.textContent = isLineHeight ? t('editor.step3.lineHeightUnit') : 'px';
    plus.insertAdjacentElement('afterend', unit);

    const nudge = (dir) => {
      const min = parseFloat(range.min);
      const max = parseFloat(range.max);
      const cur = parseFloat(range.value);
      const next = Math.min(max, Math.max(min, Math.round((cur + dir * step) * factor) / factor));
      if (!isFinite(next) || next === cur) return false;
      num.value = next.toFixed(decimals);
      num.dispatchEvent(new Event('input'));
      num.dispatchEvent(new Event('change'));
      return true;
    };

    [[minus, -1], [plus, 1]].forEach(([btn, dir]) => {
      let holdTimer = null;
      let repeatTimer = null;
      const stop = () => {
        clearTimeout(holdTimer);
        clearInterval(repeatTimer);
        holdTimer = null;
        repeatTimer = null;
      };
      btn.addEventListener('pointerdown', (e) => {
        if (e.button !== undefined && e.button !== 0) return;
        stop();
        if (!nudge(dir)) return;
        holdTimer = setTimeout(() => {
          repeatTimer = setInterval(() => {
            if (btn.disabled || !nudge(dir)) stop();
          }, STEPPER_HOLD_REPEAT);
        }, STEPPER_HOLD_DELAY);
      });
      ['pointerup', 'pointerleave', 'pointercancel', 'blur'].forEach(type => btn.addEventListener(type, stop));
      btn.addEventListener('click', (e) => {
        if (e.detail === 0) nudge(dir);
      });
      btn.addEventListener('contextmenu', (e) => e.preventDefault());
    });

    steppers.push({ container, range, num, minus, plus, decimals });
  }

  function refreshSteppers() {
    for (let i = steppers.length - 1; i >= 0; i--) {
      const s = steppers[i];
      if (!s.container.isConnected) {
        steppers.splice(i, 1);
        continue;
      }
      const val = parseFloat(s.range.value);
      if (!isFinite(val)) continue;
      if (document.activeElement !== s.num) s.num.value = val.toFixed(s.decimals);
      s.minus.disabled = val <= parseFloat(s.range.min);
      s.plus.disabled = val >= parseFloat(s.range.max);
    }
  }

  function initMobileViewSwitcher() {
    const btnMobileEditTab = document.getElementById('btnMobileEditTab');
    const btnMobilePreviewTab = document.getElementById('btnMobilePreviewTab');
    const btnGoPreviewMobile = document.getElementById('btnGoPreviewMobile');
    const btnGoEditMobile = document.getElementById('btnGoEditMobile');
    const btnFloatToPreview = document.getElementById('btnFloatToPreview');
    const btnFloatToEdit = document.getElementById('btnFloatToEdit');
    const editorPanel = document.querySelector('.editor-panel');
    const previewPanel = document.querySelector('.preview-panel');
    if (!editorPanel || !previewPanel) return;

    function showMobileEditView(keepScroll) {
      if (window.innerWidth <= 768) {
        editorPanel.classList.remove('mobile-hidden');
        previewPanel.classList.add('mobile-hidden');
        if (btnMobileEditTab) btnMobileEditTab.classList.add('active');
        if (btnMobilePreviewTab) btnMobilePreviewTab.classList.remove('active');
        if (btnFloatToPreview) btnFloatToPreview.style.display = 'inline-flex';
        if (btnFloatToEdit) btnFloatToEdit.style.display = 'none';
        if (keepScroll !== true) window.scrollTo(0, 0);
      }
    }

    function showMobilePreviewView(keepScroll) {
      if (window.innerWidth <= 768) {
        editorPanel.classList.add('mobile-hidden');
        previewPanel.classList.remove('mobile-hidden');
        if (btnMobileEditTab) btnMobileEditTab.classList.remove('active');
        if (btnMobilePreviewTab) btnMobilePreviewTab.classList.add('active');
        if (btnFloatToPreview) btnFloatToPreview.style.display = 'none';
        if (btnFloatToEdit) btnFloatToEdit.style.display = 'inline-flex';
        if (keepScroll !== true) window.scrollTo(0, 0);
      }
    }

    if (btnMobileEditTab) btnMobileEditTab.addEventListener('click', showMobileEditView);
    if (btnMobilePreviewTab) btnMobilePreviewTab.addEventListener('click', showMobilePreviewView);
    if (btnGoPreviewMobile) btnGoPreviewMobile.addEventListener('click', showMobilePreviewView);
    if (btnGoEditMobile) btnGoEditMobile.addEventListener('click', showMobileEditView);
    if (btnFloatToPreview) btnFloatToPreview.addEventListener('click', showMobilePreviewView);
    if (btnFloatToEdit) btnFloatToEdit.addEventListener('click', showMobileEditView);

    let lastViewportWidth = window.innerWidth;
    window.addEventListener('resize', () => {
      if (window.innerWidth === lastViewportWidth) return;
      lastViewportWidth = window.innerWidth;

      if (window.innerWidth > 768) {
        editorPanel.classList.remove('mobile-hidden');
        previewPanel.classList.remove('mobile-hidden');
        if (btnFloatToPreview) btnFloatToPreview.style.display = 'none';
        if (btnFloatToEdit) btnFloatToEdit.style.display = 'none';
      } else {
        if (btnMobilePreviewTab && btnMobilePreviewTab.classList.contains('active')) {
          showMobilePreviewView(true);
        } else {
          showMobileEditView(true);
        }
      }
    });

    if (window.innerWidth <= 768) {
      showMobileEditView();
    }
  }

  function createToastController(toastEl) {
    let toastTimer = null;
    return {
      showToast(message) {
        if (!toastEl) return;
        toastEl.textContent = message;
        toastEl.classList.add('show');
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => {
          toastEl.classList.remove('show');
        }, 2200);
      }
    };
  }

  function fallbackCopy(text, label, showToast, t, onSuccess) {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    try {
      const ok = document.execCommand('copy');
      showToast(ok ? t('common.copied', { label }) : t('common.copyFailed'));
      if (ok && onSuccess) onSuccess();
    } catch (err) {
      showToast(t('common.copyFailed'));
    }
    document.body.removeChild(textarea);
  }

  function copyToClipboard(text, label, showToast, t, onSuccess) {
    if ('vibrate' in navigator) {
      try { navigator.vibrate(35); } catch (e) {}
    }
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(() => {
        showToast(t('common.copied', { label }));
        if (onSuccess) onSuccess();
      }).catch(() => fallbackCopy(text, label, showToast, t, onSuccess));
    } else {
      fallbackCopy(text, label, showToast, t, onSuccess);
    }
  }

  function speakPreviewText(opts) {
    const text = opts.text;
    const langId = opts.langId;
    const speed = opts.speed || DEFAULT_TTS_SPEED;
    const showToast = opts.showToast;
    const t = opts.t;
    const code = getTtsLangCode(langId);
    const synth = global.speechSynthesis;
    if (!code || !synth || typeof global.SpeechSynthesisUtterance !== 'function') {
      if (showToast) showToast(t('editor.tts.noVoice'));
      return;
    }
    const lang = code.replace('_', '-');
    const prefix = lang.split('-')[0].toLowerCase();
    const voiceLang = v => String(v.lang || '').replace('_', '-').toLowerCase();
    const voices = synth.getVoices() || [];
    const voice = voices.find(v => voiceLang(v) === lang.toLowerCase())
      || voices.find(v => voiceLang(v).split('-')[0] === prefix);
    if (voices.length && !voice) {
      if (showToast) showToast(t('editor.tts.noVoice'));
      return;
    }
    synth.cancel();
    const utter = new global.SpeechSynthesisUtterance(text);
    utter.lang = lang;
    if (voice) utter.voice = voice;
    utter.rate = parseFloat(speed) || 1.0;
    synth.speak(utter);
  }

  global.AnkiCardCore = {
    // 상수
    WIKI_URL_BY_LANG,
    LEGACY_WIKI_URLS,
    SUB_DICT_URL_BY_LANG,
    ICON_BTN_DECLS,
    LINK_BTN_DECLS,
    ICON_HOVER_BG,
    ICON_POSITIONS,
    DEFAULT_ICON_POSITION,
    LEGACY_ICON_POSITION,
    TTS_LANG_CODES,
    TTS_SPEEDS,
    DEFAULT_TTS_SPEED,
    FONT_PRESETS,
    DEFAULT_CARD_FONT,
    LEGACY_FONT_MAP,
    FIELD_NAME_FORBIDDEN_RE,
    FIELD_NAME_LEADING_RE,
    LINK_QUERY_STRIP_RE,
    LINK_QUERY_SPLIT_RE,
    SIZE_MIN,
    SIZE_MAX,
    LINE_HEIGHT_MIN,
    LINE_HEIGHT_MAX,
    WEIGHT_VALUES,
    DECO_DEFAULTS,
    DECO_CHOICES,
    DECO_COLOR_KEYS,
    BG_DIR_CSS,
    STRIPE_COLORS,
    NIGHT_BLACK,
    BANGWI_COLORS,
    IRWOROBONG_BAND,
    SHEET_COL,
    SHEET_ROW,
    SHEET_HEAD,
    THEMES,

    // 유틸 & 사전/TTS
    escapeHtml,
    normalizeHexColor,
    clampNumber,
    isHttpUrl,
    normalizeCardFontKey,
    normalizeFieldFontKey,
    getFontFamilyCss,
    getDefaultWikiUrl,
    getDefaultSubDictUrl,
    getLangDictUrl,
    getLangDictName,
    isDefaultDictUrl,
    isDefaultSubDictUrl,
    isDefaultWikiUrl,
    getTtsLangCode,
    isTtsSupported,
    getFieldNameIssue,
    sanitizeAnkiFieldName,
    cleanLinkQuery,
    buildLinkQueryScript,
    getFieldIconsDecls,

    // 색 · 다크모드 · 꾸미기 엔진
    hslToHex,
    getDarkModeColor,
    hexToRgb,
    getLuminance,
    isDarkColor,
    mixHex,
    hexToRgba,
    getContrastRatio,
    ensureContrast,
    toNightTone,
    getNightFieldColor,
    isStripe,
    getStripeImage,
    getOrnamentLayers,
    getIrworobongFullLayers,
    getIrworobongLayers,
    getBangwiBorderDecls,
    isDecoDefault,
    getDecoLook,
    getPatternCss,
    getBackgroundColor,
    getBackgroundImageDecls,
    getDividerCss,
    getDividerDecls,
    getSheetColors,
    getSheetGridImage,
    getSheetCss,
    getBoxLayers,
    getBoxLayerDecls,
    getCardBoxDecls,
    wrapCardBox,
    restoreDecoInto,

    // 공용 CSS/미리보기/UI 마운트
    generateBaseCardCss,
    getPreviewHrHtml,
    applyPreviewSurface,
    renderThemeSwatchBtn,
    mountDecoPanel,
    mountPasteHelper,
    enhanceStepper,
    refreshSteppers,
    initMobileViewSwitcher,
    createToastController,
    copyToClipboard,
    speakPreviewText,
  };
})(typeof window !== 'undefined' ? window : globalThis);
