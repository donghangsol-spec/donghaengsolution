// 운영위원회 화면: 위원 구성, 회의(통보·회의록·서명부), 연간 점검·결과 요약보고
(function () {
  'use strict';
  const C = window.DHCommittee, TS = 'committee_setting', TM = 'committee_meeting', TR = 'committee_report';
  const pad = x => String(x).padStart(2, '0');
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const missing = e => e && (/does not exist|schema cache/i.test(e.message || '') || ['42P01', 'PGRST205'].includes(e.code));
  const st = { key: '', setting: null, meetings: [], reports: [], ok: true, edit: null };
  const root = $('#cmRoot'), q = s => root.querySelector(`[data-cm="${s}"]`);
  const opt = (arr, v) => arr.map(x => `<option${x === v ? ' selected' : ''}>${esc(x)}</option>`).join('');
  root.innerHTML = `<div class="card"><div class="toolbar"><div><div class="sectionTitle">운영위원회</div><div class="muted">위원 5~15명으로 구성하고, 분기마다 정기회의를 열어(개최 통보 → 회의 → 회의록·참석자 서명부 보관) 필수 심의사항을 다룹니다. 1년에 한 번 회의 결과를 요약해 보고합니다.</div></div>
<div class="toolbar"><label class="muted">연도 <input type="number" data-cm="year" min="2020" max="2100" style="width:90px"></label><button class="btn secondary" type="button" data-cm="report">연간 결과 요약보고 출력</button></div></div>
<div class="notice" data-cm="notice" hidden style="margin-top:8px"></div><div data-cm="alerts" style="margin-top:8px"></div></div>
<div class="card" style="margin-top:13px"><div class="toolbar"><div class="sectionTitle" style="font-size:16px">위원 구성</div><div class="toolbar"><button class="btn secondary" type="button" data-cm="addm">위원 추가</button><button class="btn primary" type="button" data-cm="savem">위원 저장</button></div></div>
<div class="tablewrap"><table><thead><tr><th>구분</th><th>성명</th><th>소속·직위</th><th>임기 시작</th><th>임기 끝</th><th></th></tr></thead><tbody data-cm="members"></tbody></table></div>
<div class="toolbar" style="margin-top:6px"><label class="muted">구성 대상자 보고일 <input type="date" data-cm="mreport"></label><span class="muted" data-cm="mmsg"></span></div>
<div class="muted" style="margin-top:4px">구분: 시설의 장, 수급자 대표, 보호자 대표, 종사자 대표, 담당 공무원, 후원자 대표·지역주민, 공익단체 추천인, 사회복지 전문가. 위원 연락처는 적지 않아도 됩니다.</div></div>
<div class="card" style="margin-top:13px"><div class="toolbar"><div class="sectionTitle" style="font-size:16px">회의 기록</div><button class="btn primary" type="button" data-cm="newmt">새 회의</button></div>
<div class="tablewrap"><table><thead><tr><th>일자</th><th>구분</th><th>안건</th><th>참석</th><th>통보</th><th></th></tr></thead><tbody data-cm="list"></tbody></table></div></div>
<div class="card" data-cm="panel" hidden style="margin-top:13px"><div class="sectionTitle" style="font-size:16px" data-cm="ptitle">회의</div>
<div class="grid" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:8px;margin-top:8px">
<label>구분<select data-cm="type"><option>정기회의</option><option>수시회의</option></select></label>
<label>수시회의 소집 근거<select data-cm="reason"><option value="">-</option><option>위원장 소집</option><option>재적위원 1/3 이상 요구</option></select></label>
<label>회의 날짜<input type="date" data-cm="date"></label><label>시간<input type="time" data-cm="time"></label><label>장소<input data-cm="place" maxlength="40"></label><label>개최 통보일<input type="date" data-cm="notice_on"></label></div>
<div style="margin-top:10px"><b>안건</b> <span class="muted">(필수 3개는 1년 안에 꼭 심의)</span><div data-cm="agenda" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:4px;margin-top:4px"></div><input data-cm="agenda_etc" maxlength="80" placeholder="기타 안건" style="margin-top:6px"></div>
<div style="margin-top:10px"><b>참석 위원</b><div data-cm="present" style="display:flex;flex-wrap:wrap;gap:10px;margin-top:4px"></div></div>
<label style="display:block;margin-top:10px">회의 내용(안건 심의 내용)<textarea data-cm="content" rows="6"></textarea></label>
<label style="display:block;margin-top:6px">의결·결과<textarea data-cm="result" rows="3"></textarea></label>
<div class="toolbar" style="margin-top:8px"><button class="btn primary" type="button" data-cm="save">저장</button><button class="btn secondary" type="button" data-cm="pnotice">개최 통보문 출력</button><button class="btn secondary" type="button" data-cm="pmin">회의록·서명부 출력</button><button class="btn secondary" type="button" data-cm="close">닫기</button><span class="muted" data-cm="msg"></span></div></div>`;
  q('year').value = today().slice(0, 4);
  let members = [];
  async function load(force) {
    const y = q('year').value; if (typeof sb === 'undefined' || !companyId || !/^\d{4}$/.test(y)) return;
    const k = companyId + '|' + y; if (!force && st.key === k) return render(); st.key = k;
    const x = await sb.from('resident_care_records').select('*').eq('company_id', companyId).in('template_key', [TS, TM, TR]).limit(2000);
    if (st.key !== k) return;
    st.ok = !x.error; const n = q('notice');
    if (x.error) { n.hidden = false; n.innerHTML = missing(x.error) ? '<b>데이터베이스 준비가 필요합니다.</b> 요양원 5단계(간호·재활·프로그램) SQL이 적용되어 있어야 합니다.' : esc('불러오지 못했습니다: ' + x.error.message); return render(); }
    n.hidden = true; const d = x.data || [];
    st.setting = d.find(r => r.template_key === TS) || null; st.meetings = d.filter(r => r.template_key === TM); st.reports = d.filter(r => r.template_key === TR);
    members = JSON.parse(JSON.stringify(st.setting?.data?.members || [])); q('mreport').value = st.setting?.data?.report_on || ''; render();
  }
  window.renderCommittee = () => load();
  const mts = () => st.meetings.map(r => ({ ...r.data, id: r.id, date: r.record_date }));
  function render() {
    const y = q('year').value, t = today();
    q('members').innerHTML = members.map((m, i) => `<tr><td><select data-mi="${i}" data-mf="role"><option value="">-</option>${opt(C.ROLES, m.role)}</select></td><td><input data-mi="${i}" data-mf="name" maxlength="20" value="${esc(m.name || '')}"></td><td><input data-mi="${i}" data-mf="org" maxlength="40" value="${esc(m.org || '')}"></td><td><input type="date" data-mi="${i}" data-mf="term_from" value="${esc(m.term_from || '')}"></td><td><input type="date" data-mi="${i}" data-mf="term_to" value="${esc(m.term_to || '')}"></td><td><button class="btn secondary" type="button" data-mdel="${i}">삭제</button></td></tr>`).join('') || '<tr><td colspan="6" class="muted">[위원 추가]로 위원을 넣어 주세요.</td></tr>';
    root.querySelectorAll('[data-mi]').forEach(el => el.onchange = () => { members[el.dataset.mi][el.dataset.mf] = el.value; });
    root.querySelectorAll('[data-mdel]').forEach(b => b.onclick = () => { members.splice(Number(b.dataset.mdel), 1); render(); });
    const rep = st.reports.find(r => r.data?.year === y);
    const al = st.ok ? [...C.memberAlerts(st.setting?.data?.members || [], t), ...(!st.setting?.data?.report_on && (st.setting?.data?.members || []).length ? [{ level: 'brown', text: '운영위원회 구성 대상자 보고일이 비어 있습니다' }] : []), ...C.yearCheck(mts(), y, t, rep?.record_date || '')] : [];
    q('alerts').innerHTML = al.map(x => `<div style="color:var(--${x.level === 'red' ? 'bad' : 'warn'});font-size:13px">● ${esc(x.text)}</div>`).join('') || (st.ok ? '<div class="muted">확인할 일이 없습니다.</div>' : '');
    const list = mts().filter(m => m.date.startsWith(y)).sort((a, b) => b.date.localeCompare(a.date));
    q('list').innerHTML = list.map(m => `<tr><td>${esc(m.date)}</td><td>${esc(m.type)}</td><td style="font-size:13px">${[...(m.agenda || []), ...(m.agenda_etc ? [m.agenda_etc] : [])].map(esc).join('<br>')}</td><td>${(m.present || []).length}명</td><td>${m.notice_on ? esc(m.notice_on) : '<span style="color:var(--warn)">-</span>'}</td><td><button class="btn secondary" type="button" data-mt="${m.id}">열기</button></td></tr>`).join('') || `<tr><td colspan="6" class="muted">${esc(y)}년 회의 기록이 없습니다.</td></tr>`;
    root.querySelectorAll('[data-mt]').forEach(b => b.onclick = () => open(b.dataset.mt));
    q('report').textContent = rep ? `연간 결과 요약보고 출력 (보고 ${rep.record_date})` : '연간 결과 요약보고 출력';
  }
  q('addm').onclick = () => { members.push({ id: 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), role: '', name: '', org: '', term_from: '', term_to: '' }); render(); };
  async function upsertSetting(data) {
    const x = st.setting ? await sb.from('resident_care_records').update({ data }).eq('id', st.setting.id).eq('company_id', companyId).select('*') : await sb.from('resident_care_records').insert({ company_id: companyId, template_key: TS, record_date: '2026-01-01', data }).select('*');
    if (x.error || !x.data?.length) return x.error ? x.error.message : '저장 권한이 없습니다.';
    st.setting = x.data[0]; return null;
  }
  q('savem').onclick = async () => {
    const bad = C.validateMembers(members); if (bad) return (q('mmsg').textContent = bad);
    const keep = members.filter(m => String(m.name || '').trim());
    const err = await upsertSetting({ ...(st.setting?.data || {}), members: keep, report_on: q('mreport').value });
    q('mmsg').textContent = err ? '저장하지 못했습니다: ' + err : '저장했습니다.'; if (!err) { members = JSON.parse(JSON.stringify(keep)); render(); }
  };
  const F = ['type', 'reason', 'date', 'time', 'place', 'notice_on', 'agenda_etc', 'content', 'result'];
  function open(id) {
    const r = id ? st.meetings.find(x => x.id === id) : null, m = r ? { ...r.data, date: r.record_date } : { type: '정기회의', date: today(), agenda: [], present: [] };
    st.edit = r ? r.id : null; q('ptitle').textContent = r ? `${m.date} ${m.type}` : '새 회의';
    F.forEach(f => { q(f).value = m[f] || ''; });
    q('agenda').innerHTML = [...C.REQUIRED.map(a => [a, 1]), ...C.GENERAL.map(a => [a, 0])].map(([a, req]) => `<label style="display:flex;gap:6px;align-items:flex-start;font-size:13px"><input type="checkbox" data-ag value="${esc(a)}"${(m.agenda || []).includes(a) ? ' checked' : ''} style="width:auto;margin:2px 0 0">${req ? '<b style="color:var(--bad)">[필수]</b> ' : ''}${esc(a)}</label>`).join('');
    const mem = (st.setting?.data?.members || []);
    q('present').innerHTML = mem.map(x => `<label style="display:inline-flex;gap:4px;align-items:center"><input type="checkbox" data-pr value="${esc(x.id)}"${(m.present || []).includes(x.id) ? ' checked' : ''} style="width:auto;margin:0">${esc(x.name)} <span class="muted">(${esc(x.role)})</span></label>`).join('') || '<span class="muted">먼저 위원을 저장해 주세요.</span>';
    q('msg').textContent = ''; q('panel').hidden = false; q('panel').scrollIntoView({ block: 'start' });
  }
  const form = () => { const m = {}; F.forEach(f => { m[f] = q(f).value.trim(); }); m.agenda = [...root.querySelectorAll('[data-ag]:checked')].map(x => x.value); m.present = [...root.querySelectorAll('[data-pr]:checked')].map(x => x.value); if (m.type !== '수시회의') m.reason = ''; return m; };
  q('newmt').onclick = () => open(null);
  q('close').onclick = () => { q('panel').hidden = true; st.edit = null; };
  q('save').onclick = async () => {
    const m = form(), mem = st.setting?.data?.members || [], v = C.validateMeeting(m, mem); if (typeof v === 'string') return (q('msg').textContent = v);
    const { date, ...data } = m;
    const x = st.edit ? await sb.from('resident_care_records').update({ record_date: date, data }).eq('id', st.edit).eq('company_id', companyId).select('*') : await sb.from('resident_care_records').insert({ company_id: companyId, template_key: TM, record_date: date, data }).select('*');
    if (x.error || !x.data?.length) return (q('msg').textContent = '저장하지 못했습니다: ' + (x.error ? x.error.message : '권한이 없습니다.'));
    st.meetings = [x.data[0], ...st.meetings.filter(r => r.id !== x.data[0].id)]; st.edit = x.data[0].id; render();
    q('ptitle').textContent = `${date} ${m.type}`; q('msg').textContent = '저장했습니다.' + (v.warn ? ' ' + v.warn : '');
  };
  const co = () => companies.find(c => c.id === companyId) || {};
  function pop(html, el) { const w = window.open('', '_blank'); if (!w) return (el.textContent = '팝업이 막혀 있습니다. 주소창 오른쪽에서 팝업을 허용해 주세요.'); w.document.open(); w.document.write(html); w.document.close(); setTimeout(() => { try { w.focus(); w.print(); } catch { /* 직접 인쇄 */ } }, 400); }
  q('pnotice').onclick = () => pop(C.buildNotice(form(), st.setting?.data?.members || [], co()), q('msg'));
  q('pmin').onclick = () => pop(C.buildMinutes(form(), st.setting?.data?.members || [], co()), q('msg'));
  q('report').onclick = async () => {
    const y = q('year').value, t = today(), cur = st.reports.find(r => r.data?.year === y);
    if (!cur && confirm(`${y}년 결과 요약보고를 오늘(${t}) 보고한 것으로 기록할까요?\n(취소를 누르면 출력만 합니다)`)) {
      const x = await sb.from('resident_care_records').insert({ company_id: companyId, template_key: TR, record_date: t, data: { year: y } }).select('*');
      if (!x.error && x.data?.length) { st.reports.push(x.data[0]); render(); }
    }
    pop(C.buildReport(y, mts(), st.setting?.data?.members || [], co()), q('mmsg'));
  };
  q('year').onchange = () => { q('panel').hidden = true; load(true); };
  load();
})();
