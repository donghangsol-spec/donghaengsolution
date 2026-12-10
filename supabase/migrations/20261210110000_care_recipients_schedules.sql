-- =====================================================================
--  사무자동화 1단계: 수급자 목록 · 종사자 직종 · 일정관리
--
--  - recipients      : 사업장별 장기요양 수급자
--  - care_schedules  : 수급자별 방문(서비스) 일정
--  - employees       : 직종(job_type), 연락처(phone) 칸 추가
--
--  민감정보 원칙: 주민등록번호와 진단명은 저장하지 않는다.
--  감사로그에는 이름·주소 같은 값을 남기지 않고 상태 변화만 남긴다.
--
--  사용법: Supabase [SQL Editor] → New query → 이 파일 전체 붙여넣고 Run.
--  여러 번 실행해도 안전하다.
-- =====================================================================

-- 1. 종사자 직종 · 연락처 -------------------------------------------------
alter table public.employees add column if not exists job_type text;
alter table public.employees add column if not exists phone text;
alter table public.employees drop constraint if exists employees_job_type_check;
alter table public.employees add constraint employees_job_type_check
  check (job_type is null or job_type in ('시설장','사회복지사','요양보호사','간호사','간호조무사','물리치료사','작업치료사','사무원','조리원','운전원','기타'));
alter table public.employees drop constraint if exists employees_phone_check;
alter table public.employees add constraint employees_phone_check
  check (phone is null or char_length(phone) <= 30);

-- 2. 수급자 ---------------------------------------------------------------
create table if not exists public.recipients (
  id                  uuid primary key default gen_random_uuid(),
  company_id          uuid not null references public.companies(id) on delete cascade,
  name                text not null check (char_length(btrim(name)) between 1 and 50),
  birth_date          date,
  gender              text check (gender in ('남','여')),
  care_grade          text check (care_grade in ('1등급','2등급','3등급','4등급','5등급','인지지원등급','등급외')),
  recognition_no      text check (recognition_no is null or char_length(recognition_no) <= 20),
  recognition_start   date,
  recognition_end     date,
  copay_rate          numeric(4,1) check (copay_rate in (0, 6, 9, 15, 20)),
  primary_service     text check (primary_service in ('방문요양','방문목욕','방문간호','주야간보호','단기보호','복지용구','기타')),
  status              text not null default '이용중' check (status in ('이용중','대기','중지','종료')),
  contract_start      date,
  contract_end        date,
  phone               text check (phone is null or char_length(phone) <= 30),
  address             text check (address is null or char_length(address) <= 200),
  guardian_name       text check (guardian_name is null or char_length(guardian_name) <= 50),
  guardian_relation   text check (guardian_relation is null or char_length(guardian_relation) <= 20),
  guardian_phone      text check (guardian_phone is null or char_length(guardian_phone) <= 30),
  primary_caregiver_id uuid references public.employees(id) on delete set null,
  note                text check (note is null or char_length(note) <= 1000),
  created_by          uuid default auth.uid(),
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  constraint recipients_recognition_period check (recognition_end is null or recognition_start is null or recognition_end >= recognition_start),
  constraint recipients_contract_period check (contract_end is null or contract_start is null or contract_end >= contract_start)
);
create index if not exists recipients_company_idx on public.recipients(company_id, status, name);
create unique index if not exists recipients_company_recognition_uidx
  on public.recipients(company_id, recognition_no) where recognition_no is not null and recognition_no <> '';

-- 3. 일정 -----------------------------------------------------------------
create table if not exists public.care_schedules (
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid not null references public.companies(id) on delete cascade,
  recipient_id  uuid not null references public.recipients(id) on delete cascade,
  caregiver_id  uuid references public.employees(id) on delete set null,
  service_date  date not null,
  start_time    time not null,
  end_time      time not null,
  service_type  text not null default '방문요양'
    check (service_type in ('방문요양','인지활동형 방문요양','방문목욕','방문간호','주야간보호','단기보호','기타')),
  note          text check (note is null or char_length(note) <= 500),
  status        text not null default '예정' check (status in ('예정','확정')),
  created_by    uuid default auth.uid(),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint care_schedules_time_order check (end_time > start_time)
);
create index if not exists care_schedules_company_date_idx on public.care_schedules(company_id, service_date);
create index if not exists care_schedules_recipient_date_idx on public.care_schedules(recipient_id, service_date);
create index if not exists care_schedules_caregiver_date_idx on public.care_schedules(caregiver_id, service_date) where caregiver_id is not null;

-- 4. 같은 사업장 데이터끼리만 연결되도록 검사 ----------------------------------
create or replace function private.check_care_refs()
returns trigger
language plpgsql
security definer
set search_path = public, private
as $$
begin
  new.updated_at := now();
  if tg_table_name = 'recipients' then
    if new.primary_caregiver_id is not null and not exists (
      select 1 from public.employees e where e.id = new.primary_caregiver_id and e.company_id = new.company_id) then
      raise exception '담당 요양보호사가 이 사업장 직원이 아닙니다.' using errcode = '23514';
    end if;
  elsif tg_table_name = 'care_schedules' then
    if not exists (select 1 from public.recipients r where r.id = new.recipient_id and r.company_id = new.company_id) then
      raise exception '수급자가 이 사업장 소속이 아닙니다.' using errcode = '23514';
    end if;
    if new.caregiver_id is not null and not exists (
      select 1 from public.employees e where e.id = new.caregiver_id and e.company_id = new.company_id) then
      raise exception '급여제공자가 이 사업장 직원이 아닙니다.' using errcode = '23514';
    end if;
  end if;
  if tg_op = 'UPDATE' and new.company_id <> old.company_id then
    raise exception '사업장은 바꿀 수 없습니다.' using errcode = '23514';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_recipients_refs on public.recipients;
create trigger trg_recipients_refs before insert or update on public.recipients
for each row execute function private.check_care_refs();
drop trigger if exists trg_care_schedules_refs on public.care_schedules;
create trigger trg_care_schedules_refs before insert or update on public.care_schedules
for each row execute function private.check_care_refs();

-- 5. 감사로그 (값은 남기지 않고 상태 변화만) ---------------------------------
create or replace function private.audit_care_changes()
returns trigger
language plpgsql
security definer
set search_path = public, private
as $$
declare
  v_company uuid := coalesce(new.company_id, old.company_id);
  v_org uuid;
begin
  -- 일정은 하루에 수십 건씩 바뀌므로 확정·확정취소와 삭제만 남긴다.
  if tg_table_name = 'care_schedules' and not (
    tg_op = 'DELETE' or (tg_op = 'UPDATE' and new.status is distinct from old.status)) then
    return coalesce(new, old);
  end if;
  select organization_id into v_org from public.companies where id = v_company;
  insert into public.audit_logs(organization_id, company_id, actor_user_id, action, target_type, target_id, detail)
  values (v_org, v_company, auth.uid(), tg_table_name || '_' || lower(tg_op), tg_table_name,
          coalesce(new.id, old.id)::text,
          case when tg_op = 'UPDATE'
            then jsonb_build_object('old_status', old.status, 'new_status', new.status)
            else '{}'::jsonb end);
  return coalesce(new, old);
end;
$$;

drop trigger if exists trg_audit_recipients on public.recipients;
create trigger trg_audit_recipients after insert or update or delete on public.recipients
for each row execute function private.audit_care_changes();
drop trigger if exists trg_audit_care_schedules on public.care_schedules;
create trigger trg_audit_care_schedules after insert or update or delete on public.care_schedules
for each row execute function private.audit_care_changes();

revoke all on function private.check_care_refs() from public, anon, authenticated;
revoke all on function private.audit_care_changes() from public, anon, authenticated;

-- 6. 접근 권한 (기존 직원 표와 같은 규칙) --------------------------------------
--  조회: 기관 구성원 전체 / 등록: 일반직원 이상 / 수정: 검토자 이상 / 삭제: 관리자 이상
--  일정: 일반직원도 '예정' 일정은 등록·수정·삭제 가능, '확정'된 일정은 검토자 이상만 수정,
--        관리자 이상만 삭제.
alter table public.recipients enable row level security;
alter table public.care_schedules enable row level security;

drop policy if exists "recipients_select" on public.recipients;
create policy "recipients_select" on public.recipients for select
using (exists (select 1 from public.companies c where c.id = company_id and private.is_org_member(c.organization_id)));
drop policy if exists "recipients_insert" on public.recipients;
create policy "recipients_insert" on public.recipients for insert
with check (exists (select 1 from public.companies c where c.id = company_id and private.has_org_role(c.organization_id, array['owner','admin','reviewer','staff'])));
drop policy if exists "recipients_update" on public.recipients;
create policy "recipients_update" on public.recipients for update
using (exists (select 1 from public.companies c where c.id = company_id and private.has_org_role(c.organization_id, array['owner','admin','reviewer'])))
with check (exists (select 1 from public.companies c where c.id = company_id and private.has_org_role(c.organization_id, array['owner','admin','reviewer'])));
drop policy if exists "recipients_delete" on public.recipients;
create policy "recipients_delete" on public.recipients for delete
using (exists (select 1 from public.companies c where c.id = company_id and private.has_org_role(c.organization_id, array['owner','admin'])));

drop policy if exists "care_schedules_select" on public.care_schedules;
create policy "care_schedules_select" on public.care_schedules for select
using (exists (select 1 from public.companies c where c.id = company_id and private.is_org_member(c.organization_id)));
drop policy if exists "care_schedules_insert" on public.care_schedules;
create policy "care_schedules_insert" on public.care_schedules for insert
with check (exists (select 1 from public.companies c where c.id = company_id and (
  (status = '예정' and private.has_org_role(c.organization_id, array['owner','admin','reviewer','staff']))
  or private.has_org_role(c.organization_id, array['owner','admin','reviewer']))));
drop policy if exists "care_schedules_update" on public.care_schedules;
create policy "care_schedules_update" on public.care_schedules for update
using (exists (select 1 from public.companies c where c.id = company_id and (
  (status = '예정' and private.has_org_role(c.organization_id, array['owner','admin','reviewer','staff']))
  or private.has_org_role(c.organization_id, array['owner','admin','reviewer']))))
with check (exists (select 1 from public.companies c where c.id = company_id
  and private.has_org_role(c.organization_id, array['owner','admin','reviewer','staff'])));
drop policy if exists "care_schedules_delete" on public.care_schedules;
create policy "care_schedules_delete" on public.care_schedules for delete
using (exists (select 1 from public.companies c where c.id = company_id and (
  (status = '예정' and private.has_org_role(c.organization_id, array['owner','admin','reviewer','staff']))
  or private.has_org_role(c.organization_id, array['owner','admin']))));

grant select, insert, update, delete on public.recipients to authenticated;
grant select, insert, update, delete on public.care_schedules to authenticated;
revoke all on public.recipients from anon;
revoke all on public.care_schedules from anon;
