# Mecha Wanzi Supabase 설정 안내

PC와 휴대폰에서 같은 공부 기록을 쓰도록(동기화) Supabase를 준비하는 순서입니다.
**로그인은 선택 기능**입니다. 로그인하지 않으면 지금처럼 그 기기의 브라우저에만 저장됩니다.

---

## 0. OttSub과의 관계

| | OttSub | Mecha Wanzi |
|---|---|---|
| Supabase 프로젝트 | 기존 OttSub 프로젝트 | **새 프로젝트(따로)** |
| 계정 | OttSub 계정 | Mecha Wanzi 계정 (OttSub 계정으로는 로그인 안 됨) |
| 로그인 코드 | `OttSub/assets/auth-core.js` | 같은 방식으로 새로 만듦 (`assets/js/syncCore.js` 예정) |
| 브라우저 저장 키 | `ottsub_web_session` … | `swz_session` … (겹치지 않게) |

- 두 서비스의 데이터베이스와 계정은 완전히 따로입니다. 한쪽 키나 계정을 다른 쪽에 쓰지 않습니다.
- 두 사이트가 모두 `yhj9619.github.io` 아래에 있으면 **브라우저 저장소(localStorage)를 함께 씁니다.** 그래서 저장 키 이름 앞에 `swz_`를 붙여 OttSub 키와 겹치지 않게 합니다.
- 연결 방식은 OttSub와 같습니다.
  - 외부 라이브러리(supabase-js) 없이 `fetch`로 Supabase REST API를 직접 부릅니다.
  - Google 로그인은 PKCE 방식을 씁니다.
  - 사이트가 빌드 없는 정적 페이지라서 이렇게 하면 파일 하나로 끝납니다.

---

## 1. 프로젝트 만들기 (완료)

| 항목 | 선택 |
|---|---|
| Enable Data API | 켜기 |
| Grant API access to new tables automatically | 끄기 (SQL에서 테이블마다 직접 권한을 줌) |
| Enable RLS on new tables automatically | 켜기 |
| Region | 사용자가 주로 한국이면 Northeast Asia (Seoul) |
| DB 비밀번호 | 따로 보관 (사이트 코드에는 절대 넣지 않음) |

> 고른 Region은 개인정보처리방침의 **서버 위치**에 그대로 적어야 합니다(5번 참고).

---

## 2. SQL 실행 (SQL Editor)

SQL은 **`schema.sql` 하나**로 관리합니다. (예전의 `002` · `003` · `004` 파일은 이 안에 합쳤습니다)

- **새 프로젝트**: `schema.sql`을 붙여 넣어 한 번 실행하면 끝입니다.
- **이미 쓰는 프로젝트**: 다시 실행해도 괜찮습니다. 테이블 · 데이터는 그대로 두고 함수 · 트리거 · 보안 규칙만 맞춥니다.
- **구조를 바꿀 때**: `create table` 부분을 고치고, 이미 있는 DB를 위해 파일 가운데 **'바꾼 기록'** 칸에 `add column if not exists` 같은 여러 번 실행해도 되는 문장을 추가한 뒤 파일 전체를 다시 실행합니다.

| 상태 | 내용 |
|---|---|
| 완료 (2026-12-20) | 테이블 6개, 보안 규칙(RLS), 병합 함수, 계정 삭제 함수, 단어 공부 · 말하기 동기화 |

확인 방법:
- **Table Editor**에 `user_kv`, `user_texts`, `trial_decks`, `trial_cards`, `trial_card_states`, `trial_daily`가 보이고, 모두 자물쇠(RLS) 표시가 있으면 됩니다.
- **Database → Functions**에 `sync_push_kv`, `sync_push_texts`, `study_push_decks`, `study_push_cards`, `study_push_states`, `study_push_daily`, `study_reset_deck`, `delete_my_account`, `keepalive`가 보이면 됩니다.

---

## 3. 로그인 후 돌아올 주소 (Authentication → URL Configuration)

| 항목 | 값 |
|---|---|
| Site URL | `https://yhj9619.github.io/MechaWanzi/` |
| Redirect URLs | `https://yhj9619.github.io/MechaWanzi/**` |
| | `http://localhost:8765/**` (내 PC에서 시험할 때만, 나중에 지워도 됨) |

로그인을 마치면 로그인을 누른 그 화면으로 돌아오기 때문에 `**`로 모든 하위 주소를 허용합니다.

---

## 4. 이메일 로그인 (Authentication → Sign In / Providers → Email)

- **Email**을 켭니다.
- **Confirm email**을 켭니다. 가입할 때 인증 메일을 눌러야 로그인됩니다.
- **비밀번호 최소 길이**는 8자 이상을 권장합니다.
- **Email Templates**: 인증 메일과 비밀번호 재설정 메일의 제목·본문을 한국어로 바꿔 두면 좋습니다.
- ⚠️ **기본 메일 발송은 시간당 몇 통 수준으로 아주 적습니다.**
  - 사용자가 늘면 가입 메일이 안 가는 일이 생깁니다.
  - 그때는 **Authentication → Emails → SMTP Settings**에 외부 메일 서비스(예: Resend, Gmail SMTP)를 연결합니다.

---

## 5. Google 로그인

### 5-1. Google Cloud Console
1. **새 프로젝트를 만듭니다.** 이름은 `Mecha Wanzi`처럼 짓습니다.
   - OttSub 프로젝트를 같이 쓰면 Google 로그인 창에 "OttSub"이 보입니다.
2. **Google Auth Platform → 브랜딩(OAuth 동의 화면)**을 다음과 같이 채웁니다.

   | 항목 | 값 |
   |---|---|
   | 앱 이름 | Mecha Wanzi |
   | 사용자 지원 이메일 | wanzi18221@gmail.com |
   | 앱 홈페이지 | `https://yhj9619.github.io/MechaWanzi/` |
   | 개인정보처리방침 | `https://yhj9619.github.io/MechaWanzi/privacy.html` |
   | 서비스 약관 | `https://yhj9619.github.io/MechaWanzi/terms.html` |
   | 승인된 도메인 | `yhj9619.github.io`, `ejiynahssxilddepmrgq.supabase.co` |

   - 저장소의 `google02b1427a2c5014b5.html`이 이미 Search Console 소유 확인 파일입니다. 같은 Google 계정이면 도메인 확인이 쉽습니다.
3. **데이터 액세스(범위)**에는 `openid`, `.../auth/userinfo.email`, `.../auth/userinfo.profile`만 넣습니다.
   - 이 세 가지는 민감하지 않은 범위라 까다로운 심사가 없습니다.
4. **대상**을 "외부"로 정하고, 시험이 끝나면 **앱 게시(프로덕션)**로 바꿉니다.
   - 테스트 상태로 두면 등록한 테스트 사용자만 로그인할 수 있습니다.
5. **클라이언트 → 웹 애플리케이션**을 만듭니다.

   | 항목 | 값 |
   |---|---|
   | 승인된 JavaScript 원본 | `https://yhj9619.github.io` |
   | 승인된 리디렉션 URI | `https://ejiynahssxilddepmrgq.supabase.co/auth/v1/callback` |

   - `<프로젝트ref>`는 Supabase 프로젝트 URL의 `https://` 바로 뒤 글자입니다.

### 5-2. Supabase
- **Authentication → Sign In / Providers → Google**을 켭니다.
- 5-1에서 만든 **Client ID**와 **Client Secret**을 붙여 넣습니다.
- Client Secret은 **Supabase 대시보드에만** 넣습니다. 사이트 코드나 저장소에는 절대 넣지 않습니다.

> 참고: Google 로그인 창에 "`<ref>.supabase.co`(으)로 이동"이라고 보입니다. 이 표시를 `mechawanzi...`처럼 바꾸려면 Supabase 유료 Custom Domain이 필요합니다. 지금은 그대로 둬도 됩니다.

---

## 6. 키 (Project Settings → API Keys)

| 키 | 어디에 | 비고 |
|---|---|---|
| Project URL | 사이트 코드 | 공개돼도 됨 |
| **Publishable key** (`sb_publishable_…`, 예전 이름 anon) | 사이트 코드 | 공개돼도 됨. RLS가 본인 데이터만 허용 |
| Secret key (`sb_secret_…`) / service_role | **어디에도 넣지 않음** | 모든 보안 규칙을 무시하는 관리자 키 |

사이트 코드에 넣은 곳: `assets/js/i18n.js`의 `ACCOUNT` (Project URL + Publishable key). 완료.

---

## 7. 사이트가 동기화하는 방식 (구현 메모)

```
[이 기기 localStorage] ──저장할 때 2초 모아서 올리기──▶ [Supabase]
            ▲                                                    │
            └──── 화면을 열 때 / 다시 돌아왔을 때: 바뀐 것만 받기 ◀─┘
```

- **기기에 먼저 저장**합니다. 인터넷이 끊겨도 계속 쓸 수 있고, 연결되면 밀린 것을 올립니다.
- **지금 동기화하는 것**
  - 📚 단어 공부 (`assets/js/studySync.js`)
  - 🎙️ 실전 시뮬레이터의 내 문제 목록 · 고친 예제 목록 · 📋 AI 평가 기준 (`assets/js/speakingSync.js`, `user_texts` kind `speaking_deck` / `speaking_preset` / `speaking_rubric`, 목록 하나 = 한 줄)
  - 섀도잉 대본, 다른 도구 설정은 아직 기기에만 저장
- **올리기** (지난번 맞춘 뒤 바뀐 행만)
  - 덱: `study_push_decks` · 덱 기록 초기화: `study_reset_deck`
  - 카드: `study_push_cards`
  - 복습 상태: `study_push_states`
  - 하루 공부량: `study_push_daily`
  - 단어 공부 화면 설정: `sync_push_kv` (key `swz_study_prefs`)
  - 말하기 문제 목록 · 평가 기준: `sync_push_texts`
  - (나중에) 다른 도구 설정: `sync_push_kv` · 섀도잉 대본: `sync_push_texts`
- **받기**: 테이블마다 `updated_at > 마지막으로 받은 시각`인 행만 가져옵니다.
- **겹칠 때**: 기기에서 더 나중에 고친 쪽이 이깁니다. 하루 공부량은 두 기기 중 큰 값을 씁니다.
- **첫 로그인**: 그 기기에 쌓인 데이터와 서버 데이터를 위 규칙으로 합칩니다. 지우는 일은 없습니다.
- **단어장 삭제**: 카드 내용은 서버에서 바로 지우고, 단어장 줄에는 다른 기기에 알리기 위한 '삭제됨' 표시만 남깁니다.
  - 개인정보처리방침에 이렇게 적혀 있으니 구현할 때도 지킵니다.
- **동기화하지 않는 것**
  - 녹음 파일
  - 시작 화면
  - 입력창 높이 같은 기기별 화면 상태
  - 예제 단어장 진도
  - Gemini API 키 (기기에만 저장, 브라우저에서 Google로 직접 보냄) · AI 평가 점수 기록
- **앱 쪽에서 먼저 고칠 것**
  1. Anki 복습 기록에 "누른 시각"을 추가합니다.
  2. ~~스피킹 문제 목록 ID(`deck_1`)를 기기마다 다른 값으로 바꿉니다.~~ (완료: 새 목록은 `deck_시각+난수`, 예전 번호는 첫 동기화 때 바꿈)
  3. ~~말하기 사용 설명서 FAQ 문구~~ (완료)

---

## 8. 운영할 때

- **일시 정지**: 무료 플랜은 **7일 동안 요청이 없으면 프로젝트가 일시 정지**됩니다.
  - 대시보드에서 Restore를 누르면 다시 켜지고, 데이터는 그대로입니다.
  - 정지된 동안에도 사이트는 기기 저장으로 계속 쓸 수 있고, 동기화만 멈춥니다.
  - 정지를 막으려고 `.github/workflows/supabase-keepalive.yml`이 3일마다 `keepalive()` 함수(지금 시각만 돌려줌)를 부릅니다.
    - 실패하면 GitHub이 저장소 주인에게 메일을 보냅니다 → 대시보드에서 Restore.
    - 저장소에 60일 동안 커밋이 없으면 GitHub이 예약 작업을 멈추니, Actions 탭에서 다시 켭니다.
  - 정지된 동안 ☁️ 로그인을 누르면 사이트가 먼저 `/auth/v1/health`로 확인하고 "로그인 서버 점검 중" 안내를 띄웁니다 (Supabase 오류 화면으로 넘어가지 않게).
- **사용량** (Project Settings → Usage)
  - DB 500MB, 월간 사용자 5만 명까지 무료입니다.
  - 단어 카드 5,000장을 쓰는 사용자 한 명이 약 2~3MB입니다.
- **백업**: 무료 플랜은 백업 복원 기능이 제한적입니다. 사용자에게는 화면의 "백업 받기"를 계속 안내합니다.
- **계정 삭제 요청**: 화면의 계정 삭제 버튼(`delete_my_account`)이나 문의 메일로 처리합니다.
  - 대시보드에서는 **Authentication → Users**에서 그 사용자를 지우면 데이터도 함께 지워집니다.
- **약관 고칠 때**: `privacy.html` / `terms.html`의 시행일을 바꾸고, 바뀐 내용을 사이트에 알립니다.

---

## 9. 체크리스트

- [x] 프로젝트 생성
- [x] `schema.sql` 실행 (002 · 003 · 004 합침)
- [ ] URL Configuration (Site URL, Redirect URLs)
- [ ] 이메일 로그인 설정 (+ 메일 템플릿 한국어)
- [ ] Google Cloud 프로젝트, 동의 화면, 클라이언트 → Supabase Google Provider
- [x] `privacy.html` / `terms.html` 문의 이메일 (wanzi18221@gmail.com)
- [x] `privacy.html`의 서버 지역 채우기 (eu-central-1, 독일 프랑크푸르트)
- [x] Project URL과 Publishable key 전달 → 사이트 연결 코드 작업
