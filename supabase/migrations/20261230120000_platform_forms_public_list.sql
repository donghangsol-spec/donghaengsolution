-- 복지커뮤니티 서식자료실: 서식 "목록"(제목·분류)은 로그인 전에도 보이게 합니다.
-- 파일 저장소(platform-forms)는 그대로 비공개라서, 내려받기는 여전히 로그인한 회원만 할 수 있습니다.
drop policy if exists platform_forms_public_list on public.platform_forms;
create policy platform_forms_public_list on public.platform_forms for select to anon
  using (is_published);
grant select on public.platform_forms to anon;
