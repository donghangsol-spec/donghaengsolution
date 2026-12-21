// 급여제공기록지 수기 작성분·제공대장 점검 모듈 — 화면 없이 테스트 가능
(function (root) {
  'use strict';
  const REASONS = ['태그·비콘 미부착 상태로 서비스', 'RFID 미사용 기관', '태그 전송 시작전송·종료실패', '태그 전송 시작실패·종료실패', '태그 전송 시간 수정', '계약 시간과 전송 시간 30분 이상 차이', '태그 전송 후 전송내역 미사용', '급여제공계획 일시적 변경', '공단 전산중단·시스템 오류'];
  // 공단 전산중단·시스템 오류로 수기 작성한 날은 월 1회 제공, 그 밖의 사유는 7일 안(주 1회) 제공
  const monthlyOk = r => r === '공단 전산중단·시스템 오류';
  const METHODS = ['직접 전달(수급자)', '직접 전달(보호자 방문)', '우편', '이메일', '사진 전송', '문자', 'SNS(카카오톡 등)'];
  const isDirect = m => /^직접/.test(m || '');
  const D = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));
  function addDays(d, n) { const t = new Date(d + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); }
  const days = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000);
  const lastDay = m => { const [y, mo] = m.split('-').map(Number); return `${m}-${String(new Date(Date.UTC(y, mo, 0)).getUTCDate()).padStart(2, '0')}`; };

  function validateManual(m) {
    if (!D(m.date)) return '수기로 작성한 서비스 날짜를 입력하세요.';
    if (!REASONS.includes(m.reason)) return '수기 작성 사유를 고르세요.';
    return null;
  }
  function validateProvide(p) {
    if (!D(p.date)) return '제공한 날짜를 입력하세요.';
    if (!D(p.from) || !D(p.to) || p.to < p.from) return '제공한 기록지의 기간(언제부터 언제까지)을 확인하세요.';
    if (p.from > p.date) return '제공일보다 뒤의 기록은 미리 제공할 수 없습니다.';
    if (!METHODS.includes(p.method)) return '제공 방법을 고르세요.';
    if (!String(p.receiver || '').trim()) return '수령자(직접 전달) 또는 수취인(우편·이메일 등)을 적으세요.';
    if (!isDirect(p.method) && !String(p.evidence || '').trim()) return '우편·이메일·사진·문자·SNS로 보냈으면 증빙자료(우편 영수증, 보낸 메일·문자 캡처 등)를 적어 두세요.';
    return null;
  }
  // 수기 작성분 한 건이 제공됐는지: 같은 수급자, 그 날짜를 포함하는 제공 기록이 기한 안에 있는지
  function manualStatus(m, provides, today) {
    const d = m.data || m, date = m.record_date || d.date, rid = m.recipient_id;
    const w = addDays(date, 7), me = lastDay(date.slice(0, 7)), due = monthlyOk(d.reason) && me > w ? me : w;
    const hit = provides.filter(p => p.recipient_id === rid && (p.data?.from || p.from) <= date && date <= (p.data?.to || p.to)).sort((a, b) => a.record_date.localeCompare(b.record_date))[0];
    if (hit) return { done: true, on: hit.record_date, late: hit.record_date > due, due };
    return { done: false, due, left: days(today, due) };
  }
  // 수급자 경고
  // appIds: 스마트장기요양앱 통보대상자로 등록·설치한 수급자(RFID 월 제공 생략 가능)
  function alerts(rec, manuals, provides, monthsWithService, today, appIds = []) {
    const out = [], mine = manuals.filter(m => m.recipient_id === rec.id);
    mine.forEach(m => {
      const s = manualStatus(m, provides, today);
      if (!s.done && s.left < 0) out.push({ level: 'red', text: `${m.record_date.slice(5)} 수기 기록지 제공 기한(${s.due.slice(5)}) 지남` });
      else if (!s.done) out.push({ level: 'amber', text: `${m.record_date.slice(5)} 수기 기록지 ${s.left}일 안에 제공` });
      else if (s.late) out.push({ level: 'brown', text: `${m.record_date.slice(5)} 수기 기록지 늦게 제공(${s.on.slice(5)})` });
    });
    const cur = today.slice(0, 7);
    if (!appIds.includes(rec.id)) (monthsWithService[rec.id] || []).forEach(ym => {
      if (ym > cur) return;
      const ok = provides.some(p => p.recipient_id === rec.id && (p.data?.from || '') <= lastDay(ym) && (p.data?.to || '') >= ym + '-01');
      if (ok) return;
      if (ym < cur) out.push({ level: 'red', text: `${ym} 급여제공기록지 제공 기록 없음(월 1회 이상)` });
      else if (today >= lastDay(ym).slice(0, 8) + '20') out.push({ level: 'amber', text: '이번 달 급여제공기록지 아직 제공 안 함' });
    });
    return out;
  }
  // 일정으로 수급자별 서비스가 있었던 달 목록
  function serviceMonths(schedules, fromMonth) {
    const m = {};
    schedules.forEach(s => { const ym = String(s.service_date).slice(0, 7); if (ym < fromMonth) return; (m[s.recipient_id] = m[s.recipient_id] || new Set()).add(ym); });
    return Object.fromEntries(Object.entries(m).map(([k, v]) => [k, [...v].sort()]));
  }
  // 주 단위 묶음(월요일 시작)
  function weekStart(d) { const t = new Date(d + 'T00:00:00Z'), w = (t.getUTCDay() + 6) % 7; return addDays(d, -w); }

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  // 제공대장(주 단위) + 서명부
  function buildLedger(provides, recById, from, to, company) {
    const list = provides.filter(p => p.record_date >= from && p.record_date <= to && recById[p.recipient_id]).sort((a, b) => a.record_date.localeCompare(b.record_date) || recById[a.recipient_id].name.localeCompare(recById[b.recipient_id].name, 'ko'));
    const weeks = {}; list.forEach(p => { (weeks[weekStart(p.record_date)] = weeks[weekStart(p.record_date)] || []).push(p); });
    const body = Object.entries(weeks).map(([w, ps]) => `<h2>${esc(w)} 주 (월~일)</h2><table><thead><tr><th>제공일</th><th>수급자</th><th>기록지 기간</th><th>방법</th><th>수령자·수취인</th><th>증빙</th><th style="width:16%">서명(직접 전달)</th></tr></thead><tbody>${ps.map(p => { const d = p.data || {}; return `<tr><td>${esc(p.record_date)}</td><td>${esc(recById[p.recipient_id].name)}</td><td>${esc(d.from)} ~ ${esc(d.to)}${d.kind ? `<br><small>${esc(d.kind)}</small>` : ''}</td><td>${esc(d.method)}</td><td>${esc(d.receiver)}</td><td>${esc(d.evidence || '')}</td><td>${isDirect(d.method) ? (d.signed ? '서명 받음' : '') : '해당 없음'}</td></tr>`; }).join('')}</tbody></table>`).join('');
    return `<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><title>급여제공기록지 제공대장</title><style>@page{size:A4 landscape;margin:12mm}body{font-family:'Malgun Gothic','Apple SD Gothic Neo',sans-serif;font-size:10pt;color:#111;margin:0}h1{text-align:center;font-size:16pt;margin:0 0 4px}h2{font-size:11pt;margin:12px 0 4px}.sub{text-align:right;margin:0}table{width:100%;border-collapse:collapse}th,td{border:1px solid #333;padding:5px;vertical-align:top}th{background:#eef2f7}tr{page-break-inside:avoid}</style></head><body>
<h1>급여제공기록지 제공대장</h1><p class="sub">${esc(company?.name || '')} · ${esc(from)} ~ ${esc(to)}</p>${body || '<p>제공 기록이 없습니다.</p>'}
<p style="margin-top:10px;font-size:9pt">※ 직접 전달은 서명부로, 우편·이메일·사진·문자·SNS는 제공대장과 객관적 증빙자료(우편 영수증, 이메일·사진 전송내역 등)로 확인합니다.</p></body></html>`;
  }
  // 한 달 치 RFID 기록지를 한꺼번에 제공 기록할 대상: 그 달 서비스가 있고, 앱 등록이 아니고, 그 달 제공 기록이 없는 수급자
  function bulkTargets(recs, provides, monthsWithService, month, appIds = []) {
    return recs.filter(r => (monthsWithService[r.id] || []).includes(month) && !appIds.includes(r.id) && !provides.some(p => p.recipient_id === r.id && (p.data?.from || '') <= lastDay(month) && (p.data?.to || '') >= month + '-01'));
  }
  root.DHRecordProvide = { bulkTargets, REASONS, METHODS, isDirect, monthlyOk, validateManual, validateProvide, manualStatus, alerts, serviceMonths, weekStart, buildLedger, addDays, lastDay };
})(globalThis);
