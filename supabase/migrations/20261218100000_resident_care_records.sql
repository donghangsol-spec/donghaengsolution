-- 요양원 5단계: 간호·재활·프로그램·상담 기록
-- 양식(template_key)은 사이트 코드에 있고, 여기에는 작성한 내용만 저장한다.
--  - 기관 단위 기록(간호일지·프로그램 계획): recipient_id 없음
--  - 입소자 한 분 기록(욕창 관찰·외래·상담 등): recipient_id
--  - 여러 분 함께(프로그램 일지·기능회복훈련): participants
-- 주민등록번호·진단명·약 이름은 적지 않는다(주민번호 형태는 DB에서도 거부).

create table if not exists public.resident_care_records (
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid not null references public.companies(id) on delete cascade,
  recipient_id  uuid references public.recipients(id) on delete cascade,
  template_key  text not null check (template_key ~ '^[a-z0-9_]{2,40}$'),
  record_date   date not null,
  record_time   text check (record_time is null or record_time ~ '^\d{2}:\d{2}$'),
  data          jsonb not null default '{}'::jsonb check (jsonb_typeof(data) = 'object' and pg_column_size(data) <= 20000),
  participants  uuid[] not null default '{}' check (cardinality(participants) <= 300),
  writer_id     uuid references public.employees(id) on delete set null,
  created_by    uuid default auth.uid(),
  updated_by    uuid default auth.uid(),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index if not exists resident_care_records_idx on public.resident_care_records(company_id, template_key, record_date);
create index if not exists resident_care_records_recipient_idx on public.resident_care_records(recipient_id, record_date);

create or replace function private.check_resident_care_record()
returns trigger
language plpgsql
security definer
set search_path = public, private
as $$
begin
  new.updated_at := now();
  new.updated_by := auth.uid();
  if tg_op = 'UPDATE' then
    if new.company_id <> old.company_id or new.template_key <> old.template_key then
      raise exception '기록의 사업장·양식은 바꿀 수 없습니다.' using errcode = '23514';
    end if;
    new.created_by := old.created_by;
    new.created_at := old.created_at;
  end if;
  if new.record_date > (now() at time zone 'Asia/Seoul')::date + 62 then
    raise exception '날짜를 확인해 주세요.' using errcode = '23514';
  end if;
  if new.recipient_id is not null and not exists (select 1 from public.recipients r where r.id = new.recipient_id and r.company_id = new.company_id) then
    raise exception '입소자가 이 사업장 소속이 아닙니다.' using errcode = '23514';
  end if;
  if exists (select 1 from unnest(new.participants) p(id)
             where not exists (select 1 from public.recipients r where r.id = p.id and r.company_id = new.company_id)) then
    raise exception '참여자가 이 사업장 입소자가 아닙니다.' using errcode = '23514';
  end if;
  if new.writer_id is not null and not exists (select 1 from public.employees e where e.id = new.writer_id and e.company_id = new.company_id) then
    raise exception '작성자가 이 사업장 직원이 아닙니다.' using errcode = '23514';
  end if;
  if new.data::text ~ '\d{6}\s*-?\s*[1-8]\d{6}' then
    raise exception '주민등록번호로 보이는 값은 저장할 수 없습니다.' using errcode = '23514';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_resident_care_records_check on public.resident_care_records;
create trigger trg_resident_care_records_check before insert or update on public.resident_care_records
  for each row execute function private.check_resident_care_record();

create or replace function private.audit_resident_care_delete()
returns trigger
language plpgsql
security definer
set search_path = public, private
as $$
declare v_org uuid;
begin
  select organization_id into v_org from public.companies where id = old.company_id;
  insert into public.audit_logs(organization_id, company_id, actor_user_id, action, target_type, target_id, detail)
  values (v_org, old.company_id, auth.uid(), 'resident_care_record_delete', 'resident_care_records', old.id::text,
          jsonb_build_object('template_key', old.template_key, 'record_date', old.record_date));
  return old;
end;
$$;

drop trigger if exists trg_audit_resident_care_records on public.resident_care_records;
create trigger trg_audit_resident_care_records after delete on public.resident_care_records
  for each row execute function private.audit_resident_care_delete();

revoke all on function private.check_resident_care_record() from public, anon, authenticated;
revoke all on function private.audit_resident_care_delete() from public, anon, authenticated;

alter table public.resident_care_records enable row level security;

drop policy if exists resident_care_records_select on public.resident_care_records;
create policy resident_care_records_select on public.resident_care_records for select
  using (exists (select 1 from public.companies c where c.id = company_id and private.is_org_member(c.organization_id)));
drop policy if exists resident_care_records_insert on public.resident_care_records;
create policy resident_care_records_insert on public.resident_care_records for insert
  with check (exists (select 1 from public.companies c where c.id = company_id
                      and private.has_org_role(c.organization_id, array['owner','admin','reviewer','staff'])));
drop policy if exists resident_care_records_update on public.resident_care_records;
create policy resident_care_records_update on public.resident_care_records for update
  using (exists (select 1 from public.companies c where c.id = company_id
                 and private.has_org_role(c.organization_id, array['owner','admin','reviewer','staff'])))
  with check (exists (select 1 from public.companies c where c.id = company_id
                      and private.has_org_role(c.organization_id, array['owner','admin','reviewer','staff'])));
drop policy if exists resident_care_records_delete on public.resident_care_records;
create policy resident_care_records_delete on public.resident_care_records for delete
  using (exists (select 1 from public.companies c where c.id = company_id
                 and private.has_org_role(c.organization_id, array['owner','admin','reviewer'])));

grant select, insert, update, delete on public.resident_care_records to authenticated;
revoke all on public.resident_care_records from anon;
