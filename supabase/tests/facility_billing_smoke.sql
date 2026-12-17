-- Local smoke test for supabase/migrations/20261217230000_facility_billing.sql (scratch DB only)
begin;
do $$
declare
  o uuid := gen_random_uuid(); o2 uuid := gen_random_uuid(); c uuid := gen_random_uuid(); c2 uuid := gen_random_uuid();
  adm uuid := gen_random_uuid(); rev uuid := gen_random_uuid(); stf uuid := gen_random_uuid(); out_ uuid := gen_random_uuid();
  r uuid; r2 uuid; b uuid; p uuid; n int;
begin
  insert into auth.users(id) values (adm),(rev),(stf),(out_);
  insert into organizations(id,name) values (o,'o'),(o2,'o2');
  insert into organization_members(organization_id,user_id,role) values (o,adm,'admin'),(o,rev,'reviewer'),(o,stf,'staff'),(o2,out_,'owner');
  insert into companies(id,organization_id,name) values (c,o,'요양원'),(c2,o2,'다른');
  insert into recipients(company_id,name,care_setting,admission_date) values (c,'가상입소자','시설','2026-11-01') returning id into r;
  insert into recipients(company_id,name) values (c2,'다른기관') returning id into r2;
  set local role authenticated;

  perform set_config('app.current_uid', rev::text, true);
  begin insert into facility_fee_settings(company_id,year,grade1,grade2,grade3_5) values (c,2026,93070,86340,81540); raise exception 'reviewer settings'; exception when insufficient_privilege then null; end;
  perform set_config('app.current_uid', adm::text, true);
  insert into facility_fee_settings(company_id,year,grade1,grade2,grade3_5,meal_per_meal,snack_per_day) values (c,2026,93070,86340,81540,3000,1500);

  perform set_config('app.current_uid', stf::text, true);
  begin insert into facility_bills(company_id,recipient_id,ym) values (c,r,'2026-12'); raise exception 'staff bill'; exception when insufficient_privilege then null; end;

  perform set_config('app.current_uid', rev::text, true);
  insert into facility_bills(company_id,recipient_id,ym,care_grade,daily_rate,copay_rate,full_days,half_days,care_total,copay_amount,nhis_amount,meal_count,meal_amount,snack_days,snack_amount,total_due)
    values (c,r,'2026-12','2등급',86340,20,28,3,2546985,509390,2037595,84,252000,28,42000,803390) returning id into b;
  begin insert into facility_bills(company_id,recipient_id,ym,care_total,copay_amount,nhis_amount,total_due) values (c,r,'2026-11',100,10,10,10); raise exception 'split'; exception when check_violation then null; end;
  begin insert into facility_bills(company_id,recipient_id,ym,care_total,copay_amount,nhis_amount,total_due) values (c,r,'2026-10',100,20,80,999); raise exception 'total'; exception when check_violation then null; end;
  begin insert into facility_bills(company_id,recipient_id,ym) values (c,r2,'2026-12'); raise exception 'cross'; exception when others then if sqlerrm not like '%소속이 아닙니다%' then raise; end if; end;
  begin insert into facility_bills(company_id,recipient_id,ym) values (c,r,'2026-13'); raise exception 'ym'; exception when check_violation then null; end;

  update facility_bills set status='확정' where id=b;
  begin update facility_bills set other_amount=1000, total_due=total_due+1000 where id=b; raise exception 'locked'; exception when others then if sqlerrm not like '%확정된 명세서%' then raise; end if; end;
  begin update facility_bills set status='작성' where id=b; raise exception 'rev reopen'; exception when insufficient_privilege then null; end;

  insert into facility_bill_payments(company_id,bill_id,paid_on,amount,method) values (c,b,'2026-12-20',500000,'계좌이체') returning id into p;
  insert into facility_bill_payments(company_id,bill_id,paid_on,amount,method) values (c,b,'2026-12-21',303390,'카드');
  begin update facility_bill_payments set amount=1 where id=p; raise exception 'pay upd'; exception when others then if sqlerrm not like '%고칠 수 없습니다%' and sqlstate <> '42501' then raise; end if; end;
  delete from facility_bill_payments where id=p; get diagnostics n=row_count; assert n=0,'reviewer cannot delete payment';
  begin insert into facility_bill_payments(company_id,bill_id,paid_on,amount) values (c,b,'2026-12-21',0); raise exception 'zero'; exception when check_violation then null; end;

  perform set_config('app.current_uid', adm::text, true);
  begin update facility_bills set status='작성', other_amount=5, total_due=total_due+5 where id=b; raise exception 'mixed'; exception when others then if sqlerrm not like '%따로%' then raise; end if; end;
  update facility_bills set status='작성' where id=b; get diagnostics n=row_count; assert n=1,'admin reopens';
  delete from facility_bill_payments where id=p; get diagnostics n=row_count; assert n=1,'admin deletes payment';

  perform set_config('app.current_uid', out_::text, true);
  select count(*) into n from facility_bills where company_id=c; assert n=0,'outsider bills';
  select count(*) into n from facility_bill_payments where company_id=c; assert n=0,'outsider payments';
  select count(*) into n from facility_fee_settings where company_id=c; assert n=0,'outsider settings';

  reset role;
  select count(*) into n from audit_logs where company_id=c and target_type='facility_bills'; assert n=5, 'audit count '||n;  -- confirm, reopen, pay x2, pay delete
  select count(*) into n from audit_logs where company_id=c and target_type='facility_bills' and detail::text <> '{}'; assert n=0,'no values in audit';
  raise notice 'billing smoke OK';
end $$;
rollback;
