// 출퇴근부(상근직)와 요양보호사 근무현황표 화면
(function () {
  'use strict';
  const A = window.DHAttendance, TK = 'emp_attendance', TS = 'emp_att_setting';
  const pad = x => String(x).padStart(2, '0');
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const missing = e => e && (/does not exist|schema cache/i.test(e.message || '') || ['42P01', 'PGRST205'].includes(e.code));
  const isCg = e => /요양보호/.test(e.job_type || '') && !/팀장/.test(e.job_type || '');
  const st = { key: '', rows: [], setting: null, visits: [], sched: [], sel: null, ok: true, err: '' };
  const root = $('#atRoot'), q = s => root.querySelector(`[data-at="${s}"]`);
  root.innerHTML = `<div class="card"><div class="toolbar"><div><div class="sectionTitle">출퇴근부</div><div class="muted">사회복지사·간호(조무)사·팀장급 요양보호사 등 상근직은 매일 출근·퇴근 시간을 기록하고 월별로 출력해 서명·보관합니다(시군구 점검, 근로감독, 서비스 모니터링 확인 서류). 가산인력은 월 기준근무시간을 채웠는지, 업무수행일지 방문시간이 근무시간 안인지 확인합니다.</div></div>
<div class="toolbar"><label class="muted">월 <input type="month" data-at="month"></label><button class="btn secondary" type="button" data-at="pall">상근직 출퇴근부 전체 출력</button><button class="btn secondary" type="button" data-at="pcg">요양보호사 근무현황표</button></div></div>
<div class="notice" data-at="notice" hidden style="margin-top:8px"></div></div>
<div class="card" style="margin-top:13px"><div class="tablewrap"><table><thead><tr><th>직원</th><th>직종</th><th>근무일</th><th>근무시간</th><th>가산인력 · 월 기준시간</th><th>확인할 일</th><th></th></tr></thead><tbody data-at="list"></tbody></table></div><div class="muted" style="margin-top:6px">가산인력 표시와 월 기준시간(예: 160)은 기관의 가산 기준에 맞게 직접 넣어 주세요. 요양보호사(팀장급 제외)는 일정·RFID 기준 근무현황표로 관리합니다.</div></div>
<div class="card" data-at="panel" hidden style="margin-top:13px"><div class="toolbar"><div class="sectionTitle" style="font-size:16px" data-at="title"></div><div class="toolbar"><label class="muted">출근 <input type="time" data-at="tin" value="09:00"></label><label class="muted">퇴근 <input type="time" data-at="tout" value="18:00"></label><label class="muted">휴게(분) <input type="number" data-at="tbrk" value="60" min="0" style="width:70px"></label><button class="btn secondary" type="button" data-at="fill">빈 평일 채우기</button><button class="btn primary" type="button" data-at="save">저장</button><button class="btn secondary" type="button" data-at="print">출력</button><button class="btn secondary" type="button" data-at="close">닫기</button></div></div>
<div class="muted" data-at="info" style="margin-top:6px"></div><div class="tablewrap" style="margin-top:6px"><table><thead><tr><th>일</th><th>출근</th><th>퇴근</th><th>휴게(분)</th><th>근무</th><th>비고(연차·출장·교육 등)</th></tr></thead><tbody data-at="days"></tbody></table></div><span class="muted" data-at="msg"></span></div>`;
  q('month').value = today().slice(0, 7);
  async function load(force) {
    const m = q('month').value; if (typeof sb === 'undefined' || !companyId || !/^\d{4}-\d{2}$/.test(m)) return;
    const k = companyId + '|' + m; if (!force && st.key === k) return render(); st.key = k;
    const end = `${m}-${pad(A.lastDay(m))}`;
    const [x, v, s] = await Promise.all([
      sb.from('resident_care_records').select('*').eq('company_id', companyId).in('template_key', [TK, TS]).or(`record_date.eq.${m}-01,template_key.eq.${TS}`).limit(1000),
      sb.from('resident_care_records').select('record_date,writer_id,data').eq('company_id', companyId).eq('template_key', 'hc_visit_log').gte('record_date', m + '-01').lte('record_date', end).limit(5000),
      sb.from('care_schedules').select('caregiver_id,recipient_id,service_date,start_time,end_time').eq('company_id', companyId).gte('service_date', m + '-01').lte('service_date', end).limit(50000)
    ]);
    if (st.key !== k) return;
    st.ok = !x.error; const n = q('notice');
    if (x.error) { n.hidden = false; n.innerHTML = missing(x.error) ? '<b>데이터베이스 준비가 필요합니다.</b> 요양원 5단계(간호·재활·프로그램) SQL이 적용되어 있어야 합니다.' : esc('불러오지 못했습니다: ' + x.error.message); return render(); }
    n.hidden = true;
    st.rows = (x.data || []).filter(r => r.template_key === TK && r.record_date === m + '-01'); st.setting = (x.data || []).find(r => r.template_key === TS) || null;
    st.visits = v.error ? [] : (v.data || []); st.sched = s.error ? [] : (s.data || []); render();
  }
  window.renderAttendance = () => load();
  const daysOf = id => st.rows.find(r => r.data?.emp_id === id)?.data?.days || {};
  const conf = id => st.setting?.data?.emp?.[id] || {};
  const visitsOf = id => st.visits.filter(v => v.writer_id === id || v.data?.staff_id === id).map(v => ({ date: v.record_date, start: v.data?.start, end: v.data?.end }));
  function render() {
    if (!st.ok) { q('list').innerHTML = ''; return; }
    const m = q('month').value, list = employees.filter(e => e.status !== '퇴사' && !isCg(e));
    q('list').innerHTML = list.length ? list.map(e => { const s = A.summary(daysOf(e.id), m), c = conf(e.id), a = [A.targetAlert(s, c.addon ? Number(c.target) || 0 : 0), ...A.visitConflicts(daysOf(e.id), visitsOf(e.id)).map(x => ({ level: 'red', text: x.text }))].filter(Boolean);
      if (s.incomplete) a.push({ level: 'amber', text: `출근·퇴근 중 하나만 적힌 날 ${s.incomplete}일` });
      return `<tr><td><b>${esc(e.name)}</b></td><td>${esc(e.job_type || '')}</td><td>${s.days}일</td><td>${s.hours}시간</td><td><label style="display:inline-flex;gap:4px;align-items:center"><input type="checkbox" data-addon="${e.id}"${c.addon ? ' checked' : ''} style="width:auto;margin:0"> 가산</label> <input type="number" min="0" data-target="${e.id}" value="${esc(c.target ?? '')}" placeholder="시간" style="width:70px"></td><td>${a.map(x => `<div style="color:var(--${x.level === 'red' ? 'bad' : 'warn'});font-size:13px">${esc(x.text)}</div>`).join('') || '<span class="muted">-</span>'}</td><td><button class="btn secondary" type="button" data-open="${e.id}">열기</button></td></tr>`; }).join('') : '<tr><td colspan="7" class="muted">상근직 직원이 없습니다. [직원]에서 직종을 넣어 주세요.</td></tr>';
    root.querySelectorAll('[data-open]').forEach(b => b.onclick = () => open(b.dataset.open));
    root.querySelectorAll('[data-addon],[data-target]').forEach(el => el.onchange = () => saveConf(el.dataset.addon || el.dataset.target));
    if (st.sel) panel();
  }
  let draft = {};
  function open(id) { st.sel = id; draft = JSON.parse(JSON.stringify(daysOf(id))); q('msg').textContent = ''; q('panel').hidden = false; panel(); q('panel').scrollIntoView({ block: 'start' }); }
  function panel() {
    const e = employees.find(x => x.id === st.sel), m = q('month').value, last = A.lastDay(m); if (!e) return;
    q('title').textContent = `${e.name} · ${m} 출퇴근부`;
    const s = A.summary(draft, m); q('info').textContent = `근무 ${s.days}일 · ${s.hours}시간`;
    let h = '';
    for (let d = 1; d <= last; d++) { const k = pad(d), r = draft[k] || {}, w = new Date(`${m}-${k}T00:00:00Z`).getUTCDay(), mn = A.dayMinutes(r);
      h += `<tr><td style="color:${w === 0 ? 'var(--bad)' : w === 6 ? '#1d4ed8' : 'inherit'}">${d} (${A.WEEK[w]})</td><td><input type="time" data-d="${k}" data-f="in" value="${esc(r.in || '')}"></td><td><input type="time" data-d="${k}" data-f="out" value="${esc(r.out || '')}"></td><td><input type="number" min="0" data-d="${k}" data-f="brk" value="${esc(r.brk ?? '')}" style="width:70px"></td><td>${mn ? Math.floor(mn / 60) + ':' + pad(mn % 60) : ''}</td><td><input data-d="${k}" data-f="note" maxlength="40" value="${esc(r.note || '')}"></td></tr>`; }
    q('days').innerHTML = h;
    q('days').querySelectorAll('[data-d]').forEach(el => el.onchange = () => { const k = el.dataset.d; draft[k] = { ...(draft[k] || {}), [el.dataset.f]: el.type === 'number' ? (el.value === '' ? '' : Number(el.value)) : el.value }; if (!draft[k].in && !draft[k].out && !draft[k].note) delete draft[k]; panel(); });
  }
  async function upsert(match, row) {
    const cur = st.rows.concat(st.setting ? [st.setting] : []).find(match);
    const x = cur ? await sb.from('resident_care_records').update({ data: row.data }).eq('id', cur.id).eq('company_id', companyId).select('*') : await sb.from('resident_care_records').insert({ company_id: companyId, ...row }).select('*');
    if (x.error || !x.data?.length) return { err: x.error ? x.error.message : '저장 권한이 없습니다.' };
    return { rec: x.data[0] };
  }
  async function saveConf(id) {
    const addon = root.querySelector(`[data-addon="${id}"]`).checked, target = root.querySelector(`[data-target="${id}"]`).value;
    const data = { emp: { ...(st.setting?.data?.emp || {}), [id]: { addon, target: target === '' ? '' : Number(target) } } };
    const r = await upsert(v => v.template_key === TS, { template_key: TS, record_date: '2026-01-01', data }); if (r.rec) st.setting = r.rec; render();
  }
  q('fill').onclick = () => { draft = A.fillWeekdays(draft, q('month').value, { in: q('tin').value, out: q('tout').value, brk: Number(q('tbrk').value) || 0 }); panel(); q('msg').textContent = '빈 평일을 채웠습니다. 공휴일·연차·결근은 지우거나 비고에 적고 [저장]하세요.'; };
  q('save').onclick = async () => {
    for (const [k, r] of Object.entries(draft)) { const bad = A.validateDay(r); if (bad) return (q('msg').textContent = `${Number(k)}일: ${bad}`); }
    const m = q('month').value, id = st.sel, r = await upsert(v => v.template_key === TK && v.data?.emp_id === id, { template_key: TK, record_date: m + '-01', writer_id: id, data: { emp_id: id, month: m, days: draft } });
    if (r.err) return (q('msg').textContent = '저장하지 못했습니다: ' + r.err);
    st.rows = [r.rec, ...st.rows.filter(v => v.id !== r.rec.id)]; render(); q('msg').textContent = '저장했습니다.';
  };
  const co = () => companies.find(c => c.id === companyId) || {};
  function pop(html) { const w = window.open('', '_blank'); if (!w) return (q('msg').textContent = '팝업이 막혀 있습니다. 주소창 오른쪽에서 팝업을 허용해 주세요.'); w.document.open(); w.document.write(html); w.document.close(); setTimeout(() => { try { w.focus(); w.print(); } catch { /* 직접 인쇄 */ } }, 400); }
  q('print').onclick = () => { const e = employees.find(x => x.id === st.sel); pop(A.doc(`${e.name} 출퇴근부`, [A.sheet(e, q('month').value, draft, co())])); };
  q('pall').onclick = () => { const m = q('month').value; pop(A.doc(`${m} 출퇴근부`, employees.filter(e => e.status !== '퇴사' && !isCg(e)).map(e => A.sheet(e, m, daysOf(e.id), co())))); };
  q('pcg').onclick = () => { const m = q('month').value; pop(A.caregiverStatusDoc(m, A.caregiverStatus(m, st.sched, id => employees.find(e => e.id === id)?.name || '(퇴사·삭제)'), co())); };
  q('close').onclick = () => { st.sel = null; q('panel').hidden = true; };
  q('month').onchange = () => { st.sel = null; q('panel').hidden = true; load(true); };
  load();
})();
