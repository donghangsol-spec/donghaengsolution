// 재가 기초평가(낙상·욕창·인지기능) 화면
(function () {
  'use strict';
  const A = window.DHHcAssess, TK = 'hc_basic_assess', LV = { red: 'bad', amber: 'warn', brown: 'warn' };
  const pad = x => String(x).padStart(2, '0');
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const missing = e => e && (/does not exist|schema cache/i.test(e.message || '') || ['42P01', 'PGRST205'].includes(e.code));
  const empName = id => employees.find(e => e.id === id)?.name || '';
  const st = { key: '', rows: [], recs: [], ok: true, sel: null };
  const root = $('#haRoot'), q = s => root.querySelector(`[data-ha="${s}"]`);
  root.innerHTML = `<div class="card"><div class="toolbar"><div><div class="sectionTitle">기초평가 (낙상·욕창·인지기능)</div><div class="muted">모든 수급자의 낙상위험도·욕창위험도·인지기능을 <b>반기마다 1번 이상</b> 평가합니다(2026년부터 반기). 해당 급여직원이 수급자를 직접 만나서 평가해야 인정되고, 신규 수급자는 급여 시작일까지 평가해 급여제공계획에 반영합니다.</div></div>
<div class="toolbar"><label class="muted">반기 <select data-ha="half"></select></label><label class="muted" style="display:inline-flex;gap:4px;align-items:center"><input type="checkbox" data-ha="only" style="width:auto;margin:0"> 할 일 있는 수급자만</label><button class="btn secondary" type="button" data-ha="print">반기 현황 출력</button></div></div>
<div class="notice" data-ha="notice" hidden style="margin-top:8px"></div><div class="muted" data-ha="sum" style="margin-top:8px"></div></div>
<div class="card" style="margin-top:13px"><div class="tablewrap"><table><thead><tr><th>수급자</th><th>낙상위험도</th><th>욕창위험도</th><th>인지기능</th><th>확인할 일</th><th></th></tr></thead><tbody data-ha="list"></tbody></table></div></div>
<div class="card" data-ha="panel" hidden style="margin-top:13px"><div class="toolbar"><div class="sectionTitle" style="font-size:16px" data-ha="title"></div><button class="btn secondary" type="button" data-ha="close">닫기</button></div>
<div class="muted" style="margin-top:4px">평가한 것만 채우고 [저장]하세요. 빈 칸으로 둔 평가는 저장하지 않습니다. 기관에서 쓰는 평가도구의 점수·결과를 옮겨 적습니다.</div>
<div data-ha="forms" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:10px;margin-top:8px"></div>
<div class="toolbar" style="margin-top:8px;justify-content:flex-start"><button class="btn primary" type="button" data-ha="save">저장</button><span class="muted" data-ha="msg"></span></div>
<div style="margin-top:10px"><b>지난 평가</b><div class="tablewrap"><table><thead><tr><th>평가일</th><th>종류</th><th>결과</th><th>평가자</th><th></th></tr></thead><tbody data-ha="hist"></tbody></table></div></div></div>`;
  const halves = () => { const t = today(), h = A.halfOf(t), p = A.prevHalf(h), pp = A.prevHalf(p); return [h, p, pp]; };
  q('half').innerHTML = halves().map(h => `<option value="${h.key}">${h.label}</option>`).join('');
  const curHalf = () => halves().find(h => h.key === q('half').value) || halves()[0];
  async function load(force) {
    if (typeof sb === 'undefined' || !companyId) return;
    const k = companyId; if (!force && st.key === k) return render(); st.key = k;
    const [x, r] = await Promise.all([sb.from('resident_care_records').select('*').eq('company_id', companyId).eq('template_key', TK).gte('record_date', halves()[2].start).order('record_date', { ascending: false }).limit(10000), sb.from('recipients').select('*').eq('company_id', companyId).order('name')]);
    if (st.key !== k) return;
    st.ok = !x.error; const n = q('notice');
    if (x.error) { n.hidden = false; n.innerHTML = missing(x.error) ? '<b>데이터베이스 준비가 필요합니다.</b> 요양원 5단계(간호·재활·프로그램) SQL이 적용되어 있어야 합니다.' : esc('불러오지 못했습니다: ' + x.error.message); return render(); }
    n.hidden = true; st.rows = x.data || []; st.recs = r.error ? [] : (r.data || []); render();
  }
  window.renderHcAssess = () => load();
  const listOf = rid => st.rows.filter(r => r.recipient_id === rid).map(r => ({ ...r.data, id: r.id, date: r.record_date, assessor: r.writer_id || r.data?.assessor }));
  const targets = h => st.recs.filter(r => r.status === '이용중' || (r.status !== '대기' && (!r.contract_end || r.contract_end >= h.start) && (!r.contract_start || r.contract_start <= h.end) && r.status !== '종료'));
  const short = a => !a ? '' : a.kind === '욕창위험도' ? `${a.score}점 · ${A.bradenLevel(a.score)}` : a.kind === '낙상위험도' ? a.level : `${a.score !== '' && a.score != null ? a.score + '점 ' : ''}${a.result || ''}`;
  function render() {
    if (!st.ok) { q('list').innerHTML = ''; return; }
    const h = curHalf(), t = today(), rows = targets(h).map(rec => ({ rec, s: A.status(rec, listOf(rec.id), h, t) }));
    const issues = r => A.KINDS.flatMap(k => r.s.kinds[k].issues);
    const todo = rows.filter(r => issues(r).some(i => i.level !== 'brown'));
    q('sum').innerHTML = `대상 ${rows.length}명 · 세 가지 모두 끝낸 수급자 <b>${rows.filter(r => A.KINDS.every(k => r.s.kinds[k].last)).length}명</b>${todo.length ? ` · <b style="color:var(--bad)">할 일 있는 수급자 ${todo.length}명</b>` : ''} · 반기 마감 ${esc(h.end)}`;
    const shown = q('only').checked ? todo : rows;
    q('list').innerHTML = shown.map(r => `<tr><td><b>${esc(r.rec.name)}</b>${r.s.isNew ? `<div class="muted">신규 · 급여 시작 ${esc(r.rec.contract_start)}</div>` : ''}</td>${A.KINDS.map(k => { const a = r.s.kinds[k].last; return `<td>${a ? `${esc(a.date.slice(5))}<div class="muted">${esc(short(a))}</div>` : '<b style="color:var(--warn)">미실시</b>'}</td>`; }).join('')}<td>${issues(r).map(i => `<div style="color:var(--${LV[i.level]});font-size:13px">${esc(i.text)}</div>`).join('') || '<span class="muted">-</span>'}</td><td><button class="btn secondary" type="button" data-open="${r.rec.id}">평가 입력</button></td></tr>`).join('') || '<tr><td colspan="6" class="muted">대상 수급자가 없습니다. [수급자 목록]에서 이용중 수급자를 등록하세요.</td></tr>';
    root.querySelectorAll('[data-open]').forEach(b => b.onclick = () => open(b.dataset.open));
    if (st.sel) hist();
  }
  const empSel = (f, v) => `<select data-k="${f}" data-f="assessor"><option value="">-</option>${employees.filter(e => e.status !== '퇴사' || e.id === v).map(e => `<option value="${e.id}"${e.id === v ? ' selected' : ''}>${esc(e.name)}</option>`).join('')}</select>`;
  const opts = (arr, v) => '<option value="">-</option>' + arr.map(x => `<option${x === v ? ' selected' : ''}>${esc(x)}</option>`).join('');

  const scaleBox = (k, scale) => `<details data-sc="${k}"><summary style="cursor:pointer;font-weight:800;color:#1d4ed8">점수표로 계산하기</summary><div style="display:grid;gap:6px;margin-top:6px">${scale.map(([key, l, op]) => `<label>${l}<select data-k="${k}" data-item="${key}"><option value="">-</option>${op.map(([t, v]) => `<option value="${v}">${esc(t)} (${v}점)</option>`).join('')}</select></label>`).join('')}<div class="muted" data-sum="${k}"></div></div></details>`;
  function wireScale(k, scale, rec) {
    const sels = root.querySelectorAll(`[data-k="${k}"][data-item]`), out = root.querySelector(`[data-sum="${k}"]`);
    const calc = () => { const ans = {}; sels.forEach(x => { ans[x.dataset.item] = x.value === '' ? '' : Number(x.value); }); const r = A.sumItems(scale, ans); const sc = root.querySelector(`[data-k="${k}"][data-f="score"]`);
      if (r.missing.length) { out.textContent = `지금까지 ${r.sum}점 · 남은 항목: ${r.missing.join(', ')}`; return; }
      sc.value = r.sum; if (k === '낙상위험도') { root.querySelector('[data-k="낙상위험도"][data-f="level"]').value = A.huhnLevel(r.sum); out.textContent = `합계 ${r.sum}점 → ${A.huhnLevel(r.sum)} (4점 이하 낮음 · 5~10점 높음 · 11점 이상 아주 높음)`; } else { sc.dispatchEvent(new Event('input')); out.textContent = `합계 ${r.sum}점 → ${A.bradenLevel(r.sum)}`; } };
    sels.forEach(x => x.onchange = calc);
    if (k === '낙상위험도') { const ag = root.querySelector('[data-k="낙상위험도"][data-item="age"]'), dt = root.querySelector('[data-k="낙상위험도"][data-f="date"]'); const setAge = () => { const v = A.ageScore(rec?.birth_date, dt.value || today()); if (v !== '') { ag.value = String(v); calc(); } }; dt.addEventListener('change', setAge); setAge(); }
  }
  const itemsOf = k => { const sels = root.querySelectorAll(`[data-k="${k}"][data-item]`), o = {}; let any = false; sels.forEach(x => { if (x.value !== '') { o[x.dataset.item] = Number(x.value); any = true; } }); return any ? o : null; };
  function open(rid) {
    st.sel = rid; const rec = st.recs.find(r => r.id === rid); q('title').textContent = `${rec?.name || ''} 기초평가`; q('msg').textContent = '';
    const t = today(), F = (k, inner) => `<div style="border:1px solid var(--line,#ddd);border-radius:10px;padding:10px"><b>${k}</b><div style="display:grid;gap:6px;margin-top:6px"><label>평가일<input type="date" data-k="${k}" data-f="date" max="${t}"></label><label>평가 직원${empSel(k, '')}</label><label style="display:flex;gap:6px;align-items:center"><input type="checkbox" data-k="${k}" data-f="face" checked style="width:auto;margin:0"> 수급자를 직접 만나 평가함(대면)</label>${inner}<label>메모<input data-k="${k}" data-f="note" maxlength="200"></label></div></div>`;
    q('forms').innerHTML = F('낙상위험도', `<label>평가 사유<select data-k="낙상위험도" data-f="reason">${opts(['신규', '재사정', '상태변화'], '')}</select></label>${scaleBox('낙상위험도', A.HUHN)}<label>위험 수준<select data-k="낙상위험도" data-f="level">${opts(A.FALL_LV, '')}</select></label><label>점수(도구 점수, 선택)<input type="number" data-k="낙상위험도" data-f="score"></label>`)
      + F('욕창위험도', `<label>평가 사유<select data-k="욕창위험도" data-f="reason">${opts(['신규', '재사정', '상태변화'], '')}</select></label>${scaleBox('욕창위험도', A.BRADEN)}<label>점수(6~23점, 18점 이하 위험)<input type="number" min="6" max="23" data-k="욕창위험도" data-f="score"></label><div class="muted" data-ha="blv"></div>`)
      + F('인지기능', `<label style="display:flex;gap:6px;align-items:center"><input type="checkbox" data-k="인지기능" data-f="outside" style="width:auto;margin:0"> 공인기관(병원·보건소·치매안심센터) 검사 결과로 대신함</label><label>기관명<input data-k="인지기능" data-f="org" maxlength="40"></label><label>도구<select data-k="인지기능" data-f="tool">${opts(A.COG_TOOLS, '')}</select></label><label>점수<input type="number" data-k="인지기능" data-f="score"></label><label>결과<input data-k="인지기능" data-f="result" maxlength="60" placeholder="예: 경도 저하, 정상"></label><label>객관적 자료 종류(해당 시)<select data-k="인지기능" data-f="doc_type">${opts(A.DOCS, '')}</select></label><label>자료 발급(처방·진단)일<input type="date" data-k="인지기능" data-f="doc_on"></label><div class="muted" style="font-size:12px">진단명은 적지 마세요. 자료 원본은 기관 서류철에 보관합니다.</div>`);
    const b = root.querySelector('[data-k="욕창위험도"][data-f="score"]'); b.oninput = () => { q('blv').textContent = A.bradenLevel(b.value); };
    q('forms').insertAdjacentHTML('beforeend', '<label style="grid-column:1/-1;display:flex;gap:6px;align-items:center"><input type="checkbox" data-ha="replan" style="width:auto;margin:0"> 평가 결과 급여제공계획서를 다시 작성해야 함</label>');
    wireScale('낙상위험도', A.HUHN, rec); wireScale('욕창위험도', A.BRADEN, rec);
    q('panel').hidden = false; hist(); q('panel').scrollIntoView({ block: 'start' });
  }
  function hist() {
    const xs = listOf(st.sel);
    q('hist').innerHTML = xs.map(a => `<tr><td>${esc(a.date)}</td><td>${esc(a.kind)}</td><td>${esc(short(a))}${a.doc_type ? `<div class="muted">자료: ${esc(a.doc_type)} ${esc(a.doc_on)}</div>` : ''}</td><td>${esc(a.source === '공인기관' ? a.org : empName(a.assessor))}${a.face || a.source === '공인기관' ? '' : ' <b style="color:var(--bad)">비대면</b>'}</td><td style="white-space:nowrap">${a.kind !== '인지기능' ? `<button class="btn secondary" type="button" data-pr="${a.id}">기록지</button> ` : ''}<button class="btn secondary" type="button" data-del="${a.id}">삭제</button></td></tr>`).join('') || '<tr><td colspan="5" class="muted">기록이 없습니다.</td></tr>';
    root.querySelectorAll('[data-del]').forEach(b => b.onclick = () => del(b.dataset.del));
    root.querySelectorAll('[data-pr]').forEach(b => b.onclick = () => { const a = xs.find(x => x.id === b.dataset.pr); if (!a) return; const rec = st.recs.find(r => r.id === st.sel); const w = window.open('', '_blank'); if (!w) return alert('팝업이 막혀 있습니다. 팝업을 허용해 주세요.'); const org = (typeof companies !== 'undefined' && companies.find?.(c => c.id === companyId)?.name) || ''; w.document.write(A.scaleSheet(a.kind, a, rec, org, empName(a.assessor))); w.document.close(); });
  }
  const val = (k, f) => { const el = root.querySelector(`[data-k="${k}"][data-f="${f}"]`); return !el ? '' : el.type === 'checkbox' ? el.checked : el.value.trim(); };
  q('save').onclick = async () => {
    const t = today(), list = [];
    for (const k of A.KINDS) {
      if (!val(k, 'date')) continue;
      const a = { kind: k, date: val(k, 'date'), assessor: val(k, 'assessor'), face: val(k, 'face'), note: val(k, 'note'), score: val(k, 'score') === '' ? '' : Number(val(k, 'score')) };
      if (k === '낙상위험도') a.level = val(k, 'level');
      if (k !== '인지기능') { a.reason = val(k, 'reason'); const it = itemsOf(k); if (it) a.items = it; }
      if (q('replan')?.checked) a.replan = true;
      if (k === '인지기능') Object.assign(a, { source: val(k, 'outside') ? '공인기관' : '직원', org: val(k, 'org'), tool: val(k, 'tool'), result: val(k, 'result'), doc_type: val(k, 'doc_type'), doc_on: val(k, 'doc_on') });
      const bad = A.validate(a, { today: t }); if (bad) return (q('msg').textContent = bad);
      list.push(a);
    }
    if (!list.length) return (q('msg').textContent = '평가일을 넣은 평가가 없습니다.');
    const rows = list.map(({ date, assessor, ...data }) => ({ company_id: companyId, template_key: TK, recipient_id: st.sel, record_date: date, writer_id: assessor || null, data: { ...data, assessor } }));
    const x = await sb.from('resident_care_records').insert(rows).select('*');
    if (x.error || !x.data?.length) return (q('msg').textContent = '저장하지 못했습니다: ' + (x.error ? x.error.message : '권한이 없습니다.'));
    st.rows = [...x.data, ...st.rows]; q('msg').textContent = `${list.map(a => a.kind).join('·')} 평가를 저장했습니다.`; open(st.sel); q('msg').textContent = `${list.map(a => a.kind).join('·')} 평가를 저장했습니다.`; render();
  };
  async function del(id) {
    if (!confirm('이 평가 기록을 삭제할까요? 되돌릴 수 없습니다.')) return;
    const x = await sb.from('resident_care_records').delete().eq('id', id).eq('company_id', companyId).select('id');
    if (x.error || !x.data?.length) return (q('msg').textContent = '삭제하지 못했습니다(검토자 이상 권한 필요).');
    st.rows = st.rows.filter(r => r.id !== id); render();
  }
  q('close').onclick = () => { st.sel = null; q('panel').hidden = true; };
  q('half').onchange = () => render(); q('only').onchange = () => render();
  q('print').onclick = () => {
    const h = curHalf(), t = today(), rows = targets(h).map(rec => ({ rec, s: A.status(rec, listOf(rec.id), h, t) }));
    const w = window.open('', '_blank'); if (!w) return (q('sum').textContent = '팝업이 막혀 있습니다. 주소창 오른쪽에서 팝업을 허용해 주세요.');
    w.document.open(); w.document.write(A.buildSheet(h, rows, empName, companies.find(c => c.id === companyId) || {})); w.document.close();
    setTimeout(() => { try { w.focus(); w.print(); } catch { /* 직접 인쇄 */ } }, 400);
  };
  load();
})();
