// 서식자료실 관리 (최고관리자: 여러 파일 한 번에 올리기·고치기·내리기·삭제)
(function () {
  'use strict';
  const F = window.DHForms, root = document.getElementById('fmAdminRoot'); if (!F || !root) return;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const catOpts = cur => '<option value="">분류 선택</option>' + F.CATEGORIES.map(c => `<option${c === cur ? ' selected' : ''}>${esc(c)}</option>`).join('');
  const ym = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); };
  const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
  const st = { rows: [], queue: [], filter: '' };
  root.innerHTML = `<div class="card"><div class="sectionTitle">서식 올리기</div>
    <p class="muted">파일을 여러 개 한꺼번에 고를 수 있습니다. 파일 이름이 <b>056_장기요양급여 이용 표준약관.pdf</b>처럼 번호로 시작하면 공단 서식 모음집(105종) 번호표에서 서식명·분류를 자동으로 채웁니다. 번호가 없는 파일은 분류를 직접 골라 주세요. 올린 서식은 로그인한 회원만 내려받을 수 있습니다.</p>
    <div class="toolbar" style="justify-content:flex-start"><input type="file" multiple data-a="files"><label style="display:flex;gap:6px;align-items:center;font-size:13px"><input type="checkbox" data-a="replace" checked style="width:auto"> 같은 번호의 서식이 있으면 새 파일로 바꾸기</label></div>
    <div data-a="queue" style="margin-top:8px"></div></div>
    <div class="card" style="margin-top:13px"><div class="toolbar"><div class="sectionTitle" style="margin:0">올린 서식 <span class="muted" data-a="count"></span></div><div class="toolbar"><select data-a="cat" style="width:auto"><option value="">전체 분류</option>${F.CATEGORIES.map(c => `<option>${esc(c)}</option>`).join('')}</select><button class="btn secondary" data-a="refresh">새로고침</button></div></div>
    <div class="tablewrap"><table class="table"><thead><tr><th>번호</th><th>분류</th><th>서식명</th><th>파일</th><th>내려받기</th><th>상태</th><th>관리</th></tr></thead><tbody data-a="list"></tbody></table></div></div>`;
  const q = k => root.querySelector(`[data-a="${k}"]`);
  const missing = e => /platform_forms|schema cache|does not exist|bucket/i.test(e?.message || '');
  q('files').onchange = e => { st.queue = [...e.target.files].map(f => ({ file: f, ...F.parseFileName(f.name), status: '' })); drawQueue(); };
  function drawQueue() {
    if (!st.queue.length) { q('queue').innerHTML = ''; return; }
    q('queue').innerHTML = `<div class="tablewrap"><table class="table"><thead><tr><th>파일</th><th>번호</th><th>서식명</th><th>분류</th><th>상태</th></tr></thead><tbody>${st.queue.map((x, i) => `<tr><td>${esc(x.file.name)}<div class="muted">${F.sizeText(x.file.size)}</div></td><td><input data-qn="${i}" value="${x.no ?? ''}" style="width:60px"></td><td><input data-qt="${i}" value="${esc(x.title)}" style="min-width:260px"></td><td><select data-qc="${i}">${catOpts(x.category)}</select></td><td data-qs="${i}">${x.status || (x.matched ? '<span class="badge">번호표 자동</span>' : '')}</td></tr>`).join('')}</tbody></table></div>
      <div class="actions" style="margin-top:8px"><button class="btn primary" data-a="upload">${st.queue.length}개 모두 올리기</button><button class="btn secondary" data-a="clear">비우기</button><span class="muted" data-a="umsg"></span></div>`;
    q('clear').onclick = () => { st.queue = []; q('files').value = ''; drawQueue(); };
    q('upload').onclick = uploadAll;
  }
  async function uploadAll() {
    const btn = q('upload'); btn.disabled = true; let ok = 0, fail = 0;
    st.queue.forEach((x, i) => { x.no = root.querySelector(`[data-qn="${i}"]`).value.trim() ? Number(root.querySelector(`[data-qn="${i}"]`).value) : null; x.title = root.querySelector(`[data-qt="${i}"]`).value.trim(); x.category = root.querySelector(`[data-qc="${i}"]`).value; });
    const bad = st.queue.map((x, i) => [i, F.validate({ category: x.category, title: x.title, fileName: x.file.name, size: x.file.size })]).filter(([, e]) => e.length);
    if (bad.length) { bad.forEach(([i, e]) => { root.querySelector(`[data-qs="${i}"]`).innerHTML = `<span style="color:#b91c1c">${esc(e.join(' '))}</span>`; }); q('umsg').textContent = '빨간 줄을 고친 뒤 다시 눌러 주세요.'; btn.disabled = false; return; }
    for (let i = 0; i < st.queue.length; i++) {
      const x = st.queue[i], cell = root.querySelector(`[data-qs="${i}"]`); cell.textContent = '올리는 중…';
      try {
        const path = F.storagePath(x.file.name, ym(), uuid());
        const up = await sb.storage.from('platform-forms').upload(path, x.file, { contentType: x.file.type || undefined });
        if (up.error) throw up.error;
        const row = { form_no: x.no, category: x.category, title: x.title, source: x.source || null, file_path: path, file_name: x.file.name, file_size: x.file.size, updated_at: new Date().toISOString() };
        const old = q('replace').checked && x.no != null ? st.rows.find(r => r.form_no === x.no) : null;
        const r = old ? await sb.from('platform_forms').update(row).eq('id', old.id).select('id') : await sb.from('platform_forms').insert(row).select('id');
        if (r.error) { await sb.storage.from('platform-forms').remove([path]); throw r.error; }
        if (old?.file_path) await sb.storage.from('platform-forms').remove([old.file_path]);
        cell.innerHTML = `<span class="badge 승인됨">${old ? '바꿈' : '올림'}</span>`; ok++;
      } catch (e) { fail++; cell.innerHTML = `<span style="color:#b91c1c">${esc(missing(e) ? '데이터베이스 준비가 안 됐습니다(SQL 실행 필요)' : (e.message || '실패'))}</span>`; if (missing(e)) break; }
      q('umsg').textContent = `${ok + fail}/${st.queue.length} 처리 · 성공 ${ok}${fail ? ` · 실패 ${fail}` : ''}`;
    }
    btn.disabled = false; await load();
    if (!fail) { st.queue = []; q('files').value = ''; q('queue').innerHTML = `<div class="notice" style="background:#f0fdf4;border-color:#bbf7d0;color:#166534">${ok}개를 올렸습니다. 회원 화면 [서식자료실]에서 바로 보입니다.</div>`; }
  }
  async function load() {
    const { data, error } = await sb.from('platform_forms').select('*').limit(3000);
    if (error) { q('list').innerHTML = `<tr><td colspan="7">${missing(error) ? '아직 데이터베이스 준비가 안 됐습니다. 받은 SQL 파일(서식자료실_DB적용.sql)을 Supabase SQL Editor에서 실행해 주세요.' : '조회 실패: ' + esc(error.message)}</td></tr>`; return; }
    st.rows = data || []; draw();
  }
  function draw() {
    const list = F.filter(st.rows, { category: q('cat').value });
    q('count').textContent = `${st.rows.length}개 (게시 ${st.rows.filter(r => r.is_published).length})`;
    q('list').innerHTML = list.map(r => `<tr><td>${r.form_no ?? ''}</td><td>${esc(r.category)}</td><td>${esc(r.title)}${r.description ? `<div class="muted">${esc(r.description)}</div>` : ''}</td><td>${esc(F.extOf(r.file_name))} ${F.sizeText(r.file_size)}</td><td>${r.download_count || 0}회</td><td><span class="badge">${r.is_published ? '게시 중' : '내림'}</span></td><td><div class="actions"><button class="btn secondary" data-ed="${r.id}">고치기</button><button class="btn secondary" data-tg="${r.id}">${r.is_published ? '내리기' : '게시'}</button><button class="btn danger" data-del="${r.id}">삭제</button></div></td></tr>`).join('') || '<tr><td colspan="7">아직 올린 서식이 없습니다.</td></tr>';
    q('list').querySelectorAll('[data-tg]').forEach(b => b.onclick = async () => { const r = st.rows.find(x => x.id === b.dataset.tg); const x = await sb.from('platform_forms').update({ is_published: !r.is_published, updated_at: new Date().toISOString() }).eq('id', r.id); if (x.error) return alert('변경 실패: ' + x.error.message); load(); });
    q('list').querySelectorAll('[data-del]').forEach(b => b.onclick = async () => { const r = st.rows.find(x => x.id === b.dataset.del); if (!confirm(`“${r.title}” 서식을 삭제할까요? 파일도 함께 지워지고 되돌릴 수 없습니다.`)) return; await sb.storage.from('platform-forms').remove([r.file_path]); const x = await sb.from('platform_forms').delete().eq('id', r.id); if (x.error) return alert('삭제 실패: ' + x.error.message); load(); });
    q('list').querySelectorAll('[data-ed]').forEach(b => b.onclick = () => { const r = st.rows.find(x => x.id === b.dataset.ed), tr = b.closest('tr');
      tr.innerHTML = `<td><input data-e="no" value="${r.form_no ?? ''}" style="width:60px"></td><td><select data-e="cat">${catOpts(r.category)}</select></td><td colspan="3"><input data-e="title" value="${esc(r.title)}" style="width:100%"><input data-e="desc" value="${esc(r.description || '')}" placeholder="설명(선택) 예: 한글 파일, 2026년 개정" style="width:100%;margin-top:4px"><input data-e="order" type="number" value="${r.sort_order || 0}" title="같은 분류 안 순서(작을수록 위)" style="width:90px;margin-top:4px"></td><td colspan="2"><div class="actions"><button class="btn primary" data-e="save">저장</button><button class="btn secondary" data-e="cancel">취소</button></div></td>`;
      const g = k => tr.querySelector(`[data-e="${k}"]`);
      g('cancel').onclick = draw;
      g('save').onclick = async () => { const v = { form_no: g('no').value.trim() ? Number(g('no').value) : null, category: g('cat').value, title: g('title').value.trim(), description: g('desc').value.trim() || null, sort_order: Number(g('order').value) || 0, updated_at: new Date().toISOString() }; const e = F.validate({ category: v.category, title: v.title }); if (e.length) return alert(e.join('\n')); const x = await sb.from('platform_forms').update(v).eq('id', r.id); if (x.error) return alert('저장 실패: ' + x.error.message); load(); };
    });
  }
  q('cat').onchange = draw; q('refresh').onclick = load;
  window.loadAdminForms = load;
})();
