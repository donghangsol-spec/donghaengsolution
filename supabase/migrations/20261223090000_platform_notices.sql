-- 최고관리자가 올리는 공지·팝업·자료실 소식
create table if not exists public.platform_notices (
  id uuid primary key default gen_random_uuid(),
  category text not null default '공지' check (category in ('공지','업데이트','자료실','점검')),
  title text not null check (char_length(title) between 1 and 120),
  body text not null default '',
  link_url text,
  link_label text,
  file_path text,
  file_name text,
  is_popup boolean not null default true,
  is_published boolean not null default true,
  is_pinned boolean not null default false,
  starts_on date not null default current_date,
  ends_on date,
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_on is null or ends_on >= starts_on),
  check (link_url is null or link_url ~* '^https?://')
);
create index if not exists platform_notices_pub_idx on public.platform_notices (is_published, starts_on desc);
alter table public.platform_notices enable row level security;

drop policy if exists platform_notices_read on public.platform_notices;
create policy platform_notices_read on public.platform_notices for select to authenticated
  using ((is_published and starts_on <= current_date) or public.is_platform_admin());
drop policy if exists platform_notices_admin_write on public.platform_notices;
create policy platform_notices_admin_write on public.platform_notices for all to authenticated
  using (public.is_platform_admin()) with check (public.is_platform_admin());

-- 첨부파일(PDF·이미지 등) 보관함: 로그인한 사용자는 내려받기, 최고관리자만 올리기·지우기
insert into storage.buckets (id, name, public, file_size_limit)
values ('platform-notices', 'platform-notices', false, 20971520)
on conflict (id) do nothing;
drop policy if exists platform_notices_file_read on storage.objects;
create policy platform_notices_file_read on storage.objects for select to authenticated
  using (bucket_id = 'platform-notices');
drop policy if exists platform_notices_file_insert on storage.objects;
create policy platform_notices_file_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'platform-notices' and public.is_platform_admin());
drop policy if exists platform_notices_file_delete on storage.objects;
create policy platform_notices_file_delete on storage.objects for delete to authenticated
  using (bucket_id = 'platform-notices' and public.is_platform_admin());
