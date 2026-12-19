# 화면 아이콘 그림 (이모지 대신)

`assets/js/swzIcons.js`가 화면 글자 속 이모지를 이 폴더의 PNG로 바꿔 그립니다. (`FILES` 표 = 이모지 → 파일 이름)

- 그림체: 플랫 다채색 · 아이콘마다 대표색 하나 · 남색 포인트 · 그림자·글자 없음, **96px 투명 PNG**
- OttSub(`C:\studySub\OttSub\assets\icons`)과 같은 그림체. 이름이 같은 파일은 OttSub에서 가져온 것
- Mecha Wanzi용으로 새로 만든 것: robot, cloud, save, download, upload, folder, trash, laptop, desktop,
  warning, link, letters, rocket, flask, memo, toolbox, tools, broom, brain, lifebuoy, exclaim, plus, info,
  apple, coffee, music (프롬프트: `tools/icon-jobs.json`)
- 카드 테마 그림 `theme_<id>.png` 21개도 OttSub에서 가져옴. 테마 고르기 버튼의 `<span data-theme-ico="id">`를 swzIcons.js가 바꿈

## 새 아이콘 만들기

1. `tools/icon-jobs.json`에 항목 추가. 프롬프트 틀(FLUX라 문장으로 씀, 네거티브 없음):
   `Flat vector app icon of <무엇>. Main color <색> with <조금 진한 색> shading, tiny dark navy accents, bold simple geometric shapes with rounded corners, no outlines, no gradients, no shadow, no text, centered with generous padding on a plain pure white background.`
   (768px · 4 steps · seed 11 — 다시 만들 때는 seed를 그대로 두고 프롬프트만 고침)
2. 로컬 공용 AI 서버(`C:\api`, `docker compose up -d imagegen`)로 생성
   `python C:\api\scripts\imagegen_batch.py tools\icon-jobs.json <생성폴더> --skip-existing`
3. 흰 배경 지우고 96px로: `powershell -NoProfile -ExecutionPolicy Bypass -File tools\icon-cutout.ps1 -In <생성폴더> -Out assets\icons\ui -Names <이름>`
4. `swzIcons.js`의 `FILES`에 `'이모지': '이름'` 추가, `i18n.js`의 `ICONS_VERSION` 올리기
