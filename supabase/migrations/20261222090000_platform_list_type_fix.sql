-- 최고관리자 목록 함수: auth.users.email 등 글자 형식(varchar)이 결과 형식(text)과 달라
-- "structure of query does not match function result type" 오류가 나던 문제 수정.
-- 여러 번 실행해도 안전합니다.
create or replace function public.platform_list_signups(p_status text default null)
returns table (
  id uuid, user_id uuid, email text, email_confirmed boolean,
  business_registration_number text, requested_company_name text, contact_phone text,
  status text, matched_company_id uuid, reject_reason text, created_at timestamptz
)
language plpgsql stable security definer set search_path = public
as $$
begin
  if not public.is_platform_admin() then
    raise exception '최고관리자만 가입 신청 목록을 볼 수 있습니다.';
  end if;
  return query
    select r.id, r.user_id, u.email::text, (u.email_confirmed_at is not null),
           r.business_registration_number::text, r.requested_company_name::text, r.contact_phone::text,
           r.status::text, r.matched_company_id, r.reject_reason::text, r.created_at
    from public.signup_requests r
    join auth.users u on u.id = r.user_id
    where p_status is null or p_status = '' or r.status = p_status
    order by r.created_at asc;
end;
$$;
revoke all on function public.platform_list_signups(text) from public, anon;
grant execute on function public.platform_list_signups(text) to authenticated;

create or replace function public.platform_list_companies(p_search text default null)
returns table (
  id uuid, organization_id uuid, organization_name text, name text,
  business_registration_number text, account_type text, company_type text, is_active boolean
)
language plpgsql stable security definer set search_path = public
as $$
begin
  if not public.is_platform_admin() then
    raise exception '최고관리자만 전체 사업장 목록을 볼 수 있습니다.';
  end if;
  return query
    select c.id, c.organization_id, o.name::text, c.name::text, c.business_registration_number::text,
           c.account_type::text, c.company_type::text, c.is_active
    from public.companies c
    join public.organizations o on o.id = c.organization_id
    where p_search is null or btrim(p_search) = ''
       or c.name ilike '%' || p_search || '%'
       or o.name ilike '%' || p_search || '%'
       or (public.brn_digits(p_search) <> '' and public.brn_digits(c.business_registration_number) = public.brn_digits(p_search))
    order by o.name, c.name;
end;
$$;
revoke all on function public.platform_list_companies(text) from public, anon;
grant execute on function public.platform_list_companies(text) to authenticated;

notify pgrst, 'reload schema';
