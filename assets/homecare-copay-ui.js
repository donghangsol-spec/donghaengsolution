// 재가 본인부담금 청구·수납 화면
(function () {
  'use strict';
  const C = window.DHHomecareCopay, TK = 'hc_copay', TS = 'hc_copay_setting', TR = 'hc_copay_recon';
  const pad = x => String(x).padStart(2, '0');
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const prevMonth = () => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 1); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; };
  const missing = e => e && (e.code === '42P01' || e.code === 'PGRST205' || e.code === '42703' || /does not exist|schema cache/i.test(e.message || ''));
  const opts = (list, cur) => '<option value="">-</option>' + list.map(v => `<option${v === cur ? ' selected' : ''}>${esc(v)}</option>`).join('');
  const inp = 'padding:6px;border:1px solid #cbd5e1;border-radius:7px';
  const st = { seq: 0, company: null, ready: null, recs: [], bills: [], scheds: [], setting: null, month: prevMonth(), sel: null, pays: [], rems: [], onlyUnpaid: false };

  $('#ccRoot').innerHTML = `<style>#hccopay .r{text-align:right}#hccopay .mini input,#hccopay .mini select{width:100%;padding:5px;border:1px solid #cbd5e1;border-radius:6px;font:inherit;font-size:13px}#hccopay textarea{width:100%;padding:7px;border:1px solid #cbd5e1;border-radius:7px;font:inherit}</style>
<div class="card"><div class="toolbar"><div><div class="sectionTitle">본인부담금 (재가)</div><div class="muted">공단에 급여비용을 청구한 뒤 수급자별 본인부담금을 확인하고, 안내 문자 → 수납 → 미납 독촉까지 기록합니다. 본인부담금은 기관 마음대로 면제·감경하거나 직원에게 대신 내게 할 수 없습니다.</div></div>
<div class="toolbar"><label class="muted">이용월 <input id="ccMonth" type="month" style="${inp}"></label><label class="muted" style="display:inline-flex;gap:5px;align-items:center"><input id="ccUnpaid" type="checkbox" style="width:auto;margin:0"> 미납만</label><button id="ccFill" class="btn secondary" type="button">일정으로 이 달 청구 만들기</button><button id="ccLedger" class="btn secondary" type="button">수납대장 출력</button><button id="ccILedger" class="btn secondary" type="button">명세서 발급대장</button></div></div>
<div id="ccSum" class="muted" style="margin-top:6px"></div><div class="toolbar" style="justify-content:flex-start;flex-wrap:wrap;margin-top:6px"><label class="muted">이 달 이용분 통장 입금 합계(원) <input id="ccBank" type="number" min="0" style="${inp};width:140px"></label><button id="ccBankSave" class="btn secondary" type="button">수납대장과 대조</button><span id="ccBankMsg" class="muted"></span></div><div class="notice ccNotice" hidden style="margin-top:8px"></div></div>
<div class="card" style="margin-top:13px"><details id="ccSetBox"><summary style="cursor:pointer"><b>안내 문자 설정</b> <span class="muted">(입금 계좌·납부 마감일)</span></summary>
<div class="form" style="margin-top:8px"><label style="grid-column:1/-1">입금 계좌 (은행·계좌번호·예금주)<input id="ccAcc" maxlength="80" placeholder="예: ○○은행 000-0000-0000 (예금주 기관명)"></label><label>납부 마감일 (다음 달)<input id="ccDue" type="number" min="1" max="31" placeholder="25"></label><label style="grid-column:1/-1">문자 끝인사<input id="ccTail" maxlength="120" placeholder="예: 문의 000-0000-0000"></label></div>
<button id="ccSetSave" class="btn secondary" type="button" style="margin-top:6px">설정 저장</button> <span id="ccSetMsg" class="muted"></span></details></div>
<div class="card" style="margin-top:13px"><div class="tablewrap"><table><thead><tr><th>수급자</th><th>본인부담률</th><th class="r">이용일수</th><th class="r">본인부담금</th><th class="r">비급여</th><th class="r">받은 돈</th><th class="r">미납</th><th>상태</th><th>지난 미납</th><th></th></tr></thead><tbody id="ccRows"></tbody></table></div></div>
<div class="card" style="margin-top:13px"><div class="toolbar"><div><div class="sectionTitle" style="font-size:16px">미납 현황 (누적)</div><div class="muted">1차 유선·문자 납부요청 → 2차 독촉장(내용증명) → 3차 지급명령(독촉절차) 순서로 진행하고 증빙을 보관합니다. 독촉하지 않으면 공단이 본인부담금 면제로 볼 수 있습니다.</div></div><div class="toolbar"><label class="muted">독촉장 납부기한 <input id="ccPayBy" type="date" style="${inp}"></label><button id="ccArrPrint" class="btn secondary" type="button">미납 현황표 출력</button></div></div>
<div class="tablewrap" style="margin-top:6px"><table><thead><tr><th>수급자</th><th>미납 월·금액</th><th class="r">누적 미납</th><th>진행 단계</th><th>마지막 독촉</th><th>확인할 일</th><th></th></tr></thead><tbody id="ccArrRows"></tbody></table></div></div>
<div class="card" id="ccForm" hidden style="margin-top:13px"><div class="toolbar"><div class="sectionTitle" id="ccTitle" style="font-size:16px"></div><div class="toolbar"><button id="ccSms" class="btn secondary" type="button">안내 문자 복사</button><label class="muted">납부확인서 <select id="ccYear" style="${inp}"></select></label><button id="ccReceipt" class="btn secondary" type="button">출력</button></div></div>
<div class="form" style="margin-top:8px"><label>이용일수<input id="ccDays" type="number" min="0" max="31"></label><label>급여비용 총액(원)<input id="ccTotal" type="number" min="0"></label><label>본인부담금(원) <span class="muted" id="ccAuto"></span><input id="ccCopay" type="number" min="0"></label><label>비급여(식재료비 등, 원)<input id="ccNon" type="number" min="0"></label><label>납부 마감일<input id="ccDueOn" type="date"></label><label>안내 문자 보낸 날<input id="ccSent" type="date"></label></div>
<div class="form" style="margin-top:6px">${C.NP.map(([k, l]) => `<label>${l}(원)<input type="number" min="0" data-np="${k}"></label>`).join('')}</div><div class="muted" style="font-size:13px">비급여를 항목별로 넣으면 비급여 칸이 합계로 바뀌고 명세서에 항목별로 나옵니다.</div>
<div style="margin-top:12px;padding:10px;border:1px solid var(--line);border-radius:9px"><b>급여비용명세서 발급</b> <span class="muted">모든 수급자에게 급여·비급여로 나눈 명세서를 주고 발급대장에 기록합니다(2부 출력: 수급자 1부, 기관 1부).</span>
<div class="form" style="margin-top:6px"><label>명세서 번호<input id="ccINo" readonly placeholder="발급하면 자동"></label><label>발급일<input id="ccIOn" type="date"></label><label>발급 방법<select id="ccIMethod"></select></label><label>수령자<input id="ccITo" maxlength="40" placeholder="예: 보호자(딸)"></label><label style="grid-column:1/-1">발송 증빙<input id="ccIEvi" maxlength="200" placeholder="우편 영수증, 문자·이메일 보낸 화면 캡처 등"></label></div>
<label style="display:flex;gap:6px;align-items:center;margin-top:6px"><input id="ccISigned" type="checkbox" style="width:auto;margin:0"> 직접 전달하고 수령자 서명 받음</label>
<button id="ccStmt" class="btn primary" type="button" style="margin-top:6px">명세서 발급·출력</button></div>
<div style="margin-top:10px"><b>수납</b> <span class="muted">현금으로 받은 돈은 기관 통장에 넣고 기록하세요.</span><div class="tablewrap" style="margin-top:6px"><table class="mini"><thead><tr><th>입금날짜</th><th>입금자명</th><th>방법</th><th>입금액</th><th></th></tr></thead><tbody id="ccPays"></tbody></table></div><button id="ccPayAdd" class="btn secondary" type="button" style="margin-top:6px">수납 추가</button> <span id="ccBal" class="muted"></span></div>
<div style="margin-top:10px"><b>미납 독촉 기록</b><div class="tablewrap" style="margin-top:6px"><table class="mini"><thead><tr><th style="width:20%">날짜</th><th style="width:28%">단계</th><th>방법·내용 (증빙 보관)</th><th style="width:8%"></th></tr></thead><tbody id="ccRems"></tbody></table></div><button id="ccRemAdd" class="btn secondary" type="button" style="margin-top:6px">독촉 기록 추가</button></div>
<div class="toolbar" style="margin-top:10px;justify-content:flex-start;flex-wrap:wrap"><button id="ccSave" class="btn primary" type="button">저장</button><button id="ccDel" class="btn secondary" type="button" style="color:var(--bad)">삭제</button><button id="ccClose" class="btn secondary" type="button">닫기</button><span id="ccMsg" class="muted"></span></div><textarea id="ccSmsBox" rows="7" readonly hidden style="margin-top:8px"></textarea></div>`;

  async function load(force) {
    if (typeof sb === 'undefined' || !companyId) return;
    if (!force && st.company === companyId && st.ready !== null) return render();
    const cid = companyId, my = ++st.seq;
    if (st.company !== cid) st.sel = null;
    st.company = cid;
    const [r, b, s] = await Promise.all([
      sb.from('recipients').select('*').eq('company_id', cid).order('name'),
      sb.from('resident_care_records').select('*').eq('company_id', cid).in('template_key', [TK, TS, TR]).order('record_date', { ascending: false }).limit(10000),
      sb.from('care_schedules').select('recipient_id,service_date,status').eq('company_id', cid).gte('service_date', st.month + '-01').lt('service_date', C.dueOf(st.month, 1).slice(0, 7) + '-01').limit(20000)
    ]);
    if (my !== st.seq || cid !== companyId) return;
    const err = r.error || b.error, n = document.querySelector('.ccNotice');
    if (err) { st.ready = false; n.hidden = false; n.innerHTML = missing(err) ? '<b>데이터베이스 준비가 필요합니다.</b> 요양원 5단계(간호·재활·프로그램) SQL이 적용되어 있어야 합니다.' : esc('불러오지 못했습니다: ' + err.message); return render(); }
    n.hidden = true;
    st.recs = (r.data || []).filter(x => x.care_setting !== '시설');
    st.bills = (b.data || []).filter(x => x.template_key === TK); st.setting = (b.data || []).find(x => x.template_key === TS) || null; st.recons = (b.data || []).filter(x => x.template_key === TR);
    st.scheds = s.error ? [] : (s.data || []); st.schedMonth = st.month; st.ready = true;
    render();
  }
  window.renderHomeCopay = () => load(st.company !== companyId);
  const billOf = rid => st.bills.find(b => b.recipient_id === rid && b.record_date === st.month + '-01');
  const setting = () => st.setting?.data || {};

  function renderArrears() {
    const t = today(), list = C.arrearsList(st.bills, st.recs, t);
    $('#ccArrRows').innerHTML = list.length ? list.map(a => { const al = C.arrearsAlerts(a, t); return `<tr><td><b>${esc(a.name)}</b></td><td>${a.months.map(m => `${esc(m.month)} <span class="${m.overdue ? '' : 'muted'}">${C.won(m.unpaid)}원${m.overdue ? '' : ' (기한 전)'}</span>`).join('<br>')}</td><td class="r"><b>${C.won(a.total)}원</b></td><td>${a.stage ? esc(C.STAGES[a.stage - 1]) : '<span class="muted">없음</span>'}</td><td>${a.last ? `${esc(a.last.date)}<div class="muted">${esc(a.last.memo || '')}</div>` : '-'}</td><td>${al.map(x => `<b style="color:var(--${x.level === 'red' ? 'bad' : 'warn'})">${esc(x.text)}</b>`).join('<br>') || '<span class="muted">-</span>'}</td><td style="white-space:nowrap"><button type="button" class="btn secondary" data-dun="${a.rid}"${a.overdue ? '' : ' disabled'}>독촉장</button></td></tr>`; }).join('') : '<tr><td colspan="7" class="muted">미납이 없습니다.</td></tr>';
    $('#ccArrRows').querySelectorAll('[data-dun]').forEach(b => b.onclick = () => {
      const a = list.find(x => x.rid === b.dataset.dun), rec = st.recs.find(x => x.id === a.rid), payBy = $('#ccPayBy').value;
      if (!payBy) return ($('#ccBankMsg').textContent = '미납 현황 위쪽에 독촉장 납부기한을 먼저 넣어 주세요.');
      const od = { ...a, months: a.months.filter(m => m.overdue) }; od.total = od.months.reduce((x, m) => x + m.unpaid, 0);
      popup(C.buildDunning({ rec, arrears: od, company: companies.find(c => c.id === companyId) || {}, on: today(), payBy, account: setting().account || '' }));
    });
    const rc = (st.recons || []).find(x => x.record_date === st.month + '-01'), r = C.reconcile(st.bills, st.month, rc?.data?.bank_total ?? '');
    if (document.activeElement !== $('#ccBank')) $('#ccBank').value = rc?.data?.bank_total ?? '';
    $('#ccBankMsg').innerHTML = `수납대장 입금 합계 ${C.won(r.paid)}원${r.bank == null ? '' : r.diff === 0 ? ' · <b style="color:var(--ok)">통장과 일치</b>' : ` · <b style="color:var(--bad)">통장과 ${C.won(Math.abs(r.diff))}원 ${r.diff > 0 ? '더 들어옴(수납 기록 누락?)' : '모자람(기록 확인)'}</b>`}${rc?.data?.checked_on ? ` · 확인일 ${esc(rc.data.checked_on)}` : ''}`;
  }
  function render() {
    $('#ccMonth').value = st.month; $('#ccUnpaid').checked = st.onlyUnpaid;
    const sd = setting(); $('#ccAcc').value = sd.account || ''; $('#ccDue').value = sd.due_day || ''; $('#ccTail').value = sd.sms_tail || '';
    if (!st.ready) { $('#ccRows').innerHTML = ''; $('#ccSum').textContent = ''; $('#ccForm').hidden = true; return; }
    const t = today(), sum = { copay: 0, paid: 0, unpaid: 0, n: 0 };
    const rows = st.recs.map(r => { const b = billOf(r.id), s = b ? C.state(b, t) : null, prev = C.arrears(st.bills, r.id, st.month, t); return { r, b, s, prev }; })
      .filter(x => (x.b || (x.r.status !== '종료' && x.r.status !== '대기')) && (!st.onlyUnpaid || (x.s?.unpaid > 0) || x.prev > 0));
    rows.forEach(({ b, s }) => { if (b) { sum.n++; sum.copay += s.total; sum.paid += s.paid; sum.unpaid += s.unpaid; } });
    $('#ccSum').innerHTML = `${esc(st.month)} 이용분 · 청구 ${sum.n}명 · 청구 합계 <b>${C.won(sum.copay)}원</b> · 받은 돈 ${C.won(sum.paid)}원 · 미납 <b style="color:var(--${sum.unpaid ? 'bad' : 'ok'})">${C.won(sum.unpaid)}원</b>`;
    $('#ccRows').innerHTML = rows.length ? rows.map(({ r, b, s, prev }) => { const d = b?.data || {}; return `<tr><td><b>${esc(r.name)}</b><div class="muted">${esc(r.primary_service || '')}</div></td><td>${r.copay_rate ?? '-'}${r.copay_rate != null ? '%' : ''}</td>
<td class="r">${b ? C.n(d.days) : '-'}</td><td class="r">${b ? C.won(d.copay) : '-'}</td><td class="r">${b ? C.won(d.nonpay) : '-'}</td><td class="r">${b ? C.won(s.paid) : '-'}</td><td class="r">${b ? C.won(s.unpaid) : '-'}</td>
<td>${b ? `<b style="color:var(--${s.status === '완납' ? 'ok' : s.overdue ? 'bad' : 'warn'})">${esc(s.status)}${s.overdue ? ' (기한 지남)' : ''}</b>${d.sms_on ? `<div class="muted">문자 ${esc(d.sms_on.slice(5))}</div>` : ''}${d.issue?.on ? `<div class="muted">명세서 ${esc(d.issue.no)}</div>` : '<div class="muted" style="color:var(--warn)">명세서 미발급</div>'}` : '<span class="muted">청구 전</span>'}</td>
<td>${prev ? `<b style="color:var(--bad)">${C.won(prev)}원</b>` : ''}</td><td><button type="button" class="btn ${b ? 'secondary' : 'primary'}" data-rid="${r.id}">${b ? '열기' : '청구 입력'}</button></td></tr>`; }).join('') : `<tr><td colspan="10" class="muted">${st.onlyUnpaid ? '미납이 없습니다.' : '재가 수급자가 없습니다. [수급자] 메뉴에서 등록해 주세요.'}</td></tr>`;
    $('#ccRows').querySelectorAll('[data-rid]').forEach(b => b.onclick = () => openForm(b.dataset.rid));
    if (st.sel && !st.recs.some(r => r.id === st.sel)) { st.sel = null; $('#ccForm').hidden = true; }
    renderArrears();
  }

  function payRows() {
    $('#ccPays').innerHTML = st.pays.map((p, i) => `<tr><td><input type="date" data-p="${i}" data-k="date" value="${esc(p.date || '')}"></td><td><input data-p="${i}" data-k="payer" maxlength="30" value="${esc(p.payer || '')}"></td><td><select data-p="${i}" data-k="method">${opts(C.METHODS, p.method)}</select></td><td><input type="number" min="0" data-p="${i}" data-k="amount" value="${esc(p.amount ?? '')}"></td><td><button type="button" class="btn secondary" data-pdel="${i}" style="padding:3px 8px">✕</button></td></tr>`).join('') || '<tr><td colspan="5" class="muted">수납 기록이 없습니다.</td></tr>';
    $('#ccRems').innerHTML = st.rems.map((p, i) => `<tr><td><input type="date" data-r="${i}" data-k="date" value="${esc(p.date || '')}"></td><td><select data-r="${i}" data-k="stage">${C.STAGES.map(x => `<option${x === (p.stage || C.STAGES[0]) ? ' selected' : ''}>${esc(x)}</option>`).join('')}</select></td><td><input data-r="${i}" data-k="memo" maxlength="200" value="${esc(p.memo || '')}" placeholder="예: 문자 재발송, 보호자 통화(다음 주 납부 약속), 등기번호"></td><td><button type="button" class="btn secondary" data-rdel="${i}" style="padding:3px 8px">✕</button></td></tr>`).join('') || '<tr><td colspan="4" class="muted">독촉 기록이 없습니다.</td></tr>';
    $('#ccPays').querySelectorAll('[data-p]').forEach(el => el.oninput = el.onchange = () => { st.pays[el.dataset.p][el.dataset.k] = el.dataset.k === 'amount' ? C.n(el.value) : el.value; bal(); });
    $('#ccRems').querySelectorAll('[data-r]').forEach(el => { el.oninput = el.onchange = () => { st.rems[el.dataset.r][el.dataset.k] = el.value; }; });
    $('#ccPays').querySelectorAll('[data-pdel]').forEach(b => b.onclick = () => { st.pays.splice(Number(b.dataset.pdel), 1); payRows(); });
    $('#ccRems').querySelectorAll('[data-rdel]').forEach(b => b.onclick = () => { st.rems.splice(Number(b.dataset.rdel), 1); payRows(); });
    bal();
  }
  function collect() { return { days: C.n($('#ccDays').value), claim_total: C.n($('#ccTotal').value), copay: C.n($('#ccCopay').value), nonpay: C.n($('#ccNon').value), due: $('#ccDueOn').value, sms_on: $('#ccSent').value, payments: st.pays.filter(p => p.date || p.amount || p.method), reminders: st.rems.filter(p => p.date || p.memo), np: Object.fromEntries([...$('#ccForm').querySelectorAll('[data-np]')].map(x => [x.dataset.np, C.n(x.value)])), issue: issueOf() }; }
  function issueOf() { const i = { no: $('#ccINo').value, on: $('#ccIOn').value, method: $('#ccIMethod').value, to: $('#ccITo').value.trim(), evidence: $('#ccIEvi').value.trim(), signed: $('#ccISigned').checked }; return i.no ? i : null; }
  function bal() { const s = C.state(collect(), today()); $('#ccBal').innerHTML = `청구 ${C.won(s.total)}원 · 받은 돈 ${C.won(s.paid)}원 · <b>${s.over ? '더 받은 돈 ' + C.won(s.over) : '남은 돈 ' + C.won(s.unpaid)}원</b>`; }
  function autoCopay() { const r = st.recs.find(x => x.id === st.sel), v = C.copayOf($('#ccTotal').value, r?.copay_rate); $('#ccAuto').textContent = r?.copay_rate != null && C.n($('#ccTotal').value) ? `(계산 ${C.won(v)})` : ''; return v; }

  function openForm(rid) {
    const r = st.recs.find(x => x.id === rid), b = billOf(rid), d = b?.data || {}, cnt = C.daysFromSchedules(st.scheds, rid, st.month);
    st.sel = rid; st.pays = (d.payments || []).map(p => ({ ...p })); st.rems = (d.reminders || []).map(p => ({ ...p }));
    $('#ccTitle').textContent = `${r.name} · ${st.month} 이용분 본인부담금 (${r.copay_rate ?? '-'}%)`;
    $('#ccDays').value = b ? C.n(d.days) : cnt.days; $('#ccTotal').value = d.claim_total || ''; $('#ccCopay').value = b ? C.n(d.copay) : ''; $('#ccNon').value = d.nonpay || '';
    $('#ccDueOn').value = d.due || C.dueOf(st.month, setting().due_day); $('#ccSent').value = d.sms_on || '';
    $('#ccForm').querySelectorAll('[data-np]').forEach(x => { x.value = d.np?.[x.dataset.np] || ''; });
    const iss = d.issue || {}; $('#ccIMethod').innerHTML = opts(C.ISSUE_METHODS, iss.method || ''); $('#ccINo').value = iss.no || ''; $('#ccIOn').value = iss.on || today(); $('#ccITo').value = iss.to || (r.guardian_name ? r.guardian_name + (r.guardian_relation ? '(' + r.guardian_relation + ')' : '') : r.name); $('#ccIEvi').value = iss.evidence || ''; $('#ccISigned').checked = !!iss.signed;
    const y = Number(st.month.slice(0, 4)); $('#ccYear').innerHTML = [y, y - 1].map(v => `<option>${v}</option>`).join('');
    $('#ccDel').hidden = !b; $('#ccMsg').textContent = b ? '' : `일정 기준 이용일수 ${cnt.days}일(확정 ${cnt.confirmed}일)을 넣었습니다. 공단 청구 결과의 급여비용 총액을 넣으면 본인부담금이 계산됩니다.`; $('#ccSmsBox').hidden = true;
    autoCopay(); payRows(); $('#ccForm').hidden = false; $('#ccForm').scrollIntoView({ block: 'start' });
  }
  $('#ccTotal').oninput = () => { const v = autoCopay(); if (v || !$('#ccCopay').value) $('#ccCopay').value = v || ''; bal(); };
  ['#ccCopay', '#ccNon'].forEach(id => { $(id).oninput = bal; });
  $('#ccForm').querySelectorAll('[data-np]').forEach(x => { x.oninput = () => { const t = C.npSum(collect().np); if (t) $('#ccNon').value = t; bal(); }; });
  $('#ccPayAdd').onclick = () => { const r = st.recs.find(x => x.id === st.sel), s = C.state(collect(), today()); st.pays.push({ date: today(), payer: r?.guardian_name || r?.name || '', method: '계좌이체', amount: s.unpaid || '' }); payRows(); };
  $('#ccRemAdd').onclick = () => { const s0 = Math.min(C.STAGES.length - 1, st.rems.length); st.rems.push({ date: today(), stage: C.STAGES[s0], memo: '' }); payRows(); };
  $('#ccClose').onclick = () => { $('#ccForm').hidden = true; st.sel = null; };

  async function save(extra) {
    const r = st.recs.find(x => x.id === st.sel), d = { ...collect(), ...(extra || {}) }, bad = C.validate(d);
    if (bad) { $('#ccMsg').textContent = bad; return null; }
    const b = billOf(r.id), row = { record_date: st.month + '-01', data: d };
    const q = b ? sb.from('resident_care_records').update(row).eq('id', b.id).eq('company_id', companyId).select('*') : sb.from('resident_care_records').insert({ ...row, company_id: companyId, recipient_id: r.id, template_key: TK }).select('*');
    const { data, error } = await q;
    if (error || !data?.length) { $('#ccMsg').textContent = error ? '저장하지 못했습니다: ' + error.message : '저장 권한이 없습니다.'; return null; }
    st.bills = [data[0], ...st.bills.filter(x => x.id !== data[0].id)];
    $('#ccDel').hidden = false; render(); return data[0];
  }
  $('#ccSave').onclick = async () => { if (await save()) $('#ccMsg').textContent = '저장했습니다.'; };
  $('#ccDel').onclick = async () => {
    const b = billOf(st.sel); if (!b || !confirm('이 달 본인부담금 기록을 삭제할까요?')) return;
    const { data, error } = await sb.from('resident_care_records').delete().eq('id', b.id).eq('company_id', companyId).select('id');
    if (error || !data?.length) return ($('#ccMsg').textContent = error ? '삭제하지 못했습니다: ' + error.message : '삭제는 검토자 이상만 할 수 있습니다.');
    st.bills = st.bills.filter(x => x.id !== b.id); $('#ccForm').hidden = true; render();
  };
  $('#ccSms').onclick = async () => {
    const r = st.recs.find(x => x.id === st.sel), d = collect();
    if (!d.copay && !d.nonpay) return ($('#ccMsg').textContent = '본인부담금을 먼저 입력하세요.');
    const text = C.smsText({ rec: r, bill: { record_date: st.month + '-01', data: d }, setting: setting(), company: companies.find(c => c.id === companyId) || {}, prev: C.arrears(st.bills, r.id, st.month, today()) });
    $('#ccSmsBox').value = text; $('#ccSmsBox').hidden = false;
    let copied = false; try { await navigator.clipboard.writeText(text); copied = true; } catch { $('#ccSmsBox').select(); }
    if (!$('#ccSent').value) $('#ccSent').value = today();
    const saved = await save();
    $('#ccMsg').textContent = (copied ? '문자 내용을 복사했습니다. 휴대폰·문자 서비스에 붙여넣어 보내세요.' : '아래 내용을 복사해 문자로 보내세요.') + (saved ? ' 보낸 날을 저장했습니다.' : '');
  };
  function popup(html) {
    const w = window.open('', '_blank');
    if (!w) return ($('#ccMsg').textContent = '팝업이 막혀 있습니다. 주소창 오른쪽에서 팝업을 허용해 주세요.');
    w.document.open(); w.document.write(html); w.document.close();
    setTimeout(() => { try { w.focus(); w.print(); } catch { /* 직접 인쇄 */ } }, 400);
  }
  $('#ccReceipt').onclick = () => { const r = st.recs.find(x => x.id === st.sel); popup(C.buildReceipt(r, st.bills, $('#ccYear').value, companies.find(c => c.id === companyId) || {}, today())); };
  $('#ccStmt').onclick = async () => {
    const r = st.recs.find(x => x.id === st.sel), d0 = collect();
    if (!d0.copay && !d0.nonpay) return ($('#ccMsg').textContent = '본인부담금이나 비급여를 먼저 입력하세요.');
    const i = { no: $('#ccINo').value || C.nextIssueNo(st.bills.filter(b => b.recipient_id !== r.id || b.record_date !== st.month + '-01'), st.month), on: $('#ccIOn').value, method: $('#ccIMethod').value, to: $('#ccITo').value.trim(), evidence: $('#ccIEvi').value.trim(), signed: $('#ccISigned').checked };
    const bad = C.validateIssue(i); if (bad) return ($('#ccMsg').textContent = bad);
    const saved = await save({ issue: i }); if (!saved) return;
    $('#ccINo').value = i.no;
    const days = (st.scheds || []).filter(s => s.recipient_id === r.id && String(s.service_date).startsWith(st.month)).map(s => s.service_date).sort();
    popup(C.buildStatement(r, saved, companies.find(c => c.id === companyId) || {}, { from: days[0] || st.month + '-01', to: days[days.length - 1] || C.dueOf(st.month, 1).slice(0, 7) + '-01' }));
    $('#ccMsg').textContent = `명세서 ${i.no}를 발급 기록하고 출력했습니다. 1부는 수급자(보호자)에게, 1부는 기관에 보관하세요.`;
  };
  $('#ccILedger').onclick = () => popup(C.buildIssueLedger(st.bills, Object.fromEntries(st.recs.map(r => [r.id, r])), st.month, companies.find(c => c.id === companyId) || {}));
  $('#ccLedger').onclick = () => popup(C.buildLedger(st.bills, Object.fromEntries(st.recs.map(r => [r.id, r])), st.month, companies.find(c => c.id === companyId) || {}, today()));
  $('#ccFill').onclick = async () => {
    const todo = st.recs.filter(r => !billOf(r.id) && C.daysFromSchedules(st.scheds, r.id, st.month).days > 0);
    if (!todo.length) return ($('#ccSum').innerHTML += ' · <b>새로 만들 청구가 없습니다(일정이 있는 수급자는 이미 만들어졌습니다).</b>');
    const due = C.dueOf(st.month, setting().due_day);
    const rows = todo.map(r => ({ company_id: companyId, recipient_id: r.id, template_key: TK, record_date: st.month + '-01', data: { days: C.daysFromSchedules(st.scheds, r.id, st.month).days, claim_total: 0, copay: 0, nonpay: 0, due, payments: [], reminders: [] } }));
    const { data, error } = await sb.from('resident_care_records').insert(rows).select('*');
    if (error) return ($('#ccSum').innerHTML += ` · <b style="color:var(--bad)">${esc('만들지 못했습니다: ' + error.message)}</b>`);
    st.bills = [...(data || []), ...st.bills]; render();
    $('#ccSum').innerHTML += ` · <b>${data.length}명 청구를 만들었습니다. 공단 청구 결과의 금액을 [열기]에서 넣어 주세요.</b>`;
  };
  $('#ccArrPrint').onclick = () => popup(C.buildArrearsReport(C.arrearsList(st.bills, st.recs, today()), companies.find(c => c.id === companyId) || {}, today()));
  $('#ccBankSave').onclick = async () => {
    const v = $('#ccBank').value, cur = (st.recons || []).find(x => x.record_date === st.month + '-01'), data = { bank_total: v === '' ? '' : C.n(v), checked_on: today() };
    const x = cur ? await sb.from('resident_care_records').update({ data }).eq('id', cur.id).eq('company_id', companyId).select('*') : await sb.from('resident_care_records').insert({ company_id: companyId, template_key: TR, record_date: st.month + '-01', data }).select('*');
    if (x.error || !x.data?.length) return ($('#ccBankMsg').textContent = x.error ? '저장하지 못했습니다: ' + x.error.message : '저장 권한이 없습니다.');
    st.recons = [x.data[0], ...(st.recons || []).filter(r => r.id !== x.data[0].id)]; renderArrears();
  };
  $('#ccSetSave').onclick = async () => {
    const data = { account: $('#ccAcc').value.trim(), due_day: C.n($('#ccDue').value) || '', sms_tail: $('#ccTail').value.trim() };
    const q = st.setting ? sb.from('resident_care_records').update({ data }).eq('id', st.setting.id).eq('company_id', companyId).select('*') : sb.from('resident_care_records').insert({ company_id: companyId, template_key: TS, record_date: '2026-01-01', data }).select('*');
    const { data: out, error } = await q;
    if (error || !out?.length) return ($('#ccSetMsg').textContent = error ? '저장하지 못했습니다: ' + error.message : '저장 권한이 없습니다.');
    st.setting = out[0]; $('#ccSetMsg').textContent = '저장했습니다.';
  };
  $('#ccMonth').onchange = () => { if (/^\d{4}-\d{2}$/.test($('#ccMonth').value)) { st.month = $('#ccMonth').value; $('#ccForm').hidden = true; st.sel = null; load(true); } };
  $('#ccUnpaid').onchange = () => { st.onlyUnpaid = $('#ccUnpaid').checked; render(); };
  load();
})();
