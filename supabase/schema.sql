-- =====================================================================
-- Mecha Wanzi — Supabase 데이터베이스 전체 (이 파일 하나로 관리)
-- Supabase 대시보드 > SQL Editor 에 그대로 붙여 넣어 실행
--
-- * 새 프로젝트: 이 파일만 실행하면 끝
-- * 이미 만든 프로젝트: 다시 실행해도 괜찮음 (있는 테이블 · 데이터는 그대로 두고,
--   함수 · 트리거 · 보안 규칙만 이 파일 내용으로 다시 맞춤)
-- * 테이블 구조를 바꿀 때: 아래 create table 을 고치고, 이미 있는 DB 용으로
--   맨 아래 '바꾼 기록'에 alter 문을 추가 (add column if not exists 처럼 여러 번 실행해도 되게)
--
-- 구성
--   A. 공통 (모든 페이지)
--      user_kv     설정 묶음: 페이지별 설정 JSON 한 덩어리씩
--      user_texts  사용자가 쓴 글: 말하기 문제 목록 · AI 평가 기준 · (나중에) 섀도잉 대본
--   B. 📚 단어 공부 (카드 단위로 합쳐야 해서 따로. 예전 이름 'Anki 체험하기'라 trial_*)
--      trial_decks / trial_cards / trial_card_states / trial_daily
--   C. 계정 삭제
--
-- 올리지 않는 것
--   녹음 파일, Gemini API 키, AI 점수 기록, 예제 데이터와 그 진도,
--   입력창 높이 · 지금 고른 탭 같은 기기별 화면 상태
--
-- 원칙
--   * 기기에 먼저 저장하고(localStorage) 서버는 동기화용 사본
--   * 모든 행은 로그인한 본인만 읽고 쓸 수 있음(RLS)
--   * updated_at 은 서버 시계로만 찍힘 → "지난번 이후 바뀐 것만 받기"에 사용
--   * 겹치면 기기에서 마지막으로 고친 시각(edited_at / reviewed_at)이 늦은 쪽이 이김
--     → 며칠 오프라인이던 기기가 늦게 올려도 최신 내용을 덮지 않음
--   * 사이트가 부르는 함수: sync_push_kv, sync_push_texts, study_push_decks, study_push_cards,
--     study_push_states, study_push_daily, study_reset_deck, delete_my_account, keepalive
-- =====================================================================

-- ---------- 0. 공통: updated_at 자동 갱신 ----------
create or replace function public.sync_touch()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- =====================================================================
-- A. 공통 (모든 페이지)
-- =====================================================================

-- ---------- A1. 설정 묶음 ----------
-- key 는 localStorage 키 이름을 그대로 씀 (새 페이지가 생겨도 테이블을 안 바꿔도 됨)
--   swz_study_prefs   📚 단어 공부 화면 설정 (지금 동기화하는 것)
-- value 는 그 키에 저장하던 JSON 그대로
create table if not exists public.user_kv (
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  key        text not null check (key ~ '^[a-z0-9_]{1,64}$'),
  value      jsonb,                                   -- null = 삭제(초기화)
  edited_at  timestamptz not null,                    -- 기기에서 고친 시각 (병합 기준)
  updated_at timestamptz not null default now(),
  primary key (user_id, key),
  check (value is null or pg_column_size(value) <= 262144)   -- 키 하나당 256KB
);

-- ---------- A2. 사용자가 쓴 글 ----------
-- kind
--   speaking_deck    🎙️ 내 문제 목록 (한 목록 = 한 줄, content 에 문제 전체)
--   speaking_preset  🎙️ 예제 목록(관광통역 등)을 고친 내용 (id = 예제 id)
--   speaking_rubric  📋 AI 평가 기준 (id = 문제 목록 id)
--   shadow_script    (나중에) 섀도잉 '내 대본'
-- content 는 text 형(길이 제한 없는 문자열)에 100만 글자 한도
--   문제 한 줄이 50글자쯤이면 목록 하나에 약 2만 개. 긴 글은 Postgres 가 자동 압축(TOAST)
create table if not exists public.user_texts (
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind       text not null check (kind ~ '^[a-z0-9_]{1,32}$'),
  id         text not null check (char_length(id) between 1 and 64),
  name       text not null default '' check (char_length(name) <= 100),
  content    text not null default '' constraint user_texts_content_check check (char_length(content) <= 1000000),
  sort_order integer not null default 0,
  edited_at  timestamptz not null,
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,                              -- 삭제 표시(다른 기기도 지우게)
  primary key (user_id, kind, id)
);

-- =====================================================================
-- B. 📚 단어 공부
-- =====================================================================

-- ---------- B1. 덱 ----------
-- id 는 브라우저에서 만든 값 그대로(오프라인에서도 만들 수 있게)
create table if not exists public.trial_decks (
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id         text not null check (char_length(id) between 1 and 64),
  name       text not null check (char_length(name) between 1 and 100),
  lang       text not null default 'en' check (char_length(lang) <= 10),
  new_limit  integer not null default 20 check (new_limit between 0 and 9999),   -- 하루 새 카드 수
  dir        text not null default 'fwd' check (dir in ('fwd', 'rev')),          -- 문제 방향
  layout     jsonb check (layout is null or pg_column_size(layout) <= 2048),     -- 앞면 · 뒷면에 보일 것
  created_at timestamptz not null default now(),
  edited_at  timestamptz not null default now(),   -- 기기에서 고친 시각 (병합 기준)
  reset_at   timestamptz,                          -- 마지막 '기록 초기화' 시각
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  primary key (user_id, id)
);

-- ---------- B2. 카드 내용 ----------
-- id 는 앞면 글자로 만든 해시(같은 단어를 다시 넣으면 같은 카드로 합쳐짐)
create table if not exists public.trial_cards (
  user_id    uuid not null default auth.uid(),
  deck_id    text not null,
  id         text not null check (char_length(id) between 1 and 64),
  word       text not null check (char_length(word) between 1 and 500),
  reading    text not null default '' check (char_length(reading)    <= 500),
  meaning    text not null default '' check (char_length(meaning)    <= 2000),
  example    text not null default '' check (char_length(example)    <= 2000),
  example_tr text not null default '' check (char_length(example_tr) <= 2000),
  extras     text[] not null default '{}' check (cardinality(extras) <= 10),
  edited_at  timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  primary key (user_id, deck_id, id),
  foreign key (user_id, deck_id) references public.trial_decks (user_id, id) on delete cascade
);

-- ---------- B3. 카드별 복습 상태 (SM-2) ----------
-- 앞→뒤(fwd), 뒤→앞(rev)을 따로 기록
create table if not exists public.trial_card_states (
  user_id       uuid not null default auth.uid(),
  deck_id       text not null,
  card_id       text not null,
  dir           text not null default 'fwd' check (dir in ('fwd', 'rev')),
  reps          smallint not null default 0 check (reps >= 0),
  interval_days real not null default 0 check (interval_days >= 0),  -- 0.5 = 12시간
  ease          real not null default 2.5 check (ease between 1.3 and 3.0),
  due_at        timestamptz not null,
  reviewed_at   timestamptz not null,   -- 병합 기준: 기기에서 누른 시각
  cleared       boolean not null default false,   -- true = 이 카드 기록을 지움(새 카드로)
  updated_at    timestamptz not null default now(),
  primary key (user_id, deck_id, card_id, dir),
  foreign key (user_id, deck_id, card_id) references public.trial_cards (user_id, deck_id, id) on delete cascade
);

-- ---------- B4. 날짜별 공부량 ----------
-- day 는 브라우저가 계산한 '새벽 4시 기준 날짜'
create table if not exists public.trial_daily (
  user_id    uuid not null default auth.uid(),
  deck_id    text not null,
  day        date not null,
  new_done   integer not null default 0 check (new_done  >= 0),
  done       integer not null default 0 check (done      >= 0),
  bonus_new  integer not null default 0 check (bonus_new >= 0),
  correct    integer not null default 0 check (correct   >= 0),   -- 바로 맞힌 수
  again      integer not null default 0 check (again     >= 0),   -- '다시' 누른 수
  seconds    integer not null default 0 check (seconds   >= 0),   -- 공부 시간(초)
  updated_at timestamptz not null default now(),
  primary key (user_id, deck_id, day),
  foreign key (user_id, deck_id) references public.trial_decks (user_id, id) on delete cascade
);

-- =====================================================================
-- 바꾼 기록: 예전에 만든 DB 를 지금 구조로 맞춤 (새 프로젝트에서는 아무 일도 안 함)
-- =====================================================================
-- 2026-12 단어 공부 개편
alter table public.trial_decks
  add column if not exists new_limit integer not null default 20 check (new_limit between 0 and 9999),
  add column if not exists dir       text    not null default 'fwd' check (dir in ('fwd', 'rev')),
  add column if not exists edited_at timestamptz not null default now(),
  add column if not exists reset_at  timestamptz,
  add column if not exists layout    jsonb check (layout is null or pg_column_size(layout) <= 2048);
alter table public.trial_cards
  add column if not exists edited_at timestamptz not null default now();
alter table public.trial_card_states
  add column if not exists cleared boolean not null default false;
alter table public.trial_daily
  add column if not exists correct integer not null default 0 check (correct >= 0),
  add column if not exists again   integer not null default 0 check (again   >= 0),
  add column if not exists seconds integer not null default 0 check (seconds >= 0);

-- 2026-12 말하기 동기화: user_texts.content 한도 20만 → 100만 글자
do $$
declare c record;
begin
  for c in
    select con.conname
    from pg_constraint con
    join pg_attribute att on att.attrelid = con.conrelid and att.attnum = any (con.conkey)
    where con.conrelid = 'public.user_texts'::regclass
      and con.contype = 'c'
      and att.attname = 'content'
      and pg_get_constraintdef(con.oid) not like '%1000000%'
  loop
    execute format('alter table public.user_texts drop constraint %I', c.conname);
  end loop;
  if not exists (select 1 from pg_constraint where conrelid = 'public.user_texts'::regclass
                 and conname = 'user_texts_content_check') then
    alter table public.user_texts
      add constraint user_texts_content_check check (char_length(content) <= 1000000);
  end if;
end;
$$;

-- 카드는 지운 뒤 같은 단어를 다시 넣으면 살아나야 하므로 '한 번 지우면 끝' 규칙을 뺌 (덱에는 둠)
drop trigger if exists trial_cards_keep_deleted on public.trial_cards;

-- 예전 함수 (지금 사이트는 study_push_* 를 씀)
drop function if exists public.trial_push_states(jsonb);
drop function if exists public.trial_push_daily(jsonb);

-- =====================================================================
-- 트리거 · 색인 · 보안 규칙
-- =====================================================================

-- updated_at 트리거 + "바뀐 것만 받기"용 색인
do $$
declare t text;
begin
  foreach t in array array['user_kv','user_texts','trial_decks','trial_cards','trial_card_states','trial_daily'] loop
    execute format('drop trigger if exists %I on public.%I', t || '_touch', t);
    execute format('create trigger %I before insert or update on public.%I
                    for each row execute function public.sync_touch()', t || '_touch', t);
    execute format('create index if not exists %I on public.%I (user_id, updated_at)', t || '_pull_idx', t);
  end loop;
end;
$$;

-- 말하기 동기화는 kind 로 골라 받음
create index if not exists user_texts_kind_updated_idx
  on public.user_texts (user_id, kind, updated_at);

-- 행 단위 보안: 본인 행만
do $$
declare t text;
begin
  foreach t in array array['user_kv','user_texts','trial_decks','trial_cards','trial_card_states','trial_daily'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', t || '_own', t);
    execute format('create policy %I on public.%I for all to authenticated
                    using ((select auth.uid()) = user_id)
                    with check ((select auth.uid()) = user_id)', t || '_own', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end;
$$;

-- 덱 삭제: 한 번 지운 덱은 오프라인 기기가 다시 올려도 살아나지 않음
create or replace function public.trial_keep_deleted()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.deleted_at is not null then
    new.deleted_at := old.deleted_at;
  end if;
  return new;
end;
$$;

drop trigger if exists trial_decks_keep_deleted on public.trial_decks;
create trigger trial_decks_keep_deleted before update on public.trial_decks
  for each row execute function public.trial_keep_deleted();

-- =====================================================================
-- 올리기 함수 (병합 규칙)
-- =====================================================================

-- A1. 설정 묶음: 기기에서 더 나중에 고친 것만 반영
-- rows 예: [{"key":"swz_study_prefs","value":{...},"edited_at":"2026-12-17T12:00:00Z"}]
create or replace function public.sync_push_kv(rows jsonb)
returns void
language sql
security invoker
set search_path = ''
as $$
  insert into public.user_kv as k (key, value, edited_at)
  select r.key, r.value, r.edited_at
  from jsonb_to_recordset(rows) as r(key text, value jsonb, edited_at timestamptz)
  on conflict (user_id, key) do update
    set value = excluded.value,
        edited_at = excluded.edited_at
    where excluded.edited_at > k.edited_at;
$$;

-- A2. 글: 기기에서 더 나중에 고친 것만 반영 (삭제도 '고친 것'으로 침 → 지웠다 다시 만들어도 됨)
create or replace function public.sync_push_texts(rows jsonb)
returns void
language sql
security invoker
set search_path = ''
as $$
  insert into public.user_texts as t (kind, id, name, content, sort_order, edited_at, deleted_at)
  select r.kind, r.id, coalesce(r.name, ''), coalesce(r.content, ''), coalesce(r.sort_order, 0),
         r.edited_at, r.deleted_at
  from jsonb_to_recordset(rows) as r(kind text, id text, name text, content text,
                                    sort_order integer, edited_at timestamptz, deleted_at timestamptz)
  on conflict (user_id, kind, id) do update
    set name = excluded.name,
        content = excluded.content,
        sort_order = excluded.sort_order,
        edited_at = excluded.edited_at,
        deleted_at = excluded.deleted_at
    where excluded.edited_at > t.edited_at;
$$;

-- B1. 덱: 기기에서 더 나중에 고친 것만 반영. 지운 덱은 지운 채로, 초기화 시각은 늦은 쪽
create or replace function public.study_push_decks(rows jsonb)
returns void
language sql
security invoker
set search_path = ''
as $$
  insert into public.trial_decks as d (id, name, lang, new_limit, dir, layout, created_at, edited_at, deleted_at, reset_at)
  select r.id, r.name, r.lang, r.new_limit, r.dir, r.layout, r.created_at, r.edited_at, r.deleted_at, r.reset_at
  from jsonb_to_recordset(rows) as r(id text, name text, lang text, new_limit integer, dir text, layout jsonb,
                                    created_at timestamptz, edited_at timestamptz,
                                    deleted_at timestamptz, reset_at timestamptz)
  on conflict (user_id, id) do update
    set name       = case when excluded.edited_at > d.edited_at then excluded.name      else d.name      end,
        lang       = case when excluded.edited_at > d.edited_at then excluded.lang      else d.lang      end,
        new_limit  = case when excluded.edited_at > d.edited_at then excluded.new_limit else d.new_limit end,
        dir        = case when excluded.edited_at > d.edited_at then excluded.dir       else d.dir       end,
        layout     = case when excluded.edited_at > d.edited_at then excluded.layout    else d.layout    end,
        deleted_at = coalesce(d.deleted_at, excluded.deleted_at),
        edited_at  = greatest(d.edited_at, excluded.edited_at),
        reset_at   = case
                       when d.reset_at is null then excluded.reset_at
                       when excluded.reset_at is null then d.reset_at
                       else greatest(d.reset_at, excluded.reset_at)
                     end;
$$;

-- B1. 덱 기록 초기화: 그 시각보다 앞선 복습 상태와 날짜별 공부량을 지움
create or replace function public.study_reset_deck(p_deck text, p_at timestamptz)
returns void
language sql
security invoker
set search_path = ''
as $$
  delete from public.trial_card_states where deck_id = p_deck and reviewed_at <= p_at;
  delete from public.trial_daily       where deck_id = p_deck;
$$;

-- B2. 카드: 기기에서 더 나중에 고친 것만 반영 (지운 것도 '고친 것' → 다시 넣으면 살아남)
create or replace function public.study_push_cards(rows jsonb)
returns void
language sql
security invoker
set search_path = ''
as $$
  insert into public.trial_cards as c (deck_id, id, word, reading, meaning, example, example_tr, extras, edited_at, deleted_at)
  select r.deck_id, r.id, r.word, coalesce(r.reading, ''), coalesce(r.meaning, ''), coalesce(r.example, ''),
         coalesce(r.example_tr, ''), coalesce(r.extras, '{}'), r.edited_at, r.deleted_at
  from jsonb_to_recordset(rows) as r(deck_id text, id text, word text, reading text, meaning text,
                                    example text, example_tr text, extras text[],
                                    edited_at timestamptz, deleted_at timestamptz)
  on conflict (user_id, deck_id, id) do update
    set word = excluded.word,
        reading = excluded.reading,
        meaning = excluded.meaning,
        example = excluded.example,
        example_tr = excluded.example_tr,
        extras = excluded.extras,
        edited_at = excluded.edited_at,
        deleted_at = excluded.deleted_at
    where excluded.edited_at > c.edited_at;
$$;

-- B3. 복습 상태: 더 나중에 누른 기록만. 덱 초기화 시각보다 앞선 기록은 받지 않음
create or replace function public.study_push_states(rows jsonb)
returns void
language sql
security invoker
set search_path = ''
as $$
  insert into public.trial_card_states as s
    (deck_id, card_id, dir, reps, interval_days, ease, due_at, reviewed_at, cleared)
  select r.deck_id, r.card_id, r.dir, r.reps, r.interval_days, r.ease, r.due_at, r.reviewed_at, coalesce(r.cleared, false)
  from jsonb_to_recordset(rows) as r(
    deck_id text, card_id text, dir text, reps smallint, interval_days real,
    ease real, due_at timestamptz, reviewed_at timestamptz, cleared boolean)
  join public.trial_decks d on d.user_id = (select auth.uid()) and d.id = r.deck_id
  where d.reset_at is null or r.reviewed_at > d.reset_at
  on conflict (user_id, deck_id, card_id, dir) do update
    set reps = excluded.reps,
        interval_days = excluded.interval_days,
        ease = excluded.ease,
        due_at = excluded.due_at,
        reviewed_at = excluded.reviewed_at,
        cleared = excluded.cleared
    where excluded.reviewed_at > s.reviewed_at;
$$;

-- B4. 날짜별 공부량: 두 기기 중 큰 값 (같은 날 양쪽에서 공부해도 새 카드 제한이 두 배로 풀리지 않게)
create or replace function public.study_push_daily(rows jsonb)
returns void
language sql
security invoker
set search_path = ''
as $$
  insert into public.trial_daily as d (deck_id, day, new_done, done, bonus_new, correct, again, seconds)
  select r.deck_id, r.day, r.new_done, r.done, r.bonus_new, r.correct, r.again, r.seconds
  from jsonb_to_recordset(rows) as r(deck_id text, day date, new_done integer, done integer,
                                    bonus_new integer, correct integer, again integer, seconds integer)
  on conflict (user_id, deck_id, day) do update
    set new_done  = greatest(d.new_done,  excluded.new_done),
        done      = greatest(d.done,      excluded.done),
        bonus_new = greatest(d.bonus_new, excluded.bonus_new),
        correct   = greatest(d.correct,   excluded.correct),
        again     = greatest(d.again,     excluded.again),
        seconds   = greatest(d.seconds,   excluded.seconds);
$$;

-- =====================================================================
-- C. 계정 삭제: 로그인한 본인 계정만. 지우면 위 테이블의 내 데이터도 연결된 순서대로 모두 지워짐
-- =====================================================================
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer          -- auth.users 는 일반 사용자 권한으로 지울 수 없어서 함수 주인 권한으로 실행
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'not signed in';
  end if;
  delete from auth.users where id = uid;
end;
$$;

-- 함수 권한: 로그인한 사용자만
do $$
declare f text;
begin
  foreach f in array array['sync_push_kv(jsonb)','sync_push_texts(jsonb)',
                           'study_push_decks(jsonb)','study_push_cards(jsonb)','study_push_states(jsonb)',
                           'study_push_daily(jsonb)','study_reset_deck(text, timestamptz)',
                           'delete_my_account()'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end;
$$;

-- =====================================================================
-- D. 일시 정지 막기: GitHub Actions(.github/workflows/supabase-keepalive.yml)가 3일마다 부름
--    무료 플랜은 7일 동안 요청이 없으면 프로젝트가 멈춤. 데이터는 읽지 않고 시각만 돌려줌
-- =====================================================================
create or replace function public.keepalive()
returns timestamptz
language sql
stable
security invoker
set search_path = ''
as $$
  select now();
$$;

revoke all on function public.keepalive() from public;
grant execute on function public.keepalive() to anon, authenticated;

-- PostgREST(사이트가 쓰는 API)가 바뀐 내용을 바로 알아보게
notify pgrst, 'reload schema';
