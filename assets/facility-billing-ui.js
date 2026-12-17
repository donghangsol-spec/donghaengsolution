// 요양원 3단계 화면: 요양비·본인부담금 (수가 설정 / 월별 명세서 / 수납)
// next.html 전역(sb, companyId, companies, role, $, esc)을 사용합니다.
(function () {
  'use strict';
  const B = window.DHFacilityBilling, D = window.DHFacilityRecords;
  const won = B.won;
  const pad = n => String(n).padStart(2, '0');
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const prevMonth = () => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 1); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; };
  const missing = e => e && (e.code === '42P01' || e.code === 'PGRST205' || e.code === '42703' || e.code === 'PGRST204' || /does not exist|schema cache/i.test(e.message || ''));
  const can = rs => rs.includes(role);
  // 2026년 고시(제2025-247호) 시설급여 1일 비용. 다른 유형·연도는 직접 입력.
  const PRESETS = { '2026': [['노인요양시설 (입소자 2.1명당 요양보호사 1명 기준)', 93070, 86340, 81540], ['노인요양공동생활가정', 74590, 69210, 63800]] };
  const st = { seq: 0, company: null, ready: null, ym: prevMonth(), residents: [], events: [], records: [], settings: [], bills: [], payments: [], selected: null, draft: null, warn: {} };

  $('#cbRoot').innerHTML = `<style>
#carebill .cbTbl td,#carebill .cbTbl th{font-size:13px;white-space:nowrap}#carebill .cbTbl td.n{text-align:right}#carebill .cbTbl tr.on td{background:#ecfdf5}#carebill .cbTbl tbody tr{cursor:pointer}
#carebill .cbGrid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px}#carebill .cbGrid label{display:grid;gap:3px;font-size:12px;font-weight:700}#carebill .cbGrid input,#carebill .cbGrid select{padding:7px;border:1px solid #cbd5e1;border-radius:7px;min-width:0}
#carebill .cbSum{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin-top:10px}#carebill .cbSum div{border:1px solid var(--line);border-radius:9px;padding:8px}#carebill .cbSum b{display:block;font-size:17px}
#carebill details summary{cursor:pointer;font-weight:800}@media(max-width:980px){#carebill .cbGrid,#carebill .cbSum{grid-template-columns:repeat(2,minmax(0,1fr))}}
</style>
<div class="card"><div class="toolbar"><div><div class="sectionTitle">요양비·본인부담금</div><div class="muted">입소자별 한 달 요양비를 계산하고, 명세서를 출력하고, 수납을 기록합니다. 공단 청구 전에 금액을 꼭 대조해 주세요.</div></div>
<div class="toolbar"><input id="cbYm" type="month" style="padding:8px;border:1px solid #cbd5e1;border-radius:7px"><button id="cbCalc" class="btn primary" type="button">이 달 명세서 계산</button><button id="cbPrintAll" class="btn secondary" type="button">명세서 일괄 출력</button><button id="cbLedger" class="btn secondary" type="button">수납대장 출력</button></div></div>
<div id="cbMsg" class="muted" style="margin-top:6px"></div></div>

<div class="card" style="margin-top:13px"><details id="cbSetBox"><summary>수가·비급여 단가 설정 <span id="cbSetState" class="muted"></span></summary>
<div class="muted" style="margin:8px 0">연도마다 1일 수가(장기요양급여 제공기준 고시)와 식사재료비·간식비 단가를 넣습니다. 관리자만 바꿀 수 있습니다.</div>
<div class="toolbar" style="justify-content:flex-start" id="cbPresets"></div>
<div class="cbGrid" style="margin-top:8px"><label>연도<input id="cbYear" type="number" min="2020" max="2100" readonly></label><label>1등급 1일 수가<input id="cbG1" type="number" min="0"></label><label>2등급 1일 수가<input id="cbG2" type="number" min="0"></label><label>3~5등급 1일 수가<input id="cbG3" type="number" min="0"></label>
<label>식사재료비 (1끼)<input id="cbMeal" type="number" min="0"></label><label>간식비 (1일)<input id="cbSnack" type="number" min="0"></label><label style="grid-column:span 2">명세서 안내 문구 (예: 납부 계좌)<input id="cbNote" maxlength="200"></label></div>
<div class="toolbar" style="margin-top:8px;justify-content:flex-start"><button id="cbSetSave" class="btn primary" type="button">설정 저장</button><span id="cbSetMsg" class="muted"></span></div></details></div>

<div class="card" style="margin-top:13px"><div class="cbSum" id="cbSum"></div><div class="tablewrap" style="margin-top:10px"><table class="cbTbl"><thead><tr><th>입소자</th><th>등급</th><th>부담률</th><th>일수(전액/50%)</th><th>급여총액</th><th>본인부담금</th><th>비급여</th><th>청구 합계</th><th>수납</th><th>미수금</th><th>상태</th></tr></thead><tbody id="cbBody"></tbody></table></div></div>

<div class="card" id="cbDetail" hidden style="margin-top:13px"><div class="toolbar"><div><div class="sectionTitle" id="cbDTitle"></div><div class="muted" id="cbDSub"></div></div><div class="toolbar"><button id="cbStmt" class="btn secondary" type="button">명세서 출력</button></div></div>
<div id="cbWarn" style="margin-top:6px"></div>
<div class="cbGrid" style="margin-top:8px"><label>1일 수가<input id="cbRate" type="number" min="0"></label><label>본인부담률(%)<select id="cbCopay"></select></label><label>전액 일수<input id="cbFull" type="number" min="0" max="31"></label><label>외박·입원 50% 일수<input id="cbHalf" type="number" min="0" max="31"></label>
<label>식사 횟수(끼)<input id="cbMealN" type="number" min="0" max="93"></label><label>식사재료비 1끼<input id="cbMealU" type="number" min="0"></label><label>간식 일수<input id="cbSnackN" type="number" min="0" max="31"></label><label>간식비 1일<input id="cbSnackU" type="number" min="0"></label>
<label>상급침실 추가비용<input id="cbRoom" type="number" min="0"></label><label>이·미용비<input id="cbHair" type="number" min="0"></label><label>기타 금액<input id="cbOther" type="number" min="0"></label><label>기타 내용<input id="cbOtherNote" maxlength="100"></label>
<label style="grid-column:1/-1">비고 (명세서에 표시)<input id="cbBillNote" maxlength="300"></label></div>
<div class="cbSum" id="cbDSum"></div>
<div class="toolbar" style="margin-top:10px;justify-content:flex-start"><button id="cbSave" class="btn primary" type="button">저장</button><button id="cbReset" class="btn secondary" type="button">자동 계산값으로 되돌리기</button><button id="cbConfirm" class="btn secondary" type="button">확정</button><button id="cbReopen" class="btn secondary" type="button" hidden>확정 취소</button><button id="cbDel" class="btn secondary" type="button" style="color:var(--bad)">명세서 삭제</button><span id="cbDMsg" class="muted"></span></div>
<div class="drSec" style="border:1px solid var(--line);border-radius:10px;padding:10px;margin-top:12px"><b>수납</b><div class="cbGrid" style="margin-top:8px"><label>수납일<input id="cbPayDate" type="date"></label><label>금액 (환불은 -)<input id="cbPayAmt" type="number"></label><label>방법<select id="cbPayMethod"><option>계좌이체</option><option>CMS</option><option>카드</option><option>현금</option><option>기타</option></select></label><label>메모<input id="cbPayNote" maxlength="100"></label></div>
<div class="toolbar" style="margin-top:8px;justify-content:flex-start"><button id="cbPaySave" class="btn primary" type="button">수납 입력</button><button id="cbPayFull" class="btn secondary" type="button">남은 금액 전부</button><span id="cbPayMsg" class="muted"></span></div>
<div class="tablewrap" style="margin-top:8px"><table><thead><tr><th>수납일</th><th>금액</th><th>방법</th><th>메모</th><th></th></tr></thead><tbody id="cbPayBody"></tbody></table></div></div></div>`;

  const notice = show => { const n = document.querySelector('.cbNotice'); n.hidden = !show; if (show) n.innerHTML = '<b>데이터베이스 준비가 필요합니다.</b> 관리자가 Supabase SQL Editor(프로젝트 rcyqwyrzpqbqhyurwhpy)에서 <b>요양원_3단계_DB적용.sql</b>을 한 번 실행하면 쓸 수 있습니다.'; };
  const settingOf = year => st.settings.find(s => Number(s.year) === Number(year));
  const residentOf = id => st.residents.find(r => r.id === id);
  const billOf = rid => st.bills.find(b => b.recipient_id === rid);
  const monthRange = ym => { const d = D.monthDays(ym); return [d[0], d[d.length - 1]]; };
  const inMonth = r => B.splitDays(r, st.ym, []).stay.length > 0;

  async function load(force) {
    if (typeof sb === 'undefined' || !companyId) return;
    if (!force && st.company === companyId && st.ready !== null) return render();
    const cid = companyId, my = ++st.seq, ym = st.ym, [a, b] = monthRange(ym);
    if (st.company !== cid) { st.selected = null; st.draft = null; }
    st.company = cid;
    const res = await Promise.all([
      sb.from('recipients').select('*').eq('company_id', cid).eq('care_setting', '시설').order('name'),
      sb.from('resident_events').select('*').eq('company_id', cid).order('start_at', { ascending: false }).limit(2000),
      sb.from('facility_daily_records').select('recipient_id,record_date,meal_breakfast,meal_lunch,meal_dinner').eq('company_id', cid).gte('record_date', a).lte('record_date', b),
      sb.from('facility_fee_settings').select('*').eq('company_id', cid),
      sb.from('facility_bills').select('*').eq('company_id', cid).eq('ym', ym)
    ]);
    if (my !== st.seq || cid !== companyId) return;
    const err = res.find(r => r.error)?.error;
    if (err) { st.ready = false; notice(missing(err)); if (!missing(err)) alert('요양비 정보를 불러오지 못했습니다: ' + err.message); return render(); }
    [st.residents, st.events, st.records, st.settings, st.bills] = res.map(r => r.data || []);
    const ids = st.bills.map(x => x.id);
    if (ids.length) {
      const p = await sb.from('facility_bill_payments').select('*').eq('company_id', cid).in('bill_id', ids).order('paid_on');
      if (my !== st.seq) return;
      if (p.error) { alert('수납 기록을 불러오지 못했습니다: ' + p.error.message); st.payments = []; } else st.payments = p.data || [];
    } else st.payments = [];
    st.ready = true; notice(false);
    render();
  }
  window.renderCareBill = () => load(st.company !== companyId);
  document.querySelector('.nav[data-view="carebill"]')?.addEventListener('click', () => load(true));
  $('#cbYm').onchange = e => { if (!/^\d{4}-\d{2}$/.test(e.target.value)) return; st.ym = e.target.value; st.selected = null; st.draft = null; load(true); };

  function render() {
    $('#cbYm').value = st.ym;
    renderSettings(); renderTable(); renderDetail();
  }

  // ───────── 수가 설정 ─────────
  function renderSettings() {
    const y = st.ym.slice(0, 4), s = settingOf(y);
    $('#cbYear').value = y;
    $('#cbSetState').textContent = st.ready !== true ? '' : s ? `· ${y}년 등록됨 (1등급 ${won(s.grade1)}원)` : `· ${y}년 수가가 아직 없습니다`;
    if (st.ready === true && !s) $('#cbSetBox').open = true;
    const v = s || {};
    [['#cbG1', 'grade1'], ['#cbG2', 'grade2'], ['#cbG3', 'grade3_5'], ['#cbMeal', 'meal_per_meal'], ['#cbSnack', 'snack_per_day'], ['#cbNote', 'note']].forEach(([id, k]) => { $(id).value = v[k] ?? ''; });
    const pre = PRESETS[y] || [];
    $('#cbPresets').innerHTML = pre.length ? `<span class="muted">${y}년 고시 금액 넣기:</span>` + pre.map((p, i) => `<button class="btn secondary" type="button" data-p="${i}">${esc(p[0])}</button>`).join('') : `<span class="muted">${y}년 고시 금액은 직접 입력해 주세요 (치매전담실 등 다른 유형도 직접 입력).</span>`;
    $('#cbPresets').querySelectorAll('button').forEach(b => b.onclick = () => { const p = pre[+b.dataset.p]; $('#cbG1').value = p[1]; $('#cbG2').value = p[2]; $('#cbG3').value = p[3]; $('#cbSetMsg').textContent = '금액을 넣었습니다. 식사재료비·간식비를 확인하고 [설정 저장]을 눌러 주세요.'; });
    $('#cbSetSave').disabled = !can(['owner', 'admin']);
    if (!can(['owner', 'admin'])) $('#cbSetMsg').textContent = '수가 설정은 관리자만 바꿀 수 있습니다.';
  }
  $('#cbSetSave').onclick = async () => {
    const row = { company_id: companyId, year: Number($('#cbYear').value), grade1: Number($('#cbG1').value), grade2: Number($('#cbG2').value), grade3_5: Number($('#cbG3').value), meal_per_meal: Number($('#cbMeal').value || 0), snack_per_day: Number($('#cbSnack').value || 0), note: $('#cbNote').value.trim() || null };
    if (!(row.grade1 > 0 && row.grade2 > 0 && row.grade3_5 > 0)) return ($('#cbSetMsg').textContent = '등급별 1일 수가 3개를 모두 넣어 주세요.');
    const s = settingOf(row.year);
    const q = s ? sb.from('facility_fee_settings').update(row).eq('id', s.id).eq('company_id', companyId).select('*') : sb.from('facility_fee_settings').insert(row).select('*');
    const { data, error } = await q;
    if (error) return ($('#cbSetMsg').textContent = '저장하지 못했습니다: ' + error.message);
    if (!data?.length) return ($('#cbSetMsg').textContent = '저장 권한이 없습니다.');
    st.settings = st.settings.filter(x => x.id !== data[0].id).concat(data);
    $('#cbSetMsg').textContent = '저장했습니다. [이 달 명세서 계산]을 다시 누르면 새 수가로 계산됩니다.';
    renderSettings();
  };

  // ───────── 목록 ─────────
  function renderTable() {
    if (st.ready !== true) { $('#cbBody').innerHTML = `<tr><td colspan="11" class="muted">${st.ready === false ? '데이터베이스 준비 후 사용할 수 있습니다.' : '불러오는 중…'}</td></tr>`; $('#cbSum').innerHTML = ''; return; }
    const people = st.residents.filter(r => inMonth(r) || billOf(r.id));
    const L = B.ledger(st.bills, st.payments), byBill = Object.fromEntries(L.map(x => [x.bill.id, x]));
    $('#cbBody').innerHTML = people.length ? people.map(r => {
      const b = billOf(r.id), l = b && byBill[b.id];
      if (!b) return `<tr data-id="${r.id}"${r.id === st.selected ? ' class="on"' : ''}><td><b>${esc(r.name)}</b></td><td>${esc(r.care_grade || '')}</td><td>${r.copay_rate ?? ''}${r.copay_rate != null ? '%' : ''}</td><td colspan="7" class="muted">아직 계산 전</td><td><span class="chip">없음</span></td></tr>`;
      const chipS = l.state === '완납' ? 'ok' : l.state === '미납' ? 'bad' : 'warn';
      return `<tr data-id="${r.id}"${r.id === st.selected ? ' class="on"' : ''}><td><b>${esc(r.name)}</b>${st.warn[r.id]?.length ? ' <span title="' + esc(st.warn[r.id].join(' / ')) + '" style="color:var(--warn)">⚠</span>' : ''}</td><td>${esc(b.care_grade || '')}</td><td>${b.copay_rate}%</td><td>${b.full_days} / ${b.half_days}</td><td class="n">${won(b.care_total)}</td><td class="n">${won(b.copay_amount)}</td><td class="n">${won(b.total_due - b.copay_amount)}</td><td class="n"><b>${won(b.total_due)}</b></td><td class="n">${won(l.paid)}</td><td class="n">${l.unpaid > 0 ? `<b style="color:var(--bad)">${won(l.unpaid)}</b>` : won(l.unpaid)}</td><td><span class="chip ${b.status === '확정' ? 'ok' : ''}">${b.status}</span> <span class="chip ${chipS}">${l.state}</span></td></tr>`;
    }).join('') : '<tr><td colspan="11" class="muted">이 달에 재원한 입소자가 없습니다.</td></tr>';
    $('#cbBody').querySelectorAll('tr[data-id]').forEach(tr => tr.onclick = () => select(tr.dataset.id));
    const sum = k => L.reduce((t, x) => t + k(x), 0);
    const box = (label, v, color) => `<div><span class="muted">${label}</span><b${color ? ` style="color:${color}"` : ''}>${v}</b></div>`;
    $('#cbSum').innerHTML = box('명세서', `${st.bills.length}장 / 확정 ${st.bills.filter(b => b.status === '확정').length}`) + box('청구 합계', won(sum(x => x.bill.total_due)) + '원') + box('수납', won(sum(x => x.paid)) + '원') + box('미수금', won(sum(x => Math.max(0, x.unpaid))) + '원', sum(x => Math.max(0, x.unpaid)) ? 'var(--bad)' : '');
  }

  // ───────── 일괄 계산 ─────────
  $('#cbCalc').onclick = async () => {
    if (st.ready !== true) return;
    if (!can(['owner', 'admin', 'reviewer'])) return ($('#cbMsg').textContent = '명세서 계산은 검토자 이상만 할 수 있습니다.');
    const s = settingOf(st.ym.slice(0, 4));
    if (!s) { $('#cbSetBox').open = true; return ($('#cbMsg').textContent = `${st.ym.slice(0, 4)}년 수가를 먼저 등록해 주세요.`); }
    const people = st.residents.filter(inMonth);
    const drafts = people.filter(r => billOf(r.id)?.status !== '확정');
    if (!drafts.length) return ($('#cbMsg').textContent = '계산할 명세서가 없습니다 (모두 확정됐거나 재원자가 없음).');
    if (!confirm(`${st.ym} 명세서 ${drafts.length}장을 계산할까요? 확정된 명세서는 건드리지 않고, 작성 중인 명세서는 상급침실·이미용·기타 금액만 남기고 다시 계산합니다.`)) return;
    $('#cbCalc').disabled = true; $('#cbMsg').textContent = '계산 중…';
    let ok = 0; const fails = [];
    for (const r of drafts) {
      const old = billOf(r.id), c = B.computeBill({ resident: r, ym: st.ym, events: st.events, records: st.records, settings: s, keep: old });
      st.warn[r.id] = c.warnings;
      const row = { ...c.row, note: old?.note ?? null };
      const q = old ? sb.from('facility_bills').update(row).eq('id', old.id).eq('company_id', companyId).select('*') : sb.from('facility_bills').insert({ ...row, status: '작성', company_id: companyId, recipient_id: r.id, ym: st.ym }).select('*');
      const { data, error } = await q;
      if (error || !data?.length) { fails.push(`${r.name}: ${error ? error.message : '권한 없음'}`); continue; }
      st.bills = st.bills.filter(b => b.id !== data[0].id).concat(data); ok++;
    }
    $('#cbCalc').disabled = false;
    const warnN = drafts.filter(r => st.warn[r.id]?.length).length;
    $('#cbMsg').textContent = `${ok}장 계산했습니다.${warnN ? ` 확인이 필요한 분 ${warnN}명(⚠ 표시)이 있습니다.` : ''}${fails.length ? ' 실패: ' + fails.join(' / ') : ''}`;
    if (st.selected) st.draft = null;
    renderTable(); renderDetail();
  };

  // ───────── 상세 ─────────
  const FIELDS = { cbRate: 'daily_rate', cbFull: 'full_days', cbHalf: 'half_days', cbMealN: 'meal_count', cbMealU: 'meal_unit', cbSnackN: 'snack_days', cbSnackU: 'snack_unit', cbRoom: 'room_amount', cbHair: 'haircut_amount', cbOther: 'other_amount' };
  function select(id) { st.selected = id; st.draft = null; $('#cbPayMsg').textContent = ''; $('#cbPayAmt').value = ''; renderTable(); renderDetail(); $('#cbDetail').scrollIntoView({ block: 'start' }); }
  function readDraft() {
    const d = { ...st.draft };
    Object.entries(FIELDS).forEach(([id, k]) => { d[k] = Math.max(0, Math.floor(Number($('#' + id).value || 0))); });
    d.copay_rate = Number($('#cbCopay').value);
    d.other_note = $('#cbOtherNote').value.trim() || null;
    d.note = $('#cbBillNote').value.trim() || null;
    return B.recompute(d);
  }
  function showSum(d, paid) {
    const box = (label, v, color) => `<div><span class="muted">${label}</span><b${color ? ` style="color:${color}"` : ''}>${v}</b></div>`;
    $('#cbDSum').innerHTML = box('급여총액', won(d.care_total) + '원') + box('본인부담금 / 공단', `${won(d.copay_amount)} / ${won(d.nhis_amount)}`) + box('청구 합계', won(d.total_due) + '원') + box('남은 금액', won(d.total_due - paid) + '원', d.total_due - paid > 0 ? 'var(--bad)' : '');
  }
  function renderDetail() {
    const r = st.selected && residentOf(st.selected);
    $('#cbDetail').hidden = !(st.ready === true && r);
    if ($('#cbDetail').hidden) return;
    const b = billOf(r.id), s = settingOf(st.ym.slice(0, 4));
    if (!st.draft) st.draft = b ? { ...b } : B.computeBill({ resident: r, ym: st.ym, events: st.events, records: st.records, settings: s }).row;
    const auto = B.computeBill({ resident: r, ym: st.ym, events: st.events, records: st.records, settings: s, keep: b });
    st.warn[r.id] = auto.warnings;
    const d = st.draft, locked = b?.status === '확정', paid = b ? B.paidOf(st.payments, b.id) : 0;
    $('#cbDTitle').textContent = `${r.name} · ${st.ym} 요양비`;
    $('#cbDSub').textContent = `${b ? (locked ? '확정된 명세서' : '작성 중인 명세서') : '아직 저장 전 (아래는 자동 계산값)'} · 재원 ${auto.split.stay.length}일${auto.split.half.length ? ` · 외박·입원 ${auto.split.half.map(x => +x.slice(8)).join(',')}일` : ''}`;
    $('#cbWarn').innerHTML = auto.warnings.map(w => `<div class="chip warn" style="margin:2px 4px 2px 0">⚠ ${esc(w)}</div>`).join('');
    Object.entries(FIELDS).forEach(([id, k]) => { $('#' + id).value = d[k] ?? 0; $('#' + id).disabled = locked; });
    const rates = B.COPAY_RATES.includes(Number(d.copay_rate)) ? B.COPAY_RATES : [...B.COPAY_RATES, Number(d.copay_rate)];
    $('#cbCopay').innerHTML = rates.map(v => `<option value="${v}"${Number(d.copay_rate) === v ? ' selected' : ''}>${v}%</option>`).join('');
    $('#cbCopay').disabled = locked;
    $('#cbOtherNote').value = d.other_note || ''; $('#cbBillNote').value = d.note || '';
    $('#cbOtherNote').disabled = $('#cbBillNote').disabled = locked;
    showSum(B.recompute(d), paid);
    const rv = can(['owner', 'admin', 'reviewer']), ad = can(['owner', 'admin']);
    $('#cbSave').hidden = locked || !rv; $('#cbReset').hidden = locked || !rv;
    $('#cbConfirm').hidden = locked || !b || !rv; $('#cbReopen').hidden = !locked || !ad;
    $('#cbDel').hidden = !b || locked || !ad;
    $('#cbStmt').disabled = !b;
    $('#cbDMsg').textContent = !b ? '[저장]하면 명세서가 만들어지고, 수납을 입력할 수 있습니다.' : locked ? '확정된 명세서입니다. 고치려면 관리자가 [확정 취소]를 눌러 주세요.' : '';
    if (!$('#cbPayDate').value) $('#cbPayDate').value = today();
    const pays = b ? st.payments.filter(p => p.bill_id === b.id) : [];
    $('#cbPayBody').innerHTML = pays.length ? pays.map(p => `<tr><td>${esc(p.paid_on)}</td><td style="text-align:right">${won(p.amount)}</td><td>${esc(p.method)}</td><td>${esc(p.note || '')}</td><td>${ad ? `<button class="btn secondary" type="button" onclick="cbPayDel('${p.id}')">삭제</button>` : ''}</td></tr>`).join('') : '<tr><td colspan="5" class="muted">수납 기록이 없습니다.</td></tr>';
    $('#cbPaySave').disabled = $('#cbPayFull').disabled = !b || !rv;
  }
  $('#cbDetail').addEventListener('input', e => { if (!e.target.closest('.cbGrid') || e.target.id.startsWith('cbPay')) return; const b = billOf(st.selected); showSum(readDraft(), b ? B.paidOf(st.payments, b.id) : 0); });
  $('#cbCopay').onchange = () => { const b = billOf(st.selected); showSum(readDraft(), b ? B.paidOf(st.payments, b.id) : 0); };
  $('#cbReset').onclick = () => { const r = residentOf(st.selected), b = billOf(r.id); st.draft = { ...B.computeBill({ resident: r, ym: st.ym, events: st.events, records: st.records, settings: settingOf(st.ym.slice(0, 4)), keep: b }).row, note: b?.note || null }; renderDetail(); $('#cbDMsg').textContent = '자동 계산값으로 바꿨습니다. [저장]을 눌러야 반영됩니다.'; };

  async function saveBill(extra) {
    const r = residentOf(st.selected), b = billOf(r.id), d = readDraft();
    if (d.full_days + d.half_days > 31) return ($('#cbDMsg').textContent = '일수 합계가 31일을 넘습니다.'), null;
    const row = {}; ['care_grade', 'daily_rate', 'copay_rate', 'full_days', 'half_days', 'care_total', 'copay_amount', 'nhis_amount', 'meal_count', 'meal_unit', 'meal_amount', 'snack_days', 'snack_unit', 'snack_amount', 'room_amount', 'haircut_amount', 'other_amount', 'other_note', 'total_due', 'note'].forEach(k => row[k] = d[k] ?? null);
    row.care_grade = row.care_grade || r.care_grade || null;
    const q = b ? sb.from('facility_bills').update({ ...row, ...(extra || {}) }).eq('id', b.id).eq('company_id', companyId).select('*') : sb.from('facility_bills').insert({ ...row, status: '작성', ...(extra || {}), company_id: companyId, recipient_id: r.id, ym: st.ym }).select('*');
    const { data, error } = await q;
    if (error) return ($('#cbDMsg').textContent = '저장하지 못했습니다: ' + error.message), null;
    if (!data?.length) return ($('#cbDMsg').textContent = '저장 권한이 없습니다.'), null;
    st.bills = st.bills.filter(x => x.id !== data[0].id).concat(data); st.draft = { ...data[0] };
    return data[0];
  }
  $('#cbSave').onclick = async () => { if (await saveBill()) { renderTable(); renderDetail(); $('#cbDMsg').textContent = '저장했습니다.'; } };
  $('#cbConfirm').onclick = async () => {
    const r = residentOf(st.selected);
    if (!confirm(`${r.name}님 ${st.ym} 명세서를 확정할까요? 확정하면 관리자가 취소하기 전까지 금액을 고칠 수 없습니다.`)) return;
    if (await saveBill({ status: '확정' })) { renderTable(); renderDetail(); $('#cbDMsg').textContent = '확정했습니다.'; }
  };
  $('#cbReopen').onclick = async () => {
    const b = billOf(st.selected);
    if (!confirm('확정을 취소하고 다시 고칠 수 있게 할까요?')) return;
    const { data, error } = await sb.from('facility_bills').update({ status: '작성' }).eq('id', b.id).eq('company_id', companyId).select('*');
    if (error) return ($('#cbDMsg').textContent = '확정 취소하지 못했습니다: ' + error.message);
    if (!data?.length) return ($('#cbDMsg').textContent = '확정 취소는 관리자만 할 수 있습니다.');
    st.bills = st.bills.filter(x => x.id !== b.id).concat(data); st.draft = { ...data[0] };
    renderTable(); renderDetail();
  };
  $('#cbDel').onclick = async () => {
    const b = billOf(st.selected);
    if (!confirm('이 명세서와 수납 기록을 삭제할까요? 되돌릴 수 없습니다.')) return;
    const { data, error } = await sb.from('facility_bills').delete().eq('id', b.id).eq('company_id', companyId).select('id');
    if (error) return ($('#cbDMsg').textContent = '삭제하지 못했습니다: ' + error.message);
    if (!data?.length) return ($('#cbDMsg').textContent = '삭제 권한이 없습니다.');
    st.bills = st.bills.filter(x => x.id !== b.id); st.payments = st.payments.filter(p => p.bill_id !== b.id); st.draft = null;
    renderTable(); renderDetail();
  };

  // ───────── 수납 ─────────
  $('#cbPayFull').onclick = () => { const b = billOf(st.selected); if (b) $('#cbPayAmt').value = Math.max(0, b.total_due - B.paidOf(st.payments, b.id)); };
  $('#cbPaySave').onclick = async () => {
    const b = billOf(st.selected), amt = Math.trunc(Number($('#cbPayAmt').value)), date = $('#cbPayDate').value;
    if (!b) return;
    if (!date) return ($('#cbPayMsg').textContent = '수납일을 넣어 주세요.');
    if (!amt) return ($('#cbPayMsg').textContent = '금액을 넣어 주세요.');
    const left = b.total_due - B.paidOf(st.payments, b.id);
    if (amt > left && !confirm(`남은 금액(${won(left)}원)보다 많이 받습니다. 그래도 입력할까요?`)) return;
    const { data, error } = await sb.from('facility_bill_payments').insert({ company_id: companyId, bill_id: b.id, paid_on: date, amount: amt, method: $('#cbPayMethod').value, note: $('#cbPayNote').value.trim() || null }).select('*');
    if (error) return ($('#cbPayMsg').textContent = '입력하지 못했습니다: ' + error.message);
    if (!data?.length) return ($('#cbPayMsg').textContent = '수납 입력은 검토자 이상만 할 수 있습니다.');
    st.payments = st.payments.concat(data);
    $('#cbPayAmt').value = ''; $('#cbPayNote').value = '';
    renderTable(); renderDetail(); $('#cbPayMsg').textContent = '수납을 입력했습니다.';
  };
  window.cbPayDel = async id => {
    if (!confirm('이 수납 기록을 삭제할까요?')) return;
    const { data, error } = await sb.from('facility_bill_payments').delete().eq('id', id).eq('company_id', companyId).select('id');
    if (error) return alert('삭제하지 못했습니다: ' + error.message);
    if (!data?.length) return alert('삭제는 관리자만 할 수 있습니다.');
    st.payments = st.payments.filter(p => p.id !== id); renderTable(); renderDetail();
  };

  // ───────── 출력 ─────────
  function openPrint(html, msgEl) {
    const w = window.open('', '_blank');
    if (!w) { $(msgEl).textContent = '팝업이 막혀 있습니다. 주소창 오른쪽에서 팝업을 허용해 주세요.'; return; }
    w.document.open(); w.document.write(html); w.document.close();
    setTimeout(() => { try { w.focus(); w.print(); } catch { /* 직접 인쇄 */ } }, 400);
  }
  function stmtFor(b) {
    const r = residentOf(b.recipient_id) || { name: '' }, co = companies.find(c => c.id === companyId) || {}, s = settingOf(b.ym.slice(0, 4));
    let code = co.institution_code || ''; try { code = JSON.parse(localStorage.getItem('dh-facility-print-' + companyId) || '{}').code || code; } catch { /* 없음 */ }
    const d = new Date();
    return { bill: { ...b, meal_unit: b.meal_unit, snack_unit: b.snack_unit }, resident: r, paid: B.paidOf(st.payments, b.id), split: B.splitDays(r, b.ym, st.events), facilityName: co.name || '', facilityCode: code, account: s?.note || '', issued: `${d.getFullYear()}. ${d.getMonth() + 1}. ${d.getDate()}.` };
  }
  $('#cbStmt').onclick = () => { const b = billOf(st.selected); if (b) openPrint(B.buildStatements([stmtFor(b)]), '#cbDMsg'); };
  $('#cbPrintAll').onclick = () => {
    if (!st.bills.length) return ($('#cbMsg').textContent = '출력할 명세서가 없습니다. 먼저 [이 달 명세서 계산]을 눌러 주세요.');
    const list = st.bills.slice().sort((a, b) => (residentOf(a.recipient_id)?.name || '').localeCompare(residentOf(b.recipient_id)?.name || '', 'ko')).map(stmtFor);
    openPrint(B.buildStatements(list), '#cbMsg');
  };
  $('#cbLedger').onclick = () => {
    if (!st.bills.length) return ($('#cbMsg').textContent = '출력할 명세서가 없습니다.');
    const co = companies.find(c => c.id === companyId) || {};
    const rows = B.ledger(st.bills, st.payments).map(x => ({ ...x, name: residentOf(x.bill.recipient_id)?.name || '', payText: st.payments.filter(p => p.bill_id === x.bill.id).map(p => `${p.paid_on.slice(5)} ${p.method}`).join(', ') })).sort((a, b) => a.name.localeCompare(b.name, 'ko'));
    openPrint(B.buildLedger({ ym: st.ym, facilityName: co.name || '', rows }), '#cbMsg');
  };

  load();
})();
