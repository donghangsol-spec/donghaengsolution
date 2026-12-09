// 증명서 발급 모듈: 재직증명서, 경력(재직기간)증명서, 근로소득 원천징수부, 연차사용확인서
// 계산과 문서(HTML) 만들기만 담당합니다. 데이터 조회와 화면 처리는 next.html에서 합니다.
// 주민등록번호는 다루지 않고 생년월일만 표시합니다.
(function (root) {
  'use strict';

  const pad = n => String(n).padStart(2, '0');
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = n => Math.round(Number(n || 0)).toLocaleString('ko-KR');

  function parse(s) {
    const m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return null;
    const y = +m[1], mo = +m[2], d = +m[3];
    const t = new Date(Date.UTC(y, mo - 1, d));
    return t.getUTCMonth() === mo - 1 && t.getUTCDate() === d ? { y, m: mo, d } : null;
  }
  const fmt = ({ y, m, d }) => `${y}-${pad(m)}-${pad(d)}`;
  const daysInMonth = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
  function addDays(ymd, n) {
    const p = parse(ymd), t = new Date(Date.UTC(p.y, p.m - 1, p.d + n));
    return fmt({ y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() });
  }
  // 말일 보정: 1/31 + 1개월 = 2/28(29)
  function addMonths(ymd, n) {
    const p = parse(ymd), total = p.y * 12 + (p.m - 1) + n, y = Math.floor(total / 12), m = total % 12 + 1;
    return fmt({ y, m, d: Math.min(p.d, daysInMonth(y, m)) });
  }
  const addYears = (ymd, n) => addMonths(ymd, n * 12);
  const korDate = ymd => { const p = parse(ymd); return p ? `${p.y}년 ${p.m}월 ${p.d}일` : '-'; };
  const dayNumber = ymd => { const p = parse(ymd); return Date.UTC(p.y, p.m - 1, p.d) / 86400000; };

  // 근속기간: 시작일과 종료일을 모두 포함해서 계산합니다.
  function serviceLength(start, end) {
    if (!parse(start) || !parse(end) || end < start) return null;
    const s = parse(start), e = parse(addDays(end, 1));
    let years = e.y - s.y, months = e.m - s.m, days = e.d - s.d;
    if (days < 0) {
      months -= 1;
      const pm = e.m === 1 ? 12 : e.m - 1, py = e.m === 1 ? e.y - 1 : e.y;
      days += daysInMonth(py, pm);
    }
    if (months < 0) { years -= 1; months += 12; }
    const text = [years ? `${years}년` : '', months ? `${months}개월` : '', days ? `${days}일` : ''].filter(Boolean).join(' ') || '0일';
    return { years, months, days, totalDays: dayNumber(end) - dayNumber(start) + 1, text };
  }

  // 근로기준법 제60조, 입사일 기준. 1년 미만은 매월 개근한 것으로 보고 계산합니다.
  function annualLeave(hire, ref) {
    if (!parse(hire) || !parse(ref) || ref < hire) return null;
    let years = 0;
    while (addYears(hire, years + 1) <= ref) years++;
    if (years === 0) {
      let months = 0;
      while (months < 11 && addMonths(hire, months + 1) <= ref) months++;
      return { start: hire, end: addDays(addYears(hire, 1), -1), days: months, years, basis: '입사 1년 미만: 1개월 개근마다 1일(최대 11일)' };
    }
    const days = Math.min(25, 15 + Math.floor((years - 1) / 2));
    return {
      start: addYears(hire, years), end: addDays(addYears(hire, years + 1), -1), days, years,
      basis: `근속 ${years}년: 기본 15일` + (days > 15 ? ` + 가산 ${days - 15}일` : '') + (days === 25 ? '(최대 25일)' : '')
    };
  }

  // "2026-03-02 1 개인사유" 처럼 한 줄에 하루씩. 일수를 빼면 1일, 반차는 0.5
  function parseLeaveLines(text, period) {
    const items = [], errors = [];
    String(text || '').split(/\r?\n/).forEach((line, i) => {
      const t = line.trim();
      if (!t) return;
      const m = t.match(/^(\d{4}-\d{2}-\d{2})(?:\s*(?:~|-)\s*(\d{4}-\d{2}-\d{2}))?(?:\s+(\d+(?:\.\d+)?)\s*일?)?(?:\s+(.*))?$/);
      if (!m || !parse(m[1]) || (m[2] && (!parse(m[2]) || m[2] < m[1]))) { errors.push(`${i + 1}번째 줄을 읽을 수 없습니다: ${t}`); return; }
      const days = m[3] !== undefined ? Number(m[3]) : (m[2] ? dayNumber(m[2]) - dayNumber(m[1]) + 1 : 1);
      if (!(days > 0) || days > 31) { errors.push(`${i + 1}번째 줄의 일수를 확인해 주세요.`); return; }
      if (period && (m[1] < period.start || (m[2] || m[1]) > period.end)) errors.push(`${i + 1}번째 줄(${m[1]})이 연차 기준기간 밖입니다.`);
      items.push({ from: m[1], to: m[2] || m[1], days, note: (m[4] || '').trim() });
    });
    items.sort((a, b) => a.from.localeCompare(b.from));
    return { items, errors, total: items.reduce((s, x) => s + x.days, 0) };
  }

  // 급여대장 행(귀속월 포함)을 월별로 모읍니다.
  function withholdingLedger(rows) {
    const months = Array.from({ length: 12 }, (_, i) => ({ month: i + 1, rows: [] }));
    rows.forEach(r => { const p = parse(r.period_month); if (p) months[p.m - 1].rows.push(r); });
    const keys = ['gross_pay', 'taxable', 'non_taxable_allowance', 'national_pension', 'health', 'employment_insurance', 'income_tax', 'local_income_tax'];
    const lines = months.filter(m => m.rows.length).map(m => {
      const sum = k => m.rows.reduce((s, r) => s + Number(r[k] || 0), 0);
      return {
        month: m.month,
        status: [...new Set(m.rows.map(r => r.status).filter(Boolean))].join(', '),
        gross_pay: sum('gross_pay'),
        taxable: sum('gross_pay') - sum('non_taxable_allowance'),
        non_taxable_allowance: sum('non_taxable_allowance'),
        national_pension: sum('national_pension'),
        health: sum('health_insurance') + sum('long_term_care'),
        employment_insurance: sum('employment_insurance'),
        income_tax: sum('income_tax'),
        local_income_tax: sum('local_income_tax')
      };
    });
    const total = Object.fromEntries(keys.map(k => [k, lines.reduce((s, l) => s + l[k], 0)]));
    const unconfirmed = lines.filter(l => !/^(확정|신고반영)(, (확정|신고반영))*$/.test(l.status)).map(l => l.month);
    return { lines, total, unconfirmed };
  }

  const TYPES = {
    employment: { title: '재 직 증 명 서', code: 'EMP' },
    career: { title: '경 력 증 명 서', code: 'CAR' },
    withholding: { title: '근로소득 원천징수부', code: 'WHT' },
    leave: { title: '연 차 사 용 확 인 서', code: 'LEV' },
    contract: { title: '표준근로계약서', code: 'CON' }
  };

  const STYLE = `@page{size:A4;margin:18mm 16mm}*{box-sizing:border-box}body{margin:0;font-family:"Noto Sans KR","Malgun Gothic",system-ui,sans-serif;color:#111;font-size:13px;background:#fff}
.page{max-width:178mm;margin:0 auto;padding:6mm 0}.no{font-size:11px;color:#444}h1{text-align:center;font-size:26px;letter-spacing:2px;margin:18px 0 26px}
table{width:100%;border-collapse:collapse;margin-bottom:14px}th,td{border:1px solid #333;padding:8px 9px;text-align:left;vertical-align:middle}th{background:#f2f2f2;width:20%;font-weight:700;white-space:nowrap}
.grid th{width:auto;text-align:center}.grid td{text-align:right}.grid td:first-child{text-align:center}.grid tfoot td{font-weight:700;background:#fafafa}
.cap{font-weight:700;margin:16px 0 6px}.stmt{text-align:center;font-size:15px;margin:30px 0 8px}.date{text-align:center;font-size:15px;margin:18px 0 30px}
.issuer{margin-left:auto;width:62%;line-height:2}.issuer b{display:inline-block;width:92px}.seal{display:inline-block;width:46px;height:46px;border:1px solid #999;border-radius:50%;color:#999;text-align:center;line-height:44px;margin-left:10px;vertical-align:middle;font-size:12px}
.note{font-size:11px;color:#444;margin-top:22px;line-height:1.6}`;

  function shell(type, d, body, statement) {
    const c = d.company || {};
    return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>${esc(TYPES[type].title.replace(/ /g, ''))} - ${esc(d.employee.name)}</title><style>${STYLE}</style></head><body><div class="page">
<div class="no">발급번호: ${esc(d.issueNo)}</div><h1>${TYPES[type].title}</h1>${body}
${statement ? `<p class="stmt">${statement}</p>` : ''}<p class="date">${korDate(d.issueDate)}</p>
<div class="issuer"><div><b>회 사 명</b>${esc(c.name)}</div><div><b>사업자등록번호</b>${esc(c.bizNo || '')}</div><div><b>주 소</b>${esc(c.address || '')}</div>${c.phone ? `<div><b>전 화</b>${esc(c.phone)}</div>` : ''}<div><b>대 표 자</b>${esc(c.representative || '')}<span class="seal">(인)</span></div></div>
${d.note ? `<div class="note">${d.note}</div>` : ''}</div></body></html>`;
  }

  function personTable(d) {
    const e = d.employee;
    return `<div class="cap">1. 인적사항</div><table><tr><th>성 명</th><td>${esc(e.name)}</td><th>생년월일</th><td>${korDate(e.birth_date)}</td></tr>
<tr><th>사 번</th><td>${esc(e.employee_no || '-')}</td><th>고용형태</th><td>${esc(e.employment_type || '-')}</td></tr></table>`;
  }

  function employmentDoc(type, d) {
    const e = d.employee, end = type === 'career' ? (e.termination_date && e.termination_date <= d.issueDate ? e.termination_date : d.issueDate) : d.issueDate;
    const len = serviceLength(e.hire_date, end);
    const working = !(e.termination_date && e.termination_date <= d.issueDate);
    const periodText = `${korDate(e.hire_date)} ~ ${type === 'career' && !working ? korDate(end) : '현재'}${len ? ` (${len.text})` : ''}`;
    const body = personTable(d) + `<div class="cap">2. ${type === 'career' ? '경력사항' : '재직사항'}</div><table>
<tr><th>회 사 명</th><td colspan="3">${esc(d.company.name)}</td></tr>
<tr><th>부 서</th><td>${esc(d.dept || '-')}</td><th>직 위</th><td>${esc(d.position || '-')}</td></tr>
<tr><th>담당업무</th><td colspan="3">${esc(d.duty || '-')}</td></tr>
<tr><th>${type === 'career' ? '근무기간' : '재직기간'}</th><td colspan="3">${periodText}</td></tr>
<tr><th>용 도</th><td colspan="3">${esc(d.purpose || '-')}</td></tr></table>`;
    return shell(type, d, body, type === 'career' ? '위와 같이 근무하였음을 증명합니다.' : '위와 같이 재직하고 있음을 증명합니다.');
  }

  function withholdingDoc(d) {
    const L = d.ledger, row = l => `<td>${money(l.gross_pay)}</td><td>${money(l.taxable)}</td><td>${money(l.non_taxable_allowance)}</td><td>${money(l.national_pension)}</td><td>${money(l.health)}</td><td>${money(l.employment_insurance)}</td><td>${money(l.income_tax)}</td><td>${money(l.local_income_tax)}</td>`;
    const body = personTable(d) + `<div class="cap">2. ${d.year}년 귀속 월별 지급 및 원천징수 내역 (단위: 원)</div>
<table class="grid"><thead><tr><th>귀속월</th><th>지급총액</th><th>과세급여</th><th>비과세</th><th>국민연금</th><th>건강·장기요양</th><th>고용보험</th><th>소득세</th><th>지방소득세</th></tr></thead>
<tbody>${L.lines.map(l => `<tr><td>${l.month}월</td>${row(l)}</tr>`).join('') || '<tr><td colspan="9" style="text-align:center">급여 내역이 없습니다.</td></tr>'}</tbody>
<tfoot><tr><td>합 계</td>${row(L.total)}</tr></tfoot></table>
<table><tr><th>용 도</th><td>${esc(d.purpose || '-')}</td></tr></table>`;
    const note = '※ 이 문서는 회사 급여대장에 기록된 월별 지급액과 원천징수 세액을 모은 것으로, 국세청 서식의 「근로소득 원천징수영수증」(연말정산 결과)과 다릅니다. 연말정산이 끝난 공식 영수증은 홈택스에서 발급받으실 수 있습니다.'
      + (L.unconfirmed.length ? `<br>※ 확정 전 급여대장이 포함되어 있습니다: ${L.unconfirmed.map(m => m + '월').join(', ')}` : '');
    return shell('withholding', { ...d, note }, body, '위와 같이 근로소득을 지급하고 원천징수하였음을 확인합니다.');
  }

  function leaveDoc(d) {
    const v = d.leave, used = d.used, remain = v.days - used.total;
    const body = personTable(d) + `<div class="cap">2. 연차휴가 현황</div><table>
<tr><th>입 사 일</th><td>${korDate(d.employee.hire_date)}</td><th>기준기간</th><td>${korDate(v.start)} ~ ${korDate(v.end)}</td></tr>
<tr><th>발생일수</th><td>${v.days}일</td><th>사용일수</th><td>${used.total}일</td></tr>
<tr><th>잔여일수</th><td colspan="3">${remain}일</td></tr></table>
<div class="cap">3. 사용 내역</div><table class="grid"><thead><tr><th style="width:10%">번호</th><th>사용일</th><th style="width:14%">일수</th><th>비고</th></tr></thead><tbody>
${used.items.map((x, i) => `<tr><td>${i + 1}</td><td style="text-align:center">${x.from === x.to ? korDate(x.from) : korDate(x.from) + ' ~ ' + korDate(x.to)}</td><td>${x.days}일</td><td style="text-align:left">${esc(x.note)}</td></tr>`).join('') || '<tr><td colspan="4" style="text-align:center">사용 내역이 없습니다.</td></tr>'}
</tbody></table><table><tr><th>용 도</th><td>${esc(d.purpose || '-')}</td></tr></table>`;
    const note = `※ 발생일수 산정 기준: ${esc(v.basis)}`;
    return shell('leave', { ...d, note }, body, '위와 같이 연차휴가를 사용하였음을 확인합니다.');
  }

  // 최저임금(고용노동부 고시). 2026년 10,320원(월 2,156,880원), 2027년 10,700원(월 2,236,300원, 2026.8.5. 고시)
  const MIN_WAGE = { 2026: 10320, 2027: 10700 };
  const contractKind = employmentType => ({ 계약직: 'fixed', 단시간근로자: 'part' }[employmentType] || 'regular');

  function contractWarnings(c) {
    const out = [], year = parse(c.start)?.y, min = MIN_WAGE[year], wage = Number(c.wage || 0);
    if (c.kind === 'fixed' && !c.end) out.push('기간제 계약은 계약 종료일을 적어야 합니다.');
    if (c.end && c.start && c.end < c.start) out.push('계약 종료일이 시작일보다 앞섭니다.');
    if (min && wage) {
      if (c.payType === '시간제' && wage < min) out.push(`시급이 ${year}년 최저임금(${money(min)}원)보다 낮습니다.`);
      const hours = Math.min(40, Number(c.weeklyHours || 40));
      const monthMin = Math.round(min * (hours + (hours >= 15 ? hours / 5 : 0)) * 365 / 7 / 12 / 10) * 10;
      if (c.payType !== '시간제' && wage < min * 209 && hours >= 40) out.push(`월급이 ${year}년 최저임금 월 환산액(${money(min * 209)}원, 209시간)보다 낮습니다.`);
      else if (c.payType !== '시간제' && hours < 40 && wage < monthMin) out.push(`주 ${hours}시간 기준 최저임금 월 환산액(약 ${money(monthMin)}원)보다 낮습니다.`);
    }
    return out;
  }

  function contractDoc(d) {
    const c = d.contract || {}, e = d.employee || {}, co = d.company || {};
    const u = (v, w = 90) => v ? `<b>${esc(v)}</b>` : `<span class="blank" style="min-width:${w}px"></span>`;
    const box = on => on ? '☑' : '☐', hand = !d.employee;
    const opt = v => v ? `있음 (${esc(v)})` : hand ? '있음 (&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;), 없음 (&nbsp;&nbsp;&nbsp;)' : '없음';
    const kindName = { regular: '', fixed: '(기간제)', part: '(단시간)' }[c.kind] || '';
    const period = c.kind === 'regular'
      ? `${u(c.start && korDate(c.start), 160)}부터 근로를 시작함 (기간의 정함이 없음)`
      : `${u(c.start && korDate(c.start), 160)}부터 ${u(c.end && korDate(c.end), 160)}까지`;
    const wageLine = c.payType === '시간제'
      ? `시간급: ${u(c.wage && money(c.wage), 90)}원`
      : `월(일, 시간)급: ${u(c.wage && money(c.wage), 110)}원${c.wageNote ? ` (${esc(c.wageNote)})` : ''}`;
    const ins = c.insurance || {};
    const body = `<p class="lead">${u(co.name, 140)}(이하 "사업주"라 함)과(와) ${u(e.name, 100)}(이하 "근로자"라 함)은 다음과 같이 근로계약을 체결한다.</p>
<ol class="clauses">
<li><b>근로계약기간</b>: ${period}${c.kind === 'fixed' ? '<br><small>※ 계약기간이 끝나면 근로관계는 종료되며, 갱신할 경우 새로 계약서를 작성한다.</small>' : ''}</li>
<li><b>근 무 장 소</b>: ${u(c.place, 220)}</li>
<li><b>업무의 내용</b>: ${u(c.duty, 220)}</li>
<li><b>소정근로시간</b>: ${u(c.workStart, 50)}부터 ${u(c.workEnd, 50)}까지 (휴게시간: ${u(c.breakStart, 50)} ~ ${u(c.breakEnd, 50)})${c.weeklyHours ? ` · 주 ${esc(c.weeklyHours)}시간` : ''}${c.kind === 'part' && c.schedule ? `<br>요일별 근로시간: ${esc(c.schedule)}` : ''}</li>
<li><b>근무일/휴일</b>: 매주 ${u(c.workDays, 30)}일(또는 매일단위) 근무, 주휴일 매주 ${u(c.weeklyHoliday, 40)}요일</li>
<li><b>임 금</b><br>- ${wageLine}<br>- 상여금: ${opt(c.bonus)}<br>- 기타급여(제수당 등): ${opt(c.allowance)}${c.kind === 'part' ? '<br>- 초과근로에 대한 가산임금률: 100분의 50' : ''}<br>- 임금지급일: 매월 ${u(c.payDay, 30)}일 (휴일의 경우는 전일 지급)<br>- 지급방법: ${c.payMethod === '직접지급' ? '근로자에게 직접 지급' : '근로자 명의 예금통장에 입금'}</li>
<li><b>연차유급휴가</b>: 연차유급휴가는 근로기준법에서 정하는 바에 따라 부여함${c.kind === 'part' ? ' (통상 근로자의 근로시간에 비례하여 부여)' : ''}</li>
<li><b>사회보험 적용여부</b>: ${box(ins.employment)} 고용보험 ${box(ins.accident)} 산재보험 ${box(ins.pension)} 국민연금 ${box(ins.health)} 건강보험</li>
<li><b>근로계약서 교부</b>: 사업주는 근로계약을 체결함과 동시에 본 계약서를 사본하여 근로자의 교부요구와 관계없이 근로자에게 교부함 (근로기준법 제17조 이행)</li>
<li><b>근로계약, 취업규칙 등의 성실한 이행의무</b>: 사업주와 근로자는 각자가 근로계약, 취업규칙, 단체협약을 지키고 성실하게 이행하여야 함</li>
<li><b>기 타</b>: ${c.etc ? esc(c.etc) : '이 계약에 정함이 없는 사항은 근로기준법령에 의함'}</li>
</ol>
<p class="date">${c.signDate ? korDate(c.signDate) : '&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;년&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;월&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;일'}</p>
<table class="sign"><tr><th rowspan="3">(사업주)</th><td>사업체명: ${esc(co.name || '')}</td><td>전화: ${esc(co.phone || '')}</td></tr>
<tr><td colspan="2">주 소: ${esc(co.address || '')}</td></tr><tr><td colspan="2">대 표 자: ${esc(co.representative || '')}<span class="sig">(서명)</span></td></tr>
<tr><th rowspan="3">(근로자)</th><td colspan="2">주 소:</td></tr><tr><td colspan="2">연 락 처:</td></tr><tr><td colspan="2">성 명: ${esc(e.name || '')}<span class="sig">(서명)</span></td></tr></table>`;
    const style = STYLE + `h1{font-size:23px;letter-spacing:1px;margin:6px 0 16px}.lead{line-height:1.8;margin:0 0 8px}.clauses{padding-left:20px;margin:0;line-height:1.85}.clauses li{margin-bottom:5px}.clauses small{color:#444}
.blank{display:inline-block;border-bottom:1px solid #333;height:1.1em;vertical-align:baseline}.date{text-align:center;font-size:14px;margin:18px 0 14px}.sign th{width:13%;text-align:center}.sign td{padding:7px 9px}.sig{float:right;color:#666}`;
    return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>근로계약서 - ${esc(e.name || '빈 양식')}</title><style>${style}</style></head><body><div class="page">
<h1>표준근로계약서${kindName}</h1>${body}</div></body></html>`;
  }

  function issueNo(type, issueDate, employee) {
    return `${TYPES[type].code}-${String(issueDate).replace(/-/g, '')}-${employee.employee_no || String(employee.id || '').slice(0, 6).toUpperCase()}`;
  }

  function build(type, d) {
    const data = type === 'contract' ? d : { ...d, issueNo: issueNo(type, d.issueDate, d.employee) };
    if (type === 'employment' || type === 'career') return employmentDoc(type, data);
    if (type === 'withholding') return withholdingDoc(data);
    if (type === 'leave') return leaveDoc(data);
    if (type === 'contract') return contractDoc(d);
    throw new Error('unknown certificate type');
  }

  root.DHCertificates = { TYPES, MIN_WAGE, contractKind, contractWarnings, parse, addDays, addMonths, addYears, serviceLength, annualLeave, parseLeaveLines, withholdingLedger, issueNo, build };
})(typeof globalThis !== 'undefined' ? globalThis : this);
