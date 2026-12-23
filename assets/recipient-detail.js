// 수급자 상세정보 · 급여개시/보류/퇴소 이력 (순수 로직)
(function (root) {
  'use strict';
  const DAY = 86400000;
  const BILL = ['문자', '이메일', '우편', '직접 전달'];
  const DISCHARGE_REASONS = ['다른 기관으로 옮김', '요양원(시설) 입소', '병원 입원(장기)', '사망', '등급외 판정·인정 만료', '본인·가족 요청', '기타'];
  const HOLD_REASONS = ['병원 입원', '단기 외박·가족돌봄', '본인·가족 요청', '기타'];
  const PROFILE_KEYS = ['actual_birth_date', 'actual_birth_lunar', 'care_group', 'service_start_date', 'livelihood_support', 'family_care', 'bill_receive', 'guardian_birth', 'guardian_tel', 'guardian_address', 'guardian_email', 'guardian2_name', 'guardian2_relation', 'guardian2_phone', 'guardian2_birth'];
  function copayLabel(rate) {
    if (rate === null || rate === undefined || rate === '') return '-';
    const r = Number(rate);
    return ({ 0: '0% (기초수급자)', 6: '6% (감경 60%)', 9: '9% (감경 40%)', 15: '15% (일반)', 20: '20% (일반·시설)' })[r] || r + '%';
  }
  function daysBetween(a, b) { return Math.round((Date.parse(b) - Date.parse(a)) / DAY); }
  // 인정유효기간 끝 알림: 지남(red) · 90일 이내(amber) — 갱신 신청은 만료 90일 전부터 가능
  function expiry(end, today) {
    if (!end) return { level: '', text: '' };
    const d = daysBetween(today, end);
    if (d < 0) return { level: 'red', text: `인정기간 끝남 (${-d}일 지남)` };
    if (d <= 90) return { level: 'amber', text: `${d}일 남음 · 갱신 신청 대상` };
    return { level: '', text: `${d}일 남음` };
  }
  function age(birth, today) {
    if (!birth) return null; const [y, m, d] = birth.split('-').map(Number), [ty, tm, td] = today.split('-').map(Number);
    return ty - y - (tm < m || (tm === m && td < d) ? 1 : 0);
  }
  // 이력: 저장된 기록 + (기록이 없으면) 급여개시일을 첫 줄로
  function history(rec, profile, rows) {
    const list = (rows || []).map(r => ({ id: r.id, date: r.record_date, kind: r.data?.kind || '', reason: r.data?.reason || '', linkage: r.data?.linkage, settled: r.data?.settled, note: r.data?.note || '', at: r.created_at || '' }));
    const start = profile?.service_start_date || rec?.contract_start;
    if (start && !list.some(x => x.kind === '급여개시')) list.push({ id: null, date: start, kind: '급여개시', reason: '', auto: true });
    return list.map((x, i) => ({ ...x, i })).sort((a, b) => (b.date || '').localeCompare(a.date || '') || (a.auto ? 1 : 0) - (b.auto ? 1 : 0) || (b.at || '').localeCompare(a.at || '') || b.i - a.i);
  }
  const NEXT_STATUS = { 퇴소: '종료', 보류: '중지', 재개: '이용중', 급여개시: '이용중' };
  function validateAction(kind, f, rec, today) {
    const e = [];
    if (!NEXT_STATUS[kind]) e.push('처리 종류가 올바르지 않습니다.');
    if (!f.date) e.push('날짜를 입력해 주세요.');
    if (f.date && daysBetween(today, f.date) > 60) e.push('60일보다 먼 미래 날짜는 입력할 수 없습니다.');
    if ((kind === '퇴소' || kind === '보류') && !f.reason) e.push('사유를 골라 주세요.');
    if (kind === '퇴소' && rec?.status === '종료') e.push('이미 퇴소(종료) 처리된 수급자입니다.');
    if (kind === '재개' && rec?.status === '이용중') e.push('이미 이용 중인 수급자입니다.');
    return e;
  }
  // 퇴소 후 할 일 안내
  function dischargeTodo(f) {
    const t = [];
    if (f.reason === '다른 기관으로 옮김' || f.reason === '요양원(시설) 입소') t.push(f.linkage ? '연계기록지 제공 완료' : '옮겨가는 기관에 장기요양급여 연계기록지를 제공해 주세요.');
    t.push(f.settled ? '본인부담금 퇴소 정산 완료' : '이번 달 본인부담금을 일할로 정산해 주세요.');
    t.push('이 수급자의 남은 일정이 있으면 [일정관리]에서 지워 주세요.');
    return t;
  }
  function csvCell(v) { const s = String(v ?? ''); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }
  function buildCsv(recs, profiles, today, empName) {
    const head = ['번호', '상태', '이름', '성별', '나이', '생년월일', '등급', '인정번호', '인정기간 시작', '인정기간 끝', '본인부담률', '주 서비스', '케어그룹', '급여개시일', '연락처', '주소', '보호자', '관계', '보호자 연락처', '청구서 수신', '담당 요양보호사'];
    const rows = recs.map((r, i) => { const p = profiles[r.id] || {}; return [i + 1, r.status, r.name, r.gender, age(r.birth_date, today) ?? '', r.birth_date, r.care_grade, r.recognition_no, r.recognition_start, r.recognition_end, r.copay_rate === null || r.copay_rate === undefined ? '' : r.copay_rate + '%', r.primary_service, p.care_group, p.service_start_date || r.contract_start, r.phone, r.address, r.guardian_name, r.guardian_relation, r.guardian_phone, p.bill_receive, empName ? empName(r.primary_caregiver_id) : '']; });
    return '\uFEFF' + [head].concat(rows).map(r => r.map(csvCell).join(',')).join('\r\n');
  }
  function cleanProfile(f) {
    const o = {};
    PROFILE_KEYS.forEach(k => { let v = f[k]; if (typeof v === 'string') v = v.trim(); if (v === '' || v === undefined || v === null || v === false) return; o[k] = v; });
    if (o.care_group) o.care_group = String(o.care_group).slice(0, 20);
    return o;
  }
  function hasRrn(obj) { return /\d{6}\s*-?\s*[1-8]\d{6}/.test(Object.values(obj || {}).join(' ')); }
  root.DHRecipientDetail = { BILL, DISCHARGE_REASONS, HOLD_REASONS, PROFILE_KEYS, NEXT_STATUS, copayLabel, expiry, age, history, validateAction, dischargeTodo, buildCsv, cleanProfile, hasRrn };
})(globalThis);
