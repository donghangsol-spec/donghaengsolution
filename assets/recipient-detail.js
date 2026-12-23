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

  // 입소(이용) 시 제공·안내 문서
  const DOCS = [
    { key: 'privacy', name: '개인정보 수집·이용 동의서', sign: true },
    { key: 'transport_safety', name: '이동서비스(송영) 안전수칙', transport: true },
    { key: 'vehicle_table', name: '차량 운행표', transport: true },
    { key: 'staff_rights', name: '직원 인권 보호지침 안내', yearly: true },
    { key: 'life_care', name: '연명의료결정제도 안내' },
    { key: 'grievance', name: '고충처리 절차 안내' }];
  const DOC_METHODS = ['직접 전달', '문자', '우편', '이메일'];
  function docStatus(docs, usesTransport, today) {
    return DOCS.filter(d => !d.transport || usesTransport).map(d => {
      const x = docs?.[d.key] || {};
      let level = '', text = '';
      if (!x.date) { level = 'amber'; text = '제공 기록 없음'; }
      else if (d.yearly && daysBetween(x.date, today) > 365) { level = 'amber'; text = '1년이 지나 다시 안내 필요'; }
      else if (d.sign && !x.signed) { level = 'amber'; text = '서명 받기 필요'; }
      return { ...d, date: x.date || '', method: x.method || '', signed: !!x.signed, level, text };
    });
  }
  // 반기별 평가·계획 현황 (최근 3개 반기)
  const halfOf = d => { const y = d.slice(0, 4), h1 = Number(d.slice(5, 7)) <= 6; return { key: `${y}-${h1 ? 'H1' : 'H2'}`, label: `${y}년 ${h1 ? '상반기' : '하반기'}`, start: `${y}-${h1 ? '01-01' : '07-01'}`, end: `${y}-${h1 ? '06-30' : '12-31'}` }; };
  function lastHalves(today, n) { const out = []; let h = halfOf(today); for (let i = 0; i < n; i++) { out.push(h); h = halfOf(h.key.endsWith('H1') ? `${Number(h.key.slice(0, 4)) - 1}-12-01` : `${h.key.slice(0, 4)}-01-01`); } return out; }
  function assessGrid(assess, needs, plans, today, serviceStart) {
    const cols = ['낙상위험도', '욕창위험도', '인지기능', '욕구사정', '급여제공계획'];
    return lastHalves(today, 3).map(h => {
      const inH = d => d && d >= h.start && d <= h.end, active = !serviceStart || serviceStart <= h.end;
      const cells = {};
      ['낙상위험도', '욕창위험도', '인지기능'].forEach(k => { const xs = (assess || []).filter(a => a.kind === k && inH(a.date)).sort((a, b) => b.date.localeCompare(a.date)); cells[k] = xs[0] ? { date: xs[0].date, text: k === '낙상위험도' ? (xs[0].level || '') + (xs[0].score !== '' && xs[0].score != null ? ` ${xs[0].score}점` : '') : `${xs[0].score ?? ''}${xs[0].score !== '' && xs[0].score != null ? '점' : ''} ${xs[0].result || ''}`.trim(), replan: !!xs[0].replan } : { missing: active && h.start <= today }; });
      const n = (needs || []).filter(x => inH(x.date)).sort((a, b) => b.date.localeCompare(a.date))[0];
      const yearHas = (needs || []).some(x => x.date && x.date.slice(0, 4) === h.key.slice(0, 4));
      cells['욕구사정'] = n ? { date: n.date, text: '실시' } : { missing: false, note: yearHas ? '연 1회 (같은 해 실시)' : '' };
      const pl = (plans || []).filter(x => inH(x.written_on)).sort((a, b) => b.written_on.localeCompare(a.written_on))[0];
      cells['급여제공계획'] = pl ? { date: pl.written_on, text: pl.period_start ? `적용 ${pl.period_start}~${pl.period_end || ''}` : '' } : { missing: false };
      const replanAfter = Object.values(cells).filter(c => c.replan).map(c => c.date).sort().pop();
      if (replanAfter && !(plans || []).some(x => x.written_on >= replanAfter)) cells['급여제공계획'].warn = '평가 결과로 계획서 다시 작성 필요';
      return { ...h, cells, cols };
    });
  }
  // 급여 변경 사유서
  function validateChange(f) { const e = []; if (!f.date) e.push('작성일을 넣어 주세요.'); if (!String(f.before || '').trim() || !String(f.after || '').trim()) e.push('변경 전·후 내용을 적어 주세요.'); if (!String(f.reason || '').trim()) e.push('변경 사유를 적어 주세요.'); return e; }
  function changeSheet(c, rec, org) {
    const e = s => String(s ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch])).replace(/\n/g, '<br>');
    return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>급여 변경 사유서</title><style>body{font-family:'Malgun Gothic',sans-serif;margin:28px;font-size:13px}h2{text-align:center;letter-spacing:4px}table{width:100%;border-collapse:collapse}th,td{border:1px solid #333;padding:8px;vertical-align:top}th{background:#f2f2f2;width:130px}.sig{margin-top:30px;text-align:right;line-height:2.2}@media print{button{display:none}}</style></head><body><button onclick="print()">인쇄</button><h2>급여 변경 사유서</h2>
<table><tr><th>기관명</th><td>${e(org)}</td><th>작성일</th><td>${e(c.date)}</td></tr><tr><th>수급자</th><td>${e(rec?.name)}</td><th>인정번호·등급</th><td>${e(rec?.recognition_no || '')} ${e(rec?.care_grade || '')}</td></tr><tr><th>적용 시작일</th><td colspan="3">${e(c.apply_on || '')}</td></tr><tr><th>변경 전</th><td colspan="3" style="height:70px">${e(c.before)}</td></tr><tr><th>변경 후</th><td colspan="3" style="height:70px">${e(c.after)}</td></tr><tr><th>변경 사유</th><td colspan="3" style="height:90px">${e(c.reason)}</td></tr><tr><th>수급자·보호자 의견</th><td colspan="3" style="height:50px">${e(c.opinion || '')}</td></tr></table>
<div class="sig">위와 같이 급여 내용 변경에 대해 설명을 듣고 동의합니다.<br>수급자(보호자): ${e(c.consent_name || '')} (서명) ________________<br>작성자: ${e(c.writer || '')} (서명) ________________</div></body></html>`;
  }

  // 입소(이용)사실확인서
  function certKind(rec) { return rec?.care_setting === '시설' || ['단기보호'].includes(rec?.primary_service) ? '입소사실확인서' : '이용사실확인서'; }
  function certPeriod(rec, profile) {
    const start = rec?.admission_date || profile?.service_start_date || rec?.contract_start || '';
    const end = rec?.status === '종료' ? (rec?.discharge_date || rec?.contract_end || '') : '';
    return { start, end, text: start ? `${start} ~ ${end || (certKind(rec) === '입소사실확인서' ? '입소 중' : '이용 중')}` : '' };
  }
  function nextCertNo(list, year) { const nums = (list || []).map(x => String(x?.no || '')).filter(n => n.startsWith(year + '-')).map(n => Number(n.split('-')[1]) || 0); return `${year}-${String((nums.length ? Math.max(...nums) : 0) + 1).padStart(3, '0')}`; }
  function validateCert(f, period) { const e = []; if (!f.date) e.push('발행일을 넣어 주세요.'); if (!period.start) e.push('이용(입소) 시작일이 없습니다. 급여개시일이나 계약 시작일을 먼저 적어 주세요.'); if (!String(f.purpose || '').trim()) e.push('사용 용도를 적어 주세요.'); return e; }
  function certSheet(rec, period, f, co) {
    const e = s => String(s ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
    const kind = certKind(rec), [y, m, d] = String(f.date || '').split('-');
    const verb = kind === '입소사실확인서' ? '입소하고 있음(입소하였음)' : '장기요양급여를 이용하고 있음(이용하였음)';
    return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>${kind}</title><style>body{font-family:'Malgun Gothic',sans-serif;margin:0;font-size:15px}.page{width:170mm;margin:20mm auto;border:1px solid #333;padding:18mm 16mm;min-height:230mm;position:relative}h1{text-align:center;text-decoration:underline;letter-spacing:6px;margin:0 0 6px}.no{font-size:12px;color:#444;text-align:left;margin-bottom:28px}.row{margin:18px 0}.row b{display:inline-block;width:110px;letter-spacing:6px}.mid{text-align:center;line-height:2.2;margin:46px 0 30px}.iss{line-height:2.2;margin-top:24px}.iss b{display:inline-block;width:110px;letter-spacing:4px}.seal{display:inline-block;width:56px;height:56px;border:1px solid #999;border-radius:50%;color:#999;text-align:center;line-height:54px;margin-left:12px;vertical-align:middle;font-size:12px}@media print{button{display:none}.page{margin:0 auto;border:none}}</style></head><body><button onclick="print()" style="margin:10px">인쇄</button><div class="page"><div class="no">발급번호: ${e(f.no || '')}</div><h1>${kind}</h1>
<div style="margin-top:40px"><div class="row"><b>성명</b>: ${e(rec?.name)}${rec?.birth_date ? ` (${e(rec.birth_date)})` : ''}</div><div class="row"><b>주소</b>: ${e(rec?.address || '')}</div><div class="row"><b>장기요양등급</b>: ${e(rec?.care_grade || '')}${rec?.recognition_no ? ` (인정번호 ${e(rec.recognition_no)})` : ''}</div><div class="row"><b>이용서비스</b>: ${e(rec?.care_setting === '시설' ? '시설급여' : rec?.primary_service || '')}</div><div class="row"><b>기간</b>: ${e(period.text)}</div><div class="row"><b>사용용도</b>: ${e(f.purpose)}</div><div class="row"><b>제출처</b>: ${e(f.submit_to || '')}</div></div>
<div class="mid">위 기재사항이 사실과 다름없음을 증명합니다.<br>(위 사람이 아래 기관에서 ${verb}을 확인합니다.)<br><br>${y || ''}년 ${Number(m) || ''}월 ${Number(d) || ''}일</div>
<div class="iss"><div><b>기관명</b>: ${e(co?.name || '')}</div>${co?.ltcNo ? `<div><b>기관기호</b>: ${e(co.ltcNo)}</div>` : ''}<div><b>주소</b>: ${e(co?.address || '')}</div>${co?.phone ? `<div><b>전화</b>: ${e(co.phone)}</div>` : ''}<div><b>대표자</b>: ${e(co?.representative || '')}<span class="seal">(직인)</span></div></div></div></body></html>`;
  }
  // 본인부담금 연간 요약 (state = DHHomecareCopay.state)
  function copaySummary(bills, state, today) {
    const rows = (bills || []).map(b => { const s = state(b, today); return { month: String(b.record_date || '').slice(0, 7), total: s.total, paid: s.paid, unpaid: s.unpaid, status: s.status }; }).sort((a, b) => b.month.localeCompare(a.month));
    return { rows, total: rows.reduce((t, r) => t + r.total, 0), paid: rows.reduce((t, r) => t + r.paid, 0), unpaid: rows.reduce((t, r) => t + r.unpaid, 0) };
  }

  // 제출 서류(종이 원본은 기관 서류철에 보관 — 사이트에는 받은 날·보관 위치만 기록, 파일은 올리지 않음)
  const SUBMIT_DOCS = [
    { key: 'ltc_cert', name: '장기요양인정서', must: true, renew: true },
    { key: 'use_plan', name: '개인별장기요양이용계획서', must: true, renew: true },
    { key: 'resident_reg', name: '주민등록등본·초본', note: '뒷자리는 가려서 보관 권장' },
    { key: 'health_cert', name: '건강진단서' },
    { key: 'welfare_tool', name: '복지용구 급여확인서', optional: true },
    { key: 'doctor_consent', name: '계약의사 진료 동의서', optional: true },
    { key: 'id_copy', name: '신분증 사본', optional: true },
    { key: 'prescription', name: '주요 질환 처방전', optional: true },
    { key: 'vaccine', name: '예방접종(독감 등) 증명서', optional: true },
    { key: 'record_consent', name: '진료기록 열람 동의서', optional: true },
    { key: 'medicaid', name: '의료급여 수급자 증명서', optional: true }];
  const KEEP = ['개인 서류철(종이)', '기관 PC 보관', '공단 시스템 확인', '미보관'];
  function submitStatus(items, rec) {
    return SUBMIT_DOCS.map(d => {
      const x = items?.[d.key] || {}; let level = '', text = '';
      if (x.na) text = '해당 없음';
      else if (!x.date) { if (d.must) { level = 'red'; text = '받아야 함'; } else if (!d.optional) { level = 'amber'; text = '받기 권장'; } else text = '해당 시'; }
      else if (d.renew && rec?.recognition_start && x.date < rec.recognition_start) { level = 'amber'; text = `인정기간이 바뀜(${rec.recognition_start}) · 새 서류 받기`; }
      return { ...d, date: x.date || '', keep: x.keep || '', memo: x.memo || '', na: !!x.na, level, text };
    });
  }
  function infoSheet(rec, p, extra) {
    const e = s => String(s ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
    const row = (a, b, c, d2) => `<tr><th>${a}</th><td>${b || ''}</td><th>${c}</th><td>${d2 || ''}</td></tr>`;
    return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>수급자 정보 ${e(rec?.name)}</title><style>body{font-family:'Malgun Gothic',sans-serif;margin:24px;font-size:13px}h2{text-align:center}h3{font-size:14px;margin:16px 0 6px}table{width:100%;border-collapse:collapse}th,td{border:1px solid #333;padding:6px}th{background:#f2f2f2;width:16%}@media print{button{display:none}}</style></head><body><button onclick="print()">인쇄</button><h2>수급자 정보</h2><div style="text-align:right">${e(extra?.org || '')} · 출력일 ${e(extra?.today || '')}</div>
<h3>기본 정보</h3><table>${row('성명', e(rec?.name) + (rec?.gender ? ` (${e(rec.gender)})` : ''), '생년월일', e(rec?.birth_date) + (p?.actual_birth_date ? `<br>실제 ${e(p.actual_birth_date)}(${p.actual_birth_lunar ? '음' : '양'})` : ''))}${row('인정번호', e(rec?.recognition_no), '등급·인정기간', `${e(rec?.care_grade)} ${e(rec?.recognition_start || '')}~${e(rec?.recognition_end || '')}`)}${row('본인부담률', e(copayLabel(rec?.copay_rate)), '이용 서비스', e(rec?.primary_service))}${row('연락처', e(rec?.phone), '급여개시일', e(p?.service_start_date || rec?.contract_start))}${row('주소', e(rec?.address), '상태', e(rec?.status))}${row('케어그룹', e(p?.care_group), '담당', e(extra?.caregiver))}</table>
<h3>보호자</h3><table>${row('주보호자', `${e(rec?.guardian_name)} ${rec?.guardian_relation ? '(' + e(rec.guardian_relation) + ')' : ''}`, '휴대폰', e(rec?.guardian_phone))}${row('이메일·전화', [p?.guardian_email, p?.guardian_tel].filter(Boolean).map(e).join(' · '), '청구서 수신', e(p?.bill_receive))}${row('보호자2', `${e(p?.guardian2_name)} ${p?.guardian2_relation ? '(' + e(p.guardian2_relation) + ')' : ''}`, '휴대폰', e(p?.guardian2_phone))}</table>
${extra?.planRows?.length ? `<h3>서비스 이용 계획</h3><table><tr><th>요일</th><th>시작·차량·탑승</th><th>종료·차량·하차</th></tr>${extra.planRows.map(x => `<tr><td>${e(x.days.join(','))}</td><td>${e(x.start)} ${e(x.start_vehicle)} ${e(x.pickup)}</td><td>${e(x.end)} ${e(x.end_vehicle)} ${e(x.dropoff)}</td></tr>`).join('')}</table>` : ''}
<h3>비고</h3><table><tr><td style="height:60px">${e(rec?.note || '')}</td></tr></table><p style="font-size:11px;color:#555">주민등록번호·진단명은 기록하지 않습니다.</p></body></html>`;
  }
  root.DHRecipientDetail = { SUBMIT_DOCS, KEEP, submitStatus, infoSheet, certKind, certPeriod, nextCertNo, validateCert, certSheet, copaySummary, DOCS, DOC_METHODS, docStatus, assessGrid, validateChange, changeSheet, lastHalves, BILL, DISCHARGE_REASONS, HOLD_REASONS, PROFILE_KEYS, NEXT_STATUS, copayLabel, expiry, age, history, validateAction, dischargeTodo, buildCsv, cleanProfile, hasRrn };
})(globalThis);
