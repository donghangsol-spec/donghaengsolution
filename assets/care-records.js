// 요양원 5단계: 간호·재활·프로그램·상담 기록 — 양식 목록, 작성 상태, 인쇄
// scope: facility(기관 단위) / resident(입소자 한 분) / group(여러 분 함께)
// 진단명·약 이름·주민등록번호는 적지 않습니다.
(function (root) {
  'use strict';
  const pad = n => String(n).padStart(2, '0');
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const CATS = ['간호', '재활', '프로그램·상담'];
  const FREQ = { daily: '매일', weekly: '매주', monthly: '매월', event: '있을 때마다' };
  const SCOPE = { facility: '기관 전체', resident: '입소자별', group: '여러 분 함께' };
  const T = [
    // 간호
    { key: 'nursing_daily', cat: '간호', name: '간호일지', scope: 'facility', freq: 'daily', fields: [
      { key: 'shift', label: '근무 간호(조무)사', type: 'text' }, { key: 'overall', label: '입소자 전반 상태', type: 'textarea' },
      { key: 'watch', label: '관찰이 필요한 분(이니셜·호실)과 내용', type: 'textarea', ph: '진단명·약 이름은 적지 마세요' },
      { key: 'treatment', label: '처치·간호 내용', type: 'textarea' }, { key: 'handover', label: '인계사항', type: 'textarea' }] },
    { key: 'med_check', cat: '간호', name: '투약 확인', scope: 'resident', freq: 'event', kind: 'check', items: [
      ['morning', '아침 투약'], ['noon', '점심 투약'], ['evening', '저녁 투약'], ['night', '취침 전 투약'], ['six', '투약 6원칙 확인(대상자·약·용량·경로·시간·기록)']],
      fields: [{ key: 'refuse', label: '거부·특이 반응', type: 'text' }] },
    { key: 'ulcer_obs', cat: '간호', name: '욕창 관찰기록', scope: 'resident', freq: 'event', fields: [
      { key: 'site', label: '부위', type: 'select', options: ['천골(엉치)', '엉덩이', '발뒤꿈치', '등·어깨뼈', '팔꿈치', '귀', '기타'] },
      { key: 'stage', label: '단계', type: 'select', options: ['1단계', '2단계', '3단계', '4단계', '판정 불가', '심부조직손상 의심'] },
      { key: 'size', label: '크기(가로×세로 cm)', type: 'text', ph: '예: 2×3' }, { key: 'change', label: '지난번과 비교', type: 'select', options: ['처음 발견', '호전', '변화 없음', '악화', '치유'] },
      { key: 'care', label: '처치 내용', type: 'textarea' }, { key: 'device', label: '욕창방지 도구', type: 'select', options: ['매트리스', '방석', '쿠션', '여러 가지', '없음'] }] },
    { key: 'fall_check', cat: '간호', name: '낙상예방 점검', scope: 'resident', freq: 'monthly', kind: 'check', items: [
      ['rail', '침대 난간·높이 적절'], ['floor', '바닥 미끄럼·물기 없음'], ['call', '호출벨이 손 닿는 곳에 있음'], ['aid', '보행보조기 상태 양호'],
      ['light', '야간 조명 확보'], ['shoes', '미끄럼 방지 신발 착용']], fields: [{ key: 'risk', label: '낙상 위험 정도', type: 'select', options: ['낮음', '보통', '높음'] }, { key: 'fell', label: '이번 달 낙상', type: 'select', options: ['없음', '있음(응급상황 기록에 작성)'] }] },
    { key: 'hospital', cat: '간호', name: '입원·외래 기록', scope: 'resident', freq: 'event', fields: [
      { key: 'type', label: '구분', type: 'select', options: ['외래', '입원', '퇴원', '응급실'] }, { key: 'place', label: '병원·진료과', type: 'text' },
      { key: 'companion', label: '동행자', type: 'text' }, { key: 'result', label: '진료 결과·지시사항', type: 'textarea', ph: '진단명은 적지 마세요' },
      { key: 'next', label: '다음 진료일', type: 'date' }, { key: 'guardian', label: '보호자 안내', type: 'select', options: ['안내함', '안내 전'] }] },
    { key: 'emergency', cat: '간호', name: '응급상황 기록', scope: 'resident', freq: 'event', fields: [
      { key: 'type', label: '상황', type: 'select', options: ['낙상', '의식저하', '호흡곤란', '질식', '고열', '경련', '기타'] }, { key: 'detail', label: '발생 상황', type: 'textarea' },
      { key: 'action', label: '응급조치', type: 'textarea' }, { key: 'transfer', label: '이송', type: 'select', options: ['이송 없음', '119 이송', '시설 차량 이송', '보호자 이송'] },
      { key: 'guardian_time', label: '보호자 연락 시각', type: 'text', ph: '예: 14:20' }, { key: 'result', label: '결과·후속 조치', type: 'textarea' }] },
    // 재활
    { key: 'pt_log', cat: '재활', name: '물리치료 일지', scope: 'resident', freq: 'event', fields: [
      { key: 'kind', label: '치료 종류', type: 'select', options: ['운동치료', '온열치료', '전기치료', '관절가동범위 운동', '보행훈련', '기타'] },
      { key: 'minutes', label: '시간(분)', type: 'number' }, { key: 'content', label: '내용', type: 'textarea' }, { key: 'reaction', label: '반응·변화', type: 'text' }] },
    { key: 'ot_log', cat: '재활', name: '작업치료 일지', scope: 'resident', freq: 'event', fields: [
      { key: 'kind', label: '훈련 종류', type: 'select', options: ['일상생활동작(식사·옷입기)', '소근육 훈련', '인지 작업', '기타'] },
      { key: 'minutes', label: '시간(분)', type: 'number' }, { key: 'content', label: '내용', type: 'textarea' }, { key: 'reaction', label: '반응·변화', type: 'text' }] },
    { key: 'function_training', cat: '재활', name: '기능회복훈련 일지', scope: 'group', freq: 'event', link: 'function', fields: [
      { key: 'name', label: '훈련명', type: 'text', ph: '예: 의자 체조' }, { key: 'minutes', label: '시간(분)', type: 'number' },
      { key: 'leader', label: '진행자', type: 'text' }, { key: 'content', label: '내용', type: 'textarea' }, { key: 'reaction', label: '참여 반응·평가', type: 'textarea' }] },
    // 프로그램·상담
    { key: 'program_plan', cat: '프로그램·상담', name: '월별 프로그램 계획', scope: 'facility', freq: 'monthly', fields: [
      { key: 'goal', label: '이달 목표', type: 'text' }, { key: 'schedule', label: '일정표 (요일·시간·프로그램·담당)', type: 'textarea', ph: '예: 월 10:00 난타(김OO)\n화 14:00 회상요법(박OO)' },
      { key: 'special', label: '특별 행사', type: 'text' }] },
    { key: 'program_log', cat: '프로그램·상담', name: '프로그램 일지', scope: 'group', freq: 'event', link: 'program', fields: [
      { key: 'name', label: '프로그램명', type: 'text', ph: '예: 신체기능프로그램(난타)' }, { key: 'area', label: '영역', type: 'select', options: ['신체', '인지', '정서·여가', '사회적응'] },
      { key: 'minutes', label: '시간(분)', type: 'number' }, { key: 'leader', label: '진행자(외부강사 포함)', type: 'text' },
      { key: 'content', label: '진행 내용', type: 'textarea' }, { key: 'reaction', label: '참여 반응·평가', type: 'textarea' }] },
    { key: 'consult', cat: '프로그램·상담', name: '상담일지', scope: 'resident', freq: 'event', fields: [
      { key: 'who', label: '상담 대상', type: 'select', options: ['입소자', '보호자', '입소자·보호자'] }, { key: 'how', label: '방법', type: 'select', options: ['대면', '전화', '문자·메신저', '방문'] },
      { key: 'topic', label: '주제', type: 'text' }, { key: 'content', label: '상담 내용', type: 'textarea' }, { key: 'action', label: '조치·계획', type: 'textarea' }] },
    { key: 'case_record', cat: '프로그램·상담', name: '사례관리 기록', scope: 'resident', freq: 'event', fields: [
      { key: 'issue', label: '문제·욕구', type: 'textarea' }, { key: 'plan', label: '개입 계획', type: 'textarea' }, { key: 'progress', label: '경과', type: 'textarea' }, { key: 'next', label: '다음 점검일', type: 'date' }] }
  ];
  const byKey = Object.fromEntries(T.map(t => [t.key, t]));

  function dueStatus(t, records, today) {
    const mine = records.filter(r => r.template_key === t.key);
    const last = mine.map(r => String(r.record_date)).sort().pop() || null;
    const ym = today.slice(0, 7);
    if (t.scope === 'facility' && t.freq === 'daily') {
      const done = new Set(mine.map(r => String(r.record_date)).filter(d => d.startsWith(ym))), missing = [];
      for (let i = 1; i <= Number(today.slice(8)); i++) { const d = `${ym}-${pad(i)}`; if (!done.has(d)) missing.push(d); }
      return { status: !missing.length ? 'done' : missing.length === 1 && missing[0] === today ? 'soon' : 'missing', label: missing.length ? `이번 달 빠진 날 ${missing.length}일` : '이번 달 매일 작성', missing, last };
    }
    if (t.scope === 'facility' && t.freq === 'monthly') {
      const done = mine.some(r => String(r.record_date).startsWith(ym));
      return { status: done ? 'done' : 'missing', label: done ? '이번 달 작성함' : '이번 달 미작성', last };
    }
    const n = mine.filter(r => String(r.record_date).startsWith(ym)).length;
    return { status: 'event', label: `이번 달 ${n}건`, last };
  }

  // 입소자별 월 점검(낙상예방): 이번 달 안 한 입소자
  function residentsDue(t, records, residents, today) {
    if (t.scope !== 'resident' || t.freq !== 'monthly') return [];
    const ym = today.slice(0, 7), done = new Set(records.filter(r => r.template_key === t.key && String(r.record_date).startsWith(ym)).map(r => r.recipient_id));
    return residents.filter(r => !done.has(r.id));
  }

  const RRN = /\d{6}\s*-?\s*[1-8]\d{6}/;
  function validate(t, rec) {
    const d = rec.data || {}, text = [...Object.values(d.fields || {}), d.memo].filter(v => typeof v === 'string').join(' ');
    if (RRN.test(text)) return '주민등록번호로 보이는 값이 있습니다. 지워 주세요.';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(rec.record_date || '')) return '날짜를 넣어 주세요.';
    if (rec.record_time && !/^\d{2}:\d{2}$/.test(rec.record_time)) return '시각을 확인해 주세요.';
    if (t.scope === 'resident' && !rec.recipient_id) return '입소자를 골라 주세요.';
    if (t.scope === 'group' && !(rec.participants || []).length) return '참여한 입소자를 골라 주세요.';
    const hasItems = Object.values(d.items || {}).some(Boolean), hasFields = Object.values(d.fields || {}).some(v => v !== '' && v != null);
    if (!hasItems && !hasFields && !d.memo) return '내용을 입력해 주세요.';
    return null;
  }

  // 프로그램·기능훈련 일지 → 급여기록지에 반영할 값
  function dailyPatch(t, rec, existing) {
    if (!t.link) return null;
    const name = String(rec.data?.fields?.name || '').trim();
    const patch = {};
    if (t.link === 'program' && name) {
      const cur = String(existing?.program_name || '');
      patch.program_name = cur && !cur.split(', ').includes(name) ? `${cur}, ${name}`.slice(0, 100) : (cur || name).slice(0, 100);
      const area = rec.data?.fields?.area;
      if (area === '신체') patch.function_training = true;
      if (area === '인지') patch.cognitive_training = true;
    }
    if (t.link === 'function') patch.function_training = true;
    return Object.keys(patch).length ? patch : null;
  }

  // ───────── 인쇄 ─────────
  const CSS = `@page{size:A4;margin:12mm}*{box-sizing:border-box}body{font-family:'Malgun Gothic','Apple SD Gothic Neo','Noto Sans KR',sans-serif;color:#111;margin:0;font-size:10pt}
h1{text-align:center;font-size:17pt;margin:4px 0}.sub{text-align:center;font-size:9pt;margin-bottom:8px}.rec{break-inside:avoid;margin-bottom:10px}
table{width:100%;border-collapse:collapse;table-layout:fixed}td,th{border:1px solid #333;padding:4px 5px;vertical-align:top;word-break:keep-all;overflow-wrap:anywhere}th{background:#f3f4f6;font-weight:600;width:22%;text-align:left}
.pre{white-space:pre-wrap}.sig{display:grid;grid-template-columns:repeat(3,1fr);margin:0 0 8px auto;width:60%}.sig div{border:1px solid #333;text-align:center;font-size:9pt}.sig div span{display:block;height:30px}`;
  const mark = v => v === 'O' ? '○' : v === 'X' ? '✕' : v === 'NA' ? '-' : '';
  function recordBlock(t, r, nameOf, residentName) {
    const d = r.data || {};
    const head = `<tr><th>일자</th><td>${esc(r.record_date)}${r.record_time ? ' ' + esc(r.record_time) : ''}</td></tr>`
      + (t.scope === 'resident' ? `<tr><th>입소자</th><td>${esc(residentName(r.recipient_id))}</td></tr>` : '')
      + (t.scope === 'group' ? `<tr><th>참여자 (${(r.participants || []).length}명)</th><td>${esc((r.participants || []).map(residentName).join(', '))}</td></tr>` : '');
    const items = (t.items || []).map(([k, l]) => `<tr><th>${esc(l)}</th><td>${mark(d.items?.[k])}</td></tr>`).join('');
    const fields = (t.fields || []).map(f => `<tr><th>${esc(f.label)}</th><td class="pre">${esc(d.fields?.[f.key] ?? '')}</td></tr>`).join('');
    return `<div class="rec"><table>${head}${items}${fields}${d.memo ? `<tr><th>비고</th><td class="pre">${esc(d.memo)}</td></tr>` : ''}<tr><th>작성자</th><td>${esc(nameOf(r.writer_id))} (서명)</td></tr></table></div>`;
  }
  function buildPrint(o) {
    const list = o.records.slice().sort((a, b) => String(a.record_date).localeCompare(String(b.record_date)) || String(a.record_time || '').localeCompare(String(b.record_time || '')));
    const body = list.length ? list.map(r => recordBlock(o.template, r, o.nameOf, o.residentName)).join('') : '<p>기록 없음</p>';
    return `<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><title>${esc(o.template.name)} ${esc(o.period)}</title><style>${CSS}</style></head><body><h1>${esc(o.template.name)}</h1><div class="sub">${esc(o.facilityName || '')} · ${esc(o.period)}${o.residentFilter ? ' · ' + esc(o.residentFilter) : ''}</div><div class="sig"><div>담당<span></span></div><div>간호·사무국장<span></span></div><div>시설장<span></span></div></div>${body}</body></html>`;
  }

  root.DHCareRecords = { TEMPLATES: T, CATS, FREQ, SCOPE, byKey, dueStatus, residentsDue, validate, dailyPatch, buildPrint };
})(typeof globalThis !== 'undefined' ? globalThis : this);
