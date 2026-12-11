-- =====================================================================
--  급여대장 공제 자동계산: 직원별 소득세 원천징수 설정
--   - tax_family_count      : 공제대상가족 수(본인 포함, 1~20)
--   - tax_child_count       : 공제대상가족 중 8세 이상 20세 이하 자녀 수
--   - tax_withholding_ratio : 근로자가 선택한 원천징수 비율(80/100/120%)
--   - tax_reduction_rate    : 중소기업 취업자 소득세 감면율(0/50/70/90%)
--  사용법: Supabase [SQL Editor]에서 전체 실행. 여러 번 실행해도 안전.
-- =====================================================================
alter table public.employees add column if not exists tax_family_count smallint not null default 1;
alter table public.employees add column if not exists tax_child_count smallint not null default 0;
alter table public.employees add column if not exists tax_withholding_ratio smallint not null default 100;
alter table public.employees add column if not exists tax_reduction_rate smallint not null default 0;

alter table public.employees drop constraint if exists employees_tax_family_count_check;
alter table public.employees add constraint employees_tax_family_count_check check (tax_family_count between 1 and 20);
alter table public.employees drop constraint if exists employees_tax_child_count_check;
alter table public.employees add constraint employees_tax_child_count_check check (tax_child_count between 0 and 20 and tax_child_count < tax_family_count);
alter table public.employees drop constraint if exists employees_tax_withholding_ratio_check;
alter table public.employees add constraint employees_tax_withholding_ratio_check check (tax_withholding_ratio in (80, 100, 120));
alter table public.employees drop constraint if exists employees_tax_reduction_rate_check;
alter table public.employees add constraint employees_tax_reduction_rate_check check (tax_reduction_rate in (0, 50, 70, 90));
