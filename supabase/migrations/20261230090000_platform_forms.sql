-- 서식자료실: 최고관리자가 올린 서식 파일을 로그인한 회원만 내려받음
create table if not exists public.platform_forms (
  id uuid primary key default gen_random_uuid(),
  form_no int,
  category text not null check (category in ('기관운영(설치·지정·폐업)','기관운영(일반운영)','기관운영(소방안전)','기관운영(종사자)','급여제공(입소 시)','급여제공(입소 중)','급여제공(퇴소 시)','기타')),
  title text not null check (char_length(title) between 1 and 150),
  description text,
  source text,
  file_path text not null,
  file_name text not null,
  file_size bigint,
  pages int,
  sort_order int not null default 0,
  is_published boolean not null default true,
  download_count int not null default 0,
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists platform_forms_cat_idx on public.platform_forms (category, sort_order, form_no);
alter table public.platform_forms enable row level security;
drop policy if exists platform_forms_read on public.platform_forms;
create policy platform_forms_read on public.platform_forms for select to authenticated
  using (is_published or public.is_platform_admin());
drop policy if exists platform_forms_admin_write on public.platform_forms;
create policy platform_forms_admin_write on public.platform_forms for all to authenticated
  using (public.is_platform_admin()) with check (public.is_platform_admin());

insert into storage.buckets (id, name, public, file_size_limit)
values ('platform-forms', 'platform-forms', false, 52428800)
on conflict (id) do nothing;
drop policy if exists platform_forms_file_read on storage.objects;
create policy platform_forms_file_read on storage.objects for select to authenticated
  using (bucket_id = 'platform-forms');
drop policy if exists platform_forms_file_insert on storage.objects;
create policy platform_forms_file_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'platform-forms' and public.is_platform_admin());
drop policy if exists platform_forms_file_update on storage.objects;
create policy platform_forms_file_update on storage.objects for update to authenticated
  using (bucket_id = 'platform-forms' and public.is_platform_admin());
drop policy if exists platform_forms_file_delete on storage.objects;
create policy platform_forms_file_delete on storage.objects for delete to authenticated
  using (bucket_id = 'platform-forms' and public.is_platform_admin());

-- 내려받은 횟수 (회원 누구나 +1만 가능)
create or replace function public.platform_form_downloaded(p_id uuid)
returns void language sql security definer set search_path = public as $$
  update public.platform_forms set download_count = download_count + 1
  where id = p_id and is_published and auth.uid() is not null;
$$;
revoke all on function public.platform_form_downloaded(uuid) from public, anon;
grant execute on function public.platform_form_downloaded(uuid) to authenticated;
