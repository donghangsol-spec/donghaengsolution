// 재가 정기 욕구사정 화면
(function () {
  'use strict';
  const N = window.DHHcNeeds, TK = 'hc_needs_assess', LV = { red: 'bad', amber: 'warn' };
  const pad = x => String(x).padStart(2, '0');
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const missing = e => e && (/does not exist|schema cache/i.test(e.message || '') || ['42P01', 'PGRST205'].includes(e.code));
  const empName = id => employees.find(e => e.id === id)?.name || '';
  const st = { key: '', rows: [], refs: [], recs: [], ok: true, sel: null, edit: null };
  const root = $('#hnRoot'), q = s => root.querySelector(`[data-hn="${s}"]`);
  root.innerHTML = `<div class="card"><div class="toolbar"><div><div class="sectionTitle">정기 욕구사정</div><div class="muted">모든 수급자를 대상으로 <b>회계연도(1~12월) 기준 1년에 1번 이상</b> 수급자 가정을 방문해 대면으로 욕구사정을 하고, 세부 8개 항목과 종합소견을 서술형으로 충실하게 기록합니다. 신규 수급자는 급여 시작 전에 합니다.</div></div>
<div class="toolbar"><label class="muted">연도 <select data-hn="year"></select></label><label class="muted" style="display:inline-flex;gap:4px;align-items:center"><input type="checkbox" data-hn="only" style="width:auto;margin:0"> 할 일 있는 수급자만</label><button class="btn secondary" type="button" data-hn="print">연간 현황 출력</button></div></div>
<div class="notice" data-hn="notice" hidden style="margin-top:8px"></div><div class="muted" data-hn="sum" style="margin-top:8px"></div></div>
<div class="card" style="margin-top:13px"><div class="tablewrap"><table><thead><tr><th>수급자</th><th>최근 욕구사정</th><th>작성자</th><th>확인할 일</th><th></th></tr></thead><tbody data-hn="list"></tbody></table></div></div>
<div class="card" data-hn="panel" hidden style="margin-top:13px"><div class="toolbar"><div class="sectionTitle" style="font-size:16px" data-hn="title"></div><button class="btn secondary" type="button" data-hn="close">닫기</button></div>
<details style="margin-top:8px" open><summary><b>① 방문 전 확인 — 이전 상태 파악</b></summary><div data-hn="prev" style="margin-top:6px;font-size:13px"></div>
<div style="display:flex;flex-wrap:wrap;gap:12px;margin-top:6px">${['개인별장기요양이용계획서의 장기요양 필요영역·필요내용 확인', '이전 위험도평가·욕구사정 기록 확인', '상태변화기록·만족도 등으로 현재 욕구·문제점 파악'].map((t, i) => `<label style="display:inline-flex;gap:4px;align-items:center;font-size:13px"><input type="checkbox" data-pre="${i}" style="width:auto;margin:0">${t}</label>`).join('')}</div></details>
<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:8px;margin-top:10px"><label>욕구사정 일자<input type="date" data-hn="date"></label><label>작성자<select data-hn="writer"></select></label></div>
<div style="display:flex;flex-wrap:wrap;gap:12px;margin-top:6px"><label style="display:inline-flex;gap:4px;align-items:center"><input type="checkbox" data-hn="face" checked style="width:auto;margin:0"> 수급자 가정을 방문해 대면으로 실시</label><label style="display:inline-flex;gap:4px;align-items:center"><input type="checkbox" data-hn="explained" style="width:auto;margin:0"> 수급자(보호자)에게 방문목적·평가 내용 설명함</label></div>
<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:8px;margin-top:10px">${N.ITEMS.map(([k, l, h]) => `<label>${l}<textarea data-it="${k}" rows="3" placeholder="${h}"></textarea></label>`).join('')}</div>
<label style="display:block;margin-top:8px">이전 대비 변화(선택)<textarea data-hn="change" rows="2" placeholder="지난 욕구사정·위험도평가와 비교해 달라진 점"></textarea></label>
<label style="display:block;margin-top:8px">종합소견(총평) <span class="muted" data-hn="cnt"></span><textarea data-hn="summary" rows="4" placeholder="8개 항목을 종합해 수급자의 주요 욕구와 서비스 방향을 서술형으로 적습니다."></textarea></label>
<div class="toolbar" style="margin-top:8px;justify-content:flex-start"><button class="btn primary" type="button" data-hn="save">저장</button><button class="btn secondary" type="button" data-hn="rprint">기록지 출력</button><button class="btn secondary" type="button" data-hn="new">새로 작성</button><span class="muted" data-hn="msg"></span></div>
<div style="margin-top:10px"><b>지난 욕구사정</b><div class="tablewrap"><table><thead><tr><th>일자</th><th>작성자</th><th>종합소견</th><th></th></tr></thead><tbody data-hn="hist"></tbody></table></div></div></div>`;
  const y0 = Number(today().slice(0, 4)); q('year').innerHTML = [y0, y0 - 1, y0 - 2].map(y => `<option>${y}</option>`).join('');
  async function load(force) {
    if (typeof sb === 'undefined' || !companyId) return;
    const k = companyId; if (!force && st.key === k) return render(); st.key = k;
    const from = `${y0 - 3}-01-01`;
    const [x, f, r] = await Promise.all([
      sb.from('resident_care_records').select('*').eq('company_id', companyId).eq('template_key', TK).gte('record_date', from).order('record_date', { ascending: false }).limit(10000),
      sb.from('resident_care_records').select('recipient_id,template_key,record_date,data').eq('company_id', companyId).in('template_key', ['hc_basic_assess', 'hc_status_change']).gte('record_date', `${y0 - 1}-01-01`).order('record_date', { ascending: false }).limit(20000),
      sb.from('recipients').select('*').eq('company_id', companyId).order('name')]);
    if (st.key !== k) return;
    st.ok = !x.error; const n = q('notice');
    if (x.error) { n.hidden = false; n.innerHTML = missing(x.error) ? '<b>데이터베이스 준비가 필요합니다.</b> 요양원 5단계(간호·재활·프로그램) SQL이 적용되어 있어야 합니다.' : esc('불러오지 못했습니다: ' + x.error.message); return render(); }
    n.hidden = true; st.rows = x.data || []; st.refs = f.error ? [] : (f.data || []); st.recs = r.error ? [] : (r.data || []); render();
  }
  window.renderHcNeeds = () => load();
  const listOf = rid => st.rows.filter(r => r.recipient_id === rid).map(r => ({ ...r.data, id: r.id, date: r.record_date, writer: r.writer_id || r.data?.writer }));
  const targets = y => st.recs.filter(r => r.status === '이용중' || (r.status !== '대기' && r.status !== '종료' && (!r.contract_end || r.contract_end >= `${y}-01-01`)));
  function render() {
    if (!st.ok) { q('list').innerHTML = ''; return; }
    const y = q('year').value, t = today(), rows = targets(y).map(rec => ({ rec, s: N.status(rec, listOf(rec.id), y, t) }));
    const todo = rows.filter(r => r.s.issues.length);
    q('sum').innerHTML = `대상 ${rows.length}명 · 올해 욕구사정 끝낸 수급자 <b>${rows.filter(r => r.s.last).length}명</b>${todo.length ? ` · <b style="color:var(--bad)">할 일 있는 수급자 ${todo.length}명</b>` : ''}`;
    q('list').innerHTML = (q('only').checked ? todo : rows).map(({ rec, s }) => `<tr><td><b>${esc(rec.name)}</b>${s.isNew ? `<div class="muted">신규 · 급여 시작 ${esc(rec.contract_start)}</div>` : ''}</td><td>${s.last ? esc(s.last.date) : '<b style="color:var(--warn)">미실시</b>'}</td><td>${s.last ? esc(empName(s.last.writer)) : ''}</td><td>${s.issues.map(i => `<div style="color:var(--${LV[i.level]});font-size:13px">${esc(i.text)}</div>`).join('') || '<span class="muted">-</span>'}</td><td><button class="btn secondary" type="button" data-open="${rec.id}">욕구사정</button></td></tr>`).join('') || '<tr><td colspan="5" class="muted">대상 수급자가 없습니다.</td></tr>';
    root.querySelectorAll('[data-open]').forEach(b => b.onclick = () => open(b.dataset.open));
  }
  function fill(a) {
    q('date').value = a?.date || today(); q('face').checked = a ? !!a.face : true; q('explained').checked = !!a?.explained;
    q('writer').innerHTML = '<option value="">-</option>' + employees.filter(e => e.status !== '퇴사' || e.id === a?.writer).map(e => `<option value="${e.id}"${e.id === a?.writer ? ' selected' : ''}>${esc(e.name)}${e.job_type ? ' (' + esc(e.job_type) + ')' : ''}</option>`).join('');
    root.querySelectorAll('[data-it]').forEach(el => { el.value = a?.items?.[el.dataset.it] || ''; });
    q('change').value = a?.change || ''; q('summary').value = a?.summary || ''; cnt();
    root.querySelectorAll('[data-pre]').forEach(el => { el.checked = !!a?.pre?.[el.dataset.pre]; });
  }
  const cnt = () => { const n = q('summary').value.trim().length; q('cnt').textContent = `(${n}자${n < N.MIN_SUMMARY ? ` · ${N.MIN_SUMMARY}자 이상` : ''})`; };
  q('summary').oninput = cnt;
  function prevInfo(rid) {
    const last = listOf(rid)[0], ba = st.refs.filter(r => r.recipient_id === rid && r.template_key === 'hc_basic_assess'), sc = st.refs.filter(r => r.recipient_id === rid && r.template_key === 'hc_status_change').slice(0, 3);
    const lastBy = k => ba.find(r => r.data?.kind === k);
    const fmt = r => !r ? '<span class="muted">기록 없음</span>' : `${esc(r.record_date)} ${esc(r.data?.kind === '욕창위험도' ? r.data.score + '점' : r.data?.level || r.data?.result || '')}`;
    return `<div>지난 욕구사정: ${last ? `${esc(last.date)} — ${esc(String(last.summary || '').slice(0, 100))}` : '<span class="muted">기록 없음</span>'}</div>
<div>기초평가: 낙상 ${fmt(lastBy('낙상위험도'))} · 욕창 ${fmt(lastBy('욕창위험도'))} · 인지 ${fmt(lastBy('인지기능'))}</div>
<div>최근 상태변화기록: ${sc.length ? sc.map(r => `${esc(r.record_date)}(${esc((r.data?.obs || []).map(o => o.area).join('·') || '-')})`).join(', ') : '<span class="muted">기록 없음</span>'}</div>`;
  }
  function open(rid, id) {
    st.sel = rid; const rec = st.recs.find(r => r.id === rid), a = id ? listOf(rid).find(x => x.id === id) : null; st.edit = a ? a.id : null;
    q('title').textContent = `${rec?.name || ''} 욕구사정${a ? ` (${a.date})` : ' 새로 작성'}`; q('prev').innerHTML = prevInfo(rid); fill(a); q('msg').textContent = ''; q('panel').hidden = false; hist(); q('panel').scrollIntoView({ block: 'start' });
  }
  function hist() {
    q('hist').innerHTML = listOf(st.sel).map(a => `<tr><td>${esc(a.date)}</td><td>${esc(empName(a.writer))}</td><td style="font-size:13px">${esc(String(a.summary || '').slice(0, 80))}</td><td><button class="btn secondary" type="button" data-ed="${a.id}">열기</button></td></tr>`).join('') || '<tr><td colspan="4" class="muted">기록이 없습니다.</td></tr>';
    root.querySelectorAll('[data-ed]').forEach(b => b.onclick = () => open(st.sel, b.dataset.ed));
  }
  const form = () => ({ recipient_id: st.sel, date: q('date').value, writer: q('writer').value, face: q('face').checked, explained: q('explained').checked, items: Object.fromEntries([...root.querySelectorAll('[data-it]')].map(el => [el.dataset.it, el.value.trim()])), change: q('change').value.trim(), summary: q('summary').value.trim(), pre: Object.fromEntries([...root.querySelectorAll('[data-pre]')].map(el => [el.dataset.pre, el.checked])) });
  q('save').onclick = async () => {
    const a = form(), bad = N.validate(a, today()); if (bad) return (q('msg').textContent = bad);
    const { recipient_id, date, writer, ...data } = a, row = { record_date: date, writer_id: writer, data: { ...data, writer } };
    const x = st.edit ? await sb.from('resident_care_records').update(row).eq('id', st.edit).eq('company_id', companyId).select('*') : await sb.from('resident_care_records').insert({ ...row, company_id: companyId, template_key: TK, recipient_id }).select('*');
    if (x.error || !x.data?.length) return (q('msg').textContent = '저장하지 못했습니다: ' + (x.error ? x.error.message : '권한이 없습니다.'));
    st.rows = [x.data[0], ...st.rows.filter(r => r.id !== x.data[0].id)]; st.edit = x.data[0].id; hist(); render(); q('msg').textContent = '저장했습니다.';
  };
  const co = () => companies.find(c => c.id === companyId) || {};
  function pop(html) { const w = window.open('', '_blank'); if (!w) return (q('msg').textContent = '팝업이 막혀 있습니다. 주소창 오른쪽에서 팝업을 허용해 주세요.'); w.document.open(); w.document.write(html); w.document.close(); setTimeout(() => { try { w.focus(); w.print(); } catch { /* 직접 인쇄 */ } }, 400); }
  q('rprint').onclick = () => { const a = form(); pop(N.buildRecord(a, st.recs.find(r => r.id === st.sel)?.name || '', empName(a.writer), co())); };
  q('new').onclick = () => open(st.sel);
  q('close').onclick = () => { st.sel = null; q('panel').hidden = true; };
  q('year').onchange = render; q('only').onchange = render;
  q('print').onclick = () => { const y = q('year').value, t = today(); const w = window.open('', '_blank'); if (!w) return; w.document.open(); w.document.write(N.buildYear(y, targets(y).map(rec => ({ rec, s: N.status(rec, listOf(rec.id), y, t) })), empName, co())); w.document.close(); setTimeout(() => { try { w.focus(); w.print(); } catch { /* */ } }, 400); };
  load();
})();
