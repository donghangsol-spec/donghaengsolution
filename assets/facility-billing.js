// 요양원 3단계: 요양비·본인부담금 계산 모듈
// - 1일 수가 × 재원일수, 외박·입원 종일은 50% (1회 최대 10일, 한 달 최대 15일)
// - 본인부담금 = 급여총액 × 본인부담률, 10원 미만 버림 / 공단부담금 = 나머지
// - 식사재료비 = 급여기록지 식사 제공 횟수 × 1끼 단가, 간식비 = 시설에 계신 날 × 1일 단가
(function (root) {
  'use strict';
  const R = root.DHFacilityRecords;
  const HALF_PER_TIME = 10, HALF_PER_MONTH = 15;
  const COPAY_RATES = [20, 12, 8, 0];
  const floor10 = n => Math.floor(n / 10) * 10;
  const pad = n => String(n).padStart(2, '0');
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const won = n => (Number(n) || 0).toLocaleString('ko-KR');
  const valid = s => /^\d{4}-\d{2}-\d{2}/.test(String(s || ''));
  const kstStart = d => Date.parse(d + 'T00:00:00+09:00');
  const addDay = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);

  function rateFor(grade, s) {
    if (!s) return 0;
    const g = String(grade || '');
    if (g.startsWith('1')) return s.grade1;
    if (g.startsWith('2')) return s.grade2;
    if (/^[345]/.test(g)) return s.grade3_5;
    return 0;
  }

  // 이 외박·입원 한 건이 하루 종일 걸친 날짜 목록
  function eventFullDays(ev, fromDay, toDay) {
    const out = [], st = Date.parse(ev.start_at), en = ev.end_at ? Date.parse(ev.end_at) : null;
    for (let d = fromDay; d <= toDay; d = addDay(d, 1)) {
      const s = kstStart(d), e = s + 86400000;
      if (st < s && (en !== null ? en >= e : ev.status !== '완료')) out.push(d);
    }
    return out;
  }

  // 한 달 동안의 일수 나누기
  function splitDays(resident, ym, events) {
    const days = R.monthDays(ym), first = days[0], last = days[days.length - 1];
    if (!valid(resident.admission_date)) return { stay: [], full: [], half: [], excess: [] };
    const from = resident.admission_date > first ? resident.admission_date : first;
    const to = valid(resident.discharge_date) && resident.discharge_date < last ? resident.discharge_date : last;
    if (from > to) return { stay: [], full: [], half: [], excess: [] };
    const stay = days.filter(d => d >= from && d <= to);
    const half = [], excess = [], away = new Set();
    events.filter(ev => ev.recipient_id === resident.id && (ev.kind === '외박' || ev.kind === '입원') && ev.status !== '취소')
      .sort((a, b) => Date.parse(a.start_at) - Date.parse(b.start_at))
      .forEach(ev => {
        // 1회 10일은 외박 시작부터 센다(지난달에 시작했어도)
        const startDay = R.kstDate(ev.start_at);
        eventFullDays(ev, startDay < from ? startDay : from, to).forEach((d, i) => {
          if (d < from || away.has(d)) return;
          away.add(d);
          (i < HALF_PER_TIME ? half : excess).push(d);
        });
      });
    half.sort();
    while (half.length > HALF_PER_MONTH) excess.push(half.pop());
    const full = stay.filter(d => !away.has(d));
    return { stay, full, half, excess: excess.sort() };
  }

  function mealCount(records, recipientId, ym) {
    let n = 0;
    records.filter(r => r.recipient_id === recipientId && String(r.record_date).startsWith(ym)).forEach(r => {
      ['meal_breakfast', 'meal_lunch', 'meal_dinner'].forEach(k => { if (r[k] && !String(r[k]).startsWith('금식')) n++; });
    });
    return n;
  }

  function totals(b) {
    const careTotal = Math.floor((Number(b.daily_rate) || 0) * (Number(b.full_days) || 0) + (Number(b.daily_rate) || 0) * (Number(b.half_days) || 0) / 2);
    const copay = floor10(careTotal * (Number(b.copay_rate) || 0) / 100);
    const meal = (Number(b.meal_count) || 0) * (Number(b.meal_unit) || 0);
    const snack = (Number(b.snack_days) || 0) * (Number(b.snack_unit) || 0);
    return { care_total: careTotal, copay_amount: copay, nhis_amount: careTotal - copay, meal_amount: meal, snack_amount: snack };
  }
  const totalDue = b => ['copay_amount', 'meal_amount', 'snack_amount', 'room_amount', 'haircut_amount', 'other_amount'].reduce((t, k) => t + (Number(b[k]) || 0), 0);

  // 한 사람 한 달 명세서 계산 (저장할 줄 + 참고 정보)
  function computeBill(o) {
    const r = o.resident, s = o.settings, warn = [];
    const split = splitDays(r, o.ym, o.events || []);
    const rate = rateFor(r.care_grade, s);
    if (!s) warn.push(`${o.ym.slice(0, 4)}년 수가가 등록되어 있지 않습니다`);
    else if (!rate) warn.push('등급이 없거나 시설급여 등급(1~5등급)이 아닙니다');
    const copayRate = r.copay_rate == null || r.copay_rate === '' ? 20 : Number(r.copay_rate);
    if (!COPAY_RATES.includes(copayRate)) warn.push(`본인부담률 ${copayRate}%는 시설급여 기준(20·12·8·0%)이 아닙니다`);
    const meals = mealCount(o.records || [], r.id, o.ym);
    if (split.stay.length && !meals && s?.meal_per_meal) warn.push('급여기록지에 식사 기록이 없어 식사재료비가 0원입니다');
    if (split.excess.length) warn.push(`외박·입원 ${split.excess.length}일은 산정 한도(1회 10일·월 15일)를 넘어 급여비용에서 뺐습니다`);
    const base = {
      care_grade: r.care_grade || null, daily_rate: rate, copay_rate: copayRate,
      full_days: split.full.length, half_days: split.half.length,
      meal_count: meals, meal_unit: s?.meal_per_meal || 0, snack_days: split.full.length, snack_unit: s?.snack_per_day || 0
    };
    const row = { ...base, ...totals(base), room_amount: o.keep?.room_amount || 0, haircut_amount: o.keep?.haircut_amount || 0, other_amount: o.keep?.other_amount || 0, other_note: o.keep?.other_note || null };
    row.total_due = totalDue(row);
    return { row, split, warnings: warn };
  }

  // 사람이 고친 값으로 다시 합계 맞추기
  function recompute(b) {
    const t = totals(b), out = { ...b, ...t };
    out.total_due = totalDue(out);
    return out;
  }

  function paidOf(payments, billId) { return payments.filter(p => p.bill_id === billId).reduce((t, p) => t + Number(p.amount || 0), 0); }

  function ledger(bills, payments) {
    return bills.map(b => { const paid = paidOf(payments, b.id); return { bill: b, paid, unpaid: b.total_due - paid, state: paid <= 0 ? '미납' : paid < b.total_due ? '일부 납부' : paid === b.total_due ? '완납' : '초과 납부' }; });
  }

  // ───────── 출력 ─────────
  const CSS = `@page{size:A4;margin:12mm}*{box-sizing:border-box}body{font-family:'Malgun Gothic','Apple SD Gothic Neo','Noto Sans KR',sans-serif;color:#111;margin:0;font-size:10pt}
.pg{page-break-after:always}.pg:last-child{page-break-after:auto}h1{text-align:center;font-size:18pt;margin:6px 0 2px}.sub{text-align:center;font-size:9pt;margin-bottom:8px}
table{width:100%;border-collapse:collapse;table-layout:fixed}td,th{border:1px solid #333;padding:5px 6px;vertical-align:middle}th{background:#f3f4f6;font-weight:600}
td.n{text-align:right}.big td{font-size:11.5pt;font-weight:700}.calc{white-space:pre-line;font-size:9pt;line-height:1.5}.sign{margin-top:16px;text-align:right;line-height:1.9}.note{font-size:8.5pt;margin-top:8px;color:#333}
.led th,.led td{font-size:9pt;padding:4px}.led td{text-align:right}.led td.l{text-align:left}`;

  function calcText(b, split) {
    const lines = [];
    if (b.full_days) lines.push(`급여: 1일 ${won(b.daily_rate)}원 × ${b.full_days}일 = ${won(b.daily_rate * b.full_days)}원`);
    if (b.half_days) lines.push(`외박·입원(50%): ${won(b.daily_rate / 2)}원 × ${b.half_days}일 = ${won(Math.floor(b.daily_rate * b.half_days / 2))}원`);
    lines.push(`본인부담금: ${won(b.care_total)}원 × ${b.copay_rate}% (10원 미만 버림) = ${won(b.copay_amount)}원`);
    if (b.meal_amount) lines.push(`식사재료비: ${won(b.meal_unit)}원 × ${b.meal_count}끼 = ${won(b.meal_amount)}원`);
    if (b.snack_amount) lines.push(`간식비: ${won(b.snack_unit)}원 × ${b.snack_days}일 = ${won(b.snack_amount)}원`);
    if (split && split.half.length) lines.push(`외박·입원일: ${split.half.map(d => +d.slice(8)).join(', ')}일`);
    return lines.join('\n');
  }

  function statementPage(o) {
    const b = o.bill, r = o.resident, [y, m] = b.ym.split('-').map(Number), last = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const nonCovered = (b.meal_amount || 0) + (b.snack_amount || 0) + (b.room_amount || 0) + (b.haircut_amount || 0) + (b.other_amount || 0);
    const paid = o.paid || 0;
    return `<section class="pg"><h1>장기요양급여비용 명세서</h1><div class="sub">(시설급여) · ${y}년 ${m}월분</div>
<table><colgroup><col style="width:18%"><col style="width:32%"><col style="width:18%"><col></colgroup>
<tr><th>수급자 성명</th><td>${esc(r.name)}</td><th>장기요양인정번호</th><td>${esc(r.recognition_no || '')}</td></tr>
<tr><th>장기요양등급</th><td>${esc(b.care_grade || '')}</td><th>본인부담률</th><td>${b.copay_rate}%</td></tr>
<tr><th>급여제공기간</th><td colspan="3">${y}. ${pad(m)}. 01. ~ ${y}. ${pad(m)}. ${pad(last)}. (재원 ${b.full_days + b.half_days}일${b.half_days ? `, 외박·입원 ${b.half_days}일 포함` : ''})</td></tr></table>
<table style="margin-top:8px"><colgroup><col style="width:18%"><col style="width:42%"><col></colgroup>
<tr><th rowspan="3">급여</th><td>본인부담금 ①</td><td class="n">${won(b.copay_amount)}</td></tr><tr><td>공단부담금 ②</td><td class="n">${won(b.nhis_amount)}</td></tr><tr><td>급여 계 (①+②)</td><td class="n">${won(b.care_total)}</td></tr>
<tr><th rowspan="6">비급여</th><td>식사재료비</td><td class="n">${won(b.meal_amount)}</td></tr><tr><td>간식비</td><td class="n">${won(b.snack_amount)}</td></tr><tr><td>상급침실 이용에 따른 추가비용</td><td class="n">${won(b.room_amount)}</td></tr><tr><td>이·미용비</td><td class="n">${won(b.haircut_amount)}</td></tr><tr><td>기타${b.other_note ? ` (${esc(b.other_note)})` : ''}</td><td class="n">${won(b.other_amount)}</td></tr><tr><td>비급여 계 ③</td><td class="n">${won(nonCovered)}</td></tr>
<tr class="big"><th colspan="2">수급자 부담 총액 (①+③)</th><td class="n">${won(b.total_due)}</td></tr>
<tr><th colspan="2">이미 납부한 금액</th><td class="n">${won(paid)}</td></tr>
<tr class="big"><th colspan="2">납부할 금액</th><td class="n">${won(Math.max(0, b.total_due - paid))}</td></tr>
<tr><th>금액산정내용</th><td colspan="2" class="calc">${esc(calcText(b, o.split))}</td></tr>
${b.note ? `<tr><th>비고</th><td colspan="2">${esc(b.note)}</td></tr>` : ''}</table>
${o.account ? `<div class="note">납부 계좌: ${esc(o.account)}</div>` : ''}
<div class="sign">${esc(o.issued || '')}<br>장기요양기관명: ${esc(o.facilityName || '')} ${o.facilityCode ? `(기관기호 ${esc(o.facilityCode)})` : ''}<br>대표자: ${esc(o.ceo || '')} (인)</div>
<div class="note">※ 식사재료비, 간식비, 상급침실 이용 추가비용, 이·미용비는 장기요양급여 대상이 아니어서 전액 본인이 부담합니다.</div></section>`;
  }

  function buildStatements(list) {
    return `<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><title>장기요양급여비용 명세서</title><style>${CSS}</style></head><body>${list.map(statementPage).join('')}</body></html>`;
  }

  function buildLedger(o) {
    const rows = o.rows, sum = k => rows.reduce((t, x) => t + (Number(k(x)) || 0), 0);
    return `<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><title>본인부담금 수납대장 ${esc(o.ym)}</title><style>${CSS}@page{size:A4 landscape}</style></head><body><section class="pg"><h1>본인부담금 수납대장</h1><div class="sub">${esc(o.facilityName || '')} · ${esc(o.ym)}</div>
<table class="led"><tr><th style="width:4%">번호</th><th>입소자</th><th>등급</th><th>부담률</th><th>급여총액</th><th>본인부담금</th><th>비급여</th><th>청구 합계</th><th>수납액</th><th>미수금</th><th>상태</th><th>수납일·방법</th></tr>
${rows.map((x, i) => `<tr><td>${i + 1}</td><td class="l">${esc(x.name)}</td><td class="l">${esc(x.bill.care_grade || '')}</td><td>${x.bill.copay_rate}%</td><td>${won(x.bill.care_total)}</td><td>${won(x.bill.copay_amount)}</td><td>${won(x.bill.total_due - x.bill.copay_amount)}</td><td>${won(x.bill.total_due)}</td><td>${won(x.paid)}</td><td>${won(x.unpaid)}</td><td class="l">${esc(x.state)}</td><td class="l">${esc(x.payText || '')}</td></tr>`).join('')}
<tr><th colspan="4">합계</th><th style="text-align:right">${won(sum(x => x.bill.care_total))}</th><th style="text-align:right">${won(sum(x => x.bill.copay_amount))}</th><th style="text-align:right">${won(sum(x => x.bill.total_due - x.bill.copay_amount))}</th><th style="text-align:right">${won(sum(x => x.bill.total_due))}</th><th style="text-align:right">${won(sum(x => x.paid))}</th><th style="text-align:right">${won(sum(x => x.unpaid))}</th><th colspan="2"></th></tr></table></section></body></html>`;
  }

  root.DHFacilityBilling = { HALF_PER_TIME, HALF_PER_MONTH, COPAY_RATES, floor10, rateFor, splitDays, mealCount, computeBill, recompute, totalDue, paidOf, ledger, calcText, buildStatements, buildLedger, won };
})(typeof globalThis !== 'undefined' ? globalThis : this);
