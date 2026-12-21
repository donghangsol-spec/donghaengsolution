// 범죄경력 조회 회신서 갱신 화면
(function () {
  'use strict';
  const C = window.DHCrimeCheck, TK = 'emp_crime_check', TS = 'emp_crime_setting', LV = { red: 'bad', amber: 'warn', brown: 'warn', info: 'muted' };
  const pad = x => String(x).padStart(2, '0');
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const missing = e => e && (/does not exist|schema cache/i.test(e.message || '') || ['42P01', 'PGRST205'].includes(e.code));
  const st = { key: '', rows: [], setting: null, ok: true, sel: null, edit: null };
  const root = $('#crimeRoot'), q = s => root.querySelector(`[data-cc="${s}"]`);
  root.innerHTML = `<div class="card"><div class="toolbar"><div><div class="sectionTitle">범죄경력 조회 회신서</div><div class="muted">노인복지법 제39조의17에 따라 <b>기관 운영자·종사자·취업예정자</b>의 범죄경력(노인학대·장애인학대 관련 범죄 등)을 <b>1년에 1번 이상</b> 경찰서 방문이나 인터넷(범죄경력회보서 발급시스템)으로 조회하고 회신서를 보관합니다. 취업예정자는 근무 시작 전에 조회합니다. <b>조회 결과 내용은 이 사이트에 적지 않습니다.</b></div></div>
<div class="toolbar"><label class="muted">연도 <select data-cc="year"></select></label><button class="btn secondary" type="button" data-cc="print">관리대장 출력</button></div></div>
<div class="notice" data-cc="err" hidden style="margin-top:8px"></div><div class="muted" data-cc="sum" style="margin-top:8px"></div></div>
<div class="card" style="margin-top:13px"><div class="toolbar"><b>운영자(대표자 등 직원 명단에 없는 분)</b><div class="toolbar"><input data-cc="opname" maxlength="20" placeholder="이름" style="width:140px"><button class="btn secondary" type="button" data-cc="opadd">추가</button></div></div>
<div class="tablewrap" style="margin-top:8px"><table><thead><tr><th>구분</th><th>성명</th><th>입사(예정)일</th><th>최근 회신일</th><th>확인할 일</th><th></th></tr></thead><tbody data-cc="list"></tbody></table></div>
<div class="muted" style="margin-top:6px">종사자·취업예정자는 [직원] 명단(입사예정 포함)에서 가져옵니다. 10월부터 올해 조회가 안 된 사람을 알려줍니다.</div></div>
<div class="card" data-cc="panel" hidden style="margin-top:13px"><div class="toolbar"><div class="sectionTitle" style="font-size:16px" data-cc="title"></div><button class="btn secondary" type="button" data-cc="close">닫기</button></div>
<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:8px;margin-top:8px"><label>조회 방법<select data-cc="method"><option value="">-</option>${C.METHODS.map(m => `<option>${m}</option>`).join('')}</select></label><label>신청일<input type="date" data-cc="requested_on"></label><label>회신(발급)일<input type="date" data-cc="reply_on"></label></div>
<label style="display:inline-flex;gap:4px;align-items:center;margin-top:8px"><input type="checkbox" data-cc="filed" style="width:auto;margin:0"> 회신서를 기관에 보관함</label>
<div class="muted" style="font-size:12px;margin-top:4px">취업예정자 본인 발급: 범죄경력회보서 발급시스템 로그인 → 취업예정자 발급동의 신청 → 시설ID·검증번호 입력 → 경찰서 접수 → 본인 확인 → 직접 출력 또는 기관장에게 발송 → 기관 보관</div>
<div class="toolbar" style="margin-top:8px;justify-content:flex-start"><button class="btn primary" type="button" data-cc="save">저장</button><button class="btn secondary" type="button" data-cc="new">새 조회 기록</button><span class="muted" data-cc="msg"></span></div>
<div style="margin-top:10px"><b>조회 이력</b><div class="tablewrap"><table><thead><tr><th>회신일</th><th>방법</th><th>보관</th><th></th></tr></thead><tbody data-cc="hist"></tbody></table></div></div></div>`;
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
  window.renderCrimeCheck = () => load();
  const recs = () => st.rows.map(r => ({ ...r.data, id: r.id, reply_on: r.record_date }));
  const ops = () => st.setting?.data?.operators || [];
  const people = () => [...ops().map(o => ({ id: o.id, name: o.name, kind: '운영자', op: true })), ...employees.filter(e => e.status !== '퇴사').map(e => ({ id: e.id, name: e.name, kind: e.status === '입사예정' ? '취업예정자' : '종사자', hire_date: e.hire_date }))];
  function render() {
    if (!st.ok) { q('list').innerHTML = ''; return; }
    const y = q('year').value, t = today(), list = recs(), rows = people().map(p => ({ p, s: C.status(p, list, y, t) }));
    const todo = rows.filter(r => r.s.issues.some(i => i.level === 'red' || i.level === 'amber'));
    q('sum').innerHTML = `대상 ${rows.length}명 · ${esc(y)}년 조회 완료 <b>${rows.filter(r => r.s.done).length}명</b>${todo.length ? ` · <b style="color:var(--bad)">확인 필요 ${todo.length}명</b>` : ''}`;
    q('list').innerHTML = rows.map(({ p, s }) => `<tr><td>${esc(p.kind)}</td><td><b>${esc(p.name)}</b></td><td>${esc(p.hire_date || '')}</td><td>${s.last ? esc(s.last.reply_on) : '-'}</td><td>${s.issues.map(i => `<div style="color:var(--${LV[i.level]});font-size:13px">${esc(i.text)}</div>`).join('') || '<span class="muted">-</span>'}</td><td><button class="btn secondary" type="button" data-open="${esc(p.id)}">조회 기록</button>${p.op ? ` <button class="btn secondary" type="button" data-opdel="${esc(p.id)}">빼기</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="6" class="muted">대상자가 없습니다.</td></tr>';
    root.querySelectorAll('[data-open]').forEach(b => b.onclick = () => open(b.dataset.open));
    root.querySelectorAll('[data-opdel]').forEach(b => b.onclick = () => { if (confirm('운영자 명단에서 뺄까요? 조회 기록은 남습니다.')) saveOps(ops().filter(o => o.id !== b.dataset.opdel)); });
    if (st.sel) hist();
  }
  async function saveOps(operators) {
    const data = { ...(st.setting?.data || {}), operators };
    const x = st.setting ? await sb.from('resident_care_records').update({ data }).eq('id', st.setting.id).eq('company_id', companyId).select('*') : await sb.from('resident_care_records').insert({ company_id: companyId, template_key: TS, record_date: '2026-01-01', data }).select('*');
    if (x.error || !x.data?.length) { q('sum').textContent = '저장하지 못했습니다: ' + (x.error ? x.error.message : '권한이 없습니다.'); return; }
    st.setting = x.data[0]; render();
  }
  q('opadd').onclick = () => { const n = q('opname').value.trim(); if (!n) return; q('opname').value = ''; saveOps([...ops(), { id: 'op_' + Date.now().toString(36), name: n }]); };
  const F = ['method', 'requested_on', 'reply_on'];
  function fill(r) { F.forEach(f => { q(f).value = r?.[f] || ''; }); q('filed').checked = !!r?.filed; st.edit = r?.id || null; q('msg').textContent = ''; }
  function open(id, rid) { st.sel = id; q('title').textContent = `${people().find(p => p.id === id)?.name || ''} 범죄경력 조회`; fill(rid ? recs().find(r => r.id === rid) : null); q('panel').hidden = false; hist(); q('panel').scrollIntoView({ block: 'start' }); }
  function hist() {
    const xs = recs().filter(r => r.person_id === st.sel).sort((a, b) => b.reply_on.localeCompare(a.reply_on));
    q('hist').innerHTML = xs.map(r => `<tr><td>${esc(r.reply_on)}</td><td>${esc(r.method)}</td><td>${r.filed ? 'O' : '-'}</td><td><button class="btn secondary" type="button" data-ed="${r.id}">열기</button> <button class="btn secondary" type="button" data-del="${r.id}">삭제</button></td></tr>`).join('') || '<tr><td colspan="4" class="muted">기록이 없습니다.</td></tr>';
    root.querySelectorAll('[data-ed]').forEach(b => b.onclick = () => open(st.sel, b.dataset.ed));
    root.querySelectorAll('[data-del]').forEach(b => b.onclick = () => del(b.dataset.del));
  }
  q('save').onclick = async () => {
    const r = { person_id: st.sel, filed: q('filed').checked }; F.forEach(f => { r[f] = q(f).value.trim(); });
    const bad = C.validate(r, today()); if (bad) return (q('msg').textContent = bad);
    const { reply_on, ...data } = r, isEmp = employees.some(e => e.id === st.sel), row = { record_date: reply_on, writer_id: isEmp ? st.sel : null, data };
    const x = st.edit ? await sb.from('resident_care_records').update(row).eq('id', st.edit).eq('company_id', companyId).select('*') : await sb.from('resident_care_records').insert({ ...row, company_id: companyId, template_key: TK }).select('*');
    if (x.error || !x.data?.length) return (q('msg').textContent = '저장하지 못했습니다: ' + (x.error ? x.error.message : '권한이 없습니다.'));
    st.rows = [x.data[0], ...st.rows.filter(v => v.id !== x.data[0].id)]; st.edit = x.data[0].id; render(); q('msg').textContent = '저장했습니다.';
  };
  async function del(id) {
    if (!confirm('이 조회 기록을 삭제할까요? 되돌릴 수 없습니다.')) return;
    const x = await sb.from('resident_care_records').delete().eq('id', id).eq('company_id', companyId).select('id');
    if (x.error || !x.data?.length) return (q('msg').textContent = '삭제하지 못했습니다(검토자 이상 권한 필요).');
    st.rows = st.rows.filter(v => v.id !== id); fill(null); render();
  }
  q('new').onclick = () => fill(null);
  q('close').onclick = () => { st.sel = null; q('panel').hidden = true; };
  q('year').onchange = render;
  q('print').onclick = () => {
    const y = q('year').value, t = today(), list = recs(), rows = people().map(p => ({ p, s: C.status(p, list, y, t) }));
    const w = window.open('', '_blank'); if (!w) return (q('sum').textContent = '팝업이 막혀 있습니다. 주소창 오른쪽에서 팝업을 허용해 주세요.');
    w.document.open(); w.document.write(C.buildLedger(y, rows, companies.find(c => c.id === companyId) || {})); w.document.close();
    setTimeout(() => { try { w.focus(); w.print(); } catch { /* 직접 인쇄 */ } }, 400);
  };
  load();
})();
