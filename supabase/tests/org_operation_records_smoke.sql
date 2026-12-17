-- Local smoke test for supabase/migrations/20261218090000_org_operation_records.sql (scratch DB only)
begin;
do $$
declare
  o uuid := gen_random_uuid(); o2 uuid := gen_random_uuid(); c uuid := gen_random_uuid(); c2 uuid := gen_random_uuid();
  rev uuid := gen_random_uuid(); stf uuid := gen_random_uuid(); out_ uuid := gen_random_uuid();
  e1 uuid := gen_random_uuid(); e2 uuid := gen_random_uuid(); ex uuid := gen_random_uuid(); id1 uuid; n int;
begin
  insert into auth.users(id) values (rev),(stf),(out_);
  insert into organizations(id,name) values (o,'o'),(o2,'o2');
  insert into organization_members(organization_id,user_id,role) values (o,rev,'reviewer'),(o,stf,'staff'),(o2,out_,'owner');
  insert into companies(id,organization_id,name) values (c,o,'요양원'),(c2,o2,'다른');
  insert into employees(id,company_id,name) values (e1,c,'가'),(e2,c,'나'),(ex,c2,'남');
  set local role authenticated;
  perform set_config('app.current_uid', stf::text, true);
  insert into org_operation_records(company_id,template_key,record_date,data,attendees,writer_id)
    values (c,'fire_check','2026-12-10','{"items":{"a":"O"},"note":"민감메모"}',array[e1,e2],e1) returning id into id1;
  update org_operation_records set data='{"items":{"a":"X"}}' where id=id1; get diagnostics n=row_count; assert n=1,'staff edits';
  begin insert into org_operation_records(company_id,template_key,record_date) values (c,'Bad Key!','2026-12-10'); raise exception 'key'; exception when check_violation then null; end;
  begin insert into org_operation_records(company_id,template_key,record_date,attendees) values (c,'staff_meeting','2026-12-10',array[ex]); raise exception 'att'; exception when others then if sqlerrm not like '%참석자%' then raise; end if; end;
  begin insert into org_operation_records(company_id,template_key,record_date,data) values (c,'complaint','2026-12-10','{"memo":"900101-1234567"}'); raise exception 'rrn'; exception when others then if sqlerrm not like '%주민등록번호%' then raise; end if; end;
  begin insert into org_operation_records(company_id,template_key,record_date,data) values (c,'x1','2026-12-10','[1]'); raise exception 'arr'; exception when check_violation then null; end;
  begin update org_operation_records set template_key='other' where id=id1; raise exception 'tk'; exception when others then if sqlerrm not like '%바꿀 수 없습니다%' then raise; end if; end;
  delete from org_operation_records where id=id1; get diagnostics n=row_count; assert n=0,'staff cannot delete';
  perform set_config('app.current_uid', out_::text, true);
  select count(*) into n from org_operation_records where company_id=c; assert n=0,'outsider';
  perform set_config('app.current_uid', rev::text, true);
  delete from org_operation_records where id=id1; get diagnostics n=row_count; assert n=1,'reviewer deletes';
  reset role;
  select count(*) into n from audit_logs where company_id=c and target_type='org_operation_records' and detail::text not like '%민감메모%'; assert n=1,'audit';
  raise notice 'org records smoke OK';
end $$;
rollback;
