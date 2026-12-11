-- =====================================================================
--  급여대장 확정 취소 (확정 → 초안)
--   - 소유자·관리자만 가능, 사유 필수(2~200자)
--   - '신고반영' 상태는 되돌릴 수 없음(이미 신고된 자료)
--   - 감사로그에 이전 확정자·확정시각·사유를 남김
--  사용법: Supabase [SQL Editor]에서 전체 실행. 여러 번 실행해도 안전.
-- =====================================================================
create or replace function public.reopen_payroll_period(p_period_id uuid, p_reason text)
returns public.payroll_periods
language plpgsql
security definer
set search_path = public, private
as $$
declare
  v_period public.payroll_periods;
  v_org uuid;
  v_reason text := btrim(coalesce(p_reason, ''));
begin
  if auth.uid() is null then raise exception 'authentication required'; end if;
  select * into v_period from public.payroll_periods where id = p_period_id for update;
  if v_period.id is null then raise exception 'payroll period not found'; end if;
  select organization_id into v_org from public.companies where id = v_period.company_id;
  if not private.has_org_role(v_org, array['owner','admin']) then
    raise exception '급여대장 확정 취소는 소유자·관리자만 할 수 있습니다.';
  end if;
  if v_period.status = '신고반영' then
    raise exception '신고에 반영된 급여대장은 확정 취소할 수 없습니다.';
  end if;
  if v_period.status <> '확정' then
    raise exception '확정된 급여대장이 아닙니다.';
  end if;
  if char_length(v_reason) < 2 or char_length(v_reason) > 200 then
    raise exception '확정 취소 사유를 2~200자로 적어 주세요.';
  end if;

  insert into public.audit_logs(organization_id, company_id, actor_user_id, action, target_type, target_id, detail)
  values (v_org, v_period.company_id, auth.uid(), 'payroll_period_reopen', 'payroll_periods', v_period.id::text,
          jsonb_build_object('period_month', v_period.period_month, 'previous_confirmed_by', v_period.confirmed_by,
                             'previous_confirmed_at', v_period.confirmed_at, 'reason', v_reason));

  perform set_config('app.payroll_status_authorized', '1', true);
  update public.payroll_periods
     set status = '초안', confirmed_by = null, confirmed_at = null, updated_at = now()
   where id = p_period_id
  returning * into v_period;
  perform set_config('app.payroll_status_authorized', '', true);
  return v_period;
end;
$$;
revoke all on function public.reopen_payroll_period(uuid, text) from public, anon;
grant execute on function public.reopen_payroll_period(uuid, text) to authenticated;
