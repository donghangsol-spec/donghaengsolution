-- =====================================================================
--  요양원(시설급여) 1단계: 입소자 관리카드 · 외출/외박/입원/면회 · 평가 · 급여제공계획
--
--  - recipients              : 입소 정보 칸 추가(시설/재가 구분, 입소구분, 호실, 입·퇴소일, 퇴소사유)
--  - recipient_grade_history : 등급·본인부담률 변경 이력
--  - resident_events         : 외출·외박·입원·면회(예약 포함)
--  - care_assessments        : 욕구사정·욕창·낙상·건강수준·인지 등 평가 기록
--  - facility_care_plans     : 급여제공계획(보호자 설명·서명, 공단 통보)
--
--  먼저 20261210110000_care_recipients_schedules.sql 이 적용되어 있어야 한다.
--  민감정보 원칙: 주민등록번호·진단명은 저장하지 않는다. 평가 메모는 짧은 관찰만 적는다.
--  감사로그에는 값(이름·점수·메모)을 남기지 않고 무슨 종류의 기록이 바뀌었는지만 남긴다.
--  사용법: Supabase [SQL Editor] → New → 전체 붙여넣고 Run. 여러 번 실행해도 안전하다.
-- =====================================================================

-- 1. 수급자 표에 입소 정보 -------------------------------------------------
alter table public.recipients add column if not exists care_setting text not null default '재가';
alter table public.recipients add column if not exists admission_type text;
alter table public.recipients add column if not exists room text;
alter table public.recipients add column if not exists admission_date date;
alter table public.recipients add column if not exists discharge_date date;
alter table public.recipients add column if not exists discharge_reason text;

alter table public.recipients drop constraint if exists recipients_care_setting_check;
alter table public.recipients add constraint recipients_care_setting_check check (care_setting in ('재가','시설'));
alter table public.recipients drop constraint if exists recipients_admission_type_check;
alter table public.recipients add constraint recipients_admission_type_check
  check (admission_type is null or admission_type in ('일반','치매전담실','치매전담형','단기','기타'));
alter table public.recipients drop constraint if exists recipients_room_check;
alter table public.recipients add constraint recipients_room_check check (room is null or char_length(room) <= 20);
alter table public.recipients drop constraint if exists recipients_discharge_reason_check;
alter table public.recipients add constraint recipients_discharge_reason_check
  check (discharge_reason is null or discharge_reason in ('퇴소','사망','전원','장기입원','기타'));
alter table public.recipients drop constraint if exists recipients_stay_period;
alter table public.recipients add constraint recipients_stay_period
  check (discharge_date is null or admission_date is null or discharge_date >= admission_date);
create index if not exists recipients_company_setting_idx on public.recipients(company_id, care_setting, status);

-- 2. 등급·본인부담률 이력 --------------------------------------------------
create table if not exists public.recipient_grade_history (
  id             uuid primary key default gen_random_uuid(),
  company_id     uuid not null references public.companies(id) on delete cascade,
  recipient_id   uuid not null references public.recipients(id) on delete cascade,
  care_grade     text check (care_grade in ('1등급','2등급','3등급','4등급','5등급','인지지원등급','등급외')),
  copay_rate     numeric(4,1) check (copay_rate in (0, 6, 9, 15, 20)),
  start_date     date not null,
  end_date       date,
  note           text check (note is null or char_length(note) <= 200),
  created_by     uuid default auth.uid(),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  constraint grade_history_period check (end_date is null or end_date >= start_date)
);
create index if not exists grade_history_recipient_idx on public.recipient_grade_history(recipient_id, start_date desc);

-- 3. 외출·외박·입원·면회 --------------------------------------------------
create table if not exists public.resident_events (
  id             uuid primary key default gen_random_uuid(),
  company_id     uuid not null references public.companies(id) on delete cascade,
  recipient_id   uuid not null references public.recipients(id) on delete cascade,
  kind           text not null check (kind in ('외출','외박','입원','면회')),
  start_at       timestamptz not null,
  end_at         timestamptz,
  status         text not null default '예정' check (status in ('예정','진행중','완료','취소')),
  place          text check (place is null or char_length(place) <= 100),
  companion      text check (companion is null or char_length(companion) <= 50),
  companion_phone text check (companion_phone is null or char_length(companion_phone) <= 30),
  note           text check (note is null or char_length(note) <= 300),
  created_by     uuid default auth.uid(),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  constraint resident_events_period check (end_at is null or end_at >= start_at)
);
create index if not exists resident_events_company_idx on public.resident_events(company_id, start_at);
create index if not exists resident_events_recipient_idx on public.resident_events(recipient_id, start_at desc);

-- 4. 평가 ---------------------------------------------------------------
create table if not exists public.care_assessments (
  id             uuid primary key default gen_random_uuid(),
  company_id     uuid not null references public.companies(id) on delete cascade,
  recipient_id   uuid not null references public.recipients(id) on delete cascade,
  kind           text not null check (kind in ('욕구사정','욕창위험도','낙상위험도','건강수준','인지기능','기타')),
  assessed_on    date not null,
  score          numeric(6,1),
  result         text check (result is null or char_length(result) <= 50),
  assessor_id    uuid references public.employees(id) on delete set null,
  note           text check (note is null or char_length(note) <= 500),
  created_by     uuid default auth.uid(),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index if not exists care_assessments_recipient_idx on public.care_assessments(recipient_id, kind, assessed_on desc);
create index if not exists care_assessments_company_idx on public.care_assessments(company_id, assessed_on);

-- 5. 급여제공계획 ----------------------------------------------------------
create table if not exists public.facility_care_plans (
  id                    uuid primary key default gen_random_uuid(),
  company_id            uuid not null references public.companies(id) on delete cascade,
  recipient_id          uuid not null references public.recipients(id) on delete cascade,
  plan_date             date not null,
  period_start          date,
  period_end            date,
  guardian_explained_on date,
  guardian_signed       boolean not null default false,
  nhis_notified_on      date,
  writer_id             uuid references public.employees(id) on delete set null,
  note                  text check (note is null or char_length(note) <= 500),
  created_by            uuid default auth.uid(),
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  constraint facility_care_plans_period check (period_end is null or period_start is null or period_end >= period_start)
);
create index if not exists facility_care_plans_recipient_idx on public.facility_care_plans(recipient_id, plan_date desc);

-- 6. 같은 사업장끼리만 연결 ---------------------------------------------------
create or replace function private.check_facility_refs()
returns trigger
language plpgsql
security definer
set search_path = public, private
as $$
begin
  new.updated_at := now();
  if tg_op = 'UPDATE' and new.company_id <> old.company_id then
    raise exception '사업장은 바꿀 수 없습니다.' using errcode = '23514';
  end if;
  if not exists (select 1 from public.recipients r where r.id = new.recipient_id and r.company_id = new.company_id) then
    raise exception '수급자가 이 사업장 소속이 아닙니다.' using errcode = '23514';
  end if;
  -- plpgsql은 and 뒤쪽도 미리 해석하므로 표마다 따로 확인한다.
  if tg_table_name = 'care_assessments' then
    if new.assessor_id is not null and not exists (
      select 1 from public.employees e where e.id = new.assessor_id and e.company_id = new.company_id) then
      raise exception '평가자가 이 사업장 직원이 아닙니다.' using errcode = '23514';
    end if;
  elsif tg_table_name = 'facility_care_plans' then
    if new.writer_id is not null and not exists (
      select 1 from public.employees e where e.id = new.writer_id and e.company_id = new.company_id) then
      raise exception '작성자가 이 사업장 직원이 아닙니다.' using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;

do $$
declare t text;
begin
  foreach t in array array['recipient_grade_history','resident_events','care_assessments','facility_care_plans'] loop
    execute format('drop trigger if exists trg_%1$s_refs on public.%1$s', t);
    execute format('create trigger trg_%1$s_refs before insert or update on public.%1$s for each row execute function private.check_facility_refs()', t);
  end loop;
end $$;

-- 7. 감사로그 (값 없이 종류만) -----------------------------------------------
create or replace function private.audit_facility_changes()
returns trigger
language plpgsql
security definer
set search_path = public, private
as $$
declare
  v_company uuid := coalesce(new.company_id, old.company_id);
  v_org uuid;
  v_detail jsonb := '{}'::jsonb;
begin
  -- 면회·외출 예약은 자주 바뀌므로 삭제만 남긴다.
  if tg_table_name = 'resident_events' and tg_op <> 'DELETE' then
    return coalesce(new, old);
  end if;
  if tg_table_name = 'care_assessments' then
    if tg_op = 'DELETE' then v_detail := jsonb_build_object('kind', old.kind);
    else v_detail := jsonb_build_object('kind', new.kind); end if;
  end if;
  select organization_id into v_org from public.companies where id = v_company;
  insert into public.audit_logs(organization_id, company_id, actor_user_id, action, target_type, target_id, detail)
  values (v_org, v_company, auth.uid(), tg_table_name || '_' || lower(tg_op), tg_table_name, coalesce(new.id, old.id)::text, v_detail);
  return coalesce(new, old);
end;
$$;

do $$
declare t text;
begin
  foreach t in array array['recipient_grade_history','resident_events','care_assessments','facility_care_plans'] loop
    execute format('drop trigger if exists trg_audit_%1$s on public.%1$s', t);
    execute format('create trigger trg_audit_%1$s after insert or update or delete on public.%1$s for each row execute function private.audit_facility_changes()', t);
  end loop;
end $$;

revoke all on function private.check_facility_refs() from public, anon, authenticated;
revoke all on function private.audit_facility_changes() from public, anon, authenticated;

-- 8. 접근 권한 ----------------------------------------------------------------
--  조회: 기관 구성원 / 등록·수정: 일반직원 이상(현장 기록이므로) / 삭제: 검토자 이상
--  등급 이력과 급여제공계획 수정은 검토자 이상, 삭제는 관리자 이상.
do $$
declare
  t text;
  ins text[];
  upd text[];
  del text[];
begin
  foreach t in array array['recipient_grade_history','resident_events','care_assessments','facility_care_plans'] loop
    ins := array['owner','admin','reviewer','staff'];
    upd := case when t in ('recipient_grade_history','facility_care_plans') then array['owner','admin','reviewer'] else array['owner','admin','reviewer','staff'] end;
    del := case when t in ('recipient_grade_history','facility_care_plans') then array['owner','admin'] else array['owner','admin','reviewer'] end;
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', t || '_select', t);
    execute format('create policy %I on public.%I for select using (exists (select 1 from public.companies c where c.id = company_id and private.is_org_member(c.organization_id)))', t || '_select', t);
    execute format('drop policy if exists %I on public.%I', t || '_insert', t);
    execute format('create policy %I on public.%I for insert with check (exists (select 1 from public.companies c where c.id = company_id and private.has_org_role(c.organization_id, %L::text[])))', t || '_insert', t, ins);
    execute format('drop policy if exists %I on public.%I', t || '_update', t);
    execute format('create policy %I on public.%I for update using (exists (select 1 from public.companies c where c.id = company_id and private.has_org_role(c.organization_id, %L::text[]))) with check (exists (select 1 from public.companies c where c.id = company_id and private.has_org_role(c.organization_id, %L::text[])))', t || '_update', t, upd, upd);
    execute format('drop policy if exists %I on public.%I', t || '_delete', t);
    execute format('create policy %I on public.%I for delete using (exists (select 1 from public.companies c where c.id = company_id and private.has_org_role(c.organization_id, %L::text[])))', t || '_delete', t, del);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('revoke all on public.%I from anon', t);
  end loop;
end $$;
