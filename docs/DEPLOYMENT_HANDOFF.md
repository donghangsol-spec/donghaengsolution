# 동행솔루션 배포 인계서

기준: PR #5 · 내부 MVP 검증용

## 출시 판단

| 범위 | 상태 | 운영 원칙 |
|---|---|---|
| Vercel Preview와 내부 MVP 검증 | READY | 테스트 계정과 비식별·가상 데이터만 사용 |
| Supabase Auth/DB와 Resend Magic Link | READY | owner/staff 권한 회귀시험 후 사용 |
| 실제 고객 개인정보 입력 | KEEP BLOCKED | Issue #2의 P0 완료 전 금지 |
| 공단·EDI·홈택스 등 실제 신고 | KEEP BLOCKED | 공동인증서·매크로 신고 게이트 완료 전 금지 |

## 배포 전 운영자 설정

1. Vercel의 Preview와 Production 환경에 `SUPABASE_URL`, `SUPABASE_ANON_KEY`를 등록한다.
2. Vercel 대표 도메인을 연결하고 `/`, `/next`, `/payroll`, `/index`, `/api/config.js`를 확인한다.
3. Supabase Auth의 Site URL과 Redirect URLs에 실제 운영 도메인과 필요한 Preview 도메인을 등록한다.
4. Supabase Custom SMTP가 Resend의 검증된 `donghangsolution.co.kr` 발신주소를 사용하는지 확인한다.
5. 실제 비밀값, service-role key, 공동인증서 또는 비밀번호를 GitHub와 브라우저 코드에 넣지 않는다.

### 가입 승인 체계 (2026-10-01 전환) — 배포마다 반드시 확인

`onboard-owner`(로그인 시 1인 조직 자동생성)는 완전히 폐지되었다. 지금부터는
"가입 신청 → 최고관리자 승인 → 사업장 연결" 순서로만 사업장이 생긴다.

1. Supabase [SQL Editor]에서 `supabase/migrations/20261001090000_platform_admin_signup_approval.sql`을
   아직 실행하지 않았다면 전체 실행한다. (이미 실행했다면 다시 실행해도 안전하다 — 모두
   `create or replace`/`if not exists`로 작성됨.)
2. 같은 SQL Editor에서, 대표님(또는 최고관리자로 쓸) 계정을 `platform_admins`에 등록한다
   (파일 맨 아래 주석의 1줄 INSERT, 이메일만 바꿔서 실행).
3. `onboard-owner` Edge Function은 더 이상 호출되지 않지만, 혹시 남아있다면 그대로 두어도
   무방하다 — DB 함수(`onboard_owner_internal`)가 호출 시 바로 에러를 던지도록 막혀 있다.
4. 새 공개 페이지 `/signup.html`(가입 신청)과 `/admin.html`(최고관리자 콘솔)이 배포됐는지
   확인한다.

## 배포 및 확인

1. PR Preview가 Ready인지 확인한다.
2. `/signup.html`에서 테스트 계정으로 가입 신청 → 이메일 인증 → 로그인 시 "승인 대기" 화면이
   뜨는지 확인한다 (사업장에 연결되기 전에는 업무 화면에 들어가지지 않아야 한다).
3. 최고관리자 계정으로 `/admin.html`에 로그인해 방금 만든 신청을 기존 사업장에 연결(또는
   새 사업장 생성)하고, 반려 흐름도 한 번 시험한다.
4. 승인된 테스트 계정으로 다시 로그인해 업무 화면(사업장·직원·급여·4대보험)이 정상적으로
   열리는지 확인한다.
5. staff 권한 Magic Link 로그인을 시험하고, 사업장·직원 생성, 급여 초안·검증·확정, 4대보험
   요청·검증·승인을 시험한다.
6. staff의 급여 확정과 보험 승인이 차단되는지 확인한다.
7. 승인된 보험 요청과 확정 급여의 수정이 차단되는지 확인한다.
8. 최고관리자가 아닌 계정으로 `/admin.html`에 로그인했을 때 "권한 없음" 화면만 보이고
   가입 신청 목록이 보이지 않는지 확인한다.
9. 테스트 데이터가 실제 고객정보가 아님을 확인한 뒤 PR을 병합한다.
10. `main` Production 배포에서 같은 시험을 반복하고 커밋 SHA, URL, 시험자, 결과를 기록한다.

## 즉시 중지 조건

- `/api/config.js`가 503이거나 공개 설정이 비어 있음
- Magic Link가 도착하지 않거나 다른 도메인으로 리디렉션됨
- 조직·사업장 간 데이터가 교차 노출됨
- staff가 승인 또는 확정을 수행할 수 있음
- 최고관리자 승인 없이 가입만으로 사업장이 생기거나 연결됨 (자동 온보딩 경로 재발)
- 최고관리자가 아닌 계정이 `/admin.html`의 가입 신청 목록·전체 사업장 목록을 볼 수 있음
- 공동인증서·비밀번호·민감번호 원문이 브라우저나 Supabase에 저장됨
- 실제 기관 제출 경로가 활성화됨

## 차단 해제 조건

실제 고객정보는 Issue #2의 P0를 모두 완료한 뒤 별도 승인한다. 실제 기관 신고는 PR #4 보안 리뷰, trusted Windows worker, KMS/HSM, 승인 기관 채널, 샌드박스 접수번호·payload hash E2E, 실패 재처리와 비상 중지 검증을 모두 완료한 뒤 production feature flag를 별도 승인한다.

GitHub Pages 자동배포는 중단하며 Vercel만 공식 배포 경로로 사용한다.

## 수급자·종사자·일정관리 (2026-12-10)

NEXT의 [수급자] [종사자] [일정관리] 메뉴는 아래 SQL을 적용해야 동작한다. 적용 전에는 화면에 "데이터베이스 준비가 필요합니다" 안내만 나온다.

1. Supabase [SQL Editor] → New query → `supabase/migrations/20261210110000_care_recipients_schedules.sql` 전체 붙여넣고 Run (여러 번 실행해도 안전).
2. 확인: `select count(*) from public.recipients;` 가 오류 없이 0을 돌려주면 된다.
3. (선택) 스크래치 DB에서 `supabase/tests/care_schedules_smoke.sql` 로 권한 규칙을 점검할 수 있다.

추가되는 것: `recipients`, `care_schedules` 표, `employees.job_type`·`employees.phone` 칸, 같은 사업장끼리만 연결되도록 하는 검사, 감사로그(이름·주소 등 값은 남기지 않음). 주민등록번호·진단명은 저장하지 않는다.

## 급여 공제 자동계산 (2026-12-11)

급여대장의 [4대보험·소득세 자동계산]은 DB 적용 없이도 동작한다(모든 직원을 공제가족 본인 1명으로 계산).
직원별 공제가족·자녀·징수비율·감면율을 쓰려면 `supabase/migrations/20261211150000_employee_withholding_settings.sql`을 SQL Editor에서 실행한다(재실행 안전).

- 소득세: `assets/income-tax-table-2026.js` (국세청 근로소득 간이세액표 2026.3.1 시행 엑셀 변환). 표가 개정되면 새 엑셀로 다시 변환한다.
- 4대보험 요율: `assets/withholding.js`의 `RATES`, `PENSION_LIMITS`. 2027년 고용보험 근로자 1.0% 인상안 확정 시 `RATES[2027].employment`를 0.010으로 바꾼다. 2027년 7월 국민연금 상·하한 고시 후 `PENSION_LIMITS`에 추가한다.

## 업무일지를 세무 사이트 안으로 이동 (2026-12-14)

- 업무일지(복지사랑·요양사랑) 원본을 `worklog/`에 넣었다 (Netlify Drop 2026-10-19 업데이트본 기준). 주소: `https://donghangsolution.co.kr/worklog`
- 두 앱 모두 Supabase `rcyqwyrzpqbqhyurwhpy`를 쓰므로, 같은 주소(origin)에 두면 로그인 정보를 그대로 함께 쓴다. 별도 SSO 토큰 전달은 하지 않는다.
- 각 HTML에 `<base href="/worklog/">`를 넣어 `cleanUrls`/`trailingSlash:false`에서도 상대 경로가 맞게 한다.
- 비밀번호 재설정 메일 주소: `/worklog/reset-password.html`. Supabase Auth → URL Configuration → Redirect URLs에 `https://donghangsolution.co.kr/worklog/reset-password*`가 허용되어 있어야 한다.
- Edge Function `parse-care-plan-doc`가 Origin을 검사한다면 `https://donghangsolution.co.kr`을 허용 목록에 추가해야 한다.
- 예전 Netlify 사이트는 당분간 그대로 두며, 사이트 안 링크는 모두 `/worklog`로 바꿨다. `assets/worklog-sso.js`는 남은 옛 링크를 `/worklog`로 돌리기만 한다(토큰 전달 없음).

## 요양원(시설급여) 1단계 — 2026-12-17
- NEXT 메뉴 `요양원 현황`, `입소자 관리카드` 추가 (assets/facility.js, assets/facility-ui.js).
- DB: `supabase/migrations/20261217210000_facility_residents.sql` — recipients에 시설 컬럼(care_setting, admission_type, room, admission_date, discharge_date, discharge_reason) 추가, 표 4개(recipient_grade_history, resident_events, care_assessments, facility_care_plans) 생성. 운영 프로젝트 rcyqwyrzpqbqhyurwhpy에 수동 적용.
- 예정일 규칙: 입소일까지 초기 평가, 이후 반기. 욕창위험도 18점 이하면 분기. 급여제공계획 반기 재수립, 평가 예정 180/360일. 등급 만료 90일 전부터 표시.
- 재가 [수급자] 화면은 care_setting='시설'을 숨김.
- 다음 단계: 2단계 일상 급여기록지(식사·목욕·배설·투약·프로그램)와 미입력 현황, 3단계 요양비·본인부담금.

## 요양원(시설급여) 2단계 — 급여제공기록지 — 2026-12-17
- NEXT 메뉴 `급여기록지` (assets/facility-records.js, assets/facility-records-ui.js): 날짜별 입력, 미입력 현황(월간 입소자×날짜), 별지 제16호서식(시설급여) A4 출력(3일/장 + 별지 특이사항 + 유의사항).
- DB: `supabase/migrations/20261217220000_facility_daily_records.sql` — facility_daily_records(입소자×날짜 1줄). 미래 날짜·다른 사업장 직원 금지, 투약 6원칙은 투약한 날만. 삭제만 감사로그(날짜만).
- 수급자 상태(와상·치매·고혈압 등) 체크는 진단 정보라 저장하지 않고 출력 화면에서만 체크.
- 요양원 현황에 "어제 기록 미입력" 한 줄 표시.

## 요양원(시설급여) 3단계 — 요양비·본인부담금 — 2026-12-17
- NEXT 메뉴 `요양비·본인부담금` (assets/facility-billing.js, assets/facility-billing-ui.js).
- DB: `supabase/migrations/20261217230000_facility_billing.sql` — facility_fee_settings(연도별 등급 수가·식사 1끼·간식 1일), facility_bills(입소자×월), facility_bill_payments(수납, 환불은 음수).
- 계산: 1일 수가×재원일, 외박·입원 종일 50%(1회 10일·월 15일 한도, 초과분 제외), 본인부담 10원 미만 버림, 식사재료비=급여기록지 식사 횟수(금식 제외)×1끼 단가, 간식비=시설에 계신 날×단가.
- 확정 명세서는 DB에서 수정 금지, 확정 취소는 owner/admin만. 수납 수정 불가(삭제 후 재입력).
- 2026년 수가 프리셋: 노인요양시설(2.1명 기준) 93,070/86,340/81,540, 공동생활가정 74,590/69,210/63,800 (고시 제2025-247호). 2027년은 고시 확인 후 직접 입력.
- 입소자 본인부담률 선택지를 시설급여 기준(20·12·8·0%)으로 변경.

## 요양원 4단계 — 기관운영 기록 — 2026-12-18
- NEXT 메뉴 `기관운영 기록` (assets/org-records.js 양식 목록, assets/org-records-ui.js 화면).
- DB: `supabase/migrations/20261218090000_org_operation_records.sql` — org_operation_records(양식 키 + jsonb 내용 + 참석자). 주민번호 형태 DB에서도 거부, jsonb 20KB 제한.
- 양식 40개: 안전·시설(소방·전기·가스·야간·재난훈련·CCTV·차량), 감염·위생, 급식, 보건·의약품, 직원교육 13종, 회의·조사, 민원·대외. 문구는 자체 작성(엔젤시스템 매뉴얼 문구 복제 아님).
- 주기별 미작성 표시(매일은 이번 달 빠진 날), 점검표는 월별 대장(결재칸), 서식형은 건별 A4(참석자 서명칸) 출력.

## 요양원 5~7단계 — 2026-12-18
- 5단계 `간호·재활·프로그램`: assets/care-records.js(양식 13개), assets/care-records-ui.js. DB `20261218100000_resident_care_records.sql`(기관/입소자/참여자 범위, 주민번호 DB 거부). 프로그램·기능훈련 일지는 참여자 급여기록지 프로그램 칸에 반영(선택).
- 6단계 `보고서·현황`: assets/care-reports.js(+ui). DB 추가 없음. 급여기록지 월 집계(식사·배설·체위변경/목욕·활력징후·프로그램, 관찰 대상자 명단), A4 가로 출력.
- 7단계 입소자 엑셀 일괄 등록: assets/resident-import.js(+ui), 입소자 관리카드 위 접이식 카드. 주민번호 열 무시, 다른 칸 주민번호 행 차단, 인정번호/이름+입소일 중복 건너뜀. xlsx는 cdnjs에서 필요할 때 불러옴.

## 재가 급여제공계획서·주기업무 — 2026-12-18
- NEXT 메뉴 `급여제공계획(재가)` (assets/homecare-plans.js, -ui.js). DB `20261218120000_homecare_plans.sql`: homecare_plans(영역별 items jsonb, 종합의견 opinion jsonb, 동의·총괄확인자·통보일, 재작성 replaces_id) + recipients.lti_plan_issued_on.
- 공단 통보 후 수정·삭제 DB에서 차단 → 재작성. 통보에는 동의일 필수(DB check), 화면에서는 동의자·방법·총괄확인자·시작일 이전 동의까지 확인.
- 경고: 계획서 없음, 회계연도 내 미작성(시작월 1·3월 선택, 기기별 저장), 미통보/통보 전 시작, 동의 없음, 통보 후 이용계획서 재발급, 인정기간 만료, 적용기간 종료, 작성 5·11개월 경과.
- 기관운영 기록에 `재가 주기업무` 분류(일일·주간·월간·분기·반기 체크리스트 5개) 추가.
- 사무자동화 페이지 방문요양·주야간보호 구역에 급여제공계획서·주기별 업무 카드 추가.
