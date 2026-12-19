/**
 * 개인정보처리방침 · 이용약관 페이지: 지금 화면 언어에 맞는 본문만 보여 줌 (없으면 한국어)
 * 본문은 언어별로 <article data-legal-lang="ko|en|zh">에 통째로 들어 있음
 */
(function () {
  function show() {
    const locale = (window.i18n && window.i18n.getLocale && window.i18n.getLocale()) || 'ko';
    const docs = Array.from(document.querySelectorAll('[data-legal-lang]'));
    const target = docs.find(d => d.getAttribute('data-legal-lang') === locale) ||
      docs.find(d => d.getAttribute('data-legal-lang') === 'ko');
    docs.forEach(d => { d.hidden = d !== target; });
    const h1 = target && target.querySelector('h1');
    if (h1) document.title = h1.textContent.trim() + ' - Mecha Wanzi';
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', show);
  else show();
})();
