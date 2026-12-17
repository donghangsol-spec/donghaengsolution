-- Local smoke test for supabase/migrations/20261218120000_homecare_plans.sql (scratch DB only)
begin;
do $$
declare
  o uuid := gen_random_uuid(); o2 uuid := gen_random_uuid(); c uuid := gen_random_uuid(); c2 uuid := gen_random_uuid();
  adm uuid := gen_random_uuid(); stf uuid := gen_random_uuid(); out_ uuid := gen_random_uuid();
  e1 uuid := gen_random_uuid(); ex uuid := gen_random_uuid(); r uuid; rx uuid; p1 uuid; p2 uuid; n int;
begin
  insert into auth.users(id) values (adm),(stf),(out_);
  insert into organizations(id,name) values (o,'o'),(o2,'o2');
  insert into organization_members(organization_id,user_id,role) values (o,adm,'admin'),(o,stf,'staff'),(o2,out_,'owner');
  insert into companies(id,organization_id,name) values (c,o,'재가'),(c2,o2,'다른');
  insert into employees(id,company_id,name) values (e1,c,'사회복지사'),(ex,c2,'남');
  insert into recipients(company_id,name) values (c,'가상') returning id into r;
  insert into recipients(company_id,name) values (c2,'남') returning id into rx;
  set local role authenticated;
  perform set_config('app.current_uid', stf::text, true);
  insert into homecare_plans(company_id,recipient_id,written_on,items,opinion,writer_id)
    values (c,r,'2026-12-01','[{"area":"신체활동지원","goal":"민감메모"}]','{"function":"양호"}',e1) returning id into p1;
  begin update homecare_plans set nhis_notified_on='2026-12-02' where id=p1; raise exception 'consent'; exception when check_violation then null; end;
  update homecare_plans set consent_by='보호자', consent_method='대면 확인서명', consent_on='2026-12-02', nhis_notified_on='2026-12-02' where id=p1;
  begin update homecare_plans set opinion='{"function":"수정"}' where id=p1; raise exception 'locked'; exception when others then if sqlerrm not like '%통보한 계획서%' then raise; end if; end;
  insert into homecare_plans(company_id,recipient_id,written_on,replaces_id,rewrite_reason) values (c,r,'2026-12-10',p1,'기능상태 변화') returning id into p2;
  begin insert into homecare_plans(company_id,recipient_id,written_on) values (c,rx,'2026-12-10'); raise exception 'cross'; exception when others then if sqlerrm not like '%소속이 아닙니다%' then raise; end if; end;
  begin insert into homecare_plans(company_id,recipient_id,written_on,confirmer_id) values (c,r,'2026-12-10',ex); raise exception 'conf'; exception when others then if sqlerrm not like '%총괄확인자%' then raise; end if; end;
  begin insert into homecare_plans(company_id,recipient_id,written_on,opinion) values (c,r,'2026-12-10','{"x":"400101-2345678"}'); raise exception 'rrn'; exception when others then if sqlerrm not like '%주민등록번호%' then raise; end if; end;
  begin insert into homecare_plans(company_id,recipient_id,written_on,items) values (c,r,'2026-12-10','{}'); raise exception 'items'; exception when check_violation then null; end;
  delete from homecare_plans where id=p2; get diagnostics n=row_count; assert n=0,'staff no delete';
  update recipients set lti_plan_issued_on='2026-12-05' where id=r; get diagnostics n=row_count; assert n=0,'staff cannot edit recipient';
  perform set_config('app.current_uid', out_::text, true);
  select count(*) into n from homecare_plans where company_id=c; assert n=0,'outsider';
  perform set_config('app.current_uid', adm::text, true);
  update recipients set lti_plan_issued_on='2026-12-05' where id=r; get diagnostics n=row_count; assert n=1,'admin sets lti date';
  delete from homecare_plans where id=p1; get diagnostics n=row_count; assert n=0,'notified not deletable';
  delete from homecare_plans where id=p2; get diagnostics n=row_count; assert n=1,'draft deletable';
  reset role;
  select count(*) into n from audit_logs where company_id=c and target_type='homecare_plans' and detail::text='{}'; assert n=2,'audit '||n;
  raise notice 'homecare plans smoke OK';
end $$;
rollback;
