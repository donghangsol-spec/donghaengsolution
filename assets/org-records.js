// 요양원 4단계: 기관운영 기록 — 양식 목록, 작성 주기 확인, 인쇄
// 점검 항목 문구는 동행솔루션이 일반 운영기준을 바탕으로 직접 정리한 것입니다. 기관 사정에 맞게 [비고]에 보완해 주세요.
(function (root) {
  'use strict';
  const pad = n => String(n).padStart(2, '0');
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const FREQ = { daily: '매일', weekly: '매주', monthly: '매월', quarterly: '분기', half: '반기', yearly: '매년', event: '있을 때마다' };
  const CATS = ['재가 주기업무', '안전·시설', '감염·위생', '급식', '보건·의약품', '직원교육', '회의·조사', '민원·대외'];

  const meetingFields = [
    { key: 'time', label: '시간', type: 'text', ph: '예: 14:00~15:00' }, { key: 'place', label: '장소', type: 'text' },
    { key: 'agenda', label: '안건', type: 'textarea' }, { key: 'discussion', label: '논의 내용', type: 'textarea' },
    { key: 'decision', label: '결정 사항', type: 'textarea' }, { key: 'followup', label: '후속 조치·담당', type: 'textarea' }
  ];
  const eduFields = [
    { key: 'hours', label: '교육 시간(분)', type: 'number' }, { key: 'method', label: '방법', type: 'select', options: ['집합교육', '온라인', '외부교육', '자체 영상'] },
    { key: 'instructor', label: '강사', type: 'text' }, { key: 'summary', label: '교육 내용 요약', type: 'textarea' }, { key: 'evaluation', label: '평가·이해도 확인', type: 'textarea' }
  ];
  const EDU = [
    ['edu_new', '신규직원교육', 'event'], ['edu_guideline', '급여제공지침 교육', 'yearly'], ['edu_rules', '운영규정 교육', 'yearly'],
    ['edu_msd', '근골격계질환 예방교육', 'yearly'], ['edu_privacy', '개인정보보호 교육', 'yearly'], ['edu_abuse', '노인인권 및 학대예방 교육', 'yearly'],
    ['edu_staff_rights', '직원인권 보호교육(폭언·폭행·성희롱 예방)', 'yearly'], ['edu_grievance', '고충처리지침 교육', 'yearly'], ['edu_endoflife', '임종돌봄 교육', 'yearly'], ['edu_oral', '구강건강 교육', 'yearly'],
    ['edu_fire', '소방·재난 대응 교육', 'yearly'], ['edu_infection', '감염예방 교육', 'yearly'], ['edu_cctv', '영상정보 관리 교육', 'yearly'],
    ['edu_resident_rights', '입소자 대상 인권교육', 'yearly']
  ];

  const HC = [
    { key: 'hc_daily', cat: '재가 주기업무', name: '재가 일일업무 체크리스트', freq: 'daily', kind: 'check', items: [
      ['rfid', '전일 RFID(태그) 전송내역 점검'], ['sched', '서비스·라운딩 일정 확인'], ['expire', '인정유효기간 만료 예정자 확인'], ['docs', '계약서 등 서류 준비'],
      ['rounding', '관리자 라운딩(수급자 방문)'], ['worklog', '업무수행일지 작성'], ['consult', '수급자·요양보호사 상담(고충 포함)'], ['planchg', '급여제공계획 변경 필요 여부 확인'],
      ['copay', '본인부담금 수납 확인'], ['attend', '상근직 출퇴근 관리'], ['duty', '근무일지 작성'], ['ledger', '회계장부 입력']] },
    { key: 'hc_weekly', cat: '재가 주기업무', name: '재가 주간업무 체크리스트', freq: 'weekly', kind: 'check', items: [
      ['record', '급여제공기록지 제공(주간)'], ['change', '상태변화기록지 작성 점검'], ['staffchg', '요양보호사 변경 시 상담일지 작성']] },
    { key: 'hc_monthly', cat: '재가 주기업무', name: '재가 월간업무 체크리스트', freq: 'monthly', kind: 'check', items: [
      ['docs', '수급자 서류 취합·관리'], ['claim', '급여비용 청구(공단)'], ['statement', '급여비용명세서 발급'], ['record', '급여제공기록지 제공(월간)'], ['leave', '연차 현황 파악'],
      ['payslip', '급여명세서 작성·제공'], ['tax', '근로·퇴직소득세 및 지방소득세 신고'], ['ledger', '본인부담금 수납대장 관리'], ['unpaid', '본인부담금 미납 관리'], ['contract', '급여계약 통보'],
      ['visitplan', '관리자 방문일정 수립'], ['schedule', '일정표 제공(요양보호사·수급자)'], ['meeting', '직원회의 실시'], ['attend', '출퇴근 기록 정리'], ['selfcheck', '자가진단 모니터링']] },
    { key: 'hc_quarterly', cat: '재가 주기업무', name: '재가 분기업무 체크리스트', freq: 'quarterly', kind: 'check', items: [
      ['welfare', '직원복지(포상) 집행'], ['committee', '운영위원회 회의 실시'], ['staffconsult', '직원 상담 관리']] },
    { key: 'hc_half', cat: '재가 주기업무', name: '재가 반기업무 체크리스트', freq: 'half', kind: 'check', items: [
      ['case', '사례관리 회의 및 평가'], ['simple_pay', '간이지급명세서 제출'], ['baseline', '기초평가(낙상·욕창·인지) 실시'], ['rights', '노인인권 교육'], ['capacity', '역량강화 교육'],
      ['planreview', '급여제공계획서 5개월 경과 수급자 재평가 검토']] },
    { key: 'hc_monitor', cat: '재가 주기업무', name: '서비스 모니터링 자가진단 (방문요양 사회복지사 등 배치가산)', freq: 'monthly', kind: 'check', items: [
      ['m01', '신고한 직종 그대로 그 직종의 업무를 하고 있다'], ['m02', '전산에 등록한 직종별 근무인원과 실제 근무인원이 같다'], ['m03', '전산에 등록한 직종별 근무시간과 실제 근무시간이 같다'],
      ['m04', '팀장급 요양보호사 가산을 받고 있다(해당 시)'], ['m05', '팀장급 요양보호사가 자격기준(실무경력 5년, 월 60시간 이상 근무 60개월)을 갖췄다'],
      ['m06', '사회복지사·간호(조무)사·팀장급 요양보호사가 직종별 항목(욕구사정·급여제공계획·상담 등)으로 업무수행일지를 쓴다'], ['m07', '가산을 받은 급여종류별로 업무수행일지를 쓴다'],
      ['m08', '모든 수급자 가정을 월 1회 이상 급여제공 시간 중 방문해 상담했다(요양보호사 가족관계 수급자 포함)'], ['m09', '방문상담에서 빠진 가정은 늦어도 3개월 안에 1회 이상 방문했다'],
      ['m10', '실제 방문비율과 청구한 방문비율이 같다'], ['m11', '방문상담(급여관리업무)을 20분 이상 했다'], ['m12', '수급자가 요양보호사의 서비스에 만족한다'],
      ['m13', '사회복지사 등이 매달 방문해 업무를 수행한다'], ['m14', '수급자가 사회복지사 등의 방문상담에 만족한다'], ['m15', '모니터링 직전 6개월 동안 매달 자가진단을 했다(신규 가산은 적용 월부터)']] },
    { key: 'hc_yearly', cat: '재가 주기업무', name: '재가 연간업무 체크리스트', freq: 'yearly', kind: 'check', items: [
      ['rules', '운영규정 교육 실시'], ['legal_edu', '법정의무교육 실시'], ['refresher', '요양보호사 보수교육'], ['staff_edu', '직원교육'], ['crime', '범죄경력 조회 회신서 갱신'],
      ['health', '직원 건강검진'], ['insurance', '배상책임보험 재가입'], ['monitor', '급여제공계획 평가(모니터링)'], ['needs', '정기 욕구사정'], ['plan_notify', '급여제공계획서 통보(연 1회 이상)'],
      ['wage', '임금협의 및 근로계약']] },
    { key: 'hc_irregular', cat: '재가 주기업무', name: '재가 비정기 업무 기록', freq: 'event', kind: 'form', fields: [
      { key: 'type', label: '업무', type: 'select', options: ['수급자 계약', '수급자 계약해지', '변경계약서 작성', '요양보호사 입사처리', '요양보호사 퇴사처리', '사회보험 점검', '기관 현지조사(건강보험공단)', '노무 현장 점검(고용노동부)', '기타'] },
      { key: 'target', label: '대상(이니셜 등)', type: 'text' }, { key: 'content', label: '처리 내용', type: 'textarea' }, { key: 'result', label: '결과·후속 조치', type: 'textarea' }] }
  ];
  const T = [
    ...HC,
    // 안전·시설
    { key: 'fire_check', cat: '안전·시설', name: '소방시설 자체점검', freq: 'monthly', kind: 'check', items: [
      ['ext', '소화기 비치 위치·압력 게이지 정상'], ['exit', '비상구·피난통로에 물건 없음'], ['sign', '유도등·비상조명 점등'], ['alarm', '자동화재탐지설비 수신기 정상 표시'],
      ['sprinkler', '스프링클러 헤드 주변 가림 없음'], ['door', '방화문 닫힘 상태 유지'], ['plan', '피난안내도 게시']] },
    { key: 'electric_check', cat: '안전·시설', name: '전기안전 점검표', freq: 'monthly', kind: 'check', items: [
      ['panel', '분전반 외관·발열·이상음 없음'], ['elb', '누전차단기 시험 버튼 작동'], ['tap', '멀티탭 과부하(문어발) 없음'], ['cable', '전선 피복 손상 없음'],
      ['heater', '전열기구 사용 관리(사용 후 전원 차단)'], ['emergency', '비상발전기·비상조명 작동']] },
    { key: 'gas_check', cat: '안전·시설', name: '가스안전 점검표', freq: 'monthly', kind: 'check', items: [
      ['leak', '배관·연결부 누출 없음(비눗물 확인)'], ['valve', '중간밸브·호스 상태 양호'], ['detector', '가스누설경보기 작동'], ['vent', '주방 환기 상태 양호'], ['close', '사용 후 밸브 잠금']] },
    { key: 'night_round', cat: '안전·시설', name: '야간점검일지', freq: 'daily', kind: 'check', items: [
      ['door', '출입문·창문 잠금'], ['round', '침실 순회(취침·호흡 상태 확인)'], ['fall', '낙상 위험(침대 난간·바닥) 확인'], ['fire', '화기·전열기 차단'],
      ['call', '호출벨 작동']], fields: [{ key: 'times', label: '순회 시각', type: 'text', ph: '예: 23:00, 01:00, 03:00, 05:00' }] },
    { key: 'disaster_drill', cat: '안전·시설', name: '재난대응훈련', freq: 'half', kind: 'form', attendees: true, fields: [
      { key: 'type', label: '훈련 유형', type: 'select', options: ['화재', '지진', '정전', '감염병', '풍수해', '기타'] }, { key: 'time', label: '시간', type: 'text' },
      { key: 'scenario', label: '훈련 시나리오', type: 'textarea' }, { key: 'result', label: '진행 결과(대피 소요시간 등)', type: 'textarea' }, { key: 'improve', label: '개선 사항', type: 'textarea' }] },
    { key: 'cctv_check', cat: '안전·시설', name: 'CCTV 설치·운영 자체점검', freq: 'quarterly', kind: 'check', items: [
      ['sign', '안내판 설치'], ['work', '카메라·녹화 정상 작동'], ['keep', '보관기간(60일 이상) 준수'], ['access', '열람·제공 대장 기록'], ['lock', '녹화장치 잠금·접근 제한']] },
    { key: 'vehicle_log', cat: '안전·시설', name: '차량운행일지', freq: 'event', kind: 'form', fields: [
      { key: 'driver', label: '운전자', type: 'text' }, { key: 'purpose', label: '운행 목적', type: 'text' }, { key: 'time', label: '출발~도착 시각', type: 'text' },
      { key: 'km_start', label: '출발 km', type: 'number' }, { key: 'km_end', label: '도착 km', type: 'number' }, { key: 'riders', label: '탑승 인원', type: 'number' },
      { key: 'check', label: '차량 점검(타이어·브레이크·안전벨트)', type: 'select', options: ['이상 없음', '이상 있음'] }, { key: 'memo', label: '특이사항', type: 'textarea' }] },
    // 감염·위생
    { key: 'infection_daily', cat: '감염·위생', name: '감염예방일지', freq: 'daily', kind: 'check', items: [
      ['staff', '직원 발열·호흡기 증상 확인'], ['resident', '입소자 발열·증상 확인'], ['hand', '손소독제 비치·손위생 실천'], ['visitor', '면회객 증상 확인·명부 작성'],
      ['surface', '공용공간 표면 소독'], ['mask', '필요 시 마스크 착용']] },
    { key: 'disinfect_daily', cat: '감염·위생', name: '실내외 소독대장(일상소독)', freq: 'daily', kind: 'form', fields: [
      { key: 'place', label: '소독 장소', type: 'text', ph: '예: 거실, 화장실, 손잡이' }, { key: 'agent', label: '소독제', type: 'text' }, { key: 'time', label: '시각', type: 'text' }, { key: 'memo', label: '특이사항', type: 'textarea' }] },
    { key: 'disinfect_pro', cat: '감염·위생', name: '소독대장(전문업체)', freq: 'quarterly', kind: 'form', fields: [
      { key: 'vendor', label: '소독업체', type: 'text' }, { key: 'cert', label: '소독증명서 번호', type: 'text' }, { key: 'area', label: '소독 범위', type: 'text' }, { key: 'next', label: '다음 예정일', type: 'date' }] },
    { key: 'ventilation', cat: '감염·위생', name: '환기관리 점검표', freq: 'daily', kind: 'form', fields: [
      { key: 'am', label: '오전 환기 시각·시간', type: 'text', ph: '예: 10:00 (10분)' }, { key: 'pm', label: '오후 환기 시각·시간', type: 'text' },
      { key: 'temp', label: '실내 온도(℃)', type: 'number' }, { key: 'humid', label: '습도(%)', type: 'number' }, { key: 'memo', label: '특이사항', type: 'text' }] },
    { key: 'hygiene_daily', cat: '감염·위생', name: '위생점검일지', freq: 'daily', kind: 'check', items: [
      ['toilet', '화장실·욕실 청결'], ['linen', '침구·린넨 교체·분리 세탁'], ['waste', '쓰레기 분리·배출'], ['bedroom', '침실 정리정돈·악취 없음'], ['pest', '해충 흔적 없음']] },
    { key: 'medical_waste', cat: '감염·위생', name: '의료폐기물 배출대장', freq: 'event', kind: 'form', fields: [
      { key: 'type', label: '종류', type: 'select', options: ['일반의료폐기물', '손상성폐기물', '감염성 기타'] }, { key: 'kg', label: '수량(kg)', type: 'number' },
      { key: 'vendor', label: '처리업체', type: 'text' }, { key: 'handover', label: '인계자·인수자', type: 'text' }] },
    // 급식
    { key: 'food_safety', cat: '급식', name: '식중독 예방 일일점검표', freq: 'daily', kind: 'check', items: [
      ['health', '조리종사자 건강상태(설사·발열·상처) 이상 없음'], ['hand', '조리 전 손씻기·위생복 착용'], ['fridge', '냉장(5℃ 이하)·냉동(-18℃ 이하) 온도 적정'],
      ['expiry', '식재료 유통기한 확인'], ['separate', '칼·도마 용도별 구분 사용'], ['cook', '가열 조리 충분(중심온도 75℃ 이상)'], ['sample', '보존식 144시간 보관']],
      fields: [{ key: 'fridge_t', label: '냉장고 온도(℃)', type: 'number' }, { key: 'freezer_t', label: '냉동고 온도(℃)', type: 'number' }] },
    { key: 'food_receiving', cat: '급식', name: '식재료 검수일지', freq: 'daily', kind: 'form', fields: [
      { key: 'items', label: '품목·수량', type: 'textarea' }, { key: 'vendor', label: '납품업체', type: 'text' }, { key: 'temp', label: '냉장·냉동품 온도', type: 'text' },
      { key: 'state', label: '상태(포장·이물·유통기한)', type: 'select', options: ['적합', '부적합(반품)'] }, { key: 'memo', label: '조치 내용', type: 'text' }] },
    { key: 'meal_log', cat: '급식', name: '급식일지(식단)', freq: 'daily', kind: 'form', fields: [
      { key: 'breakfast', label: '아침', type: 'text' }, { key: 'lunch', label: '점심', type: 'text' }, { key: 'dinner', label: '저녁', type: 'text' }, { key: 'snack', label: '간식', type: 'text' },
      { key: 'count', label: '배식 인원', type: 'number' }, { key: 'special', label: '치료식·대체식', type: 'text' }] },
    // 보건·의약품
    { key: 'otc_check', cat: '보건·의약품', name: '일반의약품 점검대장', freq: 'monthly', kind: 'check', items: [
      ['expiry', '유효기간 지난 약 없음'], ['store', '보관 온도·잠금 보관'], ['label', '개봉일 표시'], ['stock', '재고 수량 확인']] },
    { key: 'emergency_equip', cat: '보건·의약품', name: '응급의료기기 점검대장', freq: 'monthly', kind: 'check', items: [
      ['oxygen', '산소 공급장치 잔량·작동'], ['suction', '석션기 작동'], ['aed', '자동심장충격기(AED) 표시등·패드 유효기간'], ['bp', '혈압계·체온계·산소포화도 측정기 작동'], ['kit', '응급키트 구성품']] },
    { key: 'nursing_supply', cat: '보건·의약품', name: '간호비품 소독대장', freq: 'weekly', kind: 'form', fields: [
      { key: 'items', label: '소독 비품', type: 'text' }, { key: 'method', label: '소독 방법', type: 'select', options: ['자비소독', '약품소독', '고압증기', '기타'] }, { key: 'memo', label: '특이사항', type: 'text' }] },
    // 직원교육 (주제별)
    ...EDU.map(([key, name, freq]) => ({ key, cat: '직원교육', name, freq, kind: 'form', attendees: true, fields: eduFields })),
    // 회의·조사
    { key: 'staff_meeting', cat: '회의·조사', name: '직원회의', freq: 'monthly', kind: 'form', attendees: true, fields: meetingFields },
    { key: 'committee', cat: '회의·조사', name: '운영위원회 회의록', freq: 'quarterly', kind: 'form', attendees: true, fields: [{ key: 'external', label: '외부 위원(이름·소속)', type: 'text' }, ...meetingFields] },
    { key: 'guardian_meeting', cat: '회의·조사', name: '보호자 간담회', freq: 'yearly', kind: 'form', attendees: true, fields: [{ key: 'guardians', label: '참석 보호자 수', type: 'number' }, ...meetingFields] },
    { key: 'case_meeting', cat: '회의·조사', name: '사례관리회의', freq: 'monthly', kind: 'form', attendees: true, fields: [{ key: 'target', label: '대상(입소자 이니셜·호실)', type: 'text', ph: '진단명·주민번호는 적지 마세요' }, ...meetingFields] },
    { key: 'satisfaction', cat: '회의·조사', name: '만족도조사 결과', freq: 'yearly', kind: 'form', fields: [
      { key: 'target', label: '대상', type: 'select', options: ['입소자', '보호자', '직원'] }, { key: 'period', label: '조사 기간', type: 'text' }, { key: 'n', label: '응답 수', type: 'number' },
      { key: 'score', label: '평균 점수(100점 환산)', type: 'number' }, { key: 'good', label: '만족 의견', type: 'textarea' }, { key: 'bad', label: '불만·개선 의견', type: 'textarea' }, { key: 'plan', label: '개선 계획', type: 'textarea' }] },
    // 민원·대외
    { key: 'complaint', cat: '민원·대외', name: '고충처리대장', freq: 'event', kind: 'form', fields: [
      { key: 'route', label: '접수 경로', type: 'select', options: ['고충처리함', '전화', '방문', '면담', '기타'] }, { key: 'from', label: '제기자(관계)', type: 'text', ph: '예: 보호자(딸)' },
      { key: 'content', label: '고충 내용', type: 'textarea' }, { key: 'action', label: '처리 내용', type: 'textarea' }, { key: 'done', label: '처리 완료일', type: 'date' }, { key: 'reply', label: '회신 방법', type: 'text' }] },
    { key: 'volunteer', cat: '민원·대외', name: '자원봉사자 활동일지', freq: 'event', kind: 'form', fields: [
      { key: 'who', label: '봉사자(단체)', type: 'text' }, { key: 'n', label: '인원', type: 'number' }, { key: 'time', label: '활동 시간', type: 'text' }, { key: 'content', label: '활동 내용', type: 'textarea' }] },
    { key: 'vendor_consult', cat: '민원·대외', name: '외부기관·거래처 상담일지', freq: 'event', kind: 'form', fields: [
      { key: 'org', label: '기관·거래처', type: 'text' }, { key: 'person', label: '담당자', type: 'text' }, { key: 'content', label: '상담 내용', type: 'textarea' }, { key: 'result', label: '결과·조치', type: 'textarea' }] }
  ];
  const byKey = Object.fromEntries(T.map(t => [t.key, t]));

  // 기간 계산
  function periodOf(dateStr, freq) {
    const [y, m, d] = dateStr.split('-').map(Number);
    if (freq === 'daily') return dateStr;
    if (freq === 'weekly') { const t = Date.UTC(y, m - 1, d), dow = (new Date(t).getUTCDay() + 6) % 7, mon = new Date(t - dow * 86400000); return 'W' + mon.toISOString().slice(0, 10); }
    if (freq === 'monthly') return `${y}-${pad(m)}`;
    if (freq === 'quarterly') return `${y}-Q${Math.ceil(m / 3)}`;
    if (freq === 'half') return `${y}-H${m <= 6 ? 1 : 2}`;
    if (freq === 'yearly') return String(y);
    return null;
  }
  const PERIOD_LABEL = { weekly: '이번 주', monthly: '이번 달', quarterly: '이번 분기', half: '이번 반기', yearly: '올해' };

  // 양식 하나의 작성 상태 (today 기준)
  function dueStatus(t, records, today) {
    const mine = records.filter(r => r.template_key === t.key);
    const last = mine.map(r => String(r.record_date).slice(0, 10)).sort().pop() || null;
    if (t.freq === 'event') return { status: 'event', label: `총 ${mine.length}건`, last };
    if (t.freq === 'daily') {
      const ym = today.slice(0, 7), done = new Set(mine.map(r => String(r.record_date).slice(0, 10)).filter(d => d.startsWith(ym)));
      const days = Number(today.slice(8)), missing = [];
      for (let i = 1; i <= days; i++) { const d = `${ym}-${pad(i)}`; if (!done.has(d)) missing.push(d); }
      const todayDone = done.has(today);
      return { status: !missing.length ? 'done' : missing.length === 1 && missing[0] === today ? 'soon' : 'missing', label: missing.length ? `이번 달 빠진 날 ${missing.length}일${todayDone ? '' : ' (오늘 미작성)'}` : '이번 달 매일 작성', missing, last };
    }
    const cur = periodOf(today, t.freq), done = mine.some(r => periodOf(String(r.record_date).slice(0, 10), t.freq) === cur);
    return { status: done ? 'done' : 'missing', label: done ? `${PERIOD_LABEL[t.freq]} 작성함` : `${PERIOD_LABEL[t.freq]} 미작성`, last };
  }

  function summary(records, today) {
    return T.map(t => ({ template: t, ...dueStatus(t, records, today) }));
  }

  const RRN = /\d{6}\s*-?\s*[1-8]\d{6}/;
  function validate(t, rec) {
    const text = [rec.title, ...Object.values(rec.data?.fields || {}), ...Object.values(rec.data?.notes || {}), rec.data?.memo].filter(v => typeof v === 'string').join(' ');
    if (RRN.test(text)) return '주민등록번호로 보이는 값이 있습니다. 지워 주세요.';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(rec.record_date || '')) return '날짜를 넣어 주세요.';
    if (t.kind === 'check' && !Object.values(rec.data?.items || {}).some(Boolean)) return '점검 항목을 하나 이상 체크해 주세요.';
    if (t.kind === 'form' && !Object.values(rec.data?.fields || {}).some(v => v !== '' && v != null) && !rec.data?.memo) return '내용을 입력해 주세요.';
    if (t.attendees && !(rec.attendees || []).length) return '참석자를 골라 주세요.';
    return null;
  }

  // ───────── 인쇄 ─────────
  const CSS = `@page{size:A4;margin:12mm}*{box-sizing:border-box}body{font-family:'Malgun Gothic','Apple SD Gothic Neo','Noto Sans KR',sans-serif;color:#111;margin:0;font-size:10pt}
.pg{page-break-after:always}.pg:last-child{page-break-after:auto}h1{text-align:center;font-size:17pt;margin:4px 0}.sub{text-align:center;font-size:9pt;margin-bottom:8px}
table{width:100%;border-collapse:collapse;table-layout:fixed}td,th{border:1px solid #333;padding:4px 5px;vertical-align:top;word-break:keep-all;overflow-wrap:anywhere}th{background:#f3f4f6;font-weight:600}
.c{text-align:center;vertical-align:middle}.legend{font-size:8.5pt;margin-top:6px;line-height:1.5}.sig{display:grid;grid-template-columns:repeat(3,1fr);margin:0 0 8px auto;width:60%}.sig div{border:1px solid #333;text-align:center;font-size:9pt}.sig div span{display:block;height:34px}.pre{white-space:pre-wrap}`;
  const sig = () => `<div class="sig"><div>담당<span></span></div><div>사무국장<span></span></div><div>시설장<span></span></div></div>`;
  const mark = v => v === 'O' ? '○' : v === 'X' ? '✕' : v === 'NA' ? '-' : '';

  function ledgerHtml(o) {
    const t = o.template, recs = o.records.slice().sort((a, b) => String(a.record_date).localeCompare(String(b.record_date)));
    const fieldCols = (t.fields || []);
    const head = `<tr><th style="width:11%">날짜</th>${t.items.map((_, i) => `<th class="c">${i + 1}</th>`).join('')}${fieldCols.map(f => `<th>${esc(f.label)}</th>`).join('')}<th style="width:22%">특이사항·조치</th><th style="width:10%">점검자</th></tr>`;
    const rows = recs.map(r => { const d = r.data || {}; return `<tr><td class="c">${esc(String(r.record_date).slice(5))}</td>${t.items.map(([k]) => `<td class="c">${mark(d.items?.[k])}</td>`).join('')}${fieldCols.map(f => `<td>${esc(d.fields?.[f.key] ?? '')}</td>`).join('')}<td>${esc([d.memo, ...Object.entries(d.notes || {}).filter(([, v]) => v).map(([k, v]) => `${t.items.findIndex(i => i[0] === k) + 1}번: ${v}`)].filter(Boolean).join(' / '))}</td><td class="c">${esc(o.nameOf(r.writer_id))}</td></tr>`; }).join('');
    return `<section class="pg"><h1>${esc(t.name)}</h1><div class="sub">${esc(o.facilityName || '')} · ${esc(o.period)}</div>${sig()}<table>${head}${rows || `<tr><td colspan="${3 + t.items.length + fieldCols.length}" class="c">기록 없음</td></tr>`}</table>
<div class="legend">${t.items.map(([, l], i) => `${i + 1}. ${esc(l)}`).join(' &nbsp; ')}<br>○ 적합 · ✕ 부적합(특이사항에 조치 기록) · - 해당 없음</div></section>`;
  }

  function formPage(o, r) {
    const t = o.template, d = r.data || {};
    const att = (r.attendees || []).map(o.nameOf).filter(Boolean);
    const rows = (t.fields || []).map(f => `<tr><th style="width:22%">${esc(f.label)}</th><td class="pre">${esc(d.fields?.[f.key] ?? '')}</td></tr>`).join('');
    return `<section class="pg"><h1>${esc(t.name)}</h1><div class="sub">${esc(o.facilityName || '')}</div>${sig()}<table><tr><th style="width:22%">일자</th><td>${esc(String(r.record_date))}</td></tr>${r.title ? `<tr><th>제목</th><td>${esc(r.title)}</td></tr>` : ''}<tr><th>작성자</th><td>${esc(o.nameOf(r.writer_id))}</td></tr>
${t.attendees ? `<tr><th>참석자 (${att.length}명)</th><td>${esc(att.join(', '))}</td></tr>` : ''}${rows}${d.memo ? `<tr><th>비고</th><td class="pre">${esc(d.memo)}</td></tr>` : ''}</table>
${t.attendees ? `<table style="margin-top:10px"><tr><th style="width:8%">번호</th><th>성명</th><th style="width:30%">서명</th></tr>${att.map((n, i) => `<tr><td class="c">${i + 1}</td><td>${esc(n)}</td><td style="height:26px"></td></tr>`).join('')}</table>` : ''}</section>`;
  }

  function buildPrint(o) {
    const body = o.template.kind === 'check' ? ledgerHtml(o) : (o.records.length ? o.records.slice().sort((a, b) => String(a.record_date).localeCompare(String(b.record_date))).map(r => formPage(o, r)).join('') : '<section class="pg"><h1>기록 없음</h1></section>');
    return `<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><title>${esc(o.template.name)} ${esc(o.period || '')}</title><style>${CSS}</style></head><body>${body}</body></html>`;
  }

  root.DHOrgRecords = { TEMPLATES: T, CATS, FREQ, byKey, periodOf, dueStatus, summary, validate, buildPrint };
})(typeof globalThis !== 'undefined' ? globalThis : this);
