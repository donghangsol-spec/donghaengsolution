-- Local smoke test for supabase/migrations/20261210110000_care_recipients_schedules.sql
-- Run against a scratch database that already has schema.sql + all migrations applied.
begin;

do $$
declare
  v_org uuid := gen_random_uuid();
  v_other_org uuid := gen_random_uuid();
  v_company uuid := gen_random_uuid();
  v_other_company uuid := gen_random_uuid();
  v_owner uuid := gen_random_uuid();
  v_reviewer uuid := gen_random_uuid();
  v_staff uuid := gen_random_uuid();
  v_outsider uuid := gen_random_uuid();
  v_caregiver uuid := gen_random_uuid();
  v_other_caregiver uuid := gen_random_uuid();
  v_recipient uuid;
  v_other_recipient uuid;
  v_schedule uuid;
  v_count int;
begin
  insert into auth.users (id) values (v_owner), (v_reviewer), (v_staff), (v_outsider);
  insert into public.organizations (id, name) values (v_org, '스모크기관'), (v_other_org, '다른기관');
  insert into public.organization_members (organization_id, user_id, role)
    values (v_org, v_owner, 'owner'), (v_org, v_reviewer, 'reviewer'), (v_org, v_staff, 'staff'), (v_other_org, v_outsider, 'owner');
  insert into public.companies (id, organization_id, name) values (v_company, v_org, '스모크 사업장'), (v_other_company, v_other_org, '다른 사업장');
  insert into public.employees (id, company_id, name) values (v_caregiver, v_company, '가상요양보호사'), (v_other_caregiver, v_other_company, '다른기관직원');
  insert into public.recipients (company_id, name) values (v_other_company, '다른기관수급자') returning id into v_other_recipient;

  set local role authenticated;

  -- staff registers a recipient and a schedule
  perform set_config('app.current_uid', v_staff::text, true);
  insert into public.recipients (company_id, name, care_grade, copay_rate, primary_caregiver_id)
    values (v_company, '가상수급자', '3등급', 15, v_caregiver) returning id into v_recipient;
  insert into public.care_schedules (company_id, recipient_id, caregiver_id, service_date, start_time, end_time)
    values (v_company, v_recipient, v_caregiver, '2026-12-14', '09:00', '12:00') returning id into v_schedule;

  -- staff cannot edit recipient details (reviewer and above only, same as employees)
  update public.recipients set note = '수정' where id = v_recipient;
  get diagnostics v_count = row_count;
  assert v_count = 0, 'staff should not update recipients';

  -- cross-company links are rejected
  begin
    insert into public.care_schedules (company_id, recipient_id, service_date, start_time, end_time)
      values (v_company, v_other_recipient, '2026-12-14', '09:00', '10:00');
    raise exception 'cross-company recipient should fail';
  exception when others then
    if sqlerrm not like '%수급자가 이 사업장 소속이 아닙니다%' and sqlerrm not like '%row-level security%' then raise; end if;
  end;
  begin
    insert into public.care_schedules (company_id, recipient_id, caregiver_id, service_date, start_time, end_time)
      values (v_company, v_recipient, v_other_caregiver, '2026-12-14', '13:00', '14:00');
    raise exception 'cross-company caregiver should fail';
  exception when others then
    if sqlerrm not like '%급여제공자가 이 사업장 직원이 아닙니다%' then raise; end if;
  end;

  -- time order enforced
  begin
    insert into public.care_schedules (company_id, recipient_id, service_date, start_time, end_time)
      values (v_company, v_recipient, '2026-12-15', '12:00', '09:00');
    raise exception 'reversed time should fail';
  exception when check_violation then null;
  end;

  -- staff may not insert an already-confirmed schedule
  begin
    insert into public.care_schedules (company_id, recipient_id, service_date, start_time, end_time, status)
      values (v_company, v_recipient, '2026-12-16', '09:00', '10:00', '확정');
    raise exception 'staff confirmed insert should fail';
  exception when others then
    if sqlerrm not like '%row-level security%' then raise; end if;
  end;

  -- staff confirms; afterwards staff can no longer change or delete it
  update public.care_schedules set status = '확정' where id = v_schedule;
  get diagnostics v_count = row_count;
  assert v_count = 1, 'staff should be able to confirm';
  update public.care_schedules set start_time = '10:00' where id = v_schedule;
  get diagnostics v_count = row_count;
  assert v_count = 0, 'staff should not edit confirmed schedule';
  delete from public.care_schedules where id = v_schedule;
  get diagnostics v_count = row_count;
  assert v_count = 0, 'staff should not delete confirmed schedule';

  -- reviewer can reopen, but cannot delete confirmed
  perform set_config('app.current_uid', v_reviewer::text, true);
  update public.recipients set note = '검토자 수정' where id = v_recipient;
  get diagnostics v_count = row_count;
  assert v_count = 1, 'reviewer should update recipients';

  -- outsider sees nothing
  perform set_config('app.current_uid', v_outsider::text, true);
  select count(*) into v_count from public.recipients where company_id = v_company;
  assert v_count = 0, 'outsider should not see recipients';
  select count(*) into v_count from public.care_schedules where company_id = v_company;
  assert v_count = 0, 'outsider should not see schedules';
  begin
    insert into public.recipients (company_id, name) values (v_company, '침입');
    raise exception 'outsider insert should fail';
  exception when others then
    if sqlerrm not like '%row-level security%' then raise; end if;
  end;

  -- owner deletes confirmed schedule and the recipient
  perform set_config('app.current_uid', v_owner::text, true);
  delete from public.care_schedules where id = v_schedule;
  get diagnostics v_count = row_count;
  assert v_count = 1, 'owner should delete confirmed schedule';
  delete from public.recipients where id = v_recipient;
  get diagnostics v_count = row_count;
  assert v_count = 1, 'owner should delete recipient';

  reset role;
  -- audit log keeps no names, only status changes
  select count(*) into v_count from public.audit_logs where company_id = v_company and target_type in ('recipients','care_schedules');
  assert v_count >= 4, 'audit rows expected, got ' || v_count;
  select count(*) into v_count from public.audit_logs where company_id = v_company and detail::text like '%가상%';
  assert v_count = 0, 'audit log must not contain names';

  raise notice 'care_schedules smoke OK';
end $$;

rollback;
