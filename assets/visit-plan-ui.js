// 관리자 방문일정 수립 카드 (업무수행일지(재가) 화면 안)
(function () {
  'use strict';
  const V = window.DHVisitPlan, TK = 'hc_visit_plan';
  const host = document.getElementById('vpHost'); if (!host) return;
  const LV = { red: 'bad', amber: 'warn', brown: 'warn' };
  const st = { key: '', rec: null, recs: [], sched: {}, done: {}, ok: true };
  const q = s => host.querySelector(`[data-vp="${s}"]`);
  const month = () => (document.getElementById('hvMonth')?.value || '').slice(0, 7);
  const isSw = e => /사회복지|관리|센터장|시설장|팀장|간호/.test(e.job_type || '');
  const swList = () => employees.filter(e => e.status !== '퇴사' && isSw(e));
  const empName = id => employees.find(e => e.id === id)?.name || '';
  host.innerHTML = `<div class="card" style="margin-top:13px"><div class="toolbar"><div><div class="sectionTitle" style="font-size:16px">관리자 방문일정 수립</div><div class="muted">모든 수급자 가정을 월 1회 이상, 요양보호사가 급여를 제공하는 날·시간에 방문하도록 사회복지사별로 계획합니다. 지역·이동시간을 고려해 하루 3~4가정씩 나눕니다. (15인 이하로 가산 사회복지사가 없는 기관도 5등급 수급자는 업무수행일지를 써야 합니다.)</div></div>
<div class="toolbar"><label class="muted">하루 최대 <input type="number" min="1" max="8" value="4" data-vp="per" style="width:60px"> 가정</label><button class="btn primary" type="button" data-vp="auto">빈 곳 자동 배치</button><button class="btn secondary" type="button" data-vp="save">계획 저장</button><button class="btn secondary" type="button" data-vp="print">방문일정표 출력</button></div></div>
<div class="muted" data-vp="sum" style="margin-top:6px"></div><div class="tablewrap" style="margin-top:6px"><table><thead><tr><th>수급자</th><th>담당 사회복지사</th><th>방문일 (급여 있는 날)</th><th>시각</th><th>상태</th></tr></thead><tbody data-vp="rows"></tbody></table></div><span class="muted" data-vp="msg"></span></div>`;
  let plan = {};
  async function load() {
    const m = month(); if (typeof sb === 'undefined' || !companyId || !/^\d{4}-\d{2}$/.test(m)) return;
    const k = companyId + '|' + m; if (st.key === k) return draw(); st.key = k;
    const [y, mo] = m.split('-').map(Number), end = `${m}-${String(new Date(Date.UTC(y, mo, 0)).getUTCDate()).padStart(2, '0')}`;
    const [r, s, x] = await Promise.all([
      sb.from('recipients').select('id,name,status,care_setting,primary_caregiver_id').eq('company_id', companyId).order('name'),
      sb.from('care_schedules').select('recipient_id,service_date,start_time,end_time').eq('company_id', companyId).gte('service_date', m + '-01').lte('service_date', end).limit(20000),
      sb.from('resident_care_records').select('*').eq('company_id', companyId).in('template_key', [TK, 'hc_visit_log']).gte('record_date', m + '-01').lte('record_date', end).limit(5000)
    ]);
    if (st.key !== k) return;
    st.ok = !r.error && !x.error; if (!st.ok) { q('sum').textContent = '불러오지 못했습니다: ' + (r.error || x.error).message; return; }
    st.recs = (r.data || []).filter(v => v.care_setting !== '시설' && v.status !== '종료');
    st.sched = {}; (s.data || []).forEach(v => { (st.sched[v.recipient_id] = st.sched[v.recipient_id] || []).push({ date: v.service_date, from: String(v.start_time).slice(0, 5), to: String(v.end_time).slice(0, 5) }); });
    st.rec = (x.data || []).find(v => v.template_key === TK && v.record_date === m + '-01') || null;
    st.done = {}; (x.data || []).filter(v => v.template_key === 'hc_visit_log').forEach(v => { if (!st.done[v.recipient_id] || v.record_date < st.done[v.recipient_id]) st.done[v.recipient_id] = v.record_date; });
    plan = JSON.parse(JSON.stringify(st.rec?.data?.items || {})); draw();
  }
  function draw() {
    if (!st.ok) return;
    const per = Number(q('per').value) || 4, rids = st.recs.map(r => r.id), ck = V.check(rids, plan, st.sched, per), sws = swList();
    const planned = rids.filter(r => plan[r]?.date).length, done = rids.filter(r => st.done[r]).length;
    q('sum').innerHTML = `${month()} · 수급자 ${rids.length}명 · 계획 ${planned}명 · 방문 완료 ${done}명${sws.length ? '' : ' · <b style="color:var(--warn)">[직원]에 직종이 사회복지사·센터장 등인 직원이 없습니다</b>'}`;
    q('rows').innerHTML = st.recs.length ? st.recs.map(r => { const it = plan[r.id] || {}, days = st.sched[r.id] || [], a = ck[r.id] || [];
      return `<tr><td><b>${esc(r.name)}</b><div class="muted">${days.length ? `급여 ${new Set(days.map(d => d.date)).size}일` : '이 달 일정 없음'}</div></td>
<td><select data-sw="${r.id}"><option value="">-</option>${sws.concat(it.sw && !sws.some(e => e.id === it.sw) ? employees.filter(e => e.id === it.sw) : []).map(e => `<option value="${e.id}"${e.id === it.sw ? ' selected' : ''}>${esc(e.name)}</option>`).join('')}</select></td>
<td><select data-day="${r.id}"><option value="">-</option>${[...new Map(days.map(d => [d.date, d])).values()].sort((a, b) => a.date.localeCompare(b.date)).map(d => `<option value="${d.date}"${d.date === it.date ? ' selected' : ''}>${d.date.slice(5)} (${'일월화수목금토'[new Date(d.date + 'T00:00:00Z').getUTCDay()]}) ${d.from}~${d.to}</option>`).join('')}${it.date && !days.some(d => d.date === it.date) ? `<option value="${it.date}" selected>${it.date.slice(5)} (일정 없음)</option>` : ''}</select></td>
<td><input type="time" data-tm="${r.id}" value="${esc(it.time || '')}"></td>
<td>${st.done[r.id] ? `<b style="color:var(--ok)">방문 완료 ${esc(st.done[r.id].slice(5))}</b>` : ''}${a.map(x => `<div style="color:var(--${LV[x.level]});font-size:13px">${esc(x.text)}</div>`).join('')}</td></tr>`; }).join('') : '<tr><td colspan="5" class="muted">재가 수급자가 없습니다.</td></tr>';
    host.querySelectorAll('[data-sw]').forEach(el => el.onchange = () => { plan[el.dataset.sw] = { ...(plan[el.dataset.sw] || {}), sw: el.value }; draw(); });
    host.querySelectorAll('[data-day]').forEach(el => el.onchange = () => { const rid = el.dataset.day, d = (st.sched[rid] || []).find(x => x.date === el.value); plan[rid] = { ...(plan[rid] || {}), date: el.value, time: d ? d.from : (plan[rid]?.time || ''), to: d ? d.to : '' }; draw(); });
    host.querySelectorAll('[data-tm]').forEach(el => el.onchange = () => { plan[el.dataset.tm] = { ...(plan[el.dataset.tm] || {}), time: el.value }; draw(); });
  }
  q('per').onchange = draw;
  q('auto').onclick = () => {
    const sws = swList(); if (!sws.length) return (q('msg').textContent = '[직원]에서 사회복지사(또는 센터장 등) 직종을 먼저 넣어 주세요.');
    // 담당 사회복지사가 없으면 가장 적게 맡은 사람에게
    const cnt = {}; sws.forEach(e => { cnt[e.id] = Object.values(plan).filter(it => it?.sw === e.id).length; });
    const swOf = rid => { if (plan[rid]?.sw) return plan[rid].sw; const e = sws.slice().sort((a, b) => cnt[a.id] - cnt[b.id])[0]; cnt[e.id]++; plan[rid] = { ...(plan[rid] || {}), sw: e.id }; return e.id; };
    const keep = Object.fromEntries(Object.entries(plan).filter(([, it]) => it?.date && it.sw));
    const { plan: p, unplaced } = V.autoPlan(st.recs.map(r => r.id).filter(rid => !st.done[rid]), st.sched, swOf, keep, Number(q('per').value) || 4);
    Object.assign(plan, p); draw();
    q('msg').textContent = `배치했습니다. 저장하려면 [계획 저장]을 누르세요.${unplaced.length ? ` 이 달 급여 일정이 없어 배치하지 못한 수급자 ${unplaced.length}명은 직접 정해 주세요.` : ''}`;
  };
  q('save').onclick = async () => {
    const m = month(), data = { month: m, items: plan };
    const x = st.rec ? await sb.from('resident_care_records').update({ data }).eq('id', st.rec.id).eq('company_id', companyId).select('*') : await sb.from('resident_care_records').insert({ company_id: companyId, template_key: TK, record_date: m + '-01', data }).select('*');
    if (x.error || !x.data?.length) return (q('msg').textContent = x.error ? '저장하지 못했습니다: ' + x.error.message : '저장 권한이 없습니다.');
    st.rec = x.data[0]; q('msg').textContent = '방문 계획을 저장했습니다.';
  };
  q('print').onclick = () => {
    const w = window.open('', '_blank'); if (!w) return (q('msg').textContent = '팝업이 막혀 있습니다. 주소창 오른쪽에서 팝업을 허용해 주세요.');
    w.document.open(); w.document.write(V.buildPrint({ month: month(), plan, recName: id => st.recs.find(r => r.id === id)?.name || '', empName, done: st.done, company: companies.find(c => c.id === companyId) || {} })); w.document.close();
    setTimeout(() => { try { w.focus(); w.print(); } catch { /* 직접 인쇄 */ } }, 400);
  };
  document.getElementById('hvMonth')?.addEventListener('change', () => load());
  const prev = window.renderHomeVisits;
  window.renderHomeVisits = () => { const r = prev?.(); load(); return r; };
  load();
})();
