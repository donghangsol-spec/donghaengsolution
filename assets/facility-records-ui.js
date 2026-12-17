// 요양원 2단계 화면: 급여기록지 (날짜별 입력 / 미입력 현황 / 기록지 출력)
// next.html 전역(sb, companyId, companies, employees, role, $, esc)을 사용합니다.
(function () {
  'use strict';
  const D = window.DHFacilityRecords, F = window.DHFacility;
  const pad = n => String(n).padStart(2, '0');
  const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const today = () => ymd(new Date());
  const addDay = (s, n) => { const d = new Date(s + 'T12:00:00'); d.setDate(d.getDate() + n); return ymd(d); };
  const st = { seq: 0, company: null, ready: null, residents: [], events: [], records: [], loaded: {}, date: null, ym: null, tab: 'input', selected: null, dirty: false };
  const RRN = /\d{6}\s*-?\s*[1-8]\d{6}/;
  const missing = e => e && (e.code === '42P01' || e.code === 'PGRST205' || e.code === '42703' || /does not exist|schema cache/i.test(e.message || ''));
  const empName = id => employees.find(e => e.id === id)?.name || '';
  const empOpts = cur => '<option value="">-</option>' + employees.filter(e => e.status !== '퇴사' || e.id === cur).map(e => `<option value="${e.id}"${e.id === cur ? ' selected' : ''}>${esc(e.name)}${e.job_type ? ' (' + esc(e.job_type) + ')' : ''}</option>`).join('');
  const opts = (list, cur) => '<option value="">-</option>' + list.map(v => `<option${v === cur ? ' selected' : ''}>${esc(v)}</option>`).join('');
  const store = { get(k) { try { return JSON.parse(localStorage.getItem(k) || '{}'); } catch { return {}; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* 저장 못 해도 괜찮음 */ } } };
  const SYM = { done: ['●', 'ok', '입력완료'], partial: ['△', 'warn', '일부 빠짐'], missing: ['✕', 'bad', '미입력'], away: ['외', '', '외박·입원'] };

  // ───────── 화면 뼈대 ─────────
  const cb = (id, label) => `<label class="drCb"><input id="${id}" type="checkbox"> ${label}</label>`;
  const meal = (k, label) => `<label>${label}<span class="drPair"><select id="dr${k}T">${opts(D.MEAL_TYPES)}</select><select id="dr${k}A">${opts(D.MEAL_AMOUNTS)}</select></span></label>`;
  const writers = (p, same) => `<div class="drW">${same ? `<label class="drCb"><input id="dr${p}Same" type="checkbox" checked> 신체활동 작성자와 같음</label>` : ''}<span id="dr${p}Sel" class="drPair"><select id="dr${p}1"></select><select id="dr${p}2"></select><select id="dr${p}3"></select></span></div>`;
  $('#drRoot').innerHTML = `<style>
#dailycare .drTabs{display:flex;gap:6px;flex-wrap:wrap}#dailycare .drTabs button.on{background:var(--accent);color:#fff;border-color:var(--accent)}
.drGrid{display:grid;grid-template-columns:250px 1fr;gap:13px;align-items:start;margin-top:13px}.drGrid>*{min-width:0}
.drSec{border:1px solid var(--line);border-radius:10px;padding:10px;margin-top:10px}.drSec h4{margin:0 0 8px;font-size:14px}
.drSec .form{gap:8px}.drCb{display:inline-flex!important;gap:5px;align-items:center;margin-right:12px;font-weight:600;width:auto}.drCb input{width:auto;margin:0}
#dailycare textarea{display:block;width:100%;margin-top:4px;padding:8px;border:1px solid #cbd5e1;border-radius:7px;font:inherit;resize:vertical}.drPair{display:flex;gap:4px}.drPair>*{flex:1;min-width:0}.drW{grid-column:1/-1;display:grid;gap:6px}
.drMx{border-collapse:collapse;font-size:12px;min-width:900px}.drMx td,.drMx th{border:1px solid var(--line);padding:3px 2px;text-align:center}.drMx td.nm{text-align:left;padding:3px 6px;white-space:nowrap}
.drMx td.c{cursor:pointer;font-weight:800}.drMx td.ok{color:var(--ok)}.drMx td.warn{color:var(--warn);background:#fffbeb}.drMx td.bad{color:var(--bad);background:#fef2f2}.drMx th.we{color:var(--bad)}
@media(max-width:980px){.drGrid{grid-template-columns:1fr}#drList{max-height:240px}}@media(max-width:680px){#dailycare .form>[style*="span 2"]{grid-column:1/-1!important}}
</style>
<div class="card"><div class="toolbar"><div class="drTabs" id="drTabs"><button class="btn secondary on" data-tab="input" type="button">날짜별 입력</button><button class="btn secondary" data-tab="matrix" type="button">미입력 현황</button><button class="btn secondary" data-tab="print" type="button">기록지 출력</button></div>
<div class="toolbar" style="flex-wrap:nowrap" id="drDateBar"><button id="drPrev" class="btn secondary" type="button" aria-label="전날">◀</button><input id="drDate" type="date" style="padding:8px;border:1px solid #cbd5e1;border-radius:7px;min-width:0"><button id="drNext" class="btn secondary" type="button" aria-label="다음날">▶</button></div></div>
<div class="muted" style="margin-top:8px">법정서식(별지 제16호서식, 시설급여) 칸 그대로 하루씩 기록합니다. 주민등록번호·진단명·약 이름은 적지 마세요.</div></div>

<div id="drInput" class="drGrid"><div class="card"><div class="sectionTitle" style="font-size:15px">입소자</div><div id="drList" class="scList"></div></div>
<div><div class="card" id="drEmpty"><div class="muted">왼쪽에서 입소자를 고르세요.</div></div>
<div class="card" id="drForm" hidden><div class="toolbar"><div><div class="sectionTitle" id="drTitle"></div><div class="muted" id="drSub"></div></div><div class="toolbar"><button id="drCopy" class="btn secondary" type="button">전날 기록 불러오기</button></div></div>
<div class="drSec"><h4>신체활동지원</h4><div>${cb('drPersonal', '세면·구강청결·머리감기·몸단장·옷갈아입기')}${cb('drRepos', '체위변경(2시간마다)')}${cb('drMobility', '이동도움 및 신체기능유지·증진')}${cb('drWalk', '산책 동행')}${cb('drOuting', '외출 동행')}</div>
<div class="form" style="margin-top:8px">${cb('drBath', '목욕')}<label style="grid-column:span 2">목욕 전·후 상태<input id="drBathNote" maxlength="50" placeholder="예: 이상무"></label>${meal('Mb', '아침')}${meal('Ml', '점심')}${meal('Md', '저녁')}
<label>배뇨 횟수<input id="drUrine" type="number" min="0" max="60"></label><label>배변 횟수<input id="drStool" type="number" min="0" max="60"></label>${cb('drDiaper', '기저귀 교환 횟수로 기록')}
<label style="grid-column:1/-1">특이사항 (길면 출력 때 별지로 나갑니다)<textarea id="drPNote" maxlength="500" rows="2"></textarea></label><label style="grid-column:1/-1">작성자 (요양보호사, 최대 3명)</label>${writers('PW', false)}</div></div>
<div class="drSec"><h4>인지관리 및 의사소통</h4><div>${cb('drCogSup', '인지관리 지원')}${cb('drComm', '의사소통도움 등 말벗, 격려')}</div><div class="form" style="margin-top:8px"><label style="grid-column:1/-1">특이사항<textarea id="drCNote" maxlength="500" rows="2"></textarea></label>${writers('CW', true)}</div></div>
<div class="drSec"><h4>건강 및 간호관리</h4><div class="form"><label>혈압(수축기)<input id="drBpS" type="number" min="40" max="260" placeholder="120"></label><label>혈압(이완기)<input id="drBpD" type="number" min="20" max="180" placeholder="70"></label><label>체온<input id="drTemp" type="number" step="0.1" min="30" max="43" placeholder="36.5"></label>
<label>건강관리(분)<input id="drHMin" type="number" min="0" max="600"></label><label>간호관리(분)<input id="drNMin" type="number" min="0" max="600"></label><label>작성자 (간호)<select id="drNurse"></select></label></div>
<div style="margin-top:8px">${cb('drMed', '투약함')}${cb('drSix', '투약 6원칙 확인(대상자·약·용량·경로·시간·기록)')}${cb('drEmerg', '응급서비스')}</div><div class="form" style="margin-top:8px"><label style="grid-column:1/-1">특이사항<textarea id="drHNote" maxlength="500" rows="2"></textarea></label></div></div>
<div class="drSec"><h4>기능회복훈련</h4><div class="form"><label style="grid-column:1/-1">신체·인지기능향상 프로그램명<input id="drProg" maxlength="100" placeholder="예: 신체기능프로그램(난타)"></label></div><div style="margin-top:8px">${cb('drFunc', '신체기능·기본동작·일상생활동작훈련')}${cb('drCogTr', '인지기능향상훈련')}${cb('drTherapy', '물리(작업)치료')}</div>
<div class="form" style="margin-top:8px"><label style="grid-column:1/-1">특이사항<textarea id="drFNote" maxlength="500" rows="2"></textarea></label>${writers('FW', true)}</div></div>
<div class="drSec"><h4>입·퇴소, 외박·복귀, 외출 시간</h4><div class="toolbar" style="flex-wrap:nowrap"><input id="drInout" maxlength="100" style="flex:1;min-width:0;padding:8px;border:1px solid #cbd5e1;border-radius:7px" placeholder="예: 외래진료 14:00~15:50"><button id="drInoutAuto" class="btn secondary" type="button">외출 기록에서 채우기</button></div></div>
<div class="toolbar" style="margin-top:12px;justify-content:flex-start"><button id="drSave" class="btn primary" type="button">저장</button><button id="drSaveNext" class="btn secondary" type="button">저장하고 다음 분</button><button id="drDel" class="btn secondary" type="button" hidden style="color:var(--bad)">이 날 기록 삭제</button><span id="drMsg" class="muted"></span></div></div></div></div>

<div id="drMatrix" class="card" hidden style="margin-top:13px"><div class="toolbar"><div><div class="sectionTitle">미입력 현황</div><div class="muted">● 입력완료 · △ 일부 빠짐(식사·작성자·혈압체온) · ✕ 미입력 · 외 하루 종일 외박·입원. 칸을 누르면 그날 입력 화면으로 갑니다.</div></div><input id="drYm" type="month" style="padding:8px;border:1px solid #cbd5e1;border-radius:7px"></div><div id="drMxSum" style="margin:8px 0"></div><div class="tablewrap"><table class="drMx" id="drMx"></table></div></div>

<div id="drPrint" class="card" hidden style="margin-top:13px"><div class="sectionTitle">장기요양급여제공 기록지 출력</div><div class="form" style="margin-top:8px"><label>입소자<select id="drPWho"></select></label><label>월<input id="drPYm" type="month"></label><label>장기요양기관기호<input id="drPCode" maxlength="20" placeholder="예: 1-00000-00000"></label><label>욕창 부위 (인쇄용)<input id="drPBedsore" maxlength="30"></label></div>
<div class="drSec"><h4>수급자 상태 (인쇄에만 표시, 저장하지 않음)</h4><div id="drPCond"></div></div>
<div class="toolbar" style="margin-top:10px;justify-content:flex-start"><button id="drPrintBtn" class="btn primary" type="button">출력 (A4)</button><span id="drPMsg" class="muted"></span></div>
<div class="muted" style="margin-top:8px">한 장에 3일씩 나오고, 긴 특이사항은 별지에 모아 찍힙니다. 서명칸은 비워 두니 출력 후 서명해 주세요.</div></div>`;

  function notice(show) { const n = document.querySelector('.drNotice'); n.hidden = !show; if (show) n.innerHTML = '<b>데이터베이스 준비가 필요합니다.</b> 관리자가 Supabase SQL Editor(프로젝트 rcyqwyrzpqbqhyurwhpy)에서 <b>요양원_2단계_DB적용.sql</b>을 한 번 실행하면 쓸 수 있습니다.'; }

  // ───────── 불러오기 ─────────
  const monthRange = ym => { const d = D.monthDays(ym); return [d[0], d[d.length - 1]]; };
  async function loadMonth(ym) {
    if (st.loaded[ym]) return true;
    const [a, b] = monthRange(ym);
    const { data, error } = await sb.from('facility_daily_records').select('*').eq('company_id', companyId).gte('record_date', a).lte('record_date', b);
    if (error) { if (missing(error)) { st.ready = false; notice(true); } else alert('기록을 불러오지 못했습니다: ' + error.message); return false; }
    st.records = st.records.filter(r => !String(r.record_date).startsWith(ym)).concat(data || []);
    st.loaded[ym] = true;
    return true;
  }
  async function load(force) {
    if (typeof sb === 'undefined' || !companyId) return;
    if (!force && st.company === companyId && st.ready !== null) return render();
    const cid = companyId, my = ++st.seq;
    if (st.company !== cid) { st.selected = null; }
    st.company = cid; st.loaded = {}; st.records = [];
    if (!st.date) st.date = addDay(today(), 0);
    if (!st.ym) st.ym = st.date.slice(0, 7);
    const [r, e] = await Promise.all([
      sb.from('recipients').select('*').eq('company_id', cid).eq('care_setting', '시설').order('name'),
      sb.from('resident_events').select('*').eq('company_id', cid).order('start_at', { ascending: false }).limit(2000)
    ]);
    if (my !== st.seq || cid !== companyId) return;
    if (r.error || e.error) { st.ready = false; notice(missing(r.error || e.error)); if (!missing(r.error || e.error)) alert('불러오지 못했습니다: ' + (r.error || e.error).message); return render(); }
    st.residents = r.data || []; st.events = e.data || [];
    st.ready = true; notice(false);
    const months = [...new Set([st.date.slice(0, 7), st.ym, addDay(today(), -1).slice(0, 7)])];
    for (const m of months) { if (!(await loadMonth(m))) return render(); if (my !== st.seq) return; }
    if (cid !== companyId) return;
    render();
  }
  window.renderDailyCare = () => load(st.company !== companyId);
  document.querySelector('.nav[data-view="dailycare"]')?.addEventListener('click', () => load(true));
  document.querySelector('.nav[data-view="facility"]')?.addEventListener('click', () => load(true));

  const recOf = (rid, d) => st.records.find(r => r.recipient_id === rid && String(r.record_date).slice(0, 10) === d);
  const inResidence = (r, d) => F.isResident({ ...r, status: r.discharge_date && r.discharge_date < d ? '종료' : '이용중' }, d);

  function render() { renderHint(); renderTabs(); if (st.tab === 'input') renderInput(); if (st.tab === 'matrix') renderMatrix(); if (st.tab === 'print') renderPrintForm(); }

  // 요양원 현황 화면의 안내 한 줄
  function renderHint() {
    const el = $('#fcDailyHint'); if (!el) return;
    if (st.ready !== true) { el.textContent = st.ready === false ? '급여기록지는 2단계 DB 적용 후 사용할 수 있습니다.' : ''; return; }
    const y = addDay(today(), -1), map = D.keyMap(st.records);
    const rows = st.residents.map(r => D.dayStatus(r, y, map, st.events, today()).status);
    const miss = rows.filter(s => s === 'missing').length, part = rows.filter(s => s === 'partial').length;
    el.innerHTML = `<b>어제(${y.slice(5)}) 급여기록지</b>: 미입력 <b style="color:${miss ? 'var(--bad)' : 'inherit'}">${miss}명</b> · 일부 빠짐 ${part}명 <button class="btn secondary" type="button" onclick="drGo('${y}')">기록지로</button>`;
  }
  window.drGo = (d, rid) => { st.date = d; st.tab = 'input'; if (rid) st.selected = rid; document.querySelector('.nav[data-view="dailycare"]').click(); };

  function renderTabs() {
    document.querySelectorAll('#drTabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === st.tab));
    $('#drInput').hidden = st.tab !== 'input'; $('#drMatrix').hidden = st.tab !== 'matrix'; $('#drPrint').hidden = st.tab !== 'print';
    $('#drDateBar').style.visibility = st.tab === 'input' ? 'visible' : 'hidden';
  }
  document.querySelectorAll('#drTabs button').forEach(b => b.onclick = () => { if (!leaveOk()) return; st.tab = b.dataset.tab; render(); });

  // ───────── 날짜별 입력 ─────────
  const leaveOk = () => !st.dirty || confirm('저장하지 않은 내용이 있습니다. 그래도 이동할까요?');
  async function setDate(d) { if (!d || !leaveOk()) { $('#drDate').value = st.date; return; } if (d > today()) { alert('앞으로의 날짜는 기록할 수 없습니다.'); $('#drDate').value = st.date; return; } st.date = d; st.dirty = false; await loadMonth(d.slice(0, 7)); renderInput(); }
  $('#drDate').onchange = e => setDate(e.target.value);
  $('#drPrev').onclick = () => setDate(addDay(st.date, -1));
  $('#drNext').onclick = () => setDate(addDay(st.date, 1));

  function todaysResidents() { return st.residents.filter(r => inResidence(r, st.date)); }
  function renderInput() {
    $('#drDate').value = st.date || '';
    if (st.ready !== true) { $('#drList').innerHTML = `<div class="muted">${st.ready === false ? '데이터베이스 준비 후 사용할 수 있습니다.' : '불러오는 중…'}</div>`; $('#drForm').hidden = true; $('#drEmpty').hidden = false; return; }
    const map = D.keyMap(st.records), list = todaysResidents();
    $('#drList').innerHTML = list.length ? list.map(r => { const s = D.dayStatus(r, st.date, map, st.events, today()), y = SYM[s.status]; return `<button type="button" class="scItem${r.id === st.selected ? ' on' : ''}" onclick="drPick('${r.id}')"><b>${esc(r.name)}</b> <span class="muted" style="display:inline">${esc(r.room || '')}</span><span class="muted">${y ? `<b style="color:var(--${y[1] || 'muted'})">${y[0]} ${y[2]}</b>` : ''}${s.why ? ' · ' + esc(s.why.join(', ')) : ''}</span></button>`; }).join('') : '<div class="muted">이 날 입소 중인 분이 없습니다. [입소자 관리카드]에서 입소 등록을 해 주세요.</div>';
    if (st.selected && !list.some(r => r.id === st.selected)) st.selected = null;
    $('#drEmpty').hidden = !!st.selected; $('#drForm').hidden = !st.selected;
    if (st.selected) fillForm();
  }
  window.drPick = id => { if (id !== st.selected && !leaveOk()) return; st.selected = id; st.dirty = false; renderInput(); };

  const CHECKS = { drPersonal: 'personal_care', drBath: 'bath', drRepos: 'reposition', drDiaper: 'diaper', drMobility: 'mobility', drWalk: 'walk', drOuting: 'outing', drCogSup: 'cognitive_support', drComm: 'communication', drEmerg: 'emergency', drMed: 'medication_given', drSix: 'medication_six_rights', drFunc: 'function_training', drCogTr: 'cognitive_training', drTherapy: 'therapy' };
  const TEXTS = { drBathNote: 'bath_note', drPNote: 'physical_note', drCNote: 'cognitive_note', drHNote: 'health_note', drFNote: 'function_note', drProg: 'program_name', drInout: 'inout_note' };
  const NUMS = { drUrine: 'urine_count', drStool: 'stool_count', drBpS: 'bp_systolic', drBpD: 'bp_diastolic', drTemp: 'temperature', drHMin: 'health_minutes', drNMin: 'nursing_minutes' };
  const MEALS = { Mb: 'meal_breakfast', Ml: 'meal_lunch', Md: 'meal_dinner' };
  const sameArr = (a, b) => JSON.stringify(a || []) === JSON.stringify(b || []);

  function setValues(v) {
    Object.entries(CHECKS).forEach(([id, k]) => $('#' + id).checked = !!v[k]);
    Object.entries(TEXTS).forEach(([id, k]) => $('#' + id).value = v[k] ?? '');
    Object.entries(NUMS).forEach(([id, k]) => $('#' + id).value = v[k] ?? '');
    Object.entries(MEALS).forEach(([p, k]) => { const m = D.splitMeal(v[k]); $(`#dr${p}T`).value = m.type; $(`#dr${p}A`).value = m.amount; });
    const pw = v.physical_writers || [];
    ['PW', 'CW', 'FW'].forEach(p => [1, 2, 3].forEach(i => { $(`#dr${p}${i}`).innerHTML = empOpts(null); }));
    const put = (p, ids) => [1, 2, 3].forEach(i => $(`#dr${p}${i}`).value = ids[i - 1] || '');
    put('PW', pw);
    const cw = v.cognitive_writers || [], fw = v.function_writers || [];
    $('#drCWSame').checked = !cw.length || sameArr(cw, pw); put('CW', cw);
    $('#drFWSame').checked = !fw.length || sameArr(fw, pw); put('FW', fw);
    $('#drNurse').innerHTML = empOpts(v.nurse_id || null);
    syncSame();
  }
  function syncSame() { $('#drCWSel').style.display = $('#drCWSame').checked ? 'none' : ''; $('#drFWSel').style.display = $('#drFWSame').checked ? 'none' : ''; }
  $('#drCWSame').onchange = syncSame; $('#drFWSame').onchange = syncSame;

  function fillForm() {
    const r = st.residents.find(x => x.id === st.selected), rec = recOf(r.id, st.date);
    $('#drTitle').textContent = `${r.name} · ${st.date} (${D.weekday(st.date)})`;
    const away = D.awayAllDay(st.events, r.id, st.date);
    $('#drSub').textContent = `${r.care_grade || '등급 미입력'} · ${r.room || '호실 미입력'}${rec ? ' · 저장된 기록' : ' · 아직 기록 없음'}${away ? ' · 하루 종일 외박·입원 중인 날' : ''}`;
    $('#drDel').hidden = !rec || !['owner', 'admin', 'reviewer'].includes(role);
    if (!st.dirty) {
      setValues(rec || {});
      if (!rec) { const auto = D.autoInout(st.events, r.id, st.date); if (auto) $('#drInout').value = auto; }
    }
    $('#drMsg').textContent = '';
  }
  $('#drForm').addEventListener('input', () => { st.dirty = true; });
  $('#drForm').addEventListener('change', () => { st.dirty = true; });
  $('#drMed').addEventListener('change', () => { if (!$('#drMed').checked) $('#drSix').checked = false; });
  $('#drSix').addEventListener('change', () => { if ($('#drSix').checked) $('#drMed').checked = true; });
  $('#drInoutAuto').onclick = () => { const a = D.autoInout(st.events, st.selected, st.date); $('#drInout').value = a; st.dirty = true; $('#drMsg').textContent = a ? '' : '이 날 외출·외박·입원 기록이 없습니다. [입소자 관리카드]에서 먼저 기록해 주세요.'; };

  $('#drCopy').onclick = async () => {
    const prevDate = addDay(st.date, -1);
    if (!(await loadMonth(prevDate.slice(0, 7)))) return;
    const prev = recOf(st.selected, prevDate);
    if (!prev) return ($('#drMsg').textContent = '전날 기록이 없습니다.');
    const cur = collect(true);
    setValues({ ...cur, ...D.copyFrom(prev) });
    st.dirty = true;
    $('#drMsg').textContent = '전날의 체크 항목·식사·작성자를 불러왔습니다. 혈압·체온·횟수·특이사항은 오늘 실제 내용으로 꼭 입력해 주세요.';
  };

  function collect(raw) {
    const row = {};
    Object.entries(CHECKS).forEach(([id, k]) => row[k] = $('#' + id).checked);
    Object.entries(TEXTS).forEach(([id, k]) => { const v = $('#' + id).value.trim(); row[k] = v || null; });
    Object.entries(NUMS).forEach(([id, k]) => { const v = $('#' + id).value.trim(); row[k] = v === '' ? null : Number(v); });
    Object.entries(MEALS).forEach(([p, k]) => row[k] = D.joinMeal($(`#dr${p}T`).value, $(`#dr${p}A`).value));
    const pick = p => [...new Set([1, 2, 3].map(i => $(`#dr${p}${i}`).value).filter(Boolean))];
    row.physical_writers = pick('PW');
    row.cognitive_writers = $('#drCWSame').checked ? [...row.physical_writers] : pick('CW');
    row.function_writers = $('#drFWSame').checked ? [...row.physical_writers] : pick('FW');
    row.nurse_id = $('#drNurse').value || null;
    if (!raw && !row.medication_given) row.medication_six_rights = false;
    return row;
  }
  function check(row) {
    if (RRN.test(Object.values(row).filter(v => typeof v === 'string').join(' '))) return '주민등록번호로 보이는 값이 있습니다. 지워 주세요.';
    if (row.bp_systolic != null && row.bp_diastolic != null && row.bp_diastolic >= row.bp_systolic) return '혈압의 이완기 값이 수축기보다 큽니다. 순서를 확인해 주세요.';
    for (const [k, lo, hi, label] of [['bp_systolic', 40, 260, '수축기 혈압'], ['bp_diastolic', 20, 180, '이완기 혈압'], ['temperature', 30, 43, '체온'], ['urine_count', 0, 60, '배뇨 횟수'], ['stool_count', 0, 60, '배변 횟수'], ['health_minutes', 0, 600, '건강관리 시간'], ['nursing_minutes', 0, 600, '간호관리 시간']])
      if (row[k] != null && (Number.isNaN(row[k]) || row[k] < lo || row[k] > hi)) return `${label} 값을 확인해 주세요 (${lo}~${hi}).`;
    if (row.medication_six_rights && !row.medication_given) return '투약 6원칙은 투약한 날만 체크합니다.';
    return null;
  }
  async function save(next) {
    const row = collect(), bad = check(row);
    if (bad) return ($('#drMsg').textContent = bad);
    const rec = recOf(st.selected, st.date);
    $('#drSave').disabled = $('#drSaveNext').disabled = true; $('#drMsg').textContent = '저장 중…';
    const q = rec ? sb.from('facility_daily_records').update(row).eq('id', rec.id).eq('company_id', companyId).select('*')
      : sb.from('facility_daily_records').insert({ ...row, company_id: companyId, recipient_id: st.selected, record_date: st.date }).select('*');
    const { data, error } = await q;
    $('#drSave').disabled = $('#drSaveNext').disabled = false;
    if (error) return ($('#drMsg').textContent = /duplicate|once/.test(error.message) ? '다른 분이 방금 같은 날 기록을 저장했습니다. 새로고침 후 다시 확인해 주세요.' : '저장하지 못했습니다: ' + error.message);
    if (!data?.length) return ($('#drMsg').textContent = '저장 권한이 없습니다.');
    st.records = st.records.filter(r => r.id !== data[0].id).concat(data);
    st.dirty = false;
    const why = D.missingParts(data[0]);
    if (next) {
      const list = todaysResidents(), i = list.findIndex(r => r.id === st.selected), map = D.keyMap(st.records);
      const after = list.slice(i + 1).concat(list.slice(0, i)).find(r => ['missing', 'partial'].includes(D.dayStatus(r, st.date, map, st.events, today()).status));
      if (after) st.selected = after.id;
      renderInput(); renderHint();
      $('#drMsg').textContent = after ? '저장했습니다. 다음 분으로 넘어왔습니다.' : '저장했습니다. 이 날 남은 미입력이 없습니다.';
      return;
    }
    renderInput(); renderHint();
    $('#drMsg').textContent = why.length ? `저장했습니다. 아직 빠진 것: ${why.join(', ')}` : '저장했습니다.';
  }
  $('#drSave').onclick = () => save(false);
  $('#drSaveNext').onclick = () => save(true);
  $('#drDel').onclick = async () => {
    const rec = recOf(st.selected, st.date);
    if (!rec || !confirm(`${st.date} 기록을 삭제할까요? 되돌릴 수 없습니다.`)) return;
    const { data, error } = await sb.from('facility_daily_records').delete().eq('id', rec.id).eq('company_id', companyId).select('id');
    if (error) return alert('삭제하지 못했습니다: ' + error.message);
    if (!data?.length) return alert('삭제 권한이 없습니다.');
    st.records = st.records.filter(r => r.id !== rec.id); st.dirty = false;
    renderInput(); renderHint();
  };

  // ───────── 미입력 현황 ─────────
  $('#drYm').onchange = async e => { if (!/^\d{4}-\d{2}$/.test(e.target.value)) return; st.ym = e.target.value; await loadMonth(st.ym); renderMatrix(); };
  function renderMatrix() {
    $('#drYm').value = st.ym;
    if (st.ready !== true) { $('#drMx').innerHTML = ''; $('#drMxSum').innerHTML = '<div class="muted">데이터베이스 준비 후 사용할 수 있습니다.</div>'; return; }
    const days = D.monthDays(st.ym), rows = D.monthMatrix(st.residents, st.records, st.events, st.ym, today());
    const tot = k => rows.reduce((t, r) => t + r[k], 0);
    $('#drMxSum').innerHTML = rows.length ? `<span class="chip bad">미입력 ${tot('missing')}건</span><span class="chip warn">일부 빠짐 ${tot('partial')}건</span><span class="chip ok">입력완료 ${tot('done')}건</span><span class="chip">외박·입원 ${tot('away')}일</span>` : '<div class="muted">이 달에 입소 기간이 있는 분이 없습니다.</div>';
    if (!rows.length) { $('#drMx').innerHTML = ''; return; }
    const head = `<tr><th>입소자</th>${days.map(d => `<th class="${['일', '토'].includes(D.weekday(d)) ? 'we' : ''}">${+d.slice(8)}<br>${D.weekday(d)}</th>`).join('')}<th>미입력</th><th>빠짐</th></tr>`;
    $('#drMx').innerHTML = head + rows.map(row => `<tr><td class="nm"><b>${esc(row.resident.name)}</b> <span class="muted">${esc(row.resident.room || '')}</span></td>${row.cells.map(c => { const y = SYM[c.status]; return y ? `<td class="c ${y[1]}" title="${esc(c.date + ' ' + y[2] + (c.why ? ': ' + c.why.join(', ') : ''))}" onclick="drGo('${c.date}','${row.resident.id}')">${y[0]}</td>` : '<td></td>'; }).join('')}<td><b style="color:${row.missing ? 'var(--bad)' : 'inherit'}">${row.missing}</b></td><td>${row.partial}</td></tr>`).join('');
  }

  // ───────── 출력 ─────────
  const coKey = () => 'dh-facility-print-' + companyId;
  function renderPrintForm() {
    if (st.ready !== true) { $('#drPMsg').textContent = '데이터베이스 준비 후 사용할 수 있습니다.'; return; }
    const cur = $('#drPWho').value;
    $('#drPWho').innerHTML = st.residents.map(r => `<option value="${r.id}"${r.id === cur ? ' selected' : ''}>${esc(r.name)}${r.room ? ' · ' + esc(r.room) : ''}${r.discharge_date ? ' (퇴소)' : ''}</option>`).join('');
    if (!$('#drPYm').value) $('#drPYm').value = st.ym;
    const saved = store.get(coKey());
    if (!$('#drPCode').value) $('#drPCode').value = saved.code || (companies.find(c => c.id === companyId) || {}).institution_code || '';
    $('#drPCond').innerHTML = [...D.CONDITIONS, ['매트리스', '방석', '쿠션']].map(list => `<div>${list.map(c => `<label class="drCb"><input type="checkbox" value="${esc(c)}"> ${esc(c)}</label>`).join('')}</div>`).join('');
    $('#drPMsg').textContent = '';
  }
  $('#drPWho').addEventListener('change', () => { $('#drPCond').querySelectorAll('input').forEach(i => i.checked = false); $('#drPBedsore').value = ''; });
  $('#drPrintBtn').onclick = async () => {
    const r = st.residents.find(x => x.id === $('#drPWho').value), ym = $('#drPYm').value;
    if (!r || !/^\d{4}-\d{2}$/.test(ym)) return ($('#drPMsg').textContent = '입소자와 월을 골라 주세요.');
    if (!(await loadMonth(ym))) return;
    const recs = st.records.filter(x => x.recipient_id === r.id && String(x.record_date).startsWith(ym)).sort((a, b) => String(a.record_date).localeCompare(String(b.record_date)));
    if (!recs.length) return ($('#drPMsg').textContent = '이 달에 저장된 기록이 없습니다.');
    store.set(coKey(), { code: $('#drPCode').value.trim() });
    const co = companies.find(c => c.id === companyId) || {};
    const birth = r.birth_date ? String(r.birth_date).slice(2, 4) + String(r.birth_date).slice(5, 7) + String(r.birth_date).slice(8, 10) : '';
    const html = D.buildPrint({ ym, resident: r, records: recs, nameOf: empName, facilityName: co.name || '', facilityCode: $('#drPCode').value.trim(), birthText: birth, bedsore: $('#drPBedsore').value.trim(), conditions: [...$('#drPCond').querySelectorAll('input:checked')].map(i => i.value) });
    const w = window.open('', '_blank');
    if (!w) return ($('#drPMsg').textContent = '팝업이 막혀 있습니다. 브라우저 주소창 오른쪽에서 팝업을 허용해 주세요.');
    w.document.open(); w.document.write(html); w.document.close();
    setTimeout(() => { try { w.focus(); w.print(); } catch { /* 사용자가 직접 인쇄 */ } }, 400);
    const map = D.keyMap(st.records), gaps = D.monthDays(ym).filter(d => ['missing', 'partial'].includes(D.dayStatus(r, d, map, st.events, today()).status)).length;
    $('#drPMsg').textContent = gaps ? `출력했습니다. 이 달에 미입력·일부 빠진 날이 ${gaps}일 있습니다. [미입력 현황]을 확인해 주세요.` : '출력했습니다.';
  };

  load();
})();
