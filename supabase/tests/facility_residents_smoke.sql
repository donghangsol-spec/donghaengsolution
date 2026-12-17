-- Local smoke test for supabase/migrations/20261217210000_facility_residents.sql (scratch DB only)
begin;
do $$
declare
  o uuid := gen_random_uuid(); o2 uuid := gen_random_uuid(); c uuid := gen_random_uuid(); c2 uuid := gen_random_uuid();
  own uuid := gen_random_uuid(); rev uuid := gen_random_uuid(); stf uuid := gen_random_uuid(); out_ uuid := gen_random_uuid();
  emp uuid := gen_random_uuid(); emp2 uuid := gen_random_uuid(); r uuid; r2 uuid; a uuid; p uuid; ev uuid; g uuid; n int;
begin
  insert into auth.users(id) values (own),(rev),(stf),(out_);
  insert into organizations(id,name) values (o,'o'),(o2,'o2');
  insert into organization_members(organization_id,user_id,role) values (o,own,'owner'),(o,rev,'reviewer'),(o,stf,'staff'),(o2,out_,'owner');
  insert into companies(id,organization_id,name) values (c,o,'요양원'),(c2,o2,'다른');
  insert into employees(id,company_id,name) values (emp,c,'간호사'),(emp2,c2,'남의직원');
  insert into recipients(company_id,name,care_setting,admission_type,room,admission_date) values (c,'가상입소자','시설','치매전담실','201','2026-12-01') returning id into r;
  insert into recipients(company_id,name) values (c2,'다른기관') returning id into r2;
  begin update recipients set care_setting='요양' where id=r; raise exception 'bad setting'; exception when check_violation then null; end;
  begin update recipients set discharge_date='2026-11-01' where id=r; raise exception 'bad discharge'; exception when check_violation then null; end;

  set local role authenticated;
  perform set_config('app.current_uid', stf::text, true);
  insert into care_assessments(company_id,recipient_id,kind,assessed_on,score,assessor_id,note) values (c,r,'욕창위험도','2026-12-01',16,emp,'민감메모') returning id into a;
  insert into resident_events(company_id,recipient_id,kind,start_at,status) values (c,r,'면회','2026-12-20 14:00+09','예정') returning id into ev;
  update resident_events set status='완료' where id=ev; get diagnostics n=row_count; assert n=1,'staff updates event';
  insert into facility_care_plans(company_id,recipient_id,plan_date) values (c,r,'2026-12-01') returning id into p;
  insert into recipient_grade_history(company_id,recipient_id,care_grade,copay_rate,start_date) values (c,r,'3등급',20,'2026-01-01') returning id into g;
  update facility_care_plans set guardian_signed=true where id=p; get diagnostics n=row_count; assert n=0,'staff cannot edit plan';
  update recipient_grade_history set copay_rate=15 where id=g; get diagnostics n=row_count; assert n=0,'staff cannot edit grade history';
  delete from care_assessments where id=a; get diagnostics n=row_count; assert n=0,'staff cannot delete assessment';
  begin insert into care_assessments(company_id,recipient_id,kind,assessed_on) values (c,r2,'욕구사정','2026-12-01'); raise exception 'cross recipient'; exception when others then if sqlerrm not like '%수급자가 이 사업장 소속이 아닙니다%' then raise; end if; end;
  begin insert into care_assessments(company_id,recipient_id,kind,assessed_on,assessor_id) values (c,r,'욕구사정','2026-12-01',emp2); raise exception 'cross assessor'; exception when others then if sqlerrm not like '%평가자가 이 사업장 직원이 아닙니다%' then raise; end if; end;
  begin insert into resident_events(company_id,recipient_id,kind,start_at,end_at) values (c,r,'외박','2026-12-10','2026-12-09'); raise exception 'period'; exception when check_violation then null; end;

  perform set_config('app.current_uid', rev::text, true);
  update facility_care_plans set guardian_signed=true, nhis_notified_on='2026-12-03' where id=p; get diagnostics n=row_count; assert n=1,'reviewer edits plan';
  delete from care_assessments where id=a; get diagnostics n=row_count; assert n=1,'reviewer deletes assessment';
  delete from facility_care_plans where id=p; get diagnostics n=row_count; assert n=0,'reviewer cannot delete plan';

  perform set_config('app.current_uid', out_::text, true);
  select count(*) into n from resident_events where company_id=c; assert n=0,'outsider sees nothing';
  select count(*) into n from care_assessments where company_id=c; assert n=0,'outsider sees nothing 2';
  begin insert into resident_events(company_id,recipient_id,kind,start_at) values (c,r,'면회',now()); raise exception 'outsider insert'; exception when others then if sqlerrm not like '%row-level security%' then raise; end if; end;

  perform set_config('app.current_uid', own::text, true);
  delete from facility_care_plans where id=p; get diagnostics n=row_count; assert n=1,'owner deletes plan';

  reset role;
  select count(*) into n from audit_logs where company_id=c and target_type in ('care_assessments','facility_care_plans','recipient_grade_history','resident_events'); assert n>=5,'audit rows '||n;
  select count(*) into n from audit_logs where company_id=c and detail::text like any(array['%민감메모%','%16%','%가상입소자%']); assert n=0,'no values in audit';
  select count(*) into n from audit_logs where company_id=c and target_type='resident_events'; assert n=0,'event edits not audited';
  raise notice 'facility smoke OK';
end $$;
rollback;
