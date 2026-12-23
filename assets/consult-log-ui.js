// 재가 상담일지 화면
(function () {
  'use strict';
  const C = window.DHConsult, TK = 'hc_consult', TN = 'hc_monthly_news';
  if (!C || !document.getElementById('clRoot')) return;
  const pad = x => String(x).padStart(2, '0');
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const opts = (list, cur) => '<option value="">-</option>' + list.map(v => `<option${v === cur ? ' selected' : ''}>${esc(v)}</option>`).join('');
  const emps = () => (typeof employees !== 'undefined' ? employees : []);
  const empName = id => emps().find(e => e.id === id)?.name || '';
  const empOpts = cur => '<option value="">-</option>' + emps().filter(e => e.status !== '퇴사' || e.id === cur).map(e => `<option value="${e.id}"${e.id === cur ? ' selected' : ''}>${esc(e.name)}${e.job_type ? ' (' + esc(e.job_type) + ')' : ''}</option>`).join('');
  const orgName = () => (typeof companies !== 'undefined' && companies.find?.(c => c.id === companyId)?.name) || '';
  const st = { company: null, year: today().slice(0, 4), recs: [], profiles: {}, rows: [], news: [], seq: 0, ok: true };
  const root = document.getElementById('clRoot');
  const ta = 'display:block;width:100%;padding:7px;border:1px solid #cbd5e1;border-radius:7px;font:inherit';
  root.innerHTML = `<div class="card"><div class="toolbar"><div><div class="sectionTitle">상담일지 (재가)</div><div class="muted">① 모든 수급자(보호자)와 분기마다 1번 이상 상담합니다. 꼭 적을 것: 상담일, 수급자, 상담직원, 상담 대상자(관계), 상담 내용. ② 상담 결과를 1년에 1번 이상, 상담일부터 30일 안에 급여에 반영합니다. ③ 월간 프로그램 계획표·식단표·기관 소식을 매달 1번 이상 알립니다. 문자·SNS로 한쪽만 알린 것은 상담으로 인정되지 않습니다.</div></div>
  <div class="toolbar"><button class="btn secondary" data-c="prev">◀</button><b data-c="year"></b><button class="btn secondary" data-c="next">▶</button><button class="btn secondary" data-c="ledger">대장 출력</button></div></div>
  <div class="toolbar" style="justify-content:flex-start;margin-top:8px"><select data-c="status" style="width:auto"><option value="이용중">이용중</option><option value="">전체 상태</option><option>중지</option><option>종료</option></select><select data-c="group" style="width:auto"></select><input data-c="q" placeholder="이름 검색" style="width:150px"><span class="muted" data-c="sum"></span></div><div data-c="warn" style="margin-top:6px"></div></div>
  <div class="card" data-c="form" hidden style="margin-top:13px"></div>
  <div class="card" style="margin-top:13px"><div class="tablewrap"><table><thead data-c="head"></thead><tbody data-c="body"></tbody></table></div></div>
  <div class="card" style="margin-top:13px" data-c="news"></div>`;
  const q = k => root.querySelector(`[data-c="${k}"]`);
  ['status', 'group', 'q'].forEach(k => q(k).addEventListener('input', render));
  q('prev').onclick = () => { st.year = String(Number(st.year) - 1); load(true); };
  q('next').onclick = () => { st.year = String(Number(st.year) + 1); load(true); };
  async function load(force) {
    if (typeof sb === 'undefined' || !companyId) return;
    if (!force && st.company === companyId) return render();
    st.company = companyId; const my = ++st.seq, y = st.year;
    const [r, x] = await Promise.all([sb.from('recipients').select('*').eq('company_id', companyId).order('name'),
      sb.from('resident_care_records').select('*').eq('company_id', companyId).in('template_key', [TK, TN, 'rc_profile', 'hc_visit_log', 'hc_status_change']).limit(20000)]);
    if (my !== st.seq) return;
    st.ok = !x.error;
    if (x.error) q('warn').innerHTML = '<div class="notice">상담일지는 요양원 5단계(간호·재활·프로그램) SQL이 적용되어 있어야 저장됩니다.</div>';
    st.recs = (r.data || []).filter(z => (z.care_setting || '재가') !== '시설');
    const all = x.data || [];
    st.profiles = {}; all.filter(z => z.template_key === 'rc_profile').forEach(z => { st.profiles[z.recipient_id] = z.data || {}; });
    st.rows = all.filter(z => z.template_key === TK && String(z.record_date).startsWith(y)).map(z => ({ ...(z.data || {}), id: z.id, recipient_id: z.recipient_id, date: z.record_date }));
    st.visits = C.fromVisits(all.filter(z => z.template_key === 'hc_visit_log' && String(z.record_date).startsWith(y)).map(z => ({ ...(z.data || {}), id: z.id, recipient_id: z.recipient_id, date: z.record_date })));
    st.status = all.filter(z => z.template_key === 'hc_status_change').map(z => ({ ...(z.data || {}), id: z.id, recipient_id: z.recipient_id, date: z.record_date }));
    st.newsRows = all.filter(z => z.template_key === TN);
    st.news = st.newsRows.map(z => ({ id: z.id, ym: z.data?.ym, items: z.data?.items || {} }));
    const groups = [...new Set(Object.values(st.profiles).map(z => z.care_group).filter(Boolean))].sort(), cur = q('group').value;
    q('group').innerHTML = '<option value="">전체 케어그룹</option>' + groups.map(g => `<option>${esc(g)}</option>`).join(''); q('group').value = groups.includes(cur) ? cur : '';
    render();
  }
  const filtered = () => { const s = q('status').value, g = q('group').value, n = q('q').value.trim(); return st.recs.filter(r => (!s || r.status === s) && (!g || st.profiles[r.id]?.care_group === g) && (!n || r.name.includes(n))); };
  const result = () => C.grid(filtered(), st.rows.concat(st.visits || []), st.year, today(), r => st.profiles[r.id]?.service_start_date || r.contract_start);
  function render() {
    q('year').textContent = `${st.year}년`;
    const g = result(), cnt = k => g.counts[k] ? ` <span style="color:#dc2626;font-size:11px">(미작성 ${g.counts[k]}명)</span>` : '';
    q('head').innerHTML = `<tr><th>번호</th><th>상태</th><th>이름</th><th>등급</th><th>케어그룹</th>${[1, 2, 3, 4].map(n => `<th>${n}분기${cnt(n)}</th>`).join('')}<th>급여 반영(연 1회)${cnt('reflect')}</th><th></th></tr>`;
    const pend = g.rows.flatMap(r => r.pending.map(p => ({ r, ...p })));
    q('sum').textContent = `${g.rows.length}명`;
    if (st.ok) q('warn').innerHTML = pend.length ? `<span class="chip warn">반영일을 아직 안 적은 상담 ${pend.length}건: ${pend.map(p => `${esc(p.r.rec.name)}(${p.left < 0 ? Math.abs(p.left) + '일 지남' : p.left + '일 남음'})`).join(', ')}</span>` : '';
    q('body').innerHTML = g.rows.map((row, i) => `<tr><td>${i + 1}</td><td>${esc(row.rec.status)}</td><td><b>${esc(row.rec.name)}</b></td><td>${esc(row.rec.care_grade || '')}</td><td>${esc(st.profiles[row.rec.id]?.care_group || '')}</td>${[1, 2, 3, 4].map(n => { const x = row.qs[n]; return `<td style="${x.missing ? 'background:#fef2f2;color:#b91c1c;font-weight:800' : ''}">${x.list.map(c => c.source === 'visit' ? `<a href="#" data-visit="1" title="업무수행일지(관리자 방문)">${esc(c.date)}<sup>방문</sup></a>` : `<a href="#" data-open="${c.id}">${esc(c.date)}</a>`).join(' ') || (x.missing ? '미작성' : '-')}${x.list.length > 1 ? ` <span class="muted">${x.list.length}건</span>` : ''}</td>`; }).join('')}<td>${row.reflected ? '<span class="chip ok">반영함</span>' : row.active ? '<span class="chip bad">미반영</span>' : '-'}</td><td><button class="btn secondary" data-new="${row.rec.id}">작성</button></td></tr>`).join('') || '<tr><td colspan="11" class="muted">수급자가 없습니다.</td></tr>';
    q('body').querySelectorAll('[data-new]').forEach(b => b.onclick = () => openForm(b.dataset.new, null));
    q('body').querySelectorAll('[data-visit]').forEach(a => a.onclick = e => { e.preventDefault(); document.querySelector('.nav[data-view="hcvisits"]')?.click(); });
    q('body').querySelectorAll('[data-open]').forEach(a => a.onclick = e => { e.preventDefault(); const c = st.rows.find(x => x.id === a.dataset.open); openForm(c.recipient_id, c); });
    renderNews();
  }
  function openForm(rid, c) {
    if (!st.ok) return alert('데이터베이스 준비가 안 되어 저장할 수 없습니다.');
    const rec = st.recs.find(r => r.id === rid), d = c || {}, f = q('form'), prev = st.rows.filter(x => x.recipient_id === rid && (!c || x.id !== c.id)).sort((a, b) => b.date.localeCompare(a.date))[0];
    f.hidden = false;
    f.innerHTML = `<div class="toolbar"><div class="sectionTitle" style="font-size:16px">${esc(rec?.name)} 상담일지 ${c ? '수정' : '작성'}</div><div class="toolbar">${prev ? '<button class="btn secondary" data-f="prev">이전 상담 불러오기</button>' : ''}<button class="btn secondary" data-f="special">급여제공 특이사항 조회</button><button class="btn secondary" data-f="sample">구분별 예시 넣기</button></div></div><div data-f="splist" hidden></div>
      <div class="form" style="margin-top:8px"><label>상담일<input type="date" data-v="date" value="${esc(d.date || today())}"></label><label>시작<input type="time" data-v="start" value="${esc(d.start || '')}"></label><label>끝<input type="time" data-v="end" value="${esc(d.end || '')}"></label><label>상담직원<select data-v="staff_id">${empOpts(d.staff_id)}</select></label><label>상담 방법<select data-v="method">${opts(C.METHODS, d.method)}</select></label>
      <label>상담 대상<select data-v="target">${opts(C.TARGETS, d.target)}</select></label><label>대상자 이름<input data-v="target_name" maxlength="30" value="${esc(d.target_name || '')}"></label><label>관계(보호자일 때)<input data-v="relation" maxlength="20" value="${esc(d.relation || '')}" placeholder="예: 아들"></label><label>구분<select data-v="topic">${opts(C.TOPICS, d.topic)}</select></label>
      <label style="grid-column:1/-1">상담 내용 <span class="muted">(상태·욕구·건의사항 — 진단명·약 이름은 적지 마세요)</span><textarea data-v="content" rows="6" maxlength="3000" style="${ta}">${esc(d.content || '')}</textarea></label>
      <label>반영<select data-v="reflect">${opts(C.REFLECT, d.reflect)}</select></label><label>반영일(상담일부터 30일 안)<input type="date" data-v="reflected_on" value="${esc(d.reflected_on || '')}"></label>
      <label style="grid-column:1/-1">조치 내용<textarea data-v="action" rows="3" maxlength="1500" style="${ta}">${esc(d.action || '')}</textarea></label></div>
      <div class="toolbar" style="justify-content:flex-start;margin-top:8px"><button class="btn primary" data-f="save">저장</button>${c ? '<button class="btn secondary" data-f="print">출력</button><button class="btn danger" data-f="del">삭제</button>' : ''}<button class="btn secondary" data-f="close">닫기</button><span class="muted" data-f="msg"></span></div>`;
    const v = k => f.querySelector(`[data-v="${k}"]`), b = k => f.querySelector(`[data-f="${k}"]`), msg = b('msg');
    const tgt = () => { if (v('target').value === '본인' && !v('target_name').value) v('target_name').value = rec?.name || ''; if (v('target').value === '보호자' && !v('target_name').value && rec?.guardian_name) { v('target_name').value = rec.guardian_name; if (!v('relation').value) v('relation').value = rec.guardian_relation || ''; } };
    v('target').onchange = tgt;
    b('sample').onclick = () => { const t = v('topic').value; if (!t) return (msg.textContent = '먼저 구분을 골라 주세요.'); if (v('content').value.trim() && !confirm('지금 적힌 내용 뒤에 예시를 붙일까요?')) return; const [a, z] = C.SAMPLES[t]; v('content').value = (v('content').value ? v('content').value + '\n' : '') + a; if (!v('action').value) v('action').value = z; };
    if (b('prev')) b('prev').onclick = () => { ['method', 'target', 'target_name', 'relation', 'topic', 'staff_id'].forEach(k => { if (prev[k]) v(k).value = prev[k]; }); msg.textContent = `${prev.date} 상담의 방법·대상·직원을 불러왔습니다.`; };
    b('close').onclick = () => { f.hidden = true; };
    b('special').onclick = () => {
      const box = b('splist'), base = v('date').value || today(), d0 = new Date(base + 'T00:00:00'); d0.setDate(d0.getDate() - 30);
      const from0 = `${d0.getFullYear()}-${pad(d0.getMonth() + 1)}-${pad(d0.getDate())}`;
      const draw = (from, to) => {
        const list = C.specials(st.status.filter(x => x.recipient_id === rid), from, to);
        box.hidden = false;
        box.innerHTML = `<div class="notice" style="background:#f8fafc;border-color:#cbd5e1;color:#0f172a;margin-top:8px"><b>급여제공 특이사항</b> <span class="muted">상태변화기록지의 특이사항과 좋아지거나 나빠진 영역입니다. 골라서 [선택]을 누르면 상담 내용에 붙습니다.</span>
          <div class="toolbar" style="justify-content:flex-start;margin-top:6px"><input type="date" data-sp="from" value="${from}" style="width:auto"> ~ <input type="date" data-sp="to" value="${to}" style="width:auto"></div>
          <div class="tablewrap"><table><thead><tr><th><input type="checkbox" data-sp="all" style="width:auto;margin:0"></th><th>작성일</th><th>구분</th><th>내용</th></tr></thead><tbody>${list.map((x, i) => `<tr><td><input type="checkbox" data-pick="${i}" style="width:auto;margin:0"></td><td>${esc(x.date)}</td><td>${esc(x.kind)}</td><td>${esc(x.text)}</td></tr>`).join('') || '<tr><td colspan="4" class="muted">이 기간에 적힌 특이사항이 없습니다. [상태변화기록(재가)]에서 적은 내용이 여기에 나옵니다.</td></tr>'}</tbody></table></div>
          <div class="toolbar" style="justify-content:flex-start;margin-top:6px"><button class="btn primary" data-sp="ok">선택</button><button class="btn secondary" data-sp="cancel">닫기</button></div></div>`;
        const g = k => box.querySelector(`[data-sp="${k}"]`);
        g('from').onchange = g('to').onchange = () => draw(g('from').value, g('to').value);
        g('all').onchange = () => box.querySelectorAll('[data-pick]').forEach(c => { c.checked = g('all').checked; });
        g('cancel').onclick = () => { box.hidden = true; };
        g('ok').onclick = () => { const picked = [...box.querySelectorAll('[data-pick]:checked')].map(c => list[Number(c.dataset.pick)]); if (!picked.length) return; v('content').value = (v('content').value ? v('content').value + '\n' : '') + C.insertText(picked); box.hidden = true; };
      };
      draw(from0, base);
    };
    if (b('print')) b('print').onclick = () => { const w = window.open('', '_blank'); if (!w) return alert('팝업이 막혀 있습니다. 팝업을 허용해 주세요.'); w.document.write(C.sheet(c, rec, orgName(), empName(c.staff_id))); w.document.close(); };
    if (b('del')) b('del').onclick = async () => { if (!confirm('이 상담일지를 지울까요?')) return; const x = await sb.from('resident_care_records').delete().eq('id', c.id).eq('company_id', companyId).select('id'); if (x.error || !x.data?.length) return alert('삭제하지 못했습니다.'); f.hidden = true; load(true); };
    b('save').onclick = async () => {
      const o = {}; f.querySelectorAll('[data-v]').forEach(i => { o[i.dataset.v] = i.value.trim(); });
      const e = C.validate(o); if (e.length) return (msg.textContent = e.join(' '));
      const { date, ...data } = o; Object.keys(data).forEach(k => { if (data[k] === '') delete data[k]; }); msg.textContent = '저장 중…';
      const x = c ? await sb.from('resident_care_records').update({ record_date: date, data }).eq('id', c.id).eq('company_id', companyId).select('id') : await sb.from('resident_care_records').insert({ company_id: companyId, recipient_id: rid, template_key: TK, record_date: date, data }).select('id');
      if (x.error || !x.data?.length) return (msg.textContent = '저장하지 못했습니다: ' + (x.error?.message || '권한을 확인해 주세요.'));
      if (date.slice(0, 4) !== st.year) st.year = date.slice(0, 4);
      f.hidden = true; load(true);
    };
    f.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  function renderNews() {
    const box = q('news'), ym = q('news').dataset.ym || today().slice(0, 7), row = st.news.find(n => n.ym === ym), items = C.newsStatus(st.news, ym);
    box.dataset.ym = ym;
    box.innerHTML = `<div class="toolbar"><div><b>월 소식 제공</b> <span class="muted">월간 프로그램 계획표·식단표·기관 소식을 매달 1번 이상 온라인(공단·기관 홈페이지, 문자·이메일 등)이나 오프라인(소식지·우편·직접)으로 알립니다.</span></div><input type="month" data-n="ym" value="${ym}" style="width:auto"></div>
      <div class="tablewrap"><table><thead><tr><th>내용</th><th>알린 날</th><th>방법</th><th>메모</th><th>확인</th></tr></thead><tbody>${items.map(it => `<tr data-ni="${esc(it.name)}"><td>${esc(it.name)}</td><td><input type="date" data-nd value="${esc(it.date || '')}"></td><td><select data-nw>${opts(C.NEWS_WAYS, it.way)}</select></td><td><input data-nm maxlength="80" value="${esc(it.memo || '')}"></td><td>${it.done ? '<span class="chip ok">제공함</span>' : '<span class="chip warn">기록 없음</span>'}</td></tr>`).join('')}</tbody></table></div>${st.ok ? '<button class="btn primary" data-n="save" style="margin-top:6px">월 소식 저장</button> <span class="muted" data-n="msg"></span>' : ''}`;
    box.querySelector('[data-n="ym"]').onchange = e => { box.dataset.ym = e.target.value; renderNews(); };
    const sv = box.querySelector('[data-n="save"]'); if (!sv) return;
    sv.onclick = async () => {
      const it = {}; box.querySelectorAll('[data-ni]').forEach(tr => { const d = tr.querySelector('[data-nd]').value; if (d) it[tr.dataset.ni] = { date: d, way: tr.querySelector('[data-nw]').value, memo: tr.querySelector('[data-nm]').value.trim() }; });
      const m = box.querySelector('[data-n="msg"]'); m.textContent = '저장 중…';
      const x = row ? await sb.from('resident_care_records').update({ data: { ym, items: it } }).eq('id', row.id).eq('company_id', companyId).select('id') : await sb.from('resident_care_records').insert({ company_id: companyId, template_key: TN, record_date: ym + '-01', data: { ym, items: it } }).select('id');
      if (x.error || !x.data?.length) return (m.textContent = '저장하지 못했습니다: ' + (x.error?.message || '권한을 확인해 주세요.'));
      load(true);
    };
  }
  q('ledger').onclick = () => { const w = window.open('', '_blank'); if (!w) return alert('팝업이 막혀 있습니다. 팝업을 허용해 주세요.'); w.document.write(C.ledger(result().rows, st.year, orgName(), empName)); w.document.close(); };
  window.renderConsultLog = () => load(false);
  document.querySelector('.nav[data-view="hcconsult"]')?.addEventListener('click', () => load(true));
  if (typeof companyId !== 'undefined' && companyId) load(false); else setTimeout(() => { if (typeof companyId !== 'undefined' && companyId && st.company !== companyId) load(false); }, 1500);
})();
