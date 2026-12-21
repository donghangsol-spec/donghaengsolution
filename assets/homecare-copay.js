// 재가 본인부담금 청구·수납·미납 계산 모듈 — 화면 없이 테스트 가능
(function (root) {
  'use strict';
  const METHODS = ['CMS 자동이체', '계좌이체', '현금', '카드', '직접수납'];
  const n = v => { const x = Number(String(v ?? '').replace(/[^\d.-]/g, '')); return Number.isFinite(x) ? Math.round(x) : 0; };
  const won = v => n(v).toLocaleString('ko-KR');
  const pad = x => String(x).padStart(2, '0');
  const lastDay = m => { const [y, mo] = m.split('-').map(Number); return new Date(Date.UTC(y, mo, 0)).getUTCDate(); };
  // 다음 달 마감일 (기본: 이용월 다음 달 dueDay일)
  function dueOf(month, dueDay) {
    const [y, m] = month.split('-').map(Number), t = y * 12 + m, ny = Math.floor(t / 12), nm = t % 12 + 1, ym = `${ny}-${pad(nm)}`;
    return `${ym}-${pad(Math.min(Math.max(n(dueDay) || 25, 1), lastDay(ym)))}`;
  }
  // 일정에서 이용일수 세기 (확정·예정 따로)
  function daysFromSchedules(schedules, rid, month) {
    const mine = schedules.filter(s => s.recipient_id === rid && String(s.service_date).startsWith(month));
    const all = new Set(mine.map(s => s.service_date)), conf = new Set(mine.filter(s => s.status === '확정').map(s => s.service_date));
    return { days: all.size, confirmed: conf.size };
  }
  // 급여비용 총액 × 본인부담률, 10원 미만 버림 (공단 청구 결과와 다르면 고쳐 쓰기)
  const copayOf = (total, rate) => Math.floor(n(total) * (Number(rate) || 0) / 100 / 10) * 10;
  function state(bill, today) {
    const d = bill.data || bill, total = n(d.copay) + n(d.nonpay), paid = (d.payments || []).reduce((s, p) => s + n(p.amount), 0), unpaid = total - paid;
    const status = total === 0 ? '청구 없음' : unpaid <= 0 ? (unpaid < 0 ? '초과 수납' : '완납') : paid > 0 ? '일부 수납' : '미납';
    return { total, paid, unpaid: Math.max(unpaid, 0), over: Math.max(-unpaid, 0), status, overdue: unpaid > 0 && !!d.due && today > d.due };
  }
  function validate(d) {
    if (n(d.copay) < 0 || n(d.nonpay) < 0) return '금액은 0 이상이어야 합니다.';
    for (const p of d.payments || []) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(p.date || '')) return '수납일을 입력하세요.';
      if (n(p.amount) <= 0) return '수납액을 입력하세요.';
      if (!METHODS.includes(p.method)) return '수납 방법을 고르세요.';
    }
    return null;
  }
  // 수급자별 지난 달까지 밀린 금액
  function arrears(bills, rid, month, today) {
    return bills.filter(b => b.recipient_id === rid && b.record_date.slice(0, 7) < month).reduce((s, b) => s + state(b, today).unpaid, 0);
  }
  function smsText(o) {
    const { rec, bill, setting = {}, company = {}, prev = 0 } = o, d = bill.data || bill, s = state(bill, '0000-00-00'), [y, m] = (bill.record_date || d.month + '-01').split('-');
    return [`[${company.name || ''}] ${rec.name}님 ${Number(y)}년 ${Number(m)}월 장기요양 본인부담금 안내`,
      `이용일수: ${n(d.days)}일`, `본인부담금: ${won(d.copay)}원${n(d.nonpay) ? `\n비급여: ${won(d.nonpay)}원` : ''}`,
      s.paid ? `이미 납부: ${won(s.paid)}원` : '', `납부하실 금액: ${won(s.unpaid)}원${prev ? ` (지난 미납 ${won(prev)}원 별도)` : ''}`,
      d.due ? `납부 마감일: ${d.due}` : '', setting.account ? `입금 계좌: ${setting.account}` : '', setting.sms_tail || ''].filter(Boolean).join('\n');
  }
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const page = (title, body) => `<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><title>${esc(title)}</title><style>
@page{size:A4 landscape;margin:12mm}body{font-family:'Malgun Gothic','Apple SD Gothic Neo',sans-serif;font-size:10pt;color:#111;margin:0}h1{text-align:center;font-size:16pt;margin:0 0 4px}.sub{text-align:right;margin:0 0 8px}
table{width:100%;border-collapse:collapse}th,td{border:1px solid #333;padding:4px 5px}th{background:#eef2f7}td.r{text-align:right}tfoot td{font-weight:700;background:#f8fafc}</style></head><body>${body}</body></html>`;
  // 본인부담금 수납대장 (입금자명·입금액·입금날짜·대상자구분)
  function buildLedger(bills, recById, month, company, today) {
    const rows = [], sum = { copay: 0, nonpay: 0, paid: 0, unpaid: 0 }, byMethod = {};
    bills.filter(b => b.record_date.startsWith(month) && recById[b.recipient_id]).sort((a, b) => recById[a.recipient_id].name.localeCompare(recById[b.recipient_id].name, 'ko')).forEach(b => {
      const r = recById[b.recipient_id], d = b.data || {}, s = state(b, today), pays = d.payments?.length ? d.payments : [null];
      sum.copay += n(d.copay); sum.nonpay += n(d.nonpay); sum.paid += s.paid; sum.unpaid += s.unpaid;
      pays.forEach((p, i) => {
        if (p) byMethod[p.method] = (byMethod[p.method] || 0) + n(p.amount);
        rows.push(`<tr><td>${i ? '' : esc(r.name)}</td><td>${i ? '' : esc(r.copay_rate ?? '') + (i || r.copay_rate == null ? '' : '%')}</td><td class="r">${i ? '' : n(d.days)}</td><td class="r">${i ? '' : won(d.copay)}</td><td class="r">${i ? '' : won(d.nonpay)}</td><td class="r">${i ? '' : won(s.total)}</td><td>${p ? esc(p.date) : ''}</td><td>${p ? esc(p.payer || '') : ''}</td><td>${p ? esc(p.method) : ''}</td><td class="r">${p ? won(p.amount) : ''}</td><td class="r">${i ? '' : won(s.unpaid)}</td><td>${i ? '' : esc(s.status)}</td></tr>`);
      });
    });
    const methods = Object.entries(byMethod).map(([k, v]) => `${esc(k)} ${won(v)}원`).join(' · ');
    return page(`본인부담금 수납대장 ${month}`, `<h1>본인부담금 수납대장 (${esc(month)})</h1><p class="sub">${esc(company?.name || '')}</p>
<table><thead><tr><th>수급자</th><th>본인부담률</th><th>이용일수</th><th>본인부담금</th><th>비급여</th><th>청구 합계</th><th>입금날짜</th><th>입금자명</th><th>방법</th><th>입금액</th><th>미납액</th><th>상태</th></tr></thead>
<tbody>${rows.join('') || '<tr><td colspan="12">기록이 없습니다.</td></tr>'}</tbody><tfoot><tr><td colspan="3">합계</td><td class="r">${won(sum.copay)}</td><td class="r">${won(sum.nonpay)}</td><td class="r">${won(sum.copay + sum.nonpay)}</td><td colspan="3">${methods}</td><td class="r">${won(sum.paid)}</td><td class="r">${won(sum.unpaid)}</td><td></td></tr></tfoot></table>`);
  }
  // 연말정산 의료비 공제용 납부확인서 — 급여 본인부담금만 (비급여 식재료비 등 제외), 받은 돈은 본인부담금부터 채운 것으로 계산
  function buildReceipt(rec, bills, year, company, issuedOn) {
    let sum = 0;
    const rows = bills.filter(b => b.recipient_id === rec.id && b.record_date.startsWith(String(year))).sort((a, b) => a.record_date.localeCompare(b.record_date)).map(b => {
      const d = b.data || {}, paid = Math.min(state(b, '0000-00-00').paid, n(d.copay)); sum += paid;
      const last = (d.payments || []).map(p => p.date).sort().pop() || '';
      return `<tr><td>${esc(b.record_date.slice(0, 7))}</td><td class="r">${won(d.copay)}</td><td class="r">${won(paid)}</td><td>${esc(last)}</td></tr>`;
    }).join('');
    return page(`납부확인서 ${rec.name} ${year}`, `<style>@page{size:A4 portrait}</style><h1>장기요양 본인부담금 납부확인서</h1><p class="sub">${esc(year)}년 귀속 (의료비 공제용)</p>
<table style="margin-bottom:10px"><tr><th style="width:18%">수급자</th><td>${esc(rec.name)}</td><th style="width:18%">장기요양등급</th><td>${esc(rec.care_grade || '')}</td></tr><tr><th>보호자</th><td>${esc(rec.guardian_name || '')}${rec.guardian_relation ? ' (' + esc(rec.guardian_relation) + ')' : ''}</td><th>장기요양기관</th><td>${esc(company?.name || '')}</td></tr></table>
<table><thead><tr><th>이용월</th><th>본인부담금</th><th>납부액</th><th>최종 납부일</th></tr></thead><tbody>${rows || '<tr><td colspan="4">기록이 없습니다.</td></tr>'}</tbody><tfoot><tr><td>합계</td><td></td><td class="r">${won(sum)}</td><td></td></tr></tfoot></table>
<p style="margin-top:14px">위 금액은 노인장기요양보험법에 따른 급여 본인부담금으로 납부한 금액임을 확인합니다. 비급여(식재료비·간식비 등)는 포함하지 않았습니다.</p>
<p style="text-align:right;margin-top:30px">${esc(issuedOn)}<br><br>${esc(company?.name || '')} 대표 (인)</p>`);
  }
  // ── 급여비용명세서(노인장기요양보험법 시행규칙 별지 제24호서식 항목) ──
  const ISSUE_METHODS = ['직접 전달', '우편', '문자', '이메일', '장기요양 앱'];
  const NP = [['meal', '식사재료비'], ['room', '상급침실 이용 추가비용'], ['beauty', '이·미용비'], ['etc', '그 밖의 비급여']];
  const npSum = np => NP.reduce((t, [k]) => t + n(np?.[k]), 0);
  // 명세서 번호: 이용월(YYYYMM)-순번 (예: 202612-01)
  function nextIssueNo(bills, month) {
    const pre = month.replace('-', ''), used = bills.map(b => b.data?.issue?.no || '').filter(x => x.startsWith(pre + '-')).map(x => Number(x.split('-')[1]) || 0);
    return `${pre}-${String((used.length ? Math.max(...used) : 0) + 1).padStart(2, '0')}`;
  }
  function validateIssue(i) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(i.on || '')) return '명세서 발급일을 입력하세요.';
    if (!ISSUE_METHODS.includes(i.method)) return '발급 방법을 고르세요.';
    if (!String(i.to || '').trim()) return '수령자(받은 사람)를 적으세요.';
    if (i.method !== '직접 전달' && i.method !== '장기요양 앱' && !String(i.evidence || '').trim()) return '우편·문자·이메일로 보냈으면 발송 증빙(영수증, 보낸 화면 캡처 등)을 적어 두세요.';
    return null;
  }
  function buildStatement(rec, bill, company, period) {
    const d = bill.data || {}, s = state(bill, '0000-00-00'), total = n(d.claim_total), nhis = Math.max(total - n(d.copay), 0), np = d.np || {}, hasNp = npSum(np) > 0;
    const npRows = hasNp ? NP.map(([k, l]) => `<tr><td colspan="2">${l}</td><td class="r">${won(np[k])}</td></tr>`).join('') : `<tr><td colspan="2">비급여 합계</td><td class="r">${won(d.nonpay)}</td></tr>`;
    const one = copy => `<section class="pg"><p class="form">■ 노인장기요양보험법 시행규칙 [별지 제24호서식]에 따른 항목</p><h1>장기요양급여비용 명세서</h1><p class="copy">(${copy})</p>
<table><tr><th>명세서 번호</th><td>${esc(d.issue?.no || '')}</td><th>급여제공기간</th><td>${esc(period.from)} ~ ${esc(period.to)}</td></tr>
<tr><th>수급자 성명</th><td>${esc(rec.name)}</td><th>장기요양인정번호</th><td>${esc(rec.recognition_no || '')}</td></tr>
<tr><th>장기요양등급</th><td>${esc(rec.care_grade || '')}</td><th>본인부담률</th><td>${rec.copay_rate != null ? esc(rec.copay_rate) + '%' : ''}</td></tr>
<tr><th>장기요양기관</th><td colspan="3">${esc(company?.name || '')}</td></tr></table>
<table><thead><tr><th colspan="2">항목</th><th>금액(원)</th></tr></thead><tbody>
<tr><td rowspan="3" style="width:18%;text-align:center">급여</td><td>본인부담금 ①</td><td class="r">${won(d.copay)}</td></tr><tr><td>공단부담금 ②</td><td class="r">${total ? won(nhis) : ''}</td></tr><tr><td>급여 계 (①+②)</td><td class="r">${total ? won(total) : ''}</td></tr>
<tr><td colspan="3" style="background:#f8fafc;text-align:center">비급여 ③</td></tr>${npRows}
<tr><th colspan="2">수급자 부담 합계 (①+③)</th><th class="r">${won(s.total)}</th></tr><tr><td colspan="2">이미 납부한 금액</td><td class="r">${won(s.paid)}</td></tr><tr><th colspan="2">납부할 금액</th><th class="r">${won(s.unpaid)}</th></tr></tbody></table>
<p>${d.due ? `납부 마감일: ${esc(d.due)}` : ''}</p><p style="text-align:right;margin-top:24px">${esc(d.issue?.on || '')}<br><br>${esc(company?.name || '')} 대표 (인)</p>
${copy === '기관 보관용' ? `<table style="margin-top:14px"><tr><th>발급 방법</th><td>${esc(d.issue?.method || '')}</td><th>수령자</th><td>${esc(d.issue?.to || '')}</td><th>수령자 서명</th><td style="width:22%"></td></tr></table>` : ''}</section>`;
    return `<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><title>급여비용명세서 ${esc(rec.name)} ${esc(d.issue?.no || '')}</title><style>@page{size:A4;margin:15mm}body{font-family:'Malgun Gothic','Apple SD Gothic Neo',sans-serif;font-size:11pt;color:#111;margin:0}.pg{page-break-after:always}.pg:last-child{page-break-after:auto}.form{font-size:9pt;margin:0}h1{text-align:center;font-size:18pt;margin:6px 0 0}.copy{text-align:center;margin:2px 0 10px}table{width:100%;border-collapse:collapse;margin-bottom:10px}th,td{border:1px solid #333;padding:6px}th{background:#eef2f7}td.r,th.r{text-align:right}</style></head><body>${one('수급자 보관용')}${one('기관 보관용')}</body></html>`;
  }
  // 급여비용명세서 발급대장
  function buildIssueLedger(bills, recById, month, company) {
    const list = bills.filter(b => b.record_date.startsWith(month) && recById[b.recipient_id]).sort((a, b) => (a.data?.issue?.no || 'z').localeCompare(b.data?.issue?.no || 'z') || recById[a.recipient_id].name.localeCompare(recById[b.recipient_id].name, 'ko'));
    const rows = list.map(b => { const d = b.data || {}, i = d.issue || {}; return `<tr><td>${esc(i.no || '')}</td><td>${esc(recById[b.recipient_id].name)}</td><td class="r">${won(n(d.copay) + n(d.nonpay))}</td><td>${esc(i.on || '')}</td><td>${esc(i.method || '')}</td><td>${esc(i.to || '')}</td><td>${esc(i.evidence || '')}</td><td>${i.method === '직접 전달' ? (i.signed ? '서명 받음' : '') : i.on ? '해당 없음' : ''}</td><td>${i.on ? '' : '<b>미발급</b>'}</td></tr>`; }).join('');
    return page(`급여비용명세서 발급대장 ${month}`, `<h1>급여비용명세서 발급대장 (${esc(month)} 이용분)</h1><p class="sub">${esc(company?.name || '')}</p>
<table><thead><tr><th>명세서 번호</th><th>수급자</th><th>수급자 부담액</th><th>발급일</th><th>방법</th><th>수령자</th><th>발송 증빙</th><th>서명</th><th>비고</th></tr></thead><tbody>${rows || '<tr><td colspan="9">기록이 없습니다.</td></tr>'}</tbody></table>
<p style="font-size:9pt;margin-top:8px">※ 명세서는 2부 출력해 수급자(보호자)에게 1부, 기관에 1부 보관합니다. 본인부담금을 받으면 수납대장에 기록합니다.</p>`);
  }
  // ── 미납관리(1차 유선·문자 → 2차 독촉장 내용증명 → 3차 지급명령) ──
  const STAGES = ['1차 유선·문자 납부요청', '2차 독촉장(내용증명) 발송', '3차 지급명령(독촉절차) 신청'];
  const stageNo = r => { const i = STAGES.indexOf(r?.stage); return i < 0 ? 0 : i + 1; };
  // 수급자별 누적 미납: 기한 지난 미납 달과 금액, 마지막 독촉, 진행 단계
  function arrearsList(bills, recs, today) {
    const byRec = {};
    bills.forEach(b => {
      const s = state(b, today); if (!s.unpaid) return;
      const r = (byRec[b.recipient_id] = byRec[b.recipient_id] || { rid: b.recipient_id, months: [], total: 0, overdue: 0, reminders: [] });
      r.months.push({ month: b.record_date.slice(0, 7), unpaid: s.unpaid, due: b.data?.due || '', overdue: s.overdue, reminded: (b.data?.reminders || []).length > 0 });
      r.total += s.unpaid; if (s.overdue) r.overdue += s.unpaid;
      (b.data?.reminders || []).forEach(x => r.reminders.push({ ...x, month: b.record_date.slice(0, 7) }));
    });
    return Object.values(byRec).filter(r => recs.some(x => x.id === r.rid)).map(r => {
      r.months.sort((a, b) => a.month.localeCompare(b.month)); r.reminders.sort((a, b) => String(a.date).localeCompare(String(b.date)));
      const last = r.reminders[r.reminders.length - 1] || null, stage = Math.max(0, ...r.reminders.map(stageNo));
      const silent = r.months.filter(m => m.overdue && !m.reminded).map(m => m.month);
      return { ...r, name: recs.find(x => x.id === r.rid).name, last, stage, silent };
    }).sort((a, b) => b.overdue - a.overdue);
  }
  function arrearsAlerts(a, today) {
    const out = [];
    if (a.silent.length) out.push({ level: 'red', text: `${a.silent.join(', ')} 미납인데 독촉 기록이 없습니다 — 독촉하지 않으면 본인부담금 면제로 볼 수 있습니다` });
    const n = a.months.filter(m => m.overdue).length;
    if (n >= 2 && a.stage < 2) out.push({ level: 'amber', text: `${n}개월 미납 — 2차 독촉장(내용증명) 발송을 검토하세요` });
    else if (n >= 3 && a.stage < 3) out.push({ level: 'brown', text: `${n}개월 미납 — 계약서의 해지 조건과 지급명령(독촉절차) 신청을 검토하세요` });
    return out;
  }
  // 2차 독촉장(내용증명용)
  function buildDunning(o) {
    const { rec, arrears, company = {}, on, payBy, account = '' } = o;
    const rows = arrears.months.map(m => `<tr><td>${esc(m.month)}</td><td>${esc(m.due)}</td><td class="r">${won(m.unpaid)}원</td></tr>`).join('');
    const tried = arrears.reminders.map(x => `${esc(x.date)} ${esc(x.stage || '')} ${esc(x.memo || '')}`).join('<br>');
    return page(`본인부담금 납부 독촉장 ${rec.name}`, `<style>@page{size:A4 portrait;margin:20mm}body{font-size:11pt;line-height:1.75}</style><h1>장기요양 본인부담금 납부 독촉장</h1>
<table style="margin:12px 0"><tr><th style="width:20%">수신</th><td>${esc(rec.guardian_name || rec.name)} 님${rec.guardian_name ? ` (수급자 ${esc(rec.name)} 님의 ${esc(rec.guardian_relation || '보호자')})` : ''}</td></tr><tr><th>발신</th><td>${esc(company.name || '')}</td></tr><tr><th>제목</th><td>장기요양 본인부담금 미납액 납부 요청(독촉)</td></tr></table>
<p>귀하께서 이용하신 장기요양급여의 본인부담금이 아래와 같이 납부되지 않았습니다. 노인장기요양보험법 제40조에 따른 본인부담금은 기관이 임의로 면제하거나 감경할 수 없으므로, 아래 기한까지 납부하여 주시기 바랍니다.</p>
<table><thead><tr><th>이용월</th><th>원래 납부기한</th><th>미납액</th></tr></thead><tbody>${rows}</tbody><tfoot><tr><th colspan="2">합계</th><th class="r">${won(arrears.total)}원</th></tr></tfoot></table>
<p><b>납부 기한: ${esc(payBy || '')}</b>${account ? `<br>입금 계좌: ${esc(account)}` : ''}</p>
${tried ? `<p style="font-size:9.5pt">그동안의 납부 요청: <br>${tried}</p>` : ''}
<p>기한까지 납부되지 않으면 이용계약서의 계약해지 조건에 따른 조치와 법원 지급명령(독촉절차) 신청 등 법적 절차를 진행할 수 있음을 알려드립니다. 이미 납부하셨다면 이 통지는 무시하셔도 됩니다.</p>
<p style="text-align:right;margin-top:30px">${esc(on || '')}<br><br>${esc(company.name || '')} 대표 (인)</p>`);
  }
  function buildArrearsReport(list, company, today) {
    const rows = list.map(a => `<tr><td>${esc(a.name)}</td><td>${a.months.map(m => `${esc(m.month)} ${won(m.unpaid)}`).join('<br>')}</td><td class="r">${won(a.total)}</td><td>${a.stage ? esc(STAGES[a.stage - 1]) : '<b>독촉 없음</b>'}</td><td>${a.last ? `${esc(a.last.date)} ${esc(a.last.memo || '')}` : ''}</td></tr>`).join('');
    return page(`본인부담금 미납 현황 ${today}`, `<h1>본인부담금 미납 현황 (${esc(today)} 기준)</h1><p class="sub">${esc(company?.name || '')}</p><table><thead><tr><th>수급자</th><th>미납 월·금액</th><th>누적 미납</th><th>진행 단계</th><th>마지막 독촉</th></tr></thead><tbody>${rows || '<tr><td colspan="5">미납이 없습니다.</td></tr>'}</tbody><tfoot><tr><td colspan="2">합계</td><td class="r">${won(list.reduce((t, a) => t + a.total, 0))}</td><td colspan="2"></td></tr></tfoot></table>
<p style="font-size:9pt;margin-top:8px">※ 기관이 독촉을 제대로 하지 않으면 공단이 본인부담금 면제행위로 볼 수 있습니다. 납부요청(문자·통화)·독촉장(내용증명) 증빙을 보관하세요.</p>`);
  }
  // 수납대장 합계와 통장 입금액 대조(현금은 통장에 넣은 뒤 대조)
  function reconcile(bills, month, bankTotal) {
    const paid = bills.filter(b => b.record_date.startsWith(month)).reduce((t, b) => t + (b.data?.payments || []).reduce((s, p) => s + n(p.amount), 0), 0);
    const bank = bankTotal === '' || bankTotal == null ? null : n(bankTotal);
    return { paid, bank, diff: bank == null ? null : bank - paid };
  }
  root.DHHomecareCopay = { STAGES, arrearsList, arrearsAlerts, buildDunning, buildArrearsReport, reconcile, METHODS, n, won, dueOf, daysFromSchedules, copayOf, state, validate, arrears, smsText, buildLedger, buildReceipt, ISSUE_METHODS, NP, npSum, nextIssueNo, validateIssue, buildStatement, buildIssueLedger };
})(globalThis);
