-- 요양원 3단계: 요양비·본인부담금 (수가 설정, 월별 명세서, 수납대장)
-- 1·2단계 다음에 실행한다. 여러 번 실행해도 안전하다.

-- 1) 연도별 수가·비급여 단가 (사업장마다)
create table if not exists public.facility_fee_settings (
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid not null references public.companies(id) on delete cascade,
  year          smallint not null check (year between 2020 and 2100),
  grade1        integer not null check (grade1 between 0 and 1000000),
  grade2        integer not null check (grade2 between 0 and 1000000),
  grade3_5      integer not null check (grade3_5 between 0 and 1000000),
  meal_per_meal integer not null default 0 check (meal_per_meal between 0 and 100000),  -- 식사재료비 1끼
  snack_per_day integer not null default 0 check (snack_per_day between 0 and 100000),  -- 간식비 1일
  note          text check (note is null or char_length(note) <= 200),
  updated_at    timestamptz not null default now(),
  constraint facility_fee_settings_once unique (company_id, year)
);

-- 2) 입소자 월별 명세서 (입소자 × 월 1장)
create table if not exists public.facility_bills (
  id             uuid primary key default gen_random_uuid(),
  company_id     uuid not null references public.companies(id) on delete cascade,
  recipient_id   uuid not null references public.recipients(id) on delete cascade,
  ym             text not null check (ym ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  care_grade     text check (care_grade is null or char_length(care_grade) <= 20),
  daily_rate     integer not null default 0 check (daily_rate between 0 and 1000000),
  copay_rate     numeric(4,1) not null default 20 check (copay_rate between 0 and 100),
  full_days      smallint not null default 0 check (full_days between 0 and 31),
  half_days      smallint not null default 0 check (half_days between 0 and 31),
  care_total     integer not null default 0 check (care_total >= 0),
  copay_amount   integer not null default 0 check (copay_amount >= 0),
  nhis_amount    integer not null default 0 check (nhis_amount >= 0),
  meal_count     smallint not null default 0 check (meal_count between 0 and 93),   -- 기록지의 식사 제공 횟수
  snack_days     smallint not null default 0 check (snack_days between 0 and 31),
  meal_unit      integer not null default 0 check (meal_unit between 0 and 100000),
  snack_unit     integer not null default 0 check (snack_unit between 0 and 100000),
  meal_amount    integer not null default 0 check (meal_amount >= 0),
  snack_amount   integer not null default 0 check (snack_amount >= 0),
  room_amount    integer not null default 0 check (room_amount >= 0),     -- 상급침실 이용 추가비용
  haircut_amount integer not null default 0 check (haircut_amount >= 0),  -- 이·미용비
  other_amount   integer not null default 0 check (other_amount >= 0),
  other_note     text check (other_note is null or char_length(other_note) <= 100),
  total_due      integer not null default 0 check (total_due >= 0),
  status         text not null default '작성' check (status in ('작성','확정')),
  note           text check (note is null or char_length(note) <= 300),
  created_by     uuid default auth.uid(),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  constraint facility_bills_once unique (recipient_id, ym),
  constraint facility_bills_days check (full_days + half_days <= 31),
  constraint facility_bills_split check (copay_amount + nhis_amount = care_total),
  constraint facility_bills_total check (total_due = copay_amount + meal_amount + snack_amount + room_amount + haircut_amount + other_amount)
);
create index if not exists facility_bills_company_idx on public.facility_bills(company_id, ym);

-- 3) 수납 (한 명세서에 여러 번 나눠 낼 수 있음, 환불은 음수)
create table if not exists public.facility_bill_payments (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references public.companies(id) on delete cascade,
  bill_id     uuid not null references public.facility_bills(id) on delete cascade,
  paid_on     date not null,
  amount      integer not null check (amount <> 0 and amount between -100000000 and 100000000),
  method      text not null default '계좌이체' check (method in ('계좌이체','CMS','카드','현금','기타')),
  note        text check (note is null or char_length(note) <= 100),
  created_by  uuid default auth.uid(),
  created_at  timestamptz not null default now()
);
create index if not exists facility_bill_payments_bill_idx on public.facility_bill_payments(bill_id);
create index if not exists facility_bill_payments_company_idx on public.facility_bill_payments(company_id, paid_on);

-- 같은 사업장 확인 + 확정된 명세서 보호
create or replace function private.check_facility_bill()
returns trigger
language plpgsql
security definer
set search_path = public, private
as $$
declare v_org uuid;
begin
  if not exists (select 1 from public.recipients r where r.id = new.recipient_id and r.company_id = new.company_id) then
    raise exception '수급자가 이 사업장 소속이 아닙니다.' using errcode = '23514';
  end if;
  new.updated_at := now();
  if tg_op = 'UPDATE' then
    if new.company_id <> old.company_id or new.recipient_id <> old.recipient_id or new.ym <> old.ym then
      raise exception '명세서의 사업장·입소자·월은 바꿀 수 없습니다.' using errcode = '23514';
    end if;
    new.created_by := old.created_by;
    new.created_at := old.created_at;
    if old.status = '확정' then
      if new.status = '확정' then
        raise exception '확정된 명세서는 고칠 수 없습니다. 먼저 확정을 취소해 주세요.' using errcode = '23514';
      end if;
      select organization_id into v_org from public.companies where id = new.company_id;
      if not private.has_org_role(v_org, array['owner','admin']) then
        raise exception '확정 취소는 관리자만 할 수 있습니다.' using errcode = '42501';
      end if;
      -- 확정 취소는 상태만 바꾼다
      if (new.daily_rate, new.copay_rate, new.full_days, new.half_days, new.care_total, new.copay_amount, new.meal_amount,
          new.snack_amount, new.room_amount, new.haircut_amount, new.other_amount, new.total_due)
         is distinct from
         (old.daily_rate, old.copay_rate, old.full_days, old.half_days, old.care_total, old.copay_amount, old.meal_amount,
          old.snack_amount, old.room_amount, old.haircut_amount, old.other_amount, old.total_due) then
        raise exception '확정 취소와 금액 수정은 따로 해 주세요.' using errcode = '23514';
      end if;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_facility_bills_check on public.facility_bills;
create trigger trg_facility_bills_check before insert or update on public.facility_bills
  for each row execute function private.check_facility_bill();

create or replace function private.check_facility_payment()
returns trigger
language plpgsql
security definer
set search_path = public, private
as $$
begin
  if not exists (select 1 from public.facility_bills b where b.id = new.bill_id and b.company_id = new.company_id) then
    raise exception '명세서가 이 사업장 소속이 아닙니다.' using errcode = '23514';
  end if;
  if tg_op = 'UPDATE' then
    raise exception '수납 기록은 고칠 수 없습니다. 지우고 다시 입력해 주세요.' using errcode = '23514';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_facility_payments_check on public.facility_bill_payments;
create trigger trg_facility_payments_check before insert or update on public.facility_bill_payments
  for each row execute function private.check_facility_payment();

create or replace function private.check_facility_fee_settings()
returns trigger
language plpgsql
security definer
set search_path = public, private
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_facility_fee_settings_check on public.facility_fee_settings;
create trigger trg_facility_fee_settings_check before insert or update on public.facility_fee_settings
  for each row execute function private.check_facility_fee_settings();

-- 감사로그: 확정·확정취소·삭제, 수납 입력·삭제 (금액·이름 없이)
create or replace function private.audit_facility_billing()
returns trigger
language plpgsql
security definer
set search_path = public, private
as $$
declare v_org uuid; v_company uuid; v_action text; v_id uuid;
begin
  if tg_table_name = 'facility_bills' then
    if tg_op = 'DELETE' then v_company := old.company_id; v_id := old.id; v_action := 'facility_bill_delete';
    elsif tg_op = 'UPDATE' and new.status is distinct from old.status then
      v_company := new.company_id; v_id := new.id;
      v_action := case when new.status = '확정' then 'facility_bill_confirm' else 'facility_bill_reopen' end;
    else return coalesce(new, old);
    end if;
  else
    if tg_op = 'DELETE' then v_company := old.company_id; v_id := old.bill_id; v_action := 'facility_payment_delete';
    else v_company := new.company_id; v_id := new.bill_id; v_action := 'facility_payment_add';
    end if;
  end if;
  select organization_id into v_org from public.companies where id = v_company;
  insert into public.audit_logs(organization_id, company_id, actor_user_id, action, target_type, target_id, detail)
  values (v_org, v_company, auth.uid(), v_action, 'facility_bills', v_id::text, '{}'::jsonb);
  return coalesce(new, old);
end;
$$;

drop trigger if exists trg_audit_facility_bills on public.facility_bills;
create trigger trg_audit_facility_bills after update or delete on public.facility_bills
  for each row execute function private.audit_facility_billing();
drop trigger if exists trg_audit_facility_payments on public.facility_bill_payments;
create trigger trg_audit_facility_payments after insert or delete on public.facility_bill_payments
  for each row execute function private.audit_facility_billing();

revoke all on function private.check_facility_bill() from public, anon, authenticated;
revoke all on function private.check_facility_payment() from public, anon, authenticated;
revoke all on function private.check_facility_fee_settings() from public, anon, authenticated;
revoke all on function private.audit_facility_billing() from public, anon, authenticated;

-- 접근 권한
alter table public.facility_fee_settings enable row level security;
alter table public.facility_bills enable row level security;
alter table public.facility_bill_payments enable row level security;

-- 수가 설정: 조회 구성원 / 변경 관리자
drop policy if exists facility_fee_settings_select on public.facility_fee_settings;
create policy facility_fee_settings_select on public.facility_fee_settings for select
  using (exists (select 1 from public.companies c where c.id = company_id and private.is_org_member(c.organization_id)));
drop policy if exists facility_fee_settings_insert on public.facility_fee_settings;
create policy facility_fee_settings_insert on public.facility_fee_settings for insert
  with check (exists (select 1 from public.companies c where c.id = company_id and private.has_org_role(c.organization_id, array['owner','admin'])));
drop policy if exists facility_fee_settings_update on public.facility_fee_settings;
create policy facility_fee_settings_update on public.facility_fee_settings for update
  using (exists (select 1 from public.companies c where c.id = company_id and private.has_org_role(c.organization_id, array['owner','admin'])))
  with check (exists (select 1 from public.companies c where c.id = company_id and private.has_org_role(c.organization_id, array['owner','admin'])));
drop policy if exists facility_fee_settings_delete on public.facility_fee_settings;
create policy facility_fee_settings_delete on public.facility_fee_settings for delete
  using (exists (select 1 from public.companies c where c.id = company_id and private.has_org_role(c.organization_id, array['owner','admin'])));

-- 명세서: 조회 구성원 / 작성·수정 검토자 이상 / 삭제 관리자
drop policy if exists facility_bills_select on public.facility_bills;
create policy facility_bills_select on public.facility_bills for select
  using (exists (select 1 from public.companies c where c.id = company_id and private.is_org_member(c.organization_id)));
drop policy if exists facility_bills_insert on public.facility_bills;
create policy facility_bills_insert on public.facility_bills for insert
  with check (exists (select 1 from public.companies c where c.id = company_id and private.has_org_role(c.organization_id, array['owner','admin','reviewer'])));
drop policy if exists facility_bills_update on public.facility_bills;
create policy facility_bills_update on public.facility_bills for update
  using (exists (select 1 from public.companies c where c.id = company_id and private.has_org_role(c.organization_id, array['owner','admin','reviewer'])))
  with check (exists (select 1 from public.companies c where c.id = company_id and private.has_org_role(c.organization_id, array['owner','admin','reviewer'])));
drop policy if exists facility_bills_delete on public.facility_bills;
create policy facility_bills_delete on public.facility_bills for delete
  using (status = '작성' and exists (select 1 from public.companies c where c.id = company_id and private.has_org_role(c.organization_id, array['owner','admin'])));

-- 수납: 조회 구성원 / 입력 검토자 이상 / 삭제 관리자
drop policy if exists facility_bill_payments_select on public.facility_bill_payments;
create policy facility_bill_payments_select on public.facility_bill_payments for select
  using (exists (select 1 from public.companies c where c.id = company_id and private.is_org_member(c.organization_id)));
drop policy if exists facility_bill_payments_insert on public.facility_bill_payments;
create policy facility_bill_payments_insert on public.facility_bill_payments for insert
  with check (exists (select 1 from public.companies c where c.id = company_id and private.has_org_role(c.organization_id, array['owner','admin','reviewer'])));
drop policy if exists facility_bill_payments_delete on public.facility_bill_payments;
create policy facility_bill_payments_delete on public.facility_bill_payments for delete
  using (exists (select 1 from public.companies c where c.id = company_id and private.has_org_role(c.organization_id, array['owner','admin'])));

grant select, insert, update, delete on public.facility_fee_settings to authenticated;
grant select, insert, update, delete on public.facility_bills to authenticated;
grant select, insert, delete on public.facility_bill_payments to authenticated;
revoke all on public.facility_fee_settings from anon;
revoke all on public.facility_bills from anon;
revoke all on public.facility_bill_payments from anon;
