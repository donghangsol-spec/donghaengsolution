// 직원 건강검진 결과표 수신·취합 화면
(function () {
  'use strict';
  const H = window.DHHealthCheck, TK = 'emp_health_check', TS = 'emp_health_setting', LV = { red: 'bad', amber: 'warn', brown: 'warn', info: 'muted' };
  const pad = x => String(x).padStart(2, '0');
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const missing = e => e && (/does not exist|schema cache/i.test(e.message || '') || ['42P01', 'PGRST205'].includes(e.code));
  const st = { key: '', rows: [], setting: null, ok: true, sel: null, edit: null };
  const root = $('#hcRoot'), q = s => root.querySelector(`[data-hk="${s}"]`);
  root.innerHTML = `<div class="card"><div class="toolbar"><div><div class="sectionTitle">직원 건강검진</div><div class="muted">대표자 겸 시설장·가족요양보호사를 포함한 <b>모든 직원</b>이 결핵검진을 포함한 건강검진을 <b>회계연도(1~12월)마다 1번 이상</b> 받고, 기관은 결과통보서를 받아 보관합니다(사무직은 2년마다). 신규 직원은 <b>근무 시작일까지</b> 1년 이내 결과통보서를 받아야 합니다. 검진 결과(질병명)는 적지 않습니다.</div></div>
<div class="toolbar"><label class="muted">연도 <select data-hk="year"></select></label><label class="muted">검진 안내일 <input type="date" data-hk="notice"></label><button class="btn secondary" type="button" data-hk="print">체크리스트 출력</button></div></div>
<div class="notice" data-hk="err" hidden style="margin-top:8px"></div><div class="muted" data-hk="sum" style="margin-top:8px"></div></div>
<div class="card" style="margin-top:13px"><div class="tablewrap"><table><thead><tr><th>직원</th><th>입사일</th><th>사무직(2년)</th><th>검진일</th><th>결과서</th><th>확인할 일</th><th>독려일</th><th></th></tr></thead><tbody data-hk="list"></tbody></table></div>
<div class="muted" style="margin-top:6px">4분기(10월)부터 미검진 직원을 알려줍니다. 독려한 날을 적어 두세요. 사무직은 사무실에서 서무·인사·경리 등 사무 업무만 하는 직원입니다.</div></div>
<div class="card" data-hk="panel" hidden style="margin-top:13px"><div class="toolbar"><div class="sectionTitle" style="font-size:16px" data-hk="title"></div><button class="btn secondary" type="button" data-hk="close">닫기</button></div>
<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:8px;margin-top:8px"><label>검진일<input type="date" data-hk="exam_on"></label><label>결과통보서 발행일<input type="date" data-hk="issued_on"></label><label>기관이 받은 날<input type="date" data-hk="received_on"></label><label>받은 방법<select data-hk="received_how"><option value="">-</option>${H.RECEIVE.map(x => `<option>${x}</option>`).join('')}</select></label><label>검진기관<input data-hk="org" maxlength="40"></label></div>
<div style="margin-top:8px"><b>결과통보서에서 확인한 영역</b> <span class="muted">(5개 모두 있어야 인정)</span><div style="display:flex;flex-wrap:wrap;gap:12px;margin-top:4px">${H.AREAS.map(([k, l]) => `<label style="display:inline-flex;gap:4px;align-items:center"><input type="checkbox" data-ar="${k}" style="width:auto;margin:0">${l}</label>`).join('')}</div></div>
<div style="display:flex;flex-wrap:wrap;gap:12px;margin-top:8px"><label style="display:inline-flex;gap:4px;align-items:center"><input type="checkbox" data-hk="filed" style="width:auto;margin:0"> 결과통보서 원본(사본) 보관함</label></div>
<label style="display:block;margin-top:6px">메모<input data-hk="note" maxlength="100" placeholder="질병명·검사 수치는 적지 마세요"></label>
<div class="toolbar" style="margin-top:8px;justify-content:flex-start"><button class="btn primary" type="button" data-hk="save">저장</button><button class="btn secondary" type="button" data-hk="new">새 검진 기록</button><span class="muted" data-hk="msg"></span></div>
<div style="margin-top:10px"><b>검진 기록</b><div class="tablewrap"><table><thead><tr><th>검진일</th><th>발행일/수령일</th><th>5개 영역</th><th>보관</th><th></th></tr></thead><tbody data-hk="hist"></tbody></table></div></div></div>`;
  const y0 = Number(today().slice(0, 4)); q('year').innerHTML = [y0, y0 - 1].map(y => `<option>${y}</option>`).join('');
  async function load(force) {
    if (typeof sb === 'undefined' || !companyId) return;
    const k = companyId; if (!force && st.key === k) return render(); st.key = k;
    const x = await sb.from('resident_care_records').select('*').eq('company_id', companyId).in('template_key', [TK, TS]).limit(5000);
    if (st.key !== k) return;
    st.ok = !x.error; const n = q('err');
    if (x.error) { n.hidden = false; n.innerHTML = missing(x.error) ? '<b>데이터베이스 준비가 필요합니다.</b> 요양원 5단계(간호·재활·프로그램) SQL이 적용되어 있어야 합니다.' : esc('불러오지 못했습니다: ' + x.error.message); return render(); }
    n.hidden = true; st.rows = (x.data || []).filter(r => r.template_key === TK); st.setting = (x.data || []).find(r => r.template_key === TS) || null; render();
  }
  window.renderHealthCheck = () => load();
  const recs = () => st.rows.map(r => ({ ...r.data, id: r.id, exam_on: r.record_date, emp_id: r.data?.emp_id || r.writer_id }));
  const conf = () => st.setting?.data || {};
  const office = id => !!conf().office?.[id];
  const emps = () => employees.filter(e => e.status !== '퇴사');
  function render() {
    if (!st.ok) { q('list').innerHTML = ''; return; }
    const y = q('year').value, t = today(), list = recs();
    q('notice').value = conf().notice?.[y] || '';
    const rows = emps().map(emp => ({ emp, s: H.status(emp, list, y, t, office(emp.id)) }));
    const todo = rows.filter(r => r.s.issues.some(i => i.level === 'red' || i.level === 'amber'));
    q('sum').innerHTML = `직원 ${rows.length}명 · ${esc(y)}년 검진 완료 <b>${rows.filter(r => r.s.done).length}명</b>${todo.length ? ` · <b style="color:var(--bad)">확인 필요 ${todo.length}명</b>` : ''}${conf().notice?.[y] ? '' : ` · <span style="color:var(--warn)">${esc(y)}년 검진 안내일 미입력</span>`}`;
    q('list').innerHTML = rows.map(({ emp, s }) => `<tr><td><b>${esc(emp.name)}</b><div class="muted">${esc(emp.job_type || '')}</div></td><td>${esc(emp.hire_date || '')}${s.isNew ? '<div class="muted">신규</div>' : ''}</td><td><input type="checkbox" data-off="${emp.id}"${office(emp.id) ? ' checked' : ''} style="width:auto;margin:0"></td><td>${s.done ? esc(s.last.exam_on) : '<b style="color:var(--warn)">미검진</b>'}</td><td>${s.done ? (s.last.filed ? '제출·보관' : '제출') : '-'}</td><td>${s.issues.map(i => `<div style="color:var(--${LV[i.level]});font-size:13px">${esc(i.text)}</div>`).join('') || '<span class="muted">-</span>'}</td><td><input type="date" data-nudge="${emp.id}" value="${esc(conf().nudged?.[y]?.[emp.id] || '')}" style="width:140px"></td><td><button class="btn secondary" type="button" data-open="${emp.id}">기록</button></td></tr>`).join('') || '<tr><td colspan="8" class="muted">[직원]에 직원을 먼저 등록해 주세요.</td></tr>';
    root.querySelectorAll('[data-open]').forEach(b => b.onclick = () => open(b.dataset.open));
    root.querySelectorAll('[data-off]').forEach(el => el.onchange = () => saveConf(c => ({ ...c, office: { ...(c.office || {}), [el.dataset.off]: el.checked } })));
    root.querySelectorAll('[data-nudge]').forEach(el => el.onchange = () => saveConf(c => ({ ...c, nudged: { ...(c.nudged || {}), [y]: { ...(c.nudged?.[y] || {}), [el.dataset.nudge]: el.value } } })));
    if (st.sel) hist();
  }
  async function saveConf(fn) {
    const data = fn(conf());
    const x = st.setting ? await sb.from('resident_care_records').update({ data }).eq('id', st.setting.id).eq('company_id', companyId).select('*') : await sb.from('resident_care_records').insert({ company_id: companyId, template_key: TS, record_date: '2026-01-01', data }).select('*');
    if (x.error || !x.data?.length) { q('sum').textContent = '저장하지 못했습니다: ' + (x.error ? x.error.message : '권한이 없습니다.'); return; }
    st.setting = x.data[0]; render();
  }
  q('notice').onchange = () => { const y = q('year').value, v = q('notice').value; saveConf(c => ({ ...c, notice: { ...(c.notice || {}), [y]: v } })); };
  const F = ['exam_on', 'issued_on', 'received_on', 'received_how', 'org', 'note'];
  function fill(r) { F.forEach(f => { q(f).value = r?.[f] || ''; }); q('filed').checked = !!r?.filed; root.querySelectorAll('[data-ar]').forEach(el => { el.checked = !!r?.areas?.[el.dataset.ar]; }); st.edit = r?.id || null; q('msg').textContent = ''; }
  function open(id, rid) { st.sel = id; const e = employees.find(x => x.id === id); q('title').textContent = `${e?.name || ''} 건강검진 결과통보서`; fill(rid ? recs().find(r => r.id === rid) : null); q('panel').hidden = false; hist(); q('panel').scrollIntoView({ block: 'start' }); }
  function hist() {
    const xs = recs().filter(r => r.emp_id === st.sel).sort((a, b) => b.exam_on.localeCompare(a.exam_on));
    q('hist').innerHTML = xs.map(r => `<tr><td>${esc(r.exam_on)}</td><td>${esc(r.issued_on || '')}${r.received_on ? ` / ${esc(r.received_on)}(수령)` : ''}</td><td>${H.complete(r) ? 'O' : '<b style="color:var(--bad)">빠짐</b>'}</td><td>${r.filed ? 'O' : '-'}</td><td><button class="btn secondary" type="button" data-ed="${r.id}">열기</button> <button class="btn secondary" type="button" data-del="${r.id}">삭제</button></td></tr>`).join('') || '<tr><td colspan="5" class="muted">기록이 없습니다.</td></tr>';
    root.querySelectorAll('[data-ed]').forEach(b => b.onclick = () => open(st.sel, b.dataset.ed));
    root.querySelectorAll('[data-del]').forEach(b => b.onclick = () => del(b.dataset.del));
  }
  q('save').onclick = async () => {
    const r = { emp_id: st.sel, filed: q('filed').checked, areas: Object.fromEntries([...root.querySelectorAll('[data-ar]')].map(el => [el.dataset.ar, el.checked])) };
    F.forEach(f => { r[f] = q(f).value.trim(); });
    const bad = H.validate(r, today()); if (bad) return (q('msg').textContent = bad);
    const { exam_on, ...data } = r, row = { record_date: exam_on, writer_id: st.sel, data };
    const x = st.edit ? await sb.from('resident_care_records').update(row).eq('id', st.edit).eq('company_id', companyId).select('*') : await sb.from('resident_care_records').insert({ ...row, company_id: companyId, template_key: TK }).select('*');
    if (x.error || !x.data?.length) return (q('msg').textContent = '저장하지 못했습니다: ' + (x.error ? x.error.message : '권한이 없습니다.'));
    st.rows = [x.data[0], ...st.rows.filter(v => v.id !== x.data[0].id)]; st.edit = x.data[0].id; render();
    q('msg').textContent = H.complete(r) ? '저장했습니다.' : '저장했습니다. 5개 영역이 모두 체크되지 않아 인정되지 않을 수 있습니다.';
  };
  async function del(id) {
    if (!confirm('이 검진 기록을 삭제할까요? 되돌릴 수 없습니다.')) return;
    const x = await sb.from('resident_care_records').delete().eq('id', id).eq('company_id', companyId).select('id');
    if (x.error || !x.data?.length) return (q('msg').textContent = '삭제하지 못했습니다(검토자 이상 권한 필요).');
    st.rows = st.rows.filter(v => v.id !== id); fill(null); render();
  }
  q('new').onclick = () => fill(null);
  q('close').onclick = () => { st.sel = null; q('panel').hidden = true; };
  q('year').onchange = render;
  q('print').onclick = () => {
    const y = q('year').value, t = today(), list = recs();
    const rows = emps().map(emp => ({ emp, s: H.status(emp, list, y, t, office(emp.id)), office: office(emp.id), nudged: conf().nudged?.[y]?.[emp.id] }));
    const w = window.open('', '_blank'); if (!w) return (q('sum').textContent = '팝업이 막혀 있습니다. 주소창 오른쪽에서 팝업을 허용해 주세요.');
    w.document.open(); w.document.write(H.buildChecklist(y, rows, companies.find(c => c.id === companyId) || {}, conf().notice?.[y])); w.document.close();
    setTimeout(() => { try { w.focus(); w.print(); } catch { /* 직접 인쇄 */ } }, 400);
  };
  load();
})();
