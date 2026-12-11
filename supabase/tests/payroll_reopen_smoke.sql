-- Local smoke test for supabase/migrations/20261211160000_payroll_reopen.sql (scratch DB only)
begin;
do $$
declare o uuid:=gen_random_uuid(); c uuid:=gen_random_uuid(); own uuid:=gen_random_uuid(); rev uuid:=gen_random_uuid(); p uuid; p2 uuid; r public.payroll_periods; n int;
begin
  insert into auth.users(id) values (own),(rev);
  insert into organizations(id,name) values (o,'o'); insert into organization_members(organization_id,user_id,role) values (o,own,'owner'),(o,rev,'reviewer');
  insert into companies(id,organization_id,name) values (c,o,'c');
  perform set_config('app.payroll_status_authorized','1',true);
  insert into payroll_periods(company_id,period_month,status) values (c,'2026-12-01','확정') returning id into p;
  insert into payroll_periods(company_id,period_month,status) values (c,'2026-11-01','신고반영') returning id into p2;
  perform set_config('app.payroll_status_authorized','',true);
  -- direct update still blocked
  begin update payroll_periods set status='초안' where id=p; raise exception 'direct should fail'; exception when others then if sqlerrm not like '%protected payroll status%' then raise; end if; end;
  set local role authenticated;
  perform set_config('app.current_uid',rev::text,true);
  begin perform public.reopen_payroll_period(p,'수정 필요'); raise exception 'reviewer should fail'; exception when others then if sqlerrm not like '%소유자·관리자만%' then raise; end if; end;
  perform set_config('app.current_uid',own::text,true);
  begin perform public.reopen_payroll_period(p,' '); raise exception 'blank reason should fail'; exception when others then if sqlerrm not like '%사유%' then raise; end if; end;
  begin perform public.reopen_payroll_period(p2,'신고됨'); raise exception 'reported should fail'; exception when others then if sqlerrm not like '%신고에 반영된%' then raise; end if; end;
  r:=public.reopen_payroll_period(p,'공제액 재계산');
  assert r.status='초안' and r.confirmed_at is null, 'reopened';
  begin perform public.reopen_payroll_period(p,'다시'); raise exception 'second should fail'; exception when others then if sqlerrm not like '%확정된 급여대장이 아닙니다%' then raise; end if; end;
  reset role;
  begin update payroll_periods set status='확정' where id=p; raise exception 'flag must be cleared'; exception when others then if sqlerrm not like '%protected payroll status%' then raise; end if; end;
  select count(*) into n from audit_logs where action='payroll_period_reopen' and detail->>'reason'='공제액 재계산'; assert n=1,'audit';
  raise notice 'reopen smoke OK';
end $$;
rollback;
