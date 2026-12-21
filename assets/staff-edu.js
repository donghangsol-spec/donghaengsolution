// 직원교육 이수 현황(운영규정·급여제공지침·직원인권침해 대응지침·고충처리지침) — 화면 없이 테스트 가능
// 교육 기록 자체는 [기관운영 기록](org_operation_records)의 교육일지(참석자)를 그대로 씁니다.
(function (root) {
  'use strict';
  const TOPICS = [
    ['edu_rules', '운영규정', '모든 직원 연 1회 · 신규 직원은 급여제공 시작일부터 7일 안'],
    ['edu_guideline', '급여제공지침(12개 항목)', '모든 직원 연 1회'],
    ['edu_staff_rights', '직원 인권침해 대응지침', '모든 직원 연 1회'],
    ['edu_grievance', '고충처리지침', '모든 직원 연 1회']
  ];
  const GUIDE = ['종사자 윤리지침', '성폭력 예방 및 대응지침', '응급상황 대응지침', '감염예방 및 관리지침', '치매예방 및 관리지침', '욕창예방 및 관리지침', '낙상예방 및 관리지침', '노인인권보호지침', '근골격계 질환 예방 지침', '개인정보보호 지침', '직원 인권침해 대응지침', '고충처리지침'];
  const RULES = ['모집 방법', '이용계약', '이용료 등 비용 변경 방법·절차', '서비스 내용과 비용 부담', '배상책임·면책 범위', '운영규정 개정 방법·절차', '인력관리(채용·복무·승진·상벌)', '보수(임금·퇴직금·상여금)', '복리후생(복지·포상·휴가)', '안전과 보건(근골격계·감염 예방·건강검진)', '고충처리 절차'];
  const POSTED = [['guide12', '급여제공지침 12개 항목 기관 내부 비치'], ['grievance_doc', '고충처리지침 사무실 비치'], ['grievance_box', '고충처리함 비치']];
  const D = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));
  function addDays(d, n) { const t = new Date(d + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); }
  // records: [{template_key, record_date, attendees:[empId]}]
  function matrix(emps, records, year, today) {
    const y = String(year);
    return emps.map(e => {
      const cells = {}, issues = [];
      TOPICS.forEach(([k, label]) => {
        const got = records.filter(r => r.template_key === k && String(r.record_date).startsWith(y) && (r.attendees || []).includes(e.id)).map(r => String(r.record_date)).sort();
        cells[k] = got[0] || '';
        if (!got.length) issues.push({ level: today > `${y}-12-31` ? 'red' : today >= `${y}-10-01` ? 'amber' : 'info', text: `${label} 교육 미이수` });
      });
      if (D(e.hire_date) && e.hire_date.startsWith(y)) {
        const due = addDays(e.hire_date, 7);
        const rules = records.filter(r => r.template_key === 'edu_rules' && (r.attendees || []).includes(e.id) && String(r.record_date) >= e.hire_date && String(r.record_date) <= due);
        if (!rules.length) issues.unshift({ level: today > due ? 'red' : 'amber', text: `신규 직원: 급여제공 시작일(입사 ${e.hire_date})부터 7일 안(${due}까지) 운영규정 교육 필요` });
      }
      return { emp: e, cells, issues };
    });
  }
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  function buildSheet(year, rows, company, setting) {
    const g = setting?.guide || {}, p = setting?.posted || {};
    return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>${esc(year)} 직원교육 이수 현황</title><style>@page{size:A4 landscape;margin:12mm}body{font-family:'Malgun Gothic','Apple SD Gothic Neo',sans-serif;font-size:10pt;margin:0}h1{text-align:center;font-size:16pt;margin:0 0 6px}h3{font-size:11pt;margin:10px 0 4px}table{width:100%;border-collapse:collapse}th,td{border:1px solid #333;padding:5px;text-align:center}th{background:#eef2f7}td.l{text-align:left}</style></head><body>
<h1>${esc(year)}년 직원교육 이수 현황</h1><p style="margin:0 0 4px">${esc(company?.name || '')}</p>
<table><thead><tr><th>번호</th><th>성명</th><th>직종</th><th>입사일</th>${TOPICS.map(t => `<th>${esc(t[1])}</th>`).join('')}<th class="l">비고</th></tr></thead><tbody>${rows.map((r, i) => `<tr><td>${i + 1}</td><td>${esc(r.emp.name)}</td><td>${esc(r.emp.job_type || '')}</td><td>${esc(r.emp.hire_date || '')}</td>${TOPICS.map(([k]) => `<td>${esc(r.cells[k])}</td>`).join('')}<td class="l">${esc(r.issues.filter(x => x.level !== 'info').map(x => x.text).join(' / '))}</td></tr>`).join('') || '<tr><td colspan="9">직원이 없습니다.</td></tr>'}</tbody></table>
<h3>급여제공지침 12개 항목 교육 여부</h3><table><tr>${GUIDE.map((x, i) => `<td class="l" style="width:16%">${i + 1}. ${esc(x)} ${g[i] ? '☑' : '☐'}</td>${i % 6 === 5 ? '</tr><tr>' : ''}`).join('')}</tr></table>
<h3>비치 확인</h3><p>${POSTED.map(([k, l]) => `${p[k] ? '☑' : '☐'} ${esc(l)}`).join(' &nbsp; ')}</p></body></html>`;
  }
  root.DHStaffEdu = { TOPICS, GUIDE, RULES, POSTED, matrix, buildSheet };
})(globalThis);
