// [일정관리] 수급자별 급여비용 예상(한도·잔액·본인부담), 상세·출력, 방문 계획 저장·일괄 배정, 예정 일정 일괄 삭제, 공단 엑셀 비교
(function () {
  'use strict';
  const F = window.DHLtcFee; if (!F) return;
  const TK = 'nhis_import', PK = 'rc_visit_plan', won = F.won;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const st = { ym: null, imp: null, open: false, cmpOpen: false, plans: {}, cmp: [] };
  const emp = id => (window.careEmpName ? window.careEmpName(id) : '') || '';
  function card() {
    let c = document.getElementById('scCost');
    if (!c) { const info = document.getElementById('scInfo'); if (!info) return null; c = document.createElement('div'); c.className = 'card'; c.id = 'scCost'; info.after(c); }
    return c;
  }
  async function loadImport(ym) {
    if (st.ym === ym) return; st.ym = ym; st.imp = null;
    const x = await sb.from('resident_care_records').select('*').eq('company_id', companyId).eq('template_key', TK).eq('record_date', ym + '-01').limit(1);
    st.imp = x.data?.[0] || null; window.renderScheduleCost();
  }
  async function loadPlan(rid) {
    if (rid in st.plans) return; st.plans[rid] = null;
    const x = await sb.from('resident_care_records').select('*').eq('company_id', companyId).eq('template_key', PK).eq('recipient_id', rid).order('created_at', { ascending: false }).limit(1);
    st.plans[rid] = x.data?.[0] || false; window.renderScheduleCost();
  }
  const impRows = (k, name) => (st.imp?.data?.[k] || []).filter(r => r.name === name);
  window.scDayMark = s => { const d = st.cmp.find(x => x.date === s.service_date); const m = d && F.STATE[d.state]; return m && m[0] ? `<br><small style="color:${m[1]};font-weight:600">● ${m[0]}</small>` : ''; };
  window.renderScheduleCost = () => {
    const S = window.careSchedState?.(), c = card(); if (!c) return;
    if (!S || !S.recipient) { c.hidden = true; st.cmp = []; return; }
    c.hidden = false; const r = S.recipient;
    if (st.ym !== S.ym) loadImport(S.ym);
    loadPlan(r.id);
    const m = F.month(r, S.schedules, S.ym), plan = impRows('plan', r.name), bill = impRows('bill', r.name);
    st.cmp = (plan.length || bill.length) ? F.compareNhis(S.schedules, plan, bill, S.ym) : [];
    const isHome = !/주야간|단기/.test(S.schedules.map(s => s.service_type).join()) || S.schedules.some(s => /방문/.test(s.service_type));
    const over = m.left != null && m.left < 0, p = st.plans[r.id];
    const box = (t, v, sub, color) => `<div style="flex:1;min-width:120px;border:1px solid #e2e8f0;border-radius:8px;padding:8px"><div class="muted" style="font-size:12px">${t}</div><div style="font-weight:700;font-size:17px;${color ? 'color:' + color : ''}">${v}</div>${sub ? `<div class="muted" style="font-size:11px">${sub}</div>` : ''}</div>`;
    const by = Object.entries(m.by).map(([k, v]) => `${k} ${v.count}회 ${won(v.total)}원`).join(' · ');
    const cnt = st.cmp.reduce((a, x) => (a[x.state] = (a[x.state] || 0) + 1, a), {});
    c.innerHTML = `<div class="toolbar"><div class="sectionTitle">급여 비용 정보 <span class="muted" style="font-size:12px">(예상)</span></div>
<div style="display:flex;gap:6px;flex-wrap:wrap"><button class="btn secondary" type="button" data-a="detail">${st.open ? '상세 닫기' : '급여비용 상세'}</button><button class="btn secondary" type="button" data-a="print">일정·비용 출력</button>${S.canWrite ? '<button class="btn secondary" type="button" data-a="bulkdel">예정 일정 일괄 삭제</button>' : ''}</div></div>
${!isHome ? '<div class="muted">주야간·단기보호 일정은 이 계산에 들어가지 않습니다.</div>' : ''}
<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:6px">${box('월 한도액', m.limit == null ? '등급 미입력' : won(m.limit) + '원', esc(r.care_grade || '') + (m.limitEst ? ' · 2026년 금액으로 계산' : ''))}${box('방문', m.days.length + '회', by)}${box('예상 급여비용', won(m.total) + '원')}${box('예상 잔액', m.left == null ? '-' : won(m.left) + '원', over ? '한도 초과분은 전액 본인부담' : '', over ? '#dc2626' : '')}${box('예상 본인부담금', won(m.copay) + '원', `본인부담 ${m.rate}%${m.over ? ' · 초과 ' + won(m.over) + '원 포함' : ''}`, '#0f766e')}</div>
${over ? `<div style="margin-top:6px;color:#dc2626;font-weight:600">⚠ 이번 달 일정이 월 한도액을 ${won(-m.left)}원 넘습니다. 보호자 안내 또는 일정 조정이 필요합니다.</div>` : ''}
${st.open ? detail(m) : ''}
<details style="margin-top:10px"${p ? '' : ''}><summary style="cursor:pointer;font-weight:600">방문 계획 (매달 같은 요일·시간으로 일괄 배정)</summary><div style="margin-top:6px">
${p ? `<div>저장된 계획: <b>${esc(p.data.days.map(d => '일월화수목금토'[d]).join('·'))}</b> ${esc(p.data.start)}~${esc(p.data.end)} · ${esc(p.data.type)} · ${esc(emp(p.data.caregiver_id) || '보호사 미지정')}${p.data.family ? ' · 가족요양' : ''}</div>` : '<div class="muted">저장된 계획이 없습니다. 위 배정 도구에서 서비스·시간·급여제공자·요일을 고른 뒤 [지금 설정을 계획으로 저장]을 누르세요.</div>'}
<label class="muted" style="display:flex;gap:5px;align-items:center;margin-top:4px"><input id="scFam" type="checkbox" style="width:auto;margin:0"${p?.data?.family ? ' checked' : ''}> 가족요양(가족인 요양보호사)</label>
<div class="muted" style="font-size:12px">※ 가족요양은 원칙적으로 1일 60분까지 인정되며, 65세 이상 요양보호사이거나 수급자가 치매·폭력 성향 등으로 인정되는 경우 90분까지 인정됩니다. 정확한 기준은 공단 고시를 확인하세요.</div>
<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px">${S.canWrite ? '<button class="btn secondary" type="button" data-a="saveplan">지금 설정을 계획으로 저장</button>' : ''}${p && S.canWrite ? '<button class="btn" type="button" data-a="applyplan">계획대로 이번 달 일괄 배정</button>' : ''}</div><div id="scCostMsg" class="muted"></div></div></details>
<details style="margin-top:8px"${st.cmpOpen ? ' open' : ''} id="scCmpBox"><summary style="cursor:pointer;font-weight:600">공단 일정·청구 비교 ${st.cmp.length ? `<span class="muted" style="font-weight:400">${Object.entries(cnt).filter(([k]) => F.STATE[k][0]).map(([k, n]) => `<span style="color:${F.STATE[k][1]}">${F.STATE[k][0]} ${n}</span>`).join(' · ')}</span>` : ''}</summary>
<div class="muted" style="margin-top:6px">공단 장기요양정보시스템 [기타 → 엑셀다운로드 → 일정계획 / 청구내역상세]에서 받은 엑셀을 올리면 날짜별로 우리 일정과 비교하고, 달력에 상태 표시(● 공단일치·청구완료·시간 다름 등)가 붙습니다. 수급자 이름·날짜·시간·금액만 저장합니다.</div>
<div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-top:6px"><select id="scNhKind" style="width:auto"><option value="plan">일정계획</option><option value="bill">청구내역상세</option></select><input id="scNhFile" type="file" accept=".xlsx,.xls,.csv" style="width:auto"><span class="muted">${st.imp ? `${S.ym} 저장됨: 일정계획 ${st.imp.data.plan?.length || 0}줄 · 청구 ${st.imp.data.bill?.length || 0}줄` : `${S.ym} 올린 파일 없음`}</span></div>
${st.cmp.length ? cmpTable() : (st.imp ? `<div class="muted" style="margin-top:6px">공단 파일에 ${esc(r.name)}님 줄이 없습니다. 이름이 같은지 확인해 주세요.</div>` : '')}</details>`;
    c.querySelectorAll('[data-a]').forEach(b => b.onclick = () => act(b.dataset.a, S, m));
    c.querySelector('#scCmpBox').ontoggle = e => { st.cmpOpen = e.target.open; };
    c.querySelector('#scNhFile').onchange = e => upload(e.target.files[0], c.querySelector('#scNhKind').value);
  };
  function detail(m) {
    if (!m.days.length) return '<div class="muted" style="margin-top:8px">이번 달 일정이 없습니다.</div>';
    return `<div class="tablewrap" style="margin-top:8px"><table><thead><tr><th>날짜</th><th>종류</th><th>제공시간</th><th>급여인정</th><th>기본</th><th>야간</th><th>심야</th><th>휴일</th><th>급여비용</th><th>본인부담</th></tr></thead><tbody>${m.days.map(d => `<tr><td>${esc(d.date.slice(5))}</td><td>${esc(d.type)}</td><td>${esc(d.time)} (${d.minutes}분)</td><td>${d.recog ? d.recog + '분' : esc(d.note || '-')}</td><td>${won(d.normal)}</td><td>${won(d.night)}</td><td>${won(d.deep)}</td><td>${won(d.holi)}</td><td><b>${won(d.total)}</b></td><td>${won(d.copay)}</td></tr>`).join('')}</tbody></table></div>
<div class="muted" style="font-size:12px;margin-top:4px">2026·2027년 보건복지부 발표 수가로 계산한 예상 금액입니다. 야간(18~22시) 20%, 심야(22~06시)·일요일·공휴일 30% 가산을 넣었고, 원거리 교통비·중증 가산·인지활동형 가산·대체공휴일은 빠져 있어 실제 청구 금액과 다를 수 있습니다. 방문목욕은 '차량 가정 내 목욕'으로 가정했습니다.</div>`;
  }
  function cmpTable() {
    const t = list => list.map(x => `${esc(x.start || '?')}~${esc(x.end || '?')}${x.kind ? ' ' + esc(x.kind) : ''}${x.amount ? ` <span class="muted">${won(x.amount)}</span>` : ''}`).join('<br>') || '-';
    return `<div class="tablewrap" style="margin-top:6px"><table><thead><tr><th>날짜</th><th>우리 일정</th><th>공단 일정</th><th>공단 청구</th><th>상태</th></tr></thead><tbody>${st.cmp.map(x => { const s = F.STATE[x.state]; return `<tr><td>${esc(x.date.slice(5))}</td><td>${x.ours.map(o => `${esc(o.start)}~${esc(o.end)} <span class="muted">${won(o.cost)}</span>`).join('<br>') || '-'}</td><td>${t(x.plan)}</td><td>${t(x.bill)}</td><td style="color:${s[1]};font-weight:600">${s[0] || '-'}</td></tr>`; }).join('')}</tbody></table></div>`;
  }
  function loadXlsx() { if (window.XLSX) return Promise.resolve(true); return new Promise(res => { const s = document.createElement('script'); s.src = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js'; s.onload = () => res(true); s.onerror = () => res(false); document.head.appendChild(s); }); }
  async function upload(f, kind) {
    if (!f) return; const S = window.careSchedState(), msg = t => { const e = document.getElementById('scCostMsg'); if (e) e.textContent = t; };
    if (!(await loadXlsx())) return alert('엑셀 읽기 도구를 불러오지 못했습니다. 인터넷 연결을 확인해 주세요.');
    let rows; try { const wb = XLSX.read(await f.arrayBuffer(), { type: 'array' }); rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true, defval: '' }); } catch (e) { return alert('엑셀 파일을 읽지 못했습니다.'); }
    const det = F.nhisDetect(rows); if (!det) return alert('수급자명·급여제공일자 같은 제목 줄을 찾지 못했습니다. 공단에서 받은 원본 엑셀인지 확인해 주세요. 계속 안 되면 제목 줄만 보이게(개인정보는 가리고) 캡처해서 보내 주세요.');
    const all = F.nhisRows(rows, det, window.DHRfid).filter(r => r.date.startsWith(S.ym));
    if (!all.length) return alert(`${S.ym} 날짜의 줄이 없습니다. 화면 위쪽에서 고른 달과 파일의 달이 같은지 확인해 주세요.`);
    const data = { ...(st.imp?.data || {}), [kind]: all, [kind + '_file']: f.name };
    const x = st.imp ? await sb.from('resident_care_records').update({ data }).eq('id', st.imp.id).eq('company_id', companyId).select('*') : await sb.from('resident_care_records').insert({ company_id: companyId, template_key: TK, record_date: S.ym + '-01', data }).select('*');
    if (x.error || !x.data?.length) return alert('저장하지 못했습니다: ' + (x.error?.message || '권한을 확인해 주세요.'));
    st.imp = x.data[0]; st.cmpOpen = true; window.renderScheduleCost(); window.careReload?.();
  }
  async function act(a, S, m) {
    const r = S.recipient, msg = t => { const e = document.getElementById('scCostMsg'); if (e) e.textContent = t; };
    if (a === 'detail') { st.open = !st.open; return window.renderScheduleCost(); }
    if (a === 'print') { const w = window.open('', '_blank'); if (!w) return alert('팝업이 막혔습니다. 팝업을 허용해 주세요.'); w.document.write(F.sheet(r, m, S.ym, (window.companies || []).find?.(c => c.id === companyId)?.name || '', emp)); w.document.close(); return; }
    if (a === 'bulkdel') {
      const ids = S.schedules.filter(s => s.status === '예정').map(s => s.id);
      if (!ids.length) return alert('삭제할 예정 일정이 없습니다. (확정된 일정은 먼저 확정 취소해야 합니다.)');
      if (!confirm(`${r.name}님 ${S.ym} 예정 일정 ${ids.length}건을 모두 삭제할까요? 되돌릴 수 없습니다.`)) return;
      const x = await sb.from('care_schedules').delete().eq('company_id', companyId).in('id', ids).eq('status', '예정').select('id');
      if (x.error) return alert('삭제하지 못했습니다: ' + x.error.message);
      alert(`${x.data?.length || 0}건을 삭제했습니다.`); return window.careReload?.();
    }
    if (a === 'saveplan') {
      const days = [...document.querySelectorAll('#scWd input:checked')].map(x => +x.value), v = id => document.getElementById(id)?.value || '';
      if (!days.length) return msg('위 배정 도구에서 요일을 먼저 골라 주세요.');
      if (!(v('scStart') < v('scEnd'))) return msg('종료 시각이 시작 시각보다 늦어야 합니다.');
      const data = { days, start: v('scStart'), end: v('scEnd'), type: v('scType'), caregiver_id: v('scCg') || null, family: document.getElementById('scFam').checked };
      const old = st.plans[r.id];
      const x = old ? await sb.from('resident_care_records').update({ data }).eq('id', old.id).eq('company_id', companyId).select('*') : await sb.from('resident_care_records').insert({ company_id: companyId, recipient_id: r.id, template_key: PK, record_date: new Date().toISOString().slice(0, 10), data }).select('*');
      if (x.error || !x.data?.length) return msg('저장하지 못했습니다: ' + (x.error?.message || '권한을 확인해 주세요.'));
      st.plans[r.id] = x.data[0]; window.renderScheduleCost(); return msg('계획을 저장했습니다. 다음 달부터는 [계획대로 이번 달 일괄 배정]만 누르면 됩니다.');
    }
    if (a === 'applyplan') {
      const p = st.plans[r.id]?.data; if (!p) return;
      const set = (id, val) => { const e = document.getElementById(id); if (e && val != null) e.value = val; };
      set('scType', p.type); set('scStart', p.start); set('scEnd', p.end); if (p.caregiver_id) set('scCg', p.caregiver_id);
      document.querySelectorAll('#scWd input').forEach(i => { i.checked = p.days.includes(+i.value); });
      document.getElementById('scByWeek')?.click();
      setTimeout(() => { const e = document.getElementById('scCostMsg'); if (e) e.textContent = '달력에 배정했습니다. 확인 후 위쪽 [배정한 일정 저장]을 눌러야 저장됩니다.'; }, 50);
    }
  }
  if (window.careSchedState) setTimeout(() => window.renderScheduleCost(), 1200);
})();
