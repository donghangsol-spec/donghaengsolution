-- Local smoke test for supabase/migrations/20261217220000_facility_daily_records.sql (scratch DB only)
begin;
do $$
declare
  o uuid := gen_random_uuid(); o2 uuid := gen_random_uuid(); c uuid := gen_random_uuid(); c2 uuid := gen_random_uuid();
  rev uuid := gen_random_uuid(); stf uuid := gen_random_uuid(); out_ uuid := gen_random_uuid();
  emp uuid := gen_random_uuid(); nurse uuid := gen_random_uuid(); emp2 uuid := gen_random_uuid(); r uuid; r2 uuid; d uuid; n int;
begin
  insert into auth.users(id) values (rev),(stf),(out_);
  insert into organizations(id,name) values (o,'o'),(o2,'o2');
  insert into organization_members(organization_id,user_id,role) values (o,rev,'reviewer'),(o,stf,'staff'),(o2,out_,'owner');
  insert into companies(id,organization_id,name) values (c,o,'요양원'),(c2,o2,'다른');
  insert into employees(id,company_id,name) values (emp,c,'요양보호사'),(nurse,c,'간호사'),(emp2,c2,'남의직원');
  insert into recipients(company_id,name,care_setting,admission_date) values (c,'가상입소자','시설','2026-12-01') returning id into r;
  insert into recipients(company_id,name) values (c2,'다른기관') returning id into r2;

  set local role authenticated;
  perform set_config('app.current_uid', stf::text, true);
  insert into facility_daily_records(company_id,recipient_id,record_date,personal_care,meal_breakfast,urine_count,stool_count,physical_writers,bp_systolic,bp_diastolic,temperature,nurse_id,medication_given,medication_six_rights,physical_note)
    values (c,r,'2026-12-10',true,'밥/전량',8,1,array[emp],125,70,36.5,nurse,true,true,'민감메모') returning id into d;
  update facility_daily_records set urine_count=9 where id=d; get diagnostics n=row_count; assert n=1,'staff edits record';
  begin insert into facility_daily_records(company_id,recipient_id,record_date) values (c,r,'2026-12-10'); raise exception 'dup'; exception when unique_violation then null; end;
  begin insert into facility_daily_records(company_id,recipient_id,record_date) values (c,r,current_date+3); raise exception 'future'; exception when others then if sqlerrm not like '%앞으로의 날짜%' then raise; end if; end;
  begin insert into facility_daily_records(company_id,recipient_id,record_date) values (c,r2,'2026-12-10'); raise exception 'cross r'; exception when others then if sqlerrm not like '%소속이 아닙니다%' then raise; end if; end;
  begin insert into facility_daily_records(company_id,recipient_id,record_date,physical_writers) values (c,r,'2026-12-11',array[emp2]); raise exception 'cross w'; exception when others then if sqlerrm not like '%작성자가 이 사업장 직원이 아닙니다%' then raise; end if; end;
  begin insert into facility_daily_records(company_id,recipient_id,record_date,medication_six_rights) values (c,r,'2026-12-12',true); raise exception 'six'; exception when check_violation then null; end;
  begin insert into facility_daily_records(company_id,recipient_id,record_date,bp_systolic) values (c,r,'2026-12-13',400); raise exception 'bp'; exception when check_violation then null; end;
  begin update facility_daily_records set record_date='2026-12-09' where id=d; raise exception 'date change'; exception when others then if sqlerrm not like '%바꿀 수 없습니다%' then raise; end if; end;
  delete from facility_daily_records where id=d; get diagnostics n=row_count; assert n=0,'staff cannot delete';

  perform set_config('app.current_uid', out_::text, true);
  select count(*) into n from facility_daily_records where company_id=c; assert n=0,'outsider sees nothing';

  perform set_config('app.current_uid', rev::text, true);
  delete from facility_daily_records where id=d; get diagnostics n=row_count; assert n=1,'reviewer deletes';

  reset role;
  select count(*) into n from audit_logs where company_id=c and target_type='facility_daily_records'; assert n=1,'one delete audit';
  select count(*) into n from audit_logs where company_id=c and detail::text like any(array['%민감메모%','%가상입소자%','%125%']); assert n=0,'no values in audit';
  raise notice 'daily records smoke OK';
end $$;
rollback;
