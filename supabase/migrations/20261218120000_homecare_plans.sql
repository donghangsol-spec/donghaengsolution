-- 재가(방문요양·주야간보호 등) 급여제공계획서
-- - 영역별 세부목표·필요내용·세부제공내용·주기·횟수·시간(items), 종합의견(opinion)
-- - 수급자(보호자) 동의, 총괄확인자, 공단 통보일
-- - 공단 통보 후에는 수정·삭제 불가 → 재작성(새 계획서, replaces_id로 연결)
-- - 수급자 표에 "개인별장기요양이용계획서 최근 발급일" 칸 추가(통보 후 재발급 여부 확인용)
-- 주민등록번호·진단명은 저장하지 않는다.

alter table public.recipients add column if not exists lti_plan_issued_on date;

create table if not exists public.homecare_plans (
  id               uuid primary key default gen_random_uuid(),
  company_id       uuid not null references public.companies(id) on delete cascade,
  recipient_id     uuid not null references public.recipients(id) on delete cascade,
  service_type     text not null default '방문요양'
    check (service_type in ('방문요양','인지활동형 방문요양','주야간보호','방문목욕','방문간호','단기보호','기타')),
  written_on       date not null,
  start_on         date,
  period_start     date,
  period_end       date,
  lti_plan_issued_on date,
  items            jsonb not null default '[]'::jsonb check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) <= 60),
  opinion          jsonb not null default '{}'::jsonb check (jsonb_typeof(opinion) = 'object'),
  consent_by       text check (consent_by is null or consent_by in ('수급자','보호자')),
  consent_method   text check (consent_method is null or consent_method in ('대면 확인서명','비대면(우편)','비대면(SNS·문자)','전자서명')),
  consent_on       date,
  consent_note     text check (consent_note is null or char_length(consent_note) <= 200),
  confirmer_id     uuid references public.employees(id) on delete set null,
  writer_id        uuid references public.employees(id) on delete set null,
  nhis_notified_on date,
  rewrite_reason   text check (rewrite_reason is null or char_length(rewrite_reason) <= 100),
  replaces_id      uuid references public.homecare_plans(id) on delete set null,
  created_by       uuid default auth.uid(),
  updated_by       uuid default auth.uid(),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint homecare_plans_period check (period_start is null or period_end is null or period_end >= period_start),
  constraint homecare_plans_size check (pg_column_size(items) + pg_column_size(opinion) <= 40000),
  constraint homecare_plans_notify_needs_consent check (nhis_notified_on is null or consent_on is not null)
);
create index if not exists homecare_plans_idx on public.homecare_plans(company_id, recipient_id, written_on);

create or replace function private.check_homecare_plan()
returns trigger
language plpgsql
security definer
set search_path = public, private
as $$
begin
  if tg_op = 'UPDATE' then
    if old.nhis_notified_on is not null then
      raise exception '공단에 통보한 계획서는 고칠 수 없습니다. [재작성]으로 새 계획서를 만들어 주세요.' using errcode = '23514';
    end if;
    if new.company_id <> old.company_id or new.recipient_id <> old.recipient_id then
      raise exception '계획서의 사업장·수급자는 바꿀 수 없습니다.' using errcode = '23514';
    end if;
    new.created_by := old.created_by;
    new.created_at := old.created_at;
  end if;
  new.updated_at := now();
  new.updated_by := auth.uid();
  if not exists (select 1 from public.recipients r where r.id = new.recipient_id and r.company_id = new.company_id) then
    raise exception '수급자가 이 사업장 소속이 아닙니다.' using errcode = '23514';
  end if;
  if new.writer_id is not null and not exists (select 1 from public.employees e where e.id = new.writer_id and e.company_id = new.company_id) then
    raise exception '작성자가 이 사업장 직원이 아닙니다.' using errcode = '23514';
  end if;
  if new.confirmer_id is not null and not exists (select 1 from public.employees e where e.id = new.confirmer_id and e.company_id = new.company_id) then
    raise exception '총괄확인자가 이 사업장 직원이 아닙니다.' using errcode = '23514';
  end if;
  if new.replaces_id is not null and not exists (select 1 from public.homecare_plans p where p.id = new.replaces_id and p.company_id = new.company_id and p.recipient_id = new.recipient_id) then
    raise exception '재작성 대상 계획서를 찾을 수 없습니다.' using errcode = '23514';
  end if;
  if (new.items::text || new.opinion::text || coalesce(new.consent_note, '')) ~ '\d{6}\s*-?\s*[1-8]\d{6}' then
    raise exception '주민등록번호로 보이는 값은 저장할 수 없습니다.' using errcode = '23514';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_homecare_plans_check on public.homecare_plans;
create trigger trg_homecare_plans_check before insert or update on public.homecare_plans
  for each row execute function private.check_homecare_plan();

create or replace function private.audit_homecare_plan()
returns trigger
language plpgsql
security definer
set search_path = public, private
as $$
declare v_org uuid; v_company uuid; v_id uuid; v_action text;
begin
  if tg_op = 'DELETE' then v_company := old.company_id; v_id := old.id; v_action := 'homecare_plan_delete';
  elsif new.nhis_notified_on is not null and old.nhis_notified_on is null then v_company := new.company_id; v_id := new.id; v_action := 'homecare_plan_notify';
  else return coalesce(new, old);
  end if;
  select organization_id into v_org from public.companies where id = v_company;
  insert into public.audit_logs(organization_id, company_id, actor_user_id, action, target_type, target_id, detail)
  values (v_org, v_company, auth.uid(), v_action, 'homecare_plans', v_id::text, '{}'::jsonb);
  return coalesce(new, old);
end;
$$;

drop trigger if exists trg_audit_homecare_plans on public.homecare_plans;
create trigger trg_audit_homecare_plans after update or delete on public.homecare_plans
  for each row execute function private.audit_homecare_plan();

revoke all on function private.check_homecare_plan() from public, anon, authenticated;
revoke all on function private.audit_homecare_plan() from public, anon, authenticated;

alter table public.homecare_plans enable row level security;

drop policy if exists homecare_plans_select on public.homecare_plans;
create policy homecare_plans_select on public.homecare_plans for select
  using (exists (select 1 from public.companies c where c.id = company_id and private.is_org_member(c.organization_id)));
drop policy if exists homecare_plans_insert on public.homecare_plans;
create policy homecare_plans_insert on public.homecare_plans for insert
  with check (exists (select 1 from public.companies c where c.id = company_id
                      and private.has_org_role(c.organization_id, array['owner','admin','reviewer','staff'])));
drop policy if exists homecare_plans_update on public.homecare_plans;
create policy homecare_plans_update on public.homecare_plans for update
  using (exists (select 1 from public.companies c where c.id = company_id
                 and private.has_org_role(c.organization_id, array['owner','admin','reviewer','staff'])))
  with check (exists (select 1 from public.companies c where c.id = company_id
                      and private.has_org_role(c.organization_id, array['owner','admin','reviewer','staff'])));
drop policy if exists homecare_plans_delete on public.homecare_plans;
create policy homecare_plans_delete on public.homecare_plans for delete
  using (nhis_notified_on is null and exists (select 1 from public.companies c where c.id = company_id
                 and private.has_org_role(c.organization_id, array['owner','admin'])));

grant select, insert, update, delete on public.homecare_plans to authenticated;
revoke all on public.homecare_plans from anon;
