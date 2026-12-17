-- Local smoke test for supabase/migrations/20261218100000_resident_care_records.sql (scratch DB only)
begin;
do $$
declare
  o uuid := gen_random_uuid(); o2 uuid := gen_random_uuid(); c uuid := gen_random_uuid(); c2 uuid := gen_random_uuid();
  rev uuid := gen_random_uuid(); stf uuid := gen_random_uuid(); out_ uuid := gen_random_uuid();
  e1 uuid := gen_random_uuid(); r1 uuid; r2 uuid; rx uuid; id1 uuid; n int;
begin
  insert into auth.users(id) values (rev),(stf),(out_);
  insert into organizations(id,name) values (o,'o'),(o2,'o2');
  insert into organization_members(organization_id,user_id,role) values (o,rev,'reviewer'),(o,stf,'staff'),(o2,out_,'owner');
  insert into companies(id,organization_id,name) values (c,o,'요양원'),(c2,o2,'다른');
  insert into employees(id,company_id,name) values (e1,c,'간호사');
  insert into recipients(company_id,name,care_setting,admission_date) values (c,'가','시설','2026-11-01') returning id into r1;
  insert into recipients(company_id,name,care_setting,admission_date) values (c,'나','시설','2026-11-01') returning id into r2;
  insert into recipients(company_id,name) values (c2,'남') returning id into rx;
  set local role authenticated;
  perform set_config('app.current_uid', stf::text, true);
  insert into resident_care_records(company_id,template_key,record_date,data,writer_id) values (c,'nursing_daily','2026-12-10','{"fields":{"handover":"민감메모"}}',e1);
  insert into resident_care_records(company_id,recipient_id,template_key,record_date,record_time,data) values (c,r1,'ulcer_obs','2026-12-10','09:30','{"fields":{"stage":"2단계"}}') returning id into id1;
  insert into resident_care_records(company_id,template_key,record_date,participants) values (c,'program_log','2026-12-10',array[r1,r2]);
  begin insert into resident_care_records(company_id,recipient_id,template_key,record_date) values (c,rx,'consult','2026-12-10'); raise exception 'cross r'; exception when others then if sqlerrm not like '%소속이 아닙니다%' then raise; end if; end;
  begin insert into resident_care_records(company_id,template_key,record_date,participants) values (c,'program_log','2026-12-10',array[r1,rx]); raise exception 'cross p'; exception when others then if sqlerrm not like '%참여자%' then raise; end if; end;
  begin insert into resident_care_records(company_id,template_key,record_date,record_time) values (c,'emergency','2026-12-10','9시'); raise exception 'time'; exception when check_violation then null; end;
  begin insert into resident_care_records(company_id,template_key,record_date,data) values (c,'consult','2026-12-10','{"m":"400101-2345678"}'); raise exception 'rrn'; exception when others then if sqlerrm not like '%주민등록번호%' then raise; end if; end;
  delete from resident_care_records where id=id1; get diagnostics n=row_count; assert n=0,'staff no delete';
  perform set_config('app.current_uid', out_::text, true);
  select count(*) into n from resident_care_records where company_id=c; assert n=0,'outsider';
  perform set_config('app.current_uid', rev::text, true);
  delete from resident_care_records where id=id1; get diagnostics n=row_count; assert n=1,'reviewer delete';
  reset role;
  select count(*) into n from audit_logs where company_id=c and target_type='resident_care_records' and detail::text not like '%민감%' and detail::text not like '%2단계%'; assert n=1,'audit';
  raise notice 'care records smoke OK';
end $$;
rollback;
