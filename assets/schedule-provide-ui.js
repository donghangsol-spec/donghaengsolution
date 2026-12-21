// 일정표 제공 카드(일정관리 화면 아래) — 요양보호사·수급자 일정표 일괄 출력과 제공 기록
(function () {
  'use strict';
  const S = window.DHSchedProvide, K = window.DHCare, TK = 'sched_provide';
  const sec = document.getElementById('schedule'); if (!sec || !S || !K) return;
  const host = document.createElement('div'); sec.appendChild(host);
  const pad = x => String(x).padStart(2, '0');
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const defMonth = () => { const d = new Date(); if (d.getDate() >= 20) d.setMonth(d.getMonth() + 1, 1); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; };
  const st = { key: '', recs: [], sched: [], rec: null, ok: true };
  const q = s => host.querySelector(`[data-sp="${s}"]`);
  const empName = id => employees.find(e => e.id === id)?.name || '';
  host.innerHTML = `<div class="card" style="margin-top:13px"><div class="toolbar"><div><div class="sectionTitle" style="font-size:16px">일정표 제공 (요양보호사·수급자)</div><div class="muted">공단에 급여계약을 통보한 뒤 일정표를 출력해 요양보호사에게는 기관 내방·직원회의 때, 수급자에게는 방문·우편·이메일·문자로 줍니다. 직원회의 날이나 다음 달 근무 계획 때 일정표를 만들어 바로 주면 편합니다.</div></div>
<div class="toolbar"><label class="muted">월 <input type="month" data-sp="month"></label><button class="btn secondary" type="button" data-sp="pcg">요양보호사 일정표 전체 출력</button><button class="btn secondary" type="button" data-sp="prec">수급자 일정표 전체 출력</button></div></div>
<div data-sp="sum" class="muted" style="margin-top:6px"></div>
<div class="form" style="margin-top:8px"><label>전달일<input type="date" data-sp="on"></label><label>요양보호사 전달 방법<select data-sp="cgm">${S.CG_METHODS.map(x => `<option>${x}</option>`).join('')}</select></label><label>수급자 전달 방법<select data-sp="recm">${S.REC_METHODS.map(x => `<option>${x}</option>`).join('')}</select></label></div>
<div class="toolbar" style="justify-content:flex-start;flex-wrap:wrap;margin-top:6px"><button class="btn primary" type="button" data-sp="allcg">미전달 요양보호사 모두 기록</button><button class="btn primary" type="button" data-sp="allrec">미전달 수급자 모두 기록</button><span class="muted" data-sp="msg"></span></div>
<div class="tablewrap" style="margin-top:8px"><table><thead><tr><th>구분</th><th>이름</th><th>이 달 일정</th><th>전달일</th><th>방법</th><th></th></tr></thead><tbody data-sp="rows"></tbody></table></div></div><iframe data-sp="frame" title="일정표 인쇄" style="position:absolute;width:0;height:0;border:0;visibility:hidden"></iframe>`;
  q('month').value = defMonth(); q('on').value = today();
  async function load(force) {
    const m = q('month').value; if (typeof sb === 'undefined' || !companyId || !/^\d{4}-\d{2}$/.test(m)) return;
    const k = companyId + '|' + m; if (!force && st.key === k) return draw(); st.key = k;
    const { from, to } = K.monthRange(m);
    const [r, s, x] = await Promise.all([
      sb.from('recipients').select('*').eq('company_id', companyId).order('name'),
      sb.from('care_schedules').select('*').eq('company_id', companyId).gte('service_date', from).lte('service_date', to).limit(50000),
      sb.from('resident_care_records').select('*').eq('company_id', companyId).eq('template_key', TK).eq('record_date', m + '-01').limit(1)
    ]);
    if (st.key !== k) return;
    st.ok = !r.error && !s.error; if (!st.ok) { q('sum').textContent = '불러오지 못했습니다: ' + (r.error || s.error).message; return; }
    st.recs = r.data || []; st.sched = s.data || []; st.rec = x.error ? null : ((x.data || [])[0] || null); st.noDb = !!x.error;
    draw();
  }
  const items = () => st.rec?.data?.items || { rec: {}, cg: {} };
  const recName = id => st.recs.find(r => r.id === id)?.name || '';
  function draw() {
    if (!st.ok) return;
    const it = items(), s = S.status(q('month').value, st.sched, it, today());
    q('sum').innerHTML = st.noDb ? '제공 기록을 쓰려면 요양원 5단계(간호·재활·프로그램) SQL이 적용되어 있어야 합니다.' : `${esc(q('month').value)} 일정: 수급자 ${s.recIds.length}명 · 요양보호사 ${s.cgIds.length}명${s.missRec.length || s.missCg.length ? ` · <b style="color:var(--${s.level === 'red' ? 'bad' : 'warn'})">아직 전달 기록 없음: 수급자 ${s.missRec.length}명, 요양보호사 ${s.missCg.length}명</b>` : ' · <b style="color:var(--ok)">모두 전달</b>'}`;
    const cnt = (k, id) => st.sched.filter(x => x[k] === id).length;
    const row = (who, id, name) => { const x = it[who]?.[id] || {}; return `<tr><td>${who === 'cg' ? '요양보호사' : '수급자'}</td><td><b>${esc(name)}</b></td><td>${cnt(who === 'cg' ? 'caregiver_id' : 'recipient_id', id)}회</td><td>${x.on ? esc(x.on) : '<b style="color:var(--warn)">-</b>'}</td><td>${esc(x.method || '')}</td><td style="white-space:nowrap"><button class="btn secondary" type="button" data-print="${who}:${id}">출력</button> <button class="btn secondary" type="button" data-mark="${who}:${id}">${x.on ? '기록 지우기' : '전달 기록'}</button></td></tr>`; };
    q('rows').innerHTML = s.cgIds.map(id => row('cg', id, empName(id) || '(퇴사·삭제)')).join('') + s.recIds.map(id => row('rec', id, recName(id))).join('') || '<tr><td colspan="6" class="muted">이 달 일정이 없습니다. 위 일정관리에서 일정을 먼저 넣어 주세요.</td></tr>';
    host.querySelectorAll('[data-print]').forEach(b => b.onclick = () => { const [w, id] = b.dataset.print.split(':'); print(w, [id]); });
    host.querySelectorAll('[data-mark]').forEach(b => b.onclick = async () => { const [w, id] = b.dataset.mark.split(':'), cur = items(), n = { rec: { ...cur.rec }, cg: { ...cur.cg } };
      if (n[w][id]?.on) delete n[w][id]; else { const v = { on: q('on').value, method: q(w === 'cg' ? 'cgm' : 'recm').value }, bad = S.validate(v, w); if (bad) return (q('msg').textContent = bad); n[w][id] = v; }
      if (await save(n)) q('msg').textContent = '저장했습니다.'; });
  }
  async function save(n) {
    const m = q('month').value, data = { month: m, items: n };
    const x = st.rec ? await sb.from('resident_care_records').update({ data }).eq('id', st.rec.id).eq('company_id', companyId).select('*') : await sb.from('resident_care_records').insert({ company_id: companyId, template_key: TK, record_date: m + '-01', data }).select('*');
    if (x.error || !x.data?.length) { q('msg').textContent = x.error ? '저장하지 못했습니다: ' + x.error.message : '저장 권한이 없습니다.'; return false; }
    st.rec = x.data[0]; draw(); return true;
  }
  function print(who, ids) {
    const m = q('month').value, co = companies.find(c => c.id === companyId) || {};
    let html;
    if (who === 'cg') html = S.wrap(`${m} 요양보호사 일정표`, ids.map(id => S.caregiverDoc({ caregiver: employees.find(e => e.id === id) || { id, name: '(퇴사·삭제)' }, ym: m, schedules: st.sched, recName, company: co })));
    else html = S.mergeDocs(ids.map(id => { const r = st.recs.find(x => x.id === id) || { name: '' }, mine = st.sched.filter(x => x.recipient_id === id); return K.printDoc({ recipient: r, ym: m, schedules: mine, company: co, caregiverName: empName, layout: 'calendar', confirmed: K.summarize(mine).allConfirmed }); }), `${m} 수급자 일정표`);
    const f = q('frame'); f.onload = () => { if (f.srcdoc) { f.contentWindow.focus(); f.contentWindow.print(); } }; f.srcdoc = html;
  }
  q('pcg').onclick = () => { const s = S.status(q('month').value, st.sched, items(), today()); if (!s.cgIds.length) return (q('msg').textContent = '이 달 일정이 있는 요양보호사가 없습니다.'); print('cg', s.cgIds); };
  q('prec').onclick = () => { const s = S.status(q('month').value, st.sched, items(), today()); if (!s.recIds.length) return (q('msg').textContent = '이 달 일정이 있는 수급자가 없습니다.'); print('rec', s.recIds); };
  const bulk = who => async () => { const s = S.status(q('month').value, st.sched, items(), today()), miss = who === 'cg' ? s.missCg : s.missRec, v = { on: q('on').value, method: q(who === 'cg' ? 'cgm' : 'recm').value }, bad = S.validate(v, who);
    if (bad) return (q('msg').textContent = bad); if (!miss.length) return (q('msg').textContent = '전달 기록이 없는 사람이 없습니다.');
    if (!confirm(`${miss.length}명을 ${v.on} ${v.method}(으)로 전달한 것으로 기록할까요?`)) return;
    const cur = items(), n = { rec: { ...cur.rec }, cg: { ...cur.cg } }; miss.forEach(id => { n[who][id] = v; }); if (await save(n)) q('msg').textContent = `${miss.length}명을 기록했습니다.`; };
  q('allcg').onclick = bulk('cg'); q('allrec').onclick = bulk('rec');
  q('month').onchange = () => load(true);
  window.renderSchedProvide = () => load();
  document.addEventListener('click', e => { if (e.target.closest?.('.nav[data-view="schedule"]')) setTimeout(() => load(), 50); });
})();
