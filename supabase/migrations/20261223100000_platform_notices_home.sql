-- 공지를 홈페이지(로그인 전) 방문자에게도 보여주는 선택 항목
alter table public.platform_notices add column if not exists show_on_home boolean not null default false;
grant select on public.platform_notices to anon;
drop policy if exists platform_notices_home_read on public.platform_notices;
create policy platform_notices_home_read on public.platform_notices for select to anon
  using (show_on_home and is_published and starts_on <= current_date and (ends_on is null or ends_on >= current_date));
-- 홈페이지에 공개한 공지의 첨부파일만 방문자가 열 수 있음
drop policy if exists platform_notices_home_file_read on storage.objects;
create policy platform_notices_home_file_read on storage.objects for select to anon
  using (bucket_id = 'platform-notices' and exists (
    select 1 from public.platform_notices n
    where n.file_path = storage.objects.name and n.show_on_home and n.is_published
      and n.starts_on <= current_date and (n.ends_on is null or n.ends_on >= current_date)));
