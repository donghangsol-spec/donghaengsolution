// 사례관리 회의·결과 반영·평가 화면(재가)
(function () {
  'use strict';
  const C = window.DHCaseMgmt, TK = 'hc_case_meeting';
  const pad = x => String(x).padStart(2, '0');
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const missing = e => e && (/does not exist|schema cache/i.test(e.message || '') || ['42P01', 'PGRST205'].includes(e.code));
  const CARE = ['사회복지사', '요양보호사', '간호(조무)사', '물리(작업)치료사'];
  const st = { key: '', rows: [], recs: [], ok: true, edit: null };
  let draft = null;
  const root = $('#cmgRoot'), q = s => root.querySelector(`[data-cg="${s}"]`);
  root.innerHTML = `<div class="card"><div class="toolbar"><div><div class="sectionTitle">사례관리 회의 · 결과 평가</div><div class="muted">반기마다 1번 이상, 도움이 필요한 수급자를 골라 여러 직종이 함께 해결 방법을 논의합니다. 회의 다음 날부터 30일 안에 급여에 반영하고, 반영 후 30일 안에 선정사유가 해결됐는지 평가합니다. 상반기는 5월, 하반기는 11월까지 회의를 여는 것이 안전합니다.</div></div>
<div class="toolbar"><label class="muted">연도 <input type="number" data-cg="year" min="2020" max="2100" style="width:90px"></label><button class="btn primary" type="button" data-cg="new">새 회의</button><button class="btn secondary" type="button" data-cg="ledger">연간 현황 출력</button></div></div>
<div class="notice" data-cg="notice" hidden style="margin-top:8px"></div><div data-cg="alerts" style="margin-top:8px"></div></div>
<div class="card" style="margin-top:13px"><div class="tablewrap"><table><thead><tr><th>회의일</th><th>대상 수급자 · 진행</th><th>참석</th><th></th></tr></thead><tbody data-cg="list"></tbody></table></div>
<div class="muted" style="margin-top:6px">대상자 고르는 법: 상태변화기록·상담·고충처리에서 문제가 보이는 수급자, 적응이 어려운 신규 수급자 등. 병원 입원 지원·등급변경 신청·시설 전원 의뢰·단순 물품 구매처럼 한 번에 끝나는 일은 사례관리로 인정되지 않습니다.</div></div>
<div class="card" data-cg="panel" hidden style="margin-top:13px"><div class="sectionTitle" style="font-size:16px" data-cg="ptitle">사례관리 회의</div>
<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:8px;margin-top:8px"><label>회의 날짜<input type="date" data-cg="date"></label><label>시간<input type="time" data-cg="time"></label><label>장소<input data-cg="place" maxlength="40"></label></div>
<div style="margin-top:10px"><b>참석 직원</b> <span class="muted">(3명 이상, 직종별 1명 이상)</span><div data-cg="att" style="display:flex;flex-wrap:wrap;gap:10px;margin-top:4px"></div></div>
<div class="toolbar" style="margin-top:12px"><b>대상 수급자</b><div class="toolbar"><select data-cg="rsel"></select><button class="btn secondary" type="button" data-cg="radd">대상 추가</button></div></div>
<div data-cg="targets"></div>
<div class="toolbar" style="margin-top:10px"><button class="btn primary" type="button" data-cg="save">저장</button><button class="btn secondary" type="button" data-cg="pmin">회의록 출력</button><button class="btn secondary" type="button" data-cg="del">삭제</button><button class="btn secondary" type="button" data-cg="close">닫기</button><span class="muted" data-cg="msg"></span></div></div>`;
  q('year').value = today().slice(0, 4);
  async function load(force) {
    if (typeof sb === 'undefined' || !companyId) return;
    const k = companyId; if (!force && st.key === k) return render(); st.key = k;
    const [x, r] = await Promise.all([sb.from('resident_care_records').select('*').eq('company_id', companyId).eq('template_key', TK).order('record_date', { ascending: false }).limit(2000), sb.from('recipients').select('*').eq('company_id', companyId).order('name')]);
    if (st.key !== k) return;
    st.ok = !x.error; const n = q('notice');
    if (x.error) { n.hidden = false; n.innerHTML = missing(x.error) ? '<b>데이터베이스 준비가 필요합니다.</b> 요양원 5단계(간호·재활·프로그램) SQL이 적용되어 있어야 합니다.' : esc('불러오지 못했습니다: ' + x.error.message); return render(); }
    n.hidden = true; st.rows = x.data || []; st.recs = r.error ? [] : (r.data || []); render();
  }
  window.renderCaseMgmt = () => load();
  const mts = () => st.rows.map(r => ({ ...r.data, id: r.id, date: r.record_date }));
  const emp = id => employees.find(e => e.id === id);
  const color = s => /지남|미해결/.test(s) ? 'var(--bad)' : /대기|일부/.test(s) ? 'var(--warn)' : 'inherit';
  function render() {
    const y = q('year').value, t = today(), all = mts();
    const al = st.ok ? C.alerts(all, t) : [];
    q('alerts').innerHTML = al.map(x => `<div style="color:var(--${x.level === 'red' ? 'bad' : 'warn'});font-size:13px">● ${esc(x.text)}</div>`).join('') || (st.ok ? '<div class="muted">확인할 일이 없습니다.</div>' : '');
    const list = all.filter(m => m.date.startsWith(y));
    q('list').innerHTML = list.map(m => `<tr><td>${esc(m.date)}<div class="muted">${esc(C.halfOf(m.date).slice(5))}</div></td><td>${(m.targets || []).map(x => { const s = C.status(m, x, t); return `<div>${esc(x.name || '')} · <span style="color:${color(s)}">${esc(s)}</span></div>`; }).join('')}</td><td>${(m.attendees || []).length}명</td><td><button class="btn secondary" type="button" data-open="${m.id}">열기</button></td></tr>`).join('') || `<tr><td colspan="4" class="muted">${esc(y)}년 사례관리 회의 기록이 없습니다.</td></tr>`;
    root.querySelectorAll('[data-open]').forEach(b => b.onclick = () => open(b.dataset.open));
  }
  function open(id) {
    const r = id ? st.rows.find(x => x.id === id) : null;
    st.edit = r ? r.id : null;
    draft = r ? JSON.parse(JSON.stringify({ ...r.data, date: r.record_date })) : { date: today(), time: '', place: '', attendees: [], targets: [] };
    q('ptitle').textContent = r ? `${draft.date} 사례관리 회의` : '새 사례관리 회의';
    ['date', 'time', 'place'].forEach(f => { q(f).value = draft[f] || ''; });
    q('del').hidden = !r; q('msg').textContent = ''; q('panel').hidden = false; panel(); q('panel').scrollIntoView({ block: 'start' });
  }
  const ta = (i, f, v, rows = 2, ph = '') => `<textarea data-ti="${i}" data-tf="${f}" rows="${rows}" placeholder="${esc(ph)}">${esc(v || '')}</textarea>`;
  function panel() {
    const ids = new Set(draft.attendees.map(a => a.emp_id));
    q('att').innerHTML = employees.filter(e => e.status !== '퇴사' || ids.has(e.id)).map(e => `<label style="display:inline-flex;gap:4px;align-items:center"><input type="checkbox" data-att="${e.id}"${ids.has(e.id) ? ' checked' : ''} style="width:auto;margin:0">${esc(e.name)} <span class="muted">(${esc(e.job_type || '')})</span></label>`).join('') || '<span class="muted">[직원]에 직원을 먼저 등록해 주세요.</span>';
    const used = new Set(draft.targets.map(t => t.rid));
    q('rsel').innerHTML = '<option value="">수급자 선택</option>' + st.recs.filter(r => r.status !== '종료' && !used.has(r.id)).map(r => `<option value="${r.id}">${esc(r.name)}</option>`).join('');
    const opt = (arr, v) => '<option value="">-</option>' + arr.map(x => `<option${x === v ? ' selected' : ''}>${esc(x)}</option>`).join('');
    q('targets').innerHTML = draft.targets.map((t, i) => `<div style="border:1px solid var(--line,#ddd);border-radius:10px;padding:10px;margin-top:10px"><div class="toolbar"><b>${esc(t.name)}</b><div class="toolbar"><span class="muted">급여 반영 기한 ${esc(draft.date ? C.reflectDue(draft) : '-')}</span><button class="btn secondary" type="button" data-tdel="${i}">대상 빼기</button></div></div>
<label style="display:block;margin-top:6px">선정사유(어떤 문제·욕구 때문에 골랐는지)${ta(i, 'reason', t.reason, 2)}</label>
<div style="margin-top:6px"><b style="font-size:14px">참석 직원별 의견</b> <span class="muted">(꼭 사람마다 적어야 인정됩니다)</span>${draft.attendees.map(a => `<label style="display:block;margin-top:4px;font-size:13px">${esc(a.name)} (${esc(a.job || '')})<textarea data-ti="${i}" data-op="${a.emp_id}" rows="2">${esc(t.opinions?.[a.emp_id] || '')}</textarea></label>`).join('') || '<div class="muted">위에서 참석 직원을 체크하세요.</div>'}</div>
<label style="display:block;margin-top:6px">종합 논의(선택)${ta(i, 'discussion', t.discussion, 2)}</label>
<label style="display:block;margin-top:6px">사례관리 계획(회의 결과)${ta(i, 'plan', t.plan, 3, '누가, 무엇을, 언제까지')}</label>
<details style="margin-top:8px"${t.reflect_on ? ' open' : ''}><summary><b>① 30일 안 급여 반영</b></summary><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:8px;margin-top:6px"><label>반영일<input type="date" data-ti="${i}" data-tf="reflect_on" value="${esc(t.reflect_on || '')}"></label><label>반영 방법<select data-ti="${i}" data-tf="reflect_how">${opt(C.REFLECT, t.reflect_how)}</select></label></div><label style="display:block;margin-top:6px">반영 내용·증빙${ta(i, 'reflect_note', t.reflect_note, 2, '지역사회자원 연계면 연계 결과와 증빙(협약서·회의자료·사진)')}</label></details>
<details style="margin-top:8px"${t.eval_on ? ' open' : ''}><summary><b>② 해결여부 평가</b> <span class="muted">(반영 후 30일 안)</span></summary><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:8px;margin-top:6px"><label>평가일<input type="date" data-ti="${i}" data-tf="eval_on" value="${esc(t.eval_on || '')}"></label><label>작성자<select data-ti="${i}" data-tf="eval_by"><option value="">-</option>${employees.filter(e => e.status !== '퇴사' || e.id === t.eval_by).map(e => `<option value="${e.id}"${e.id === t.eval_by ? ' selected' : ''}>${esc(e.name)}</option>`).join('')}</select></label><label>해결여부<select data-ti="${i}" data-tf="resolved">${opt(C.RESOLVED, t.resolved)}</select></label></div>
<label style="display:block;margin-top:6px">평가 내용${ta(i, 'eval_note', t.eval_note, 2)}</label><label style="display:block;margin-top:6px">미해결 시 추가 조치계획${ta(i, 'next_plan', t.next_plan, 2)}</label><button class="btn secondary" type="button" data-tev="${i}" style="margin-top:6px">평가서 출력</button></details></div>`).join('') || '<div class="muted" style="margin-top:6px">대상 수급자를 추가하세요.</div>';
    root.querySelectorAll('[data-att]').forEach(el => el.onchange = () => { const e = emp(el.dataset.att); if (el.checked) draft.attendees.push({ emp_id: e.id, name: e.name, job: C.jobOf(e.job_type) }); else draft.attendees = draft.attendees.filter(a => a.emp_id !== e.id); panel(); });
    root.querySelectorAll('[data-ti]').forEach(el => el.oninput = el.onchange = () => { const t = draft.targets[el.dataset.ti]; if (el.dataset.op) t.opinions = { ...(t.opinions || {}), [el.dataset.op]: el.value }; else t[el.dataset.tf] = el.value; });
    root.querySelectorAll('[data-tdel]').forEach(b => b.onclick = () => { draft.targets.splice(Number(b.dataset.tdel), 1); panel(); });
    root.querySelectorAll('[data-tev]').forEach(b => b.onclick = () => { const t = draft.targets[b.dataset.tev]; if (!t.eval_on) return (q('msg').textContent = '평가일과 해결여부를 먼저 적어 주세요.'); pop(C.buildEval(draft, t, emp(t.eval_by)?.name || '', co())); });
  }
  ['date', 'time', 'place'].forEach(f => { q(f).onchange = () => { draft[f] = q(f).value; if (f === 'date') panel(); }; });
  q('radd').onclick = () => { const r = st.recs.find(x => x.id === q('rsel').value); if (!r) return; draft.targets.push({ rid: r.id, name: r.name, reason: '', opinions: {}, plan: '' }); panel(); };
  q('new').onclick = () => open(null);
  q('close').onclick = () => { q('panel').hidden = true; st.edit = null; };
  const orgJobs = () => [...new Set(employees.filter(e => e.status !== '퇴사').map(e => C.jobOf(e.job_type)).filter(j => CARE.includes(j)))];
  q('save').onclick = async () => {
    ['date', 'time', 'place'].forEach(f => { draft[f] = q(f).value.trim(); });
    const bad = C.validateMeeting(draft, orgJobs()); if (bad) return (q('msg').textContent = bad);
    const { date, ...data } = draft;
    const x = st.edit ? await sb.from('resident_care_records').update({ record_date: date, data }).eq('id', st.edit).eq('company_id', companyId).select('*') : await sb.from('resident_care_records').insert({ company_id: companyId, template_key: TK, record_date: date, data }).select('*');
    if (x.error || !x.data?.length) return (q('msg').textContent = '저장하지 못했습니다: ' + (x.error ? x.error.message : '권한이 없습니다.'));
    st.rows = [x.data[0], ...st.rows.filter(r => r.id !== x.data[0].id)]; st.edit = x.data[0].id; q('del').hidden = false; render();
    q('ptitle').textContent = `${date} 사례관리 회의`; q('msg').textContent = '저장했습니다.';
  };
  q('del').onclick = async () => {
    if (!st.edit || !confirm('이 사례관리 회의 기록을 삭제할까요? 되돌릴 수 없습니다.')) return;
    const x = await sb.from('resident_care_records').delete().eq('id', st.edit).eq('company_id', companyId).select('id');
    if (x.error || !x.data?.length) return (q('msg').textContent = '삭제하지 못했습니다(검토자 이상 권한 필요).');
    st.rows = st.rows.filter(r => r.id !== st.edit); st.edit = null; q('panel').hidden = true; render();
  };
  const co = () => companies.find(c => c.id === companyId) || {};
  function pop(html) { const w = window.open('', '_blank'); if (!w) return (q('msg').textContent = '팝업이 막혀 있습니다. 주소창 오른쪽에서 팝업을 허용해 주세요.'); w.document.open(); w.document.write(html); w.document.close(); setTimeout(() => { try { w.focus(); w.print(); } catch { /* 직접 인쇄 */ } }, 400); }
  q('pmin').onclick = () => { if (!draft.targets.length) return (q('msg').textContent = '대상 수급자를 추가하세요.'); pop(C.buildMinutes(draft, co())); };
  q('ledger').onclick = () => pop(C.buildLedger(mts(), q('year').value, co()));
  q('year').onchange = () => render();
  load();
})();
