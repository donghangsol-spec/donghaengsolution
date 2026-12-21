// 연차관리(발생·사용·사용촉진) 화면
(function () {
  'use strict';
  const L = window.DHLeave, TU = 'emp_leave_use', TN = 'emp_leave_notice', TS = 'emp_leave_setting';
  const pad = x => String(x).padStart(2, '0');
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const missing = e => e && (e.code === '42P01' || e.code === 'PGRST205' || e.code === '42703' || /does not exist|schema cache/i.test(e.message || ''));
  const LV = { red: 'bad', amber: 'warn', brown: 'warn' };
  const st = { seq: 0, company: null, ready: null, rows: [], setting: null, sel: null, onlyWarn: false };

  $('#lvRoot').innerHTML = `<div class="card"><div class="toolbar"><div><div class="sectionTitle">연차관리</div><div class="muted">입사일 기준으로 연차를 계산합니다. 1년 미만은 1개월 개근마다 1일(최대 11일), 1년 이상은 15일(2년마다 1일 더, 최대 25일). 휴가는 <b>휴가신청서</b>를 받고 기록하며, 남은 연차는 <b>사용촉진(1차·2차 서면 통지)</b>을 제대로 하면 미사용 수당을 주지 않아도 됩니다(근로기준법 제60조·제61조).</div></div>
<label class="muted" style="display:inline-flex;gap:5px;align-items:center"><input id="lvWarn" type="checkbox" style="width:auto;margin:0"> 알림 있는 직원만</label></div>
<div id="lvSum" class="muted" style="margin-top:6px"></div><div class="notice lvNotice" hidden style="margin-top:8px"></div></div>
<div class="card" style="margin-top:13px"><div class="tablewrap"><table><thead><tr><th>직원</th><th>입사일</th><th>이번 연차기간</th><th>발생</th><th>사용</th><th>남음</th><th>알림</th><th></th></tr></thead><tbody id="lvRows"></tbody></table></div></div>
<div class="card" id="lvPanel" hidden style="margin-top:13px"><div class="toolbar"><div class="sectionTitle" id="lvTitle" style="font-size:16px"></div><button id="lvLedger" class="btn secondary" type="button">휴가관리대장 출력</button></div>
<div id="lvInfo" class="muted" style="margin-top:6px"></div>
<div class="form" style="margin-top:8px"><label>이번 기간 발생일수 고치기 <span class="muted">(출근율 80% 미만 등)</span><input id="lvOver" type="number" min="0" max="25" step="0.5" placeholder="자동"></label></div><button id="lvOverSave" class="btn secondary" type="button" style="margin-top:6px">발생일수 저장</button>
<div style="margin-top:12px"><b>휴가 사용 기록</b></div>
<div class="form" style="margin-top:6px"><label>사용일<input id="lvDate" type="date"></label><label>일수<select id="lvDays"><option value="1">1일</option><option value="0.5">반차(0.5일)</option></select></label><label>메모<input id="lvMemo" maxlength="100"></label></div>
<label style="display:flex;gap:6px;align-items:center;margin-top:6px"><input id="lvReq" type="checkbox" style="width:auto;margin:0" checked> 휴가신청서 받음</label>
<button id="lvAdd" class="btn primary" type="button" style="margin-top:6px">사용 기록 추가</button>
<div class="tablewrap" style="margin-top:6px"><table><thead><tr><th>사용일</th><th>일수</th><th>휴가신청서</th><th>메모</th><th></th></tr></thead><tbody id="lvUses"></tbody></table></div>
<div style="margin-top:14px"><b>사용촉진</b> <span class="muted">반드시 해야 하는 것은 아니지만, 하지 않으면 남은 연차는 미사용 수당을 줘야 합니다. 통지는 직원 한 명씩 서면으로 합니다(사내 공고는 안 됩니다).</span></div>
<div id="lvPlan" class="muted" style="margin-top:4px"></div>
<div class="form" style="margin-top:6px"><label>1차 통지일<input id="lvN1" type="date"></label><label>직원이 사용시기 정해 알린 날<input id="lvDesig" type="date"></label><label>2차 통지일<input id="lvN2" type="date"></label><label>2차에서 정한 사용일<input id="lvDates" maxlength="120" placeholder="예: 2027-04-10, 2027-04-11"></label></div>
<div class="toolbar" style="margin-top:6px;justify-content:flex-start;flex-wrap:wrap"><button id="lvNSave" class="btn secondary" type="button">촉진 기록 저장</button><button id="lvP1" class="btn secondary" type="button">1차 통지서 출력</button><button id="lvP2" class="btn secondary" type="button">2차 통지서 출력</button><button id="lvClose" class="btn secondary" type="button">닫기</button><span id="lvMsg" class="muted"></span></div></div>`;

  async function load(force) {
    if (typeof sb === 'undefined' || !companyId) return;
    if (!force && st.company === companyId && st.ready !== null) return render();
    const cid = companyId, my = ++st.seq; st.company = cid;
    const x = await sb.from('resident_care_records').select('*').eq('company_id', cid).in('template_key', [TU, TN, TS]).order('record_date', { ascending: false }).limit(20000);
    if (my !== st.seq || cid !== companyId) return;
    const n = document.querySelector('.lvNotice');
    if (x.error) { st.ready = false; n.hidden = false; n.innerHTML = missing(x.error) ? '<b>데이터베이스 준비가 필요합니다.</b> 요양원 5단계(간호·재활·프로그램) SQL이 적용되어 있어야 합니다.' : esc('불러오지 못했습니다: ' + x.error.message); return render(); }
    n.hidden = true; st.rows = x.data || []; st.setting = st.rows.find(v => v.template_key === TS) || null; st.ready = true; render();
  }
  window.renderLeave = () => load(st.company !== companyId);
  const usesOf = id => st.rows.filter(v => v.template_key === TU && v.data?.emp_id === id).map(v => ({ id: v.id, date: v.record_date, days: Number(v.data.days), request: v.data.request, memo: v.data.memo }));
  const overOf = id => st.setting?.data?.override?.[id] || {};
  const statusOf = e => L.status(e, usesOf(e.id), today(), overOf(e.id));
  const noticeRows = (id, start) => st.rows.filter(v => v.template_key === TN && v.data?.emp_id === id && v.data?.period_start === start);
  const noticesOf = (id, start) => noticeRows(id, start).map(v => ({ stage: v.data.stage, on: v.record_date, designated_on: v.data.designated_on }));

  function render() {
    $('#lvWarn').checked = st.onlyWarn;
    if (!st.ready) { $('#lvRows').innerHTML = ''; $('#lvSum').textContent = ''; return; }
    const t = today(), list = employees.filter(e => e.status !== '퇴사').map(e => { const s = statusOf(e); return { e, s, a: s.ok ? L.alerts(s, noticesOf(e.id, s.start), t) : [] }; }).filter(x => !st.onlyWarn || x.a.length);
    const red = list.filter(x => x.a.some(a => a.level === 'red')).length;
    $('#lvSum').innerHTML = `재직 직원 ${employees.filter(e => e.status !== '퇴사').length}명${red ? ` · <b style="color:var(--bad)">확인 필요 ${red}명</b>` : ''} · 입사일이 없으면 [직원]에서 넣어 주세요.`;
    $('#lvRows').innerHTML = list.length ? list.map(({ e, s, a }) => `<tr><td><b>${esc(e.name)}</b><div class="muted">${esc(e.job_type || '')}</div></td><td>${esc(e.hire_date || '-')}</td>
${s.ok ? `<td>${esc(s.start)} ~ ${esc(s.end)}${s.firstYear ? '<div class="muted">1년 미만</div>' : ''}</td><td>${s.gen}일</td><td>${s.used}일</td><td><b>${s.left}일</b></td>` : `<td colspan="4" class="muted">${esc(s.reason)}</td>`}
<td>${a.length ? a.map(x => `<b style="color:var(--${LV[x.level]})">${esc(x.text)}</b>`).join('<br>') : '<span class="muted">-</span>'}</td><td><button type="button" class="btn ${a.length ? 'primary' : 'secondary'}" data-eid="${e.id}"${s.ok ? '' : ' disabled'}>열기</button></td></tr>`).join('') : '<tr><td colspan="8" class="muted">해당하는 직원이 없습니다.</td></tr>';
    $('#lvRows').querySelectorAll('[data-eid]').forEach(b => b.onclick = () => open(b.dataset.eid));
    if (st.sel) panel();
  }
  function panel() {
    const e = employees.find(x => x.id === st.sel), s = statusOf(e); if (!s.ok) { $('#lvPanel').hidden = true; return; }
    $('#lvTitle').textContent = `${e.name} · ${s.start} ~ ${s.end} 연차`;
    $('#lvInfo').innerHTML = `발생 ${s.gen}일 · 사용 ${s.used}일 · 남은 <b>${s.left}일</b>${s.part ? ` · 단시간 근로자: 하루 ${s.hoursPerDay}시간으로 계산` : ''}${s.firstYear ? ' · 1년 미만 연차는 입사 1년이 되면 사용기간이 끝납니다.' : ''}`;
    $('#lvOver').value = overOf(e.id)[s.start] ?? '';
    const us = usesOf(e.id).filter(u => u.date >= s.start && u.date <= s.end);
    $('#lvUses').innerHTML = us.length ? us.map(u => `<tr><td>${esc(u.date)}</td><td>${u.days}</td><td>${u.request ? '받음' : '<b style="color:var(--warn)">안 받음</b>'}</td><td>${esc(u.memo || '')}</td><td><button type="button" class="btn secondary" data-del="${u.id}" style="padding:3px 8px">삭제</button></td></tr>`).join('') : '<tr><td colspan="5" class="muted">이번 기간 사용 기록이 없습니다.</td></tr>';
    $('#lvUses').querySelectorAll('[data-del]').forEach(b => b.onclick = () => del(b.dataset.del));
    $('#lvPlan').innerHTML = L.promoPlan(s).map(p => `· ${esc(p.label)} (${esc(p.from)}${p.by !== p.from ? ' ~ ' + esc(p.by) : '까지'})`).join('<br>');
    const ns = noticeRows(e.id, s.start), n1 = ns.find(v => v.data.stage === 1), n2 = ns.find(v => v.data.stage === 2);
    $('#lvN1').value = n1?.record_date || ''; $('#lvDesig').value = n1?.data?.designated_on || ''; $('#lvN2').value = n2?.record_date || ''; $('#lvDates').value = n2?.data?.dates || '';
  }
  function open(id) { st.sel = id; $('#lvDate').value = today(); $('#lvMemo').value = ''; $('#lvMsg').textContent = ''; $('#lvPanel').hidden = false; panel(); $('#lvPanel').scrollIntoView({ block: 'start' }); }
  const msg = t => { $('#lvMsg').textContent = t; };
  async function ins(row) { const { data, error } = await sb.from('resident_care_records').insert({ company_id: companyId, ...row }).select('*'); if (error || !data?.length) { msg(error ? '저장하지 못했습니다: ' + error.message : '저장 권한이 없습니다.'); return null; } st.rows.unshift(data[0]); return data[0]; }
  async function upd(id, row) { const { data, error } = await sb.from('resident_care_records').update(row).eq('id', id).eq('company_id', companyId).select('*'); if (error || !data?.length) { msg(error ? '저장하지 못했습니다: ' + error.message : '저장 권한이 없습니다.'); return null; } st.rows = st.rows.map(v => v.id === id ? data[0] : v); return data[0]; }
  async function del(id) {
    if (!confirm('이 기록을 삭제할까요?')) return;
    const { data, error } = await sb.from('resident_care_records').delete().eq('id', id).eq('company_id', companyId).select('id');
    if (error || !data?.length) return msg(error ? '삭제하지 못했습니다: ' + error.message : '삭제는 검토자 이상만 할 수 있습니다.');
    st.rows = st.rows.filter(v => v.id !== id); render();
  }
  $('#lvAdd').onclick = async () => {
    const u = { date: $('#lvDate').value, days: Number($('#lvDays').value) }, bad = L.validateUse(u); if (bad) return msg(bad);
    if (await ins({ template_key: TU, record_date: u.date, writer_id: st.sel, data: { emp_id: st.sel, days: u.days, request: $('#lvReq').checked, memo: $('#lvMemo').value.trim() } })) { render(); msg('저장했습니다.'); }
  };
  $('#lvOverSave').onclick = async () => {
    const e = employees.find(x => x.id === st.sel), s = statusOf(e), v = $('#lvOver').value, ov = { ...(st.setting?.data?.override || {}) };
    ov[e.id] = { ...(ov[e.id] || {}) }; if (v === '') delete ov[e.id][s.start]; else ov[e.id][s.start] = Number(v);
    const data = { ...(st.setting?.data || {}), override: ov };
    const r = st.setting ? await upd(st.setting.id, { data }) : await ins({ template_key: TS, record_date: '2026-01-01', data });
    if (r) { st.setting = r; render(); msg('발생일수를 저장했습니다.'); }
  };
  $('#lvNSave').onclick = async () => {
    const e = employees.find(x => x.id === st.sel), s = statusOf(e), ns = noticeRows(e.id, s.start);
    for (const [stage, on, extra] of [[1, $('#lvN1').value, { designated_on: $('#lvDesig').value }], [2, $('#lvN2').value, { dates: $('#lvDates').value.trim() }]]) {
      const cur = ns.find(v => v.data.stage === stage);
      if (!on) { if (cur) await del(cur.id); continue; }
      const row = { record_date: on, data: { emp_id: e.id, period_start: s.start, stage, ...extra } };
      if (!(cur ? await upd(cur.id, row) : await ins({ template_key: TN, writer_id: e.id, ...row }))) return;
    }
    render(); msg('촉진 기록을 저장했습니다.');
  };
  function popup(html) { const w = window.open('', '_blank'); if (!w) return msg('팝업이 막혀 있습니다. 주소창 오른쪽에서 팝업을 허용해 주세요.'); w.document.open(); w.document.write(html); w.document.close(); setTimeout(() => { try { w.focus(); w.print(); } catch { /* 직접 인쇄 */ } }, 400); }
  const co = () => companies.find(c => c.id === companyId) || {};
  $('#lvP1').onclick = () => { const e = employees.find(x => x.id === st.sel); popup(L.buildNotice(1, e, statusOf(e), co(), $('#lvN1').value || today())); };
  $('#lvP2').onclick = () => { const e = employees.find(x => x.id === st.sel); popup(L.buildNotice(2, e, statusOf(e), co(), $('#lvN2').value || today(), $('#lvDates').value.trim())); };
  $('#lvLedger').onclick = () => { const e = employees.find(x => x.id === st.sel); popup(L.buildLedger(e, statusOf(e), usesOf(e.id), co())); };
  $('#lvClose').onclick = () => { st.sel = null; $('#lvPanel').hidden = true; };
  $('#lvWarn').onchange = () => { st.onlyWarn = $('#lvWarn').checked; render(); };
  load();
})();
