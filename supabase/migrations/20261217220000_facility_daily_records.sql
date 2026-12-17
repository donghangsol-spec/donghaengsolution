-- 요양원 2단계: 장기요양급여제공 기록지(시설급여, 별지 제16호서식) 일일 기록
-- 입소자 1명 × 1일 = 1줄. 법정서식의 칸을 그대로 담는다.
-- 진단명·약 이름·주민등록번호는 저장하지 않는다(투약은 했는지·6원칙 확인 여부만).
-- 1단계(20261217210000_facility_residents.sql) 다음에 실행한다.

create table if not exists public.facility_daily_records (
  id              uuid primary key default gen_random_uuid(),
  company_id      uuid not null references public.companies(id) on delete cascade,
  recipient_id    uuid not null references public.recipients(id) on delete cascade,
  record_date     date not null,
  -- 신체활동지원
  personal_care   boolean not null default false,       -- 세면·구강청결·머리감기·몸단장·옷갈아입기
  bath            boolean not null default false,
  bath_note       text check (bath_note is null or char_length(bath_note) <= 50),  -- 목욕 전후 상태
  meal_breakfast  text check (meal_breakfast is null or char_length(meal_breakfast) <= 20),
  meal_lunch      text check (meal_lunch is null or char_length(meal_lunch) <= 20),
  meal_dinner     text check (meal_dinner is null or char_length(meal_dinner) <= 20),
  reposition      boolean not null default false,       -- 체위변경(2시간마다)
  urine_count     smallint check (urine_count is null or urine_count between 0 and 60),
  stool_count     smallint check (stool_count is null or stool_count between 0 and 60),
  diaper          boolean not null default false,       -- 횟수가 기저귀 교환 횟수인지
  mobility        boolean not null default false,       -- 이동도움 및 신체기능유지·증진
  walk            boolean not null default false,
  outing          boolean not null default false,
  physical_note   text check (physical_note is null or char_length(physical_note) <= 500),
  physical_writers uuid[] not null default '{}',
  -- 인지관리 및 의사소통
  cognitive_support boolean not null default false,
  communication   boolean not null default false,
  cognitive_note  text check (cognitive_note is null or char_length(cognitive_note) <= 500),
  cognitive_writers uuid[] not null default '{}',
  -- 건강 및 간호관리
  bp_systolic     smallint check (bp_systolic is null or bp_systolic between 40 and 260),
  bp_diastolic    smallint check (bp_diastolic is null or bp_diastolic between 20 and 180),
  temperature     numeric(3,1) check (temperature is null or temperature between 30 and 43),
  health_minutes  smallint check (health_minutes is null or health_minutes between 0 and 600),
  nursing_minutes smallint check (nursing_minutes is null or nursing_minutes between 0 and 600),
  emergency       boolean not null default false,
  medication_given boolean not null default false,
  medication_six_rights boolean not null default false, -- 투약 6원칙 확인
  health_note     text check (health_note is null or char_length(health_note) <= 500),
  nurse_id        uuid references public.employees(id) on delete set null,
  -- 기능회복훈련
  program_name    text check (program_name is null or char_length(program_name) <= 100),
  function_training boolean not null default false,     -- 신체기능·기본동작·일상생활동작훈련
  cognitive_training boolean not null default false,
  therapy         boolean not null default false,       -- 물리(작업)치료
  function_note   text check (function_note is null or char_length(function_note) <= 500),
  function_writers uuid[] not null default '{}',
  -- 입·퇴소, 외박·복귀, 외출 시간
  inout_note      text check (inout_note is null or char_length(inout_note) <= 100),
  created_by      uuid default auth.uid(),
  updated_by      uuid default auth.uid(),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint facility_daily_records_once unique (recipient_id, record_date),
  constraint facility_daily_records_writers check (
    cardinality(physical_writers) <= 6 and cardinality(cognitive_writers) <= 6 and cardinality(function_writers) <= 6),
  constraint facility_daily_records_six_rights check (medication_given or not medication_six_rights)
);
create index if not exists facility_daily_records_company_idx on public.facility_daily_records(company_id, record_date);

-- 같은 사업장 수급자·직원만 연결, 미래 날짜 금지
create or replace function private.check_facility_daily_record()
returns trigger
language plpgsql
security definer
set search_path = public, private
as $$
declare
  v_ids uuid[];
begin
  new.updated_at := now();
  new.updated_by := auth.uid();
  if tg_op = 'UPDATE' then
    if new.company_id <> old.company_id or new.recipient_id <> old.recipient_id or new.record_date <> old.record_date then
      raise exception '기록의 사업장·입소자·날짜는 바꿀 수 없습니다.' using errcode = '23514';
    end if;
    new.created_by := old.created_by;
    new.created_at := old.created_at;
  end if;
  if new.record_date > (now() at time zone 'Asia/Seoul')::date then
    raise exception '앞으로의 날짜로는 기록할 수 없습니다.' using errcode = '23514';
  end if;
  if not exists (select 1 from public.recipients r where r.id = new.recipient_id and r.company_id = new.company_id) then
    raise exception '수급자가 이 사업장 소속이 아닙니다.' using errcode = '23514';
  end if;
  v_ids := new.physical_writers || new.cognitive_writers || new.function_writers;
  if new.nurse_id is not null then v_ids := v_ids || new.nurse_id; end if;
  if exists (select 1 from unnest(v_ids) w(id)
             where not exists (select 1 from public.employees e where e.id = w.id and e.company_id = new.company_id)) then
    raise exception '작성자가 이 사업장 직원이 아닙니다.' using errcode = '23514';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_facility_daily_records_check on public.facility_daily_records;
create trigger trg_facility_daily_records_check before insert or update on public.facility_daily_records
  for each row execute function private.check_facility_daily_record();

-- 감사로그: 기록은 매일 많으므로 삭제만 남긴다(값 없이 날짜만)
create or replace function private.audit_facility_daily_delete()
returns trigger
language plpgsql
security definer
set search_path = public, private
as $$
declare v_org uuid;
begin
  select organization_id into v_org from public.companies where id = old.company_id;
  insert into public.audit_logs(organization_id, company_id, actor_user_id, action, target_type, target_id, detail)
  values (v_org, old.company_id, auth.uid(), 'facility_daily_records_delete', 'facility_daily_records', old.id::text,
          jsonb_build_object('record_date', old.record_date));
  return old;
end;
$$;

drop trigger if exists trg_audit_facility_daily_records on public.facility_daily_records;
create trigger trg_audit_facility_daily_records after delete on public.facility_daily_records
  for each row execute function private.audit_facility_daily_delete();

revoke all on function private.check_facility_daily_record() from public, anon, authenticated;
revoke all on function private.audit_facility_daily_delete() from public, anon, authenticated;

-- 접근 권한: 조회 기관 구성원 / 기록·수정 일반직원 이상 / 삭제 검토자 이상
alter table public.facility_daily_records enable row level security;

drop policy if exists facility_daily_records_select on public.facility_daily_records;
create policy facility_daily_records_select on public.facility_daily_records for select
  using (exists (select 1 from public.companies c where c.id = company_id and private.is_org_member(c.organization_id)));

drop policy if exists facility_daily_records_insert on public.facility_daily_records;
create policy facility_daily_records_insert on public.facility_daily_records for insert
  with check (exists (select 1 from public.companies c where c.id = company_id
                      and private.has_org_role(c.organization_id, array['owner','admin','reviewer','staff'])));

drop policy if exists facility_daily_records_update on public.facility_daily_records;
create policy facility_daily_records_update on public.facility_daily_records for update
  using (exists (select 1 from public.companies c where c.id = company_id
                 and private.has_org_role(c.organization_id, array['owner','admin','reviewer','staff'])))
  with check (exists (select 1 from public.companies c where c.id = company_id
                      and private.has_org_role(c.organization_id, array['owner','admin','reviewer','staff'])));

drop policy if exists facility_daily_records_delete on public.facility_daily_records;
create policy facility_daily_records_delete on public.facility_daily_records for delete
  using (exists (select 1 from public.companies c where c.id = company_id
                 and private.has_org_role(c.organization_id, array['owner','admin','reviewer'])));

grant select, insert, update, delete on public.facility_daily_records to authenticated;
revoke all on public.facility_daily_records from anon;
