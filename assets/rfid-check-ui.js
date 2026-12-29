// 공단 RFID 대조 화면
(function () {
  'use strict';
  const R = window.DHRfid, root = document.getElementById('rfRoot'); if (!R || !root) return;
  const TK = 'rfid_import', pad = x => String(x).padStart(2, '0');
  const thisMonth = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; };
  const st = { ym: thisMonth(), sheet: null, det: null, tags: [], file: '', saved: null, res: null, filter: '' };
  root.innerHTML = `<div class="card"><div class="toolbar"><div><div class="sectionTitle">RFID 대조 (공단 전송내역)</div><div class="muted">공단 장기요양정보시스템 <b>[기타 → 엑셀다운로드 → RFID 전송내용]</b>에서 받은 엑셀을 올리면, 우리 [일정관리]와 맞춰 보고 빠진 태그·시간 차이·수기 전송을 찾아 줍니다. 엑셀은 이 화면에서만 읽고, 결과를 저장하면 일자·시간·요양보호사 이름만 남습니다(주민등록번호는 읽지 않습니다).</div></div><label class="muted">대조할 달 <input type="month" data-r="ym" style="width:auto"></label></div>
    <div class="toolbar" style="justify-content:flex-start;margin-top:8px"><input type="file" accept=".xlsx,.xls,.csv" data-r="file"><label class="muted">시간 차이 허용 <input type="number" data-r="tol" value="10" min="0" max="120" style="width:70px">분</label><span class="muted" data-r="msg"></span></div>
    <div data-r="map" style="margin-top:8px"></div></div>
    <div class="card" style="margin-top:13px" data-r="out"><div class="muted">엑셀을 올리면 결과가 여기에 나옵니다.</div></div>`;
  const q = k => root.querySelector(`[data-r="${k}"]`);
  q('ym').value = st.ym;
  const msg = t => { q('msg').textContent = t || ''; };
  function loadXlsx() { if (window.XLSX) return Promise.resolve(true); return new Promise(res => { const s = document.createElement('script'); s.src = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js'; s.onload = () => res(!!window.XLSX); s.onerror = () => res(false); document.head.appendChild(s); }); }
  q('file').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    if (!(await loadXlsx())) return msg('엑셀 도구를 불러오지 못했습니다. 인터넷 연결을 확인해 주세요.');
    try { const wb = XLSX.read(await f.arrayBuffer(), { type: 'array' }); st.sheet = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true, defval: '' }); }
    catch (err) { return msg('파일을 읽지 못했습니다. xlsx로 다시 저장해 올려 주세요.'); }
    st.file = f.name; st.det = R.detect(st.sheet); drawMap();
  };
  function drawMap() {
    const det = st.det, hdrRow = det.row >= 0 ? det.row : 0, hdr = (st.sheet[hdrRow] || []).map((h, i) => `${i + 1}열: ${String(h).slice(0, 16)}`);
    q('map').innerHTML = `<div class="notice" style="background:#f8fafc;border-color:#cbd5e1;color:#0f172a">${det.row >= 0 ? `<b>${hdrRow + 1}번째 줄</b>을 제목줄로 찾았습니다. 칸이 맞는지 확인하고 [대조하기]를 누르세요.` : '제목줄을 자동으로 찾지 못했습니다. 제목줄 번호와 칸을 직접 골라 주세요.'}
      <div class="form" style="margin-top:8px"><label>제목줄(몇 번째 줄)<input type="number" data-hr value="${hdrRow + 1}" min="1" max="50"></label>${R.FIELDS.map(([k, l]) => `<label>${l}${['date', 'name'].includes(k) ? ' *' : ''}<select data-f="${k}"><option value="">없음</option>${hdr.map((h, i) => `<option value="${i}"${det.map[k] === i ? ' selected' : ''}>${esc(h)}</option>`).join('')}</select></label>`).join('')}</div>
      <div class="toolbar" style="justify-content:flex-start;margin-top:8px"><button class="btn primary" data-go>대조하기</button><span class="muted">파일: ${esc(st.file)}</span></div></div>`;
    q('map').querySelector('[data-hr]').onchange = e => { const r = Math.max(0, Number(e.target.value) - 1); st.det = { ...R.detect(st.sheet.slice(r, r + 1)), row: r }; if (st.det.row < 0 || !Object.keys(st.det.map).length) st.det = { row: r, map: {} }; drawMap(); };
    q('map').querySelector('[data-go]').onclick = async () => {
      const map = {}; q('map').querySelectorAll('[data-f]').forEach(s => { if (s.value !== '') map[s.dataset.f] = Number(s.value); });
      if (map.date == null && map.start == null || map.name == null) return msg('제공일자(또는 시작시간)와 수급자명 칸은 꼭 골라 주세요.');
      st.tags = R.normalize(st.sheet, { row: Number(q('map').querySelector('[data-hr]').value) - 1, map });
      if (!st.tags.length) return msg('읽은 줄이 없습니다. 제목줄과 칸을 다시 확인해 주세요.');
      const months = [...new Set(st.tags.map(t => t.date.slice(0, 7)))].sort(); if (!months.includes(st.ym)) { st.ym = months[months.length - 1]; q('ym').value = st.ym; }
      msg(`${st.tags.length}줄을 읽었습니다.`); await run(true);
    };
  }
  async function run(fresh) {
    if (typeof sb === 'undefined' || !companyId) return;
    const ym = st.ym, from = ym + '-01', end = new Date(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)), 0), to = `${ym}-${pad(end.getDate())}`;
    if (!fresh) {
      const x = await sb.from('resident_care_records').select('*').eq('company_id', companyId).eq('template_key', TK).eq('record_date', from).limit(1);
      st.saved = x.data?.[0] || null; st.tags = st.saved?.data?.tags || []; st.file = st.saved?.data?.file || '';
      if (!st.tags.length) { q('out').innerHTML = `<div class="muted">${ym} 대조 결과가 아직 없습니다. 공단에서 받은 RFID 엑셀을 올려 주세요.</div>`; return; }
    }
    const [s, r] = await Promise.all([sb.from('care_schedules').select('*').eq('company_id', companyId).gte('service_date', from).lte('service_date', to).limit(20000), sb.from('recipients').select('id,name,recognition_no,care_setting').eq('company_id', companyId)]);
    const tags = st.tags.filter(t => t.date >= from && t.date <= to);
    st.res = R.compare(tags, s.data || [], (r.data || []).filter(x => (x.care_setting || '재가') !== '시설'), typeof employees !== 'undefined' ? employees : [], { tol: Number(q('tol').value) || 10 });
    draw(fresh, from);
  }
  function draw(fresh, from) {
    const res = st.res, sm = res.summary, keys = Object.keys(R.LABELS).filter(k => sm[k]);
    const list = res.rows.filter(r => !st.filter ? r.issues.length : st.filter === 'ok' ? !r.issues.length : r.issues.includes(st.filter));
    q('out').innerHTML = `<div class="toolbar"><div><b>${st.ym} 대조 결과</b> <span class="muted">${esc(st.file || '')}${st.saved && !fresh ? ` · ${esc(String(st.saved.data?.uploaded || '').slice(0, 16).replace('T', ' '))} 저장본` : ''}</span></div><div class="toolbar">${fresh ? '<button class="btn primary" data-save>이 결과 저장</button>' : ''}<button class="btn secondary" data-csv>확인할 것 엑셀로</button></div></div>
      <div class="toolbar" style="justify-content:flex-start;margin-top:6px;flex-wrap:wrap"><button class="btn ${!st.filter ? 'primary' : 'secondary'}" data-fl="">확인할 것 ${sm.total - sm.ok}</button><button class="btn ${st.filter === 'ok' ? 'primary' : 'secondary'}" data-fl="ok">일치 ${sm.ok}</button>${keys.map(k => `<button class="btn ${st.filter === k ? 'primary' : 'secondary'}" data-fl="${k}">${R.LABELS[k]} ${sm[k]}</button>`).join('')}</div>
      <div class="tablewrap" style="margin-top:8px"><table><thead><tr><th>날짜</th><th>수급자</th><th>일정</th><th>담당</th><th>태그(공단)</th><th>태그 요양보호사</th><th>전송상태</th><th>확인할 점</th></tr></thead><tbody>${list.map(r => `<tr><td>${esc(r.date)}</td><td>${esc(r.name)}</td><td>${esc(r.sched || '-')}${r.schedMin ? ` <span class="muted">${r.schedMin}분</span>` : ''}</td><td>${esc(r.caregiver)}</td><td>${esc(r.tag || '-')}${r.tagMin != null ? ` <span class="muted">${r.tagMin}분</span>` : ''}</td><td>${esc(r.tagWorker)}</td><td>${esc(r.status)}</td><td>${r.issues.map(k => `<span class="chip ${['notag', 'norec', 'manual'].includes(k) ? 'bad' : 'warn'}">${R.LABELS[k]}</span>`).join(' ') || '<span class="chip ok">일치</span>'}</td></tr>`).join('') || '<tr><td colspan="8" class="muted">해당하는 줄이 없습니다.</td></tr>'}</tbody></table></div>`;
    q('out').querySelectorAll('[data-fl]').forEach(b => b.onclick = () => { st.filter = b.dataset.fl; draw(fresh, from); });
    q('out').querySelector('[data-csv]').onclick = () => { const blob = new Blob([R.csv(res.rows.filter(r => r.issues.length))], { type: 'text/csv;charset=utf-8' }), a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `RFID대조_${st.ym}.csv`; document.body.appendChild(a); a.click(); a.remove(); };
    const sv = q('out').querySelector('[data-save]'); if (sv) sv.onclick = async () => {
      const tags = st.tags.filter(t => t.date.startsWith(st.ym)).map(({ recno, ...t }) => t), data = { file: st.file, uploaded: new Date().toISOString(), tags };
      const x = st.saved && st.saved.record_date === from ? await sb.from('resident_care_records').update({ data }).eq('id', st.saved.id).eq('company_id', companyId).select('id') : await sb.from('resident_care_records').insert({ company_id: companyId, template_key: TK, record_date: from, data }).select('id');
      if (x.error || !x.data?.length) return alert('저장하지 못했습니다: ' + (x.error?.message || '권한을 확인해 주세요.'));
      msg('저장했습니다. 다른 직원도 이 달 결과를 볼 수 있습니다.'); await run(false);
    };
  }
  q('ym').onchange = e => { st.ym = e.target.value; st.filter = ''; run(false); };
  q('tol').onchange = () => { if (st.tags.length) run(!st.saved); };
  window.renderRfidCheck = () => { if (document.getElementById('rfidcheck')?.classList.contains('active')) run(false); };
  document.querySelector('.nav[data-view="rfidcheck"]')?.addEventListener('click', () => run(false));
  setTimeout(() => { if (document.getElementById('rfidcheck')?.classList.contains('active')) run(false); }, 1200);
})();
