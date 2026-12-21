// 요양보호사 보수교육 이수·청구 관리 화면
(function () {
  'use strict';
  const R = window.DHRefreshEdu, TK = 'emp_refresh_edu', TS = 'emp_refresh_setting', LV = { red: 'bad', amber: 'warn', brown: 'warn', info: 'muted' };
  const pad = x => String(x).padStart(2, '0');
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const missing = e => e && (/does not exist|schema cache/i.test(e.message || '') || ['42P01', 'PGRST205'].includes(e.code));
  const won = v => (Number(v) || 0).toLocaleString('ko-KR');
  const st = { key: '', rows: [], setting: null, ok: true, sel: null, edit: null };
  const root = $('#reRoot'), q = s => root.querySelector(`[data-re="${s}"]`);
  root.innerHTML = `<div class="card"><div class="toolbar"><div><div class="sectionTitle">요양보호사 보수교육</div><div class="muted">기관에 등록된 요양보호사는 <b>2년마다 8시간</b> 보수교육(4개 필수영역 각 2시간)을 받습니다. <b>출생연도가 홀수면 홀수 해, 짝수면 짝수 해</b>가 대상이고, 자격시험 합격 후 2년은 면제입니다. 교육비는 요양보호사 본인 부담이며, 기관은 이수증으로 이력을 관리하고 대면교육분 급여비용을 공단에 청구합니다.</div></div>
<div class="toolbar"><label class="muted">연도 <select data-re="year"></select></label><button class="btn secondary" type="button" data-re="print">이력 관리대장 출력</button></div></div>
<div class="notice" data-re="err" hidden style="margin-top:8px"></div><div class="muted" data-re="sum" style="margin-top:8px"></div></div>
<div class="card" style="margin-top:13px"><div class="tablewrap"><table><thead><tr><th>요양보호사</th><th>출생연도</th><th>자격 합격연도</th><th>대상</th><th>이수</th><th>확인할 일</th><th></th></tr></thead><tbody data-re="list"></tbody></table></div>
<div class="muted" style="margin-top:6px">출생연도는 [직원]의 생년월일에서 가져오고, 비어 있으면 여기 직접 넣습니다(연도만). 교육기관은 노인장기요양보험 홈페이지(기관장 단체신청)나 KOHI 홈페이지(개별 신청)에서 찾습니다.</div></div>
<div class="card" data-re="panel" hidden style="margin-top:13px"><div class="toolbar"><div class="sectionTitle" style="font-size:16px" data-re="title"></div><button class="btn secondary" type="button" data-re="close">닫기</button></div>
<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:8px;margin-top:8px"><label>교육 방법<select data-re="method"><option value="">-</option>${R.METHODS.map(m => `<option>${m}</option>`).join('')}</select></label><label>교육기관<input data-re="org" maxlength="40"></label><label>온라인 수료일<input type="date" data-re="online_on"></label><label>대면 이수일(마친 날)<input type="date" data-re="face_on"></label><label>대면 1회차 시간<input type="number" min="0" max="8" data-re="face_hours1"></label><label>대면 2회차 시간(분할 시)<input type="number" min="0" max="8" data-re="face_hours2"></label></div>
<div style="margin-top:8px"><b>이수한 영역</b> <span class="muted">(4개 모두 필요)</span><div style="display:flex;flex-wrap:wrap;gap:12px;margin-top:4px">${R.AREAS.map(([k, l]) => `<label style="display:inline-flex;gap:4px;align-items:center"><input type="checkbox" data-ar="${k}" style="width:auto;margin:0">${l}</label>`).join('')}</div></div>
<div style="display:flex;flex-wrap:wrap;gap:12px;margin-top:8px"><label style="display:inline-flex;gap:4px;align-items:center"><input type="checkbox" data-re="online_cert" style="width:auto;margin:0"> 대면교육기관에 '온라인 수강 확인증' 제시함</label><label style="display:inline-flex;gap:4px;align-items:center"><input type="checkbox" data-re="cert" style="width:auto;margin:0"> 이수증 받아 기관에 제출됨</label></div>
<div style="margin-top:10px"><b>급여비용 청구(공단)</b> <span class="muted">대면교육분만, 2년에 1회 최대 95,000원(대면 8시간 95,000원 · 대면 4시간 47,500원)</span><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:8px;margin-top:4px"><label>청구일<input type="date" data-re="claim_on"></label><label>청구액(원)<input type="number" min="0" data-re="claim_amount"></label><label>지급일<input type="date" data-re="paid_on"></label></div></div>
<div class="toolbar" style="margin-top:8px;justify-content:flex-start"><button class="btn primary" type="button" data-re="save">저장</button><button class="btn secondary" type="button" data-re="new">새 이수 기록</button><span class="muted" data-re="msg"></span></div>
<div data-re="judge" style="margin-top:6px;font-size:13px"></div>
<div style="margin-top:10px"><b>이수 이력</b><div class="tablewrap"><table><thead><tr><th>대면 이수일</th><th>방법</th><th>기관</th><th>판정</th><th>청구</th><th></th></tr></thead><tbody data-re="hist"></tbody></table></div></div></div>`;
  const y0 = Number(today().slice(0, 4)); q('year').innerHTML = [y0, y0 - 1, y0 + 1].map(y => `<option${y === y0 ? ' selected' : ''}>${y}</option>`).join('');
  async function load(force) {
    if (typeof sb === 'undefined' || !companyId) return;
    const k = companyId; if (!force && st.key === k) return render(); st.key = k;
    const x = await sb.from('resident_care_records').select('*').eq('company_id', companyId).in('template_key', [TK, TS]).limit(5000);
    if (st.key !== k) return;
    st.ok = !x.error; const n = q('err');
    if (x.error) { n.hidden = false; n.innerHTML = missing(x.error) ? '<b>데이터베이스 준비가 필요합니다.</b> 요양원 5단계(간호·재활·프로그램) SQL이 적용되어 있어야 합니다.' : esc('불러오지 못했습니다: ' + x.error.message); return render(); }
    n.hidden = true; st.rows = (x.data || []).filter(r => r.template_key === TK); st.setting = (x.data || []).find(r => r.template_key === TS) || null; render();
  }
  window.renderRefreshEdu = () => load();
  const recs = () => st.rows.map(r => ({ ...r.data, id: r.id, face_on: r.record_date, emp_id: r.data?.emp_id || r.writer_id }));
  const conf = id => st.setting?.data?.emp?.[id] || {};
  const cgs = () => employees.filter(e => e.status !== '퇴사' && R.isCare(e));
  function render() {
    if (!st.ok) { q('list').innerHTML = ''; return; }
    const y = q('year').value, t = today(), list = recs();
    const rows = cgs().map(emp => ({ emp, s: R.status(emp, list, y, t, conf(emp.id)) }));
    const tg = rows.filter(r => r.s.t.target && !r.s.t.exempt && !conf(r.emp.id).equiv);
    q('sum').innerHTML = `요양보호사 ${rows.length}명 · ${esc(y)}년 대상 <b>${tg.length}명</b> · 이수 <b>${tg.filter(r => r.s.ok).length}명</b>${tg.filter(r => !r.s.ok).length ? ` · <b style="color:var(--bad)">미이수 ${tg.filter(r => !r.s.ok).length}명</b>` : ''}`;
    q('list').innerHTML = rows.map(({ emp, s }) => { const c = conf(emp.id), fromEmp = /^\d{4}/.test(emp.birth_date || ''); return `<tr><td><b>${esc(emp.name)}</b><div class="muted">${esc(emp.job_type || '')}</div></td><td>${fromEmp ? esc(emp.birth_date.slice(0, 4)) : `<input type="number" min="1930" max="2010" data-by="${emp.id}" value="${esc(c.birth_year || '')}" placeholder="연도" style="width:80px">`}</td><td><input type="number" min="1990" max="2100" data-py="${emp.id}" value="${esc(c.pass_year || '')}" placeholder="연도" style="width:80px"></td><td>${!s.t.known ? '?' : c.equiv ? '상응교육' : s.t.exempt ? '면제' : s.t.target ? '<b>대상</b>' : '-'}</td><td>${s.ok ? esc(s.ok.face_on) : '-'}</td><td>${s.issues.map(i => `<div style="color:var(--${LV[i.level]});font-size:13px">${esc(i.text)}</div>`).join('') || '<span class="muted">-</span>'}</td><td><button class="btn secondary" type="button" data-open="${emp.id}">이수 기록</button></td></tr>`; }).join('') || '<tr><td colspan="7" class="muted">직종이 요양보호사인 직원이 없습니다. [직원]에서 직종을 넣어 주세요.</td></tr>';
    root.querySelectorAll('[data-open]').forEach(b => b.onclick = () => open(b.dataset.open));
    root.querySelectorAll('[data-by]').forEach(el => el.onchange = () => saveConf(el.dataset.by, { birth_year: el.value ? Number(el.value) : '' }));
    root.querySelectorAll('[data-py]').forEach(el => el.onchange = () => saveConf(el.dataset.py, { pass_year: el.value ? Number(el.value) : '' }));
    if (st.sel) hist();
  }
  async function saveConf(id, patch) {
    const data = { ...(st.setting?.data || {}), emp: { ...(st.setting?.data?.emp || {}), [id]: { ...conf(id), ...patch } } };
    const x = st.setting ? await sb.from('resident_care_records').update({ data }).eq('id', st.setting.id).eq('company_id', companyId).select('*') : await sb.from('resident_care_records').insert({ company_id: companyId, template_key: TS, record_date: '2026-01-01', data }).select('*');
    if (x.error || !x.data?.length) { q('sum').textContent = '저장하지 못했습니다: ' + (x.error ? x.error.message : '권한이 없습니다.'); return; }
    st.setting = x.data[0]; render();
  }
  const F = ['method', 'org', 'online_on', 'face_on', 'face_hours1', 'face_hours2', 'claim_on', 'claim_amount', 'paid_on'];
  function form() { const r = { emp_id: st.sel, areas: Object.fromEntries([...root.querySelectorAll('[data-ar]')].map(el => [el.dataset.ar, el.checked])), online_cert: q('online_cert').checked, cert: q('cert').checked }; F.forEach(f => { r[f] = q(f).value.trim(); }); return r; }
  function showJudge() { const r = form(), j = R.judge(r); q('judge').innerHTML = r.method ? (j.ok ? '<span style="color:var(--ok)">이수 요건을 모두 갖췄습니다.</span>' : j.issues.map(x => `<div style="color:var(--warn)">● ${esc(x)}</div>`).join('')) : ''; }
  function fill(r) { F.forEach(f => { q(f).value = r?.[f] ?? ''; }); root.querySelectorAll('[data-ar]').forEach(el => { el.checked = !!r?.areas?.[el.dataset.ar]; }); q('online_cert').checked = !!r?.online_cert; q('cert').checked = !!r?.cert; st.edit = r?.id || null; q('msg').textContent = ''; showJudge(); }
  root.querySelector('[data-re="panel"]').addEventListener('change', showJudge);
  q('method').addEventListener('change', () => { if (!q('claim_amount').value && q('method').value && q('claim_on').value) q('claim_amount').value = R.CLAIM[q('method').value]; });
  q('claim_on').addEventListener('change', () => { if (!q('claim_amount').value && q('method').value) q('claim_amount').value = R.CLAIM[q('method').value]; });
  function open(id, rid) { st.sel = id; q('title').textContent = `${employees.find(e => e.id === id)?.name || ''} 보수교육`; fill(rid ? recs().find(r => r.id === rid) : null); q('panel').hidden = false; hist(); q('panel').scrollIntoView({ block: 'start' }); }
  function hist() {
    const xs = recs().filter(r => r.emp_id === st.sel).sort((a, b) => b.face_on.localeCompare(a.face_on));
    q('hist').innerHTML = xs.map(r => `<tr><td>${esc(r.face_on)}</td><td>${esc(r.method)}</td><td>${esc(r.org || '')}</td><td>${R.judge(r).ok ? '이수' : '<b style="color:var(--bad)">요건 부족</b>'}</td><td>${r.claim_on ? `${esc(r.claim_on)} · ${won(r.claim_amount)}원${r.paid_on ? ' · 지급' : ''}` : '-'}</td><td><button class="btn secondary" type="button" data-ed="${r.id}">열기</button> <button class="btn secondary" type="button" data-del="${r.id}">삭제</button></td></tr>`).join('') || '<tr><td colspan="6" class="muted">기록이 없습니다.</td></tr>';
    root.querySelectorAll('[data-ed]').forEach(b => b.onclick = () => open(st.sel, b.dataset.ed));
    root.querySelectorAll('[data-del]').forEach(b => b.onclick = () => del(b.dataset.del));
  }
  q('save').onclick = async () => {
    const r = form(), bad = R.validate(r, today()); if (bad) return (q('msg').textContent = bad);
    const { face_on, ...data } = r, row = { record_date: face_on, writer_id: st.sel, data };
    const x = st.edit ? await sb.from('resident_care_records').update(row).eq('id', st.edit).eq('company_id', companyId).select('*') : await sb.from('resident_care_records').insert({ ...row, company_id: companyId, template_key: TK }).select('*');
    if (x.error || !x.data?.length) return (q('msg').textContent = '저장하지 못했습니다: ' + (x.error ? x.error.message : '권한이 없습니다.'));
    st.rows = [x.data[0], ...st.rows.filter(v => v.id !== x.data[0].id)]; st.edit = x.data[0].id; render(); q('msg').textContent = '저장했습니다.';
  };
  async function del(id) {
    if (!confirm('이 보수교육 기록을 삭제할까요? 되돌릴 수 없습니다.')) return;
    const x = await sb.from('resident_care_records').delete().eq('id', id).eq('company_id', companyId).select('id');
    if (x.error || !x.data?.length) return (q('msg').textContent = '삭제하지 못했습니다(검토자 이상 권한 필요).');
    st.rows = st.rows.filter(v => v.id !== id); fill(null); render();
  }
  q('new').onclick = () => fill(null);
  q('close').onclick = () => { st.sel = null; q('panel').hidden = true; };
  q('year').onchange = render;
  q('print').onclick = () => {
    const y = q('year').value, t = today(), list = recs(), rows = cgs().map(emp => ({ emp, s: R.status(emp, list, y, t, conf(emp.id)) }));
    const w = window.open('', '_blank'); if (!w) return (q('sum').textContent = '팝업이 막혀 있습니다. 주소창 오른쪽에서 팝업을 허용해 주세요.');
    w.document.open(); w.document.write(R.buildLedger(y, rows, companies.find(c => c.id === companyId) || {})); w.document.close();
    setTimeout(() => { try { w.focus(); w.print(); } catch { /* 직접 인쇄 */ } }, 400);
  };
  load();
})();
