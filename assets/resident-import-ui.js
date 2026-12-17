// 요양원 7단계 화면: 입소자 관리카드 위 "엑셀로 입소자 일괄 등록"
(function () {
  'use strict';
  const I = window.DHResidentImport;
  const host = document.querySelector('#residents');
  if (!host) return;
  const card = document.createElement('div');
  card.className = 'card'; card.style.marginBottom = '13px';
  card.innerHTML = `<details id="riBox"><summary style="cursor:pointer;font-weight:800">엑셀로 입소자 일괄 등록</summary>
<div class="muted" style="margin-top:8px">엔젤시스템 등에서 내려받은 입소자 명단이나 양식 파일을 올리면, 저장 전에 미리보기로 먼저 보여 드립니다. 주민등록번호 열은 읽지 않고, 다른 칸에 주민번호가 있으면 그 행은 등록하지 않습니다.</div>
<div class="toolbar" style="margin-top:8px;justify-content:flex-start"><button id="riTemplate" class="btn secondary" type="button">양식 내려받기</button><label class="btn primary" style="cursor:pointer">엑셀 파일 선택<input id="riFile" type="file" accept=".xlsx,.xls,.csv" hidden></label><span id="riMsg" class="muted" role="status"></span></div>
<div id="riPreview" hidden><div class="tablewrap" style="margin-top:8px;max-height:380px;overflow:auto"><table><thead><tr><th>행</th><th>결과</th><th>이름</th><th>등급</th><th>부담률</th><th>입소일</th><th>퇴소일</th><th>호실</th><th>인정번호</th><th>안내</th></tr></thead><tbody id="riBody"></tbody></table></div>
<div class="toolbar" style="margin-top:8px;justify-content:flex-start"><button id="riSave" class="btn primary" type="button">등록하기</button><button id="riCancel" class="btn secondary" type="button">취소</button></div></div></details>`;
  host.insertBefore(card, host.querySelector('.rcGrid'));
  let parsed = null;
  const msg = t => { card.querySelector('#riMsg').textContent = t; };
  const today = () => { const d = new Date(Date.now() + 324e5); return d.toISOString().slice(0, 10); };

  function loadXlsx() {
    if (window.XLSX) return Promise.resolve(true);
    return new Promise(res => { const s = document.createElement('script'); s.src = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js'; s.onload = () => res(!!window.XLSX); s.onerror = () => res(false); document.head.appendChild(s); });
  }
  card.querySelector('#riTemplate').onclick = async () => {
    if (!(await loadXlsx())) return msg('엑셀 도구를 불러오지 못했습니다. 인터넷 연결을 확인해 주세요.');
    const wb = XLSX.utils.book_new(), ws = XLSX.utils.aoa_to_sheet([I.TEMPLATE_HEADER]), g = XLSX.utils.aoa_to_sheet(I.GUIDE);
    ws['!cols'] = I.TEMPLATE_HEADER.map(() => ({ wch: 15 })); g['!cols'] = [{ wch: 16 }, { wch: 52 }, { wch: 8 }];
    XLSX.utils.book_append_sheet(wb, ws, '입소자등록'); XLSX.utils.book_append_sheet(wb, g, '작성안내'); XLSX.writeFile(wb, '입소자등록_양식.xlsx');
  };
  card.querySelector('#riFile').onchange = async e => {
    const file = e.target.files[0]; e.target.value = '';
    if (!file) return;
    if (!(await loadXlsx())) return msg('엑셀 도구를 불러오지 못했습니다. 인터넷 연결을 확인해 주세요.');
    msg('읽는 중…');
    const ex = await sb.from('recipients').select('name,admission_date,recognition_no').eq('company_id', companyId);
    if (ex.error) return msg('기존 입소자를 확인하지 못했습니다: ' + ex.error.message);
    try {
      const buf = await file.arrayBuffer();
      let wb;
      if (/\.csv$/i.test(file.name)) { let text; try { text = new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch { text = new TextDecoder('euc-kr').decode(buf); } wb = XLSX.read(text.replace(/^\uFEFF/, ''), { type: 'string', raw: true }); }
      else wb = XLSX.read(buf, { type: 'array' });
      parsed = null;
      for (const name of wb.SheetNames) { const r = I.parseSheet(XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, raw: true, defval: '' }), { existing: ex.data || [], today: today() }); if (r.headerFound) { parsed = r; break; } parsed = parsed || r; }
    } catch (err) { return msg('파일을 읽지 못했습니다. xlsx로 다시 저장해 올려 주세요.'); }
    if (!parsed.headerFound) { card.querySelector('#riPreview').hidden = true; return msg(parsed.error); }
    const label = { ok: '<span class="chip ok">등록</span>', dup: '<span class="chip">건너뜀</span>', error: '<span class="chip bad">오류</span>', blocked: '<span class="chip bad">막음</span>' };
    card.querySelector('#riBody').innerHTML = parsed.rows.map(r => { const v = r.value; return `<tr><td>${r.line}</td><td>${label[r.status]}</td><td>${esc(v.name || '')}</td><td>${esc(v.care_grade || '')}</td><td>${v.copay_rate ?? ''}${v.copay_rate != null ? '%' : ''}</td><td>${esc(v.admission_date || '')}</td><td>${esc(v.discharge_date || '')}</td><td>${esc(v.room || '')}</td><td>${esc(v.recognition_no || '')}</td><td class="muted">${esc(r.notes.join(' / '))}</td></tr>`; }).join('');
    card.querySelector('#riPreview').hidden = false;
    const n = s => parsed.rows.filter(r => r.status === s).length;
    msg(`등록 ${n('ok')}명 · 건너뜀 ${n('dup')} · 오류 ${n('error')} · 주민번호로 막음 ${n('blocked')}${parsed.truncated ? ` (최대 ${I.MAX_ROWS}행까지만 읽었습니다)` : ''}`);
  };
  card.querySelector('#riCancel').onclick = () => { parsed = null; card.querySelector('#riPreview').hidden = true; msg(''); };
  card.querySelector('#riSave').onclick = async () => {
    const ok = (parsed?.rows || []).filter(r => r.status === 'ok');
    if (!ok.length) return msg('등록할 행이 없습니다.');
    if (!confirm(`입소자 ${ok.length}명을 등록할까요?`)) return;
    card.querySelector('#riSave').disabled = true;
    let done = 0; const fails = [];
    for (let i = 0; i < ok.length; i += 100) {
      const chunk = ok.slice(i, i + 100), { data, error } = await sb.from('recipients').insert(chunk.map(r => I.toInsert(r, companyId))).select('id');
      if (error) fails.push(`${chunk[0].line}~${chunk[chunk.length - 1].line}행: ${/duplicate|uidx/.test(error.message) ? '인정번호 중복' : error.message}`); else done += data?.length || 0;
    }
    card.querySelector('#riSave').disabled = false;
    parsed = null; card.querySelector('#riPreview').hidden = true;
    msg(`${done}명 등록했습니다.${fails.length ? ' 실패: ' + fails.join(' / ') : ''}`);
    document.querySelector('.nav[data-view="residents"]')?.click();
  };
})();
