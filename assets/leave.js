// 연차휴가 발생·사용·사용촉진(근로기준법 제60조·제61조) 계산 모듈 — 화면 없이 테스트 가능
// 입사일 기준으로 계산합니다. 출근율 80% 미만 등 예외는 화면에서 그 기간 발생일수를 직접 고칩니다.
(function (root) {
  'use strict';
  const pad = x => String(x).padStart(2, '0');
  const D = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));
  function addDays(d, n) { const t = new Date(d + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); }
  function addMonths(d, n) {
    const [y, m, dd] = d.split('-').map(Number), t = y * 12 + (m - 1) + n, ny = Math.floor(t / 12), nm = t % 12 + 1;
    const last = new Date(Date.UTC(ny, nm, 0)).getUTCDate();
    return `${ny}-${pad(nm)}-${pad(Math.min(dd, last))}`;
  }
  const addYears = (d, n) => addMonths(d, n * 12);
  const days = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000);
  // 1년 이상 근무: 15일, 2년마다 1일 더(최대 25일). yearIndex 1 = 입사 2년째(만 1년 된 때)
  const annualDays = yearIndex => Math.min(15 + Math.floor((yearIndex - 1) / 2), 25);
  // 입사일 기준 현재(또는 asOf가 속한) 연차 기간
  function periodAt(hire, asOf) {
    if (!D(hire) || asOf < hire) return null;
    let n = 0; while (addYears(hire, n + 1) <= asOf) n++;
    const start = addYears(hire, n), end = addDays(addYears(hire, n + 1), -1);
    if (n === 0) {
      // 1년 미만: 1개월 개근마다 1일(최대 11일). 1년이 되면 사용기간 끝
      let m = 0; while (m < 11 && addMonths(hire, m + 1) <= addDays(asOf, 1)) m++;
      return { n, start, end, days: m, firstYear: true, maxDays: 11 };
    }
    return { n, start, end, days: annualDays(n), firstYear: false, maxDays: annualDays(n) };
  }
  // 직원 한 명의 현황. uses: 사용 기록 [{date, days}], override: {[start]: days}
  function status(emp, uses, today, override = {}) {
    if (!D(emp.hire_date)) return { ok: false, reason: '입사일이 없습니다' };
    if (emp.weekly_hours != null && emp.weekly_hours !== '' && Number(emp.weekly_hours) < 15) return { ok: false, reason: '주 15시간 미만 근로자는 연차휴가가 없습니다' };
    const p = periodAt(emp.hire_date, today); if (!p) return { ok: false, reason: '아직 입사 전입니다' };
    const gen = override[p.start] != null && override[p.start] !== '' ? Number(override[p.start]) : p.days;
    const used = uses.filter(u => u.date >= p.start && u.date <= p.end).reduce((s, u) => s + Number(u.days || 0), 0);
    const part = emp.weekly_hours && Number(emp.weekly_hours) < 40 ? Number(emp.weekly_hours) / 40 : 1;
    return { ok: true, ...p, gen, used, left: Math.round((gen - used) * 10) / 10, hoursPerDay: Math.round(8 * part * 10) / 10, part: part < 1 };
  }
  // 사용촉진 시점. 1년 이상: 끝나기 6개월 전 1차(10일 안에 사용시기 지정 요청), 지정 안 하면 끝나기 2개월 전까지 2차(사용시기 지정 통보)
  // 1년 미만: 끝나기 3개월 전 1차(이미 생긴 9일), 1개월 전 2차 — 그 뒤 생긴 2일은 1개월 전 1차, 10일 전 2차
  function promoPlan(s) {
    if (!s.ok) return [];
    if (s.firstYear) return [
      { stage: 1, from: addMonths(addDays(s.end, 1), -3), by: addDays(addMonths(addDays(s.end, 1), -3), 9), label: '1차 촉진(1년 미만, 9일분) — 끝나기 3개월 전부터 10일 안' },
      { stage: 2, from: addMonths(addDays(s.end, 1), -1), by: addMonths(addDays(s.end, 1), -1), label: '2차 촉진(1년 미만) — 끝나기 1개월 전까지 사용시기 지정 통보' }];
    return [
      { stage: 1, from: addMonths(addDays(s.end, 1), -6), by: addDays(addMonths(addDays(s.end, 1), -6), 9), label: '1차 촉진 — 끝나기 6개월 전부터 10일 안에 남은 일수 알리고 사용시기 지정 요청' },
      { stage: 2, from: addMonths(addDays(s.end, 1), -2), by: addMonths(addDays(s.end, 1), -2), label: '2차 촉진 — 직원이 10일 안에 지정 안 하면 끝나기 2개월 전까지 사용시기를 정해 서면 통보' }];
  }
  // 알림. notices: 그 직원의 이번 기간 촉진 기록 [{stage, on, designated_on}]
  function alerts(s, notices, today) {
    if (!s.ok) return [];
    const out = [], left = days(today, s.end);
    if (s.left < 0) out.push({ level: 'red', text: `발생일수보다 ${-s.left}일 더 썼습니다` });
    if (s.left > 0) {
      const plan = promoPlan(s), n1 = notices.find(x => x.stage === 1), n2 = notices.find(x => x.stage === 2);
      if (!n1 && today >= plan[0].from) out.push({ level: today > plan[0].by ? 'red' : 'amber', text: today > plan[0].by ? `1차 사용촉진 시기(${plan[0].from}~${plan[0].by})를 지났습니다 — 남은 ${s.left}일은 미사용 수당 대상` : `1차 사용촉진 할 때입니다(${plan[0].by}까지)` });
      if (n1 && !n1.designated_on && !n2 && days(n1.on, today) > 10) out.push({ level: today > plan[1].by ? 'red' : 'amber', text: today > plan[1].by ? `2차 사용촉진 기한(${plan[1].by})이 지났습니다` : `직원이 10일 안에 사용시기를 정하지 않았습니다 — ${plan[1].by}까지 2차 촉진` });
      if (left >= 0 && left <= 30) out.push({ level: 'brown', text: `연차기간이 ${left}일 뒤(${s.end}) 끝납니다 — 남은 ${s.left}일 사용 또는 정산` });
    }
    return out;
  }
  // 기간이 끝났는데 남은 연차: 촉진(1·2차 또는 1차 후 직원 지정)을 제대로 했으면 수당 의무 없음
  function payout(s, notices) {
    if (!s.ok || s.left <= 0) return { owe: false, days: 0 };
    const n1 = notices.find(x => x.stage === 1), n2 = notices.find(x => x.stage === 2);
    const done = !!(n1 && (n1.designated_on || n2));
    return { owe: !done, days: s.left };
  }
  function validateUse(u) {
    if (!D(u.date)) return '사용한 날짜를 입력하세요.';
    if (![0.5, 1].includes(Number(u.days))) return '1일 또는 반차(0.5일)를 고르세요.';
    return null;
  }
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const page = (title, body) => `<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><title>${esc(title)}</title><style>@page{size:A4;margin:18mm}body{font-family:'Malgun Gothic','Apple SD Gothic Neo',sans-serif;font-size:11pt;color:#111;margin:0;line-height:1.7}h1{text-align:center;font-size:18pt;margin:0 0 14px}table{width:100%;border-collapse:collapse;margin:10px 0}th,td{border:1px solid #333;padding:6px}th{background:#eef2f7;width:24%}</style></head><body>${body}</body></html>`;
  function buildNotice(stage, emp, s, company, on, dates) {
    const head = `<table><tr><th>성명</th><td>${esc(emp.name)}</td><th>입사일</th><td>${esc(emp.hire_date)}</td></tr><tr><th>연차 기간</th><td colspan="3">${esc(s.start)} ~ ${esc(s.end)}</td></tr><tr><th>발생 연차</th><td>${s.gen}일</td><th>사용 / 남은 연차</th><td>${s.used}일 / <b>${s.left}일</b></td></tr></table>`;
    const body = stage === 1
      ? `<p>근로기준법 제61조에 따라 연차 유급휴가 사용을 촉진하고자 위와 같이 남은 연차휴가 일수를 알려드립니다.</p><p>이 통지를 받은 날부터 <b>10일 이내</b>에 남은 연차휴가의 사용 시기를 정하여 회사에 서면으로 알려 주시기 바랍니다. 정하지 않으면 회사가 사용 시기를 정하여 알려드립니다.</p><table><tr><th>사용 예정일(직원 작성)</th><td style="height:90px"></td></tr></table>`
      : `<p>1차 사용촉진 후 10일 이내에 사용 시기를 정하지 않아, 근로기준법 제61조에 따라 남은 연차휴가의 사용 시기를 아래와 같이 정하여 알려드립니다.</p><table><tr><th>지정한 사용일</th><td style="height:60px">${esc(dates || '')}</td></tr></table><p>지정한 날에 휴가를 사용하지 않고 출근하더라도 연차휴가 미사용 수당은 지급되지 않을 수 있습니다.</p>`;
    return page(`연차휴가 사용촉진 ${stage}차 통지서 ${emp.name}`, `<h1>연차휴가 사용촉진 ${stage === 1 ? '1차 통지서' : '2차 통지서(사용시기 지정)'}</h1>${head}${body}<p style="text-align:right;margin-top:30px">${esc(on)}<br>${esc(company?.name || '')} 대표 (인)</p><table><tr><th>받은 날</th><td></td><th>직원 서명</th><td style="height:40px"></td></tr></table>`);
  }
  function buildLedger(emp, s, uses, company) {
    const rows = uses.filter(u => u.date >= s.start && u.date <= s.end).sort((a, b) => a.date.localeCompare(b.date));
    let acc = 0;
    return page(`휴가관리대장 ${emp.name}`, `<h1>연차휴가 관리대장</h1><table><tr><th>성명</th><td>${esc(emp.name)}</td><th>입사일</th><td>${esc(emp.hire_date)}</td></tr><tr><th>연차 기간</th><td>${esc(s.start)} ~ ${esc(s.end)}</td><th>발생</th><td>${s.gen}일${s.part ? ` (하루 ${s.hoursPerDay}시간)` : ''}</td></tr></table>
<table><thead><tr><th>사용일</th><th>일수</th><th>누계</th><th>남은 일수</th><th>휴가신청서</th><th>비고</th></tr></thead><tbody>${rows.map(u => { acc += Number(u.days); return `<tr><td>${esc(u.date)}</td><td>${u.days}</td><td>${acc}</td><td>${Math.round((s.gen - acc) * 10) / 10}</td><td>${u.request ? '받음' : ''}</td><td>${esc(u.memo || '')}</td></tr>`; }).join('') || '<tr><td colspan="6">사용 기록이 없습니다.</td></tr>'}</tbody></table><p style="text-align:right">${esc(company?.name || '')}</p>`);
  }
  root.DHLeave = { addMonths, addYears, addDays, annualDays, periodAt, status, promoPlan, alerts, payout, validateUse, buildNotice, buildLedger };
})(globalThis);
