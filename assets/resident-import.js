// 요양원 7단계: 입소자 엑셀 일괄 등록 (브라우저 안에서만 파일을 읽고, 미리보기 후 정상 행만 저장)
// 주민등록번호 열은 읽지 않고, 다른 칸에서 주민번호 모양이 보이면 그 행은 등록하지 않습니다.
(function (root) {
  'use strict';
  const MAX_ROWS = 500;
  const COLUMNS = [
    { key: 'name', title: '이름(필수)', aliases: ['이름', '성명', '수급자명', '입소자명', '수급자', '입소자', '어르신', 'name'] },
    { key: 'birth_date', title: '생년월일', aliases: ['생년월일', '생일', 'birth_date'] },
    { key: 'gender', title: '성별', aliases: ['성별', 'gender'] },
    { key: 'care_grade', title: '장기요양등급', aliases: ['장기요양등급', '등급', '인정등급', '요양등급', 'care_grade'] },
    { key: 'recognition_no', title: '장기요양인정번호', aliases: ['장기요양인정번호', '인정번호', '장기요양관리번호', 'recognition_no'] },
    { key: 'copay_rate', title: '본인부담률', aliases: ['본인부담률', '부담률', '본인부담', '본인부담구분', '감경구분', 'copay_rate'] },
    { key: 'recognition_start', title: '인정유효기간 시작', aliases: ['인정유효기간시작', '유효기간시작', '인정시작일', '인정개시일', 'recognition_start'] },
    { key: 'recognition_end', title: '인정유효기간 끝', aliases: ['인정유효기간끝', '인정유효기간종료', '유효기간종료', '유효기간끝', '인정종료일', '인정만료일', 'recognition_end'] },
    { key: 'recognition_period', title: '인정유효기간', aliases: ['인정유효기간', '유효기간', '인정기간'] , hidden: true },
    { key: 'admission_date', title: '입소일(필수)', aliases: ['입소일', '입소일자', '입소년월일', '계약일', 'admission_date'] },
    { key: 'discharge_date', title: '퇴소일', aliases: ['퇴소일', '퇴소일자', 'discharge_date'] },
    { key: 'admission_type', title: '입소구분', aliases: ['입소구분', '입소유형', '구분', 'admission_type'] },
    { key: 'room', title: '호실', aliases: ['호실', '침실', '생활실', '방', 'room'] },
    { key: 'guardian_name', title: '보호자 이름', aliases: ['보호자', '보호자명', '보호자성명', '입소의뢰인', 'guardian_name'] },
    { key: 'guardian_relation', title: '보호자 관계', aliases: ['관계', '보호자관계', '수급자와의관계', 'guardian_relation'] },
    { key: 'guardian_phone', title: '보호자 연락처', aliases: ['보호자연락처', '보호자전화', '보호자휴대폰', '연락처', '휴대폰', 'guardian_phone'] }
  ];
  const RRN_HEADERS = ['주민등록번호', '주민번호', '외국인등록번호', 'rrn'];
  const TEMPLATE_HEADER = COLUMNS.filter(c => !c.hidden).map(c => c.title);
  const ADMISSION_TYPES = ['일반', '치매전담실', '치매전담형', '단기', '기타'];
  const norm = v => String(v ?? '').replace(/\(.*?\)|（.*?）|\[.*?\]/g, '').replace(/[\s*※:·_-]/g, '').toLowerCase();
  const clean = v => (v === null || v === undefined ? '' : String(v).trim());
  const pad = n => String(n).padStart(2, '0');

  function isRrn(v) {
    const t = clean(v);
    if (/\d{6}\s*-?\s*[1-8]\d{6}/.test(t)) return true;
    if (typeof v === 'number' && Number.isInteger(v) && v >= 1e9 && v < 1e13) return /^\d{6}[1-8]\d{6}$/.test(String(v).padStart(13, '0'));
    return false;
  }

  function toDate(v) {
    if (v === '' || v == null) return '';
    if (typeof v === 'number' && v > 20000 && v < 80000) { const d = new Date(Date.UTC(1899, 11, 30) + v * 86400000); return d.toISOString().slice(0, 10); }
    const t = clean(v);
    let m = t.match(/^(\d{4})[.\-/년\s]+(\d{1,2})[.\-/월\s]+(\d{1,2})/);
    if (!m) m = t.match(/^(\d{4})(\d{2})(\d{2})$/);
    if (!m) return null;
    const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
    const dt = new Date(Date.UTC(y, mo - 1, d));
    return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d && y >= 1900 && y <= 2100 ? `${y}-${pad(mo)}-${pad(d)}` : null;
  }

  function toGrade(v) {
    const t = clean(v).replace(/\s/g, '');
    if (!t) return '';
    if (/인지/.test(t)) return '인지지원등급';
    if (/등급외/.test(t)) return '등급외';
    const m = t.match(/^([1-5])(등급)?$/);
    return m ? `${m[1]}등급` : null;
  }

  function toCopay(v) {
    if (v === '' || v == null) return '';
    if (typeof v === 'number') { const n = v > 0 && v < 1 ? Math.round(v * 100) : v; return [0, 8, 12, 15, 20, 6, 9].includes(n) ? n : null; }
    const t = clean(v).replace(/\s/g, '');
    if (/기초|생계|면제/.test(t)) return 0;
    if (/의료급여|60/.test(t)) return 8;
    if (/40/.test(t)) return 12;
    if (/일반/.test(t)) return 20;
    const m = t.match(/^(\d{1,2})%?$/);
    return m && [0, 8, 12, 15, 20, 6, 9].includes(Number(m[1])) ? Number(m[1]) : null;
  }

  function toGender(v) { const t = clean(v); if (!t) return ''; if (/^(남|남자|m|male)$/i.test(t)) return '남'; if (/^(여|여자|f|female)$/i.test(t)) return '여'; return null; }

  function findHeader(aoa) {
    for (let i = 0; i < Math.min(aoa.length, 15); i++) {
      const row = aoa[i] || [], map = {}, rrnCols = [];
      row.forEach((h, j) => {
        const n = norm(h);
        if (!n) return;
        if (RRN_HEADERS.some(a => n.includes(norm(a)))) { rrnCols.push(j); return; }
        const col = COLUMNS.find(c => c.aliases.some(a => norm(a) === n));
        if (col && map[col.key] === undefined) map[col.key] = j;
      });
      if (map.name !== undefined) return { index: i, map, rrnCols };
    }
    return null;
  }

  // existing: 이미 등록된 입소자 [{name, admission_date, recognition_no}]
  function parseSheet(aoa, opt = {}) {
    const h = findHeader(aoa);
    if (!h) return { headerFound: false, rows: [], error: '이름(성명·수급자명) 열을 찾지 못했습니다. 양식을 내려받아 첫 줄 제목을 맞춰 주세요.' };
    const existing = opt.existing || [], seen = new Set(), rows = [];
    const keyOf = r => r.recognition_no ? 'no:' + r.recognition_no : 'nm:' + r.name + '|' + r.admission_date;
    existing.forEach(e => { seen.add(keyOf(e)); if (e.recognition_no) seen.add('no:' + e.recognition_no); });
    const body = aoa.slice(h.index + 1);
    for (let i = 0; i < body.length && rows.length < MAX_ROWS; i++) {
      const raw = body[i] || [];
      const cells = raw.filter((_, j) => !h.rrnCols.includes(j));
      if (!cells.some(c => clean(c) !== '')) continue;
      const get = k => (h.map[k] === undefined ? '' : raw[h.map[k]]);
      const out = { line: h.index + i + 2, status: 'ok', notes: [], value: {} };
      if (raw.some((c, j) => !h.rrnCols.includes(j) && !(j === h.map.guardian_phone && typeof c === 'number') && isRrn(c))) { out.status = 'blocked'; out.notes.push('주민등록번호로 보이는 값이 있어 등록하지 않습니다'); rows.push(out); continue; }
      const v = out.value;
      v.name = clean(get('name')).slice(0, 50);
      if (!v.name) { out.status = 'error'; out.notes.push('이름이 없습니다'); }
      const dates = ['birth_date', 'admission_date', 'discharge_date', 'recognition_start', 'recognition_end'];
      dates.forEach(k => { const d = toDate(get(k)); if (d === null) { out.notes.push(`${COLUMNS.find(c => c.key === k).title} 날짜를 읽지 못해 비웠습니다`); v[k] = null; } else v[k] = d || null; });
      const period = clean(get('recognition_period'));
      if (period && (!v.recognition_start || !v.recognition_end)) {
        const ps = period.split(/\s*[~∼～]\s*|\s+-\s+/);
        if (ps.length === 2) { v.recognition_start = v.recognition_start || toDate(ps[0]) || null; v.recognition_end = v.recognition_end || toDate(ps[1]) || null; }
      }
      if (!v.admission_date && out.status === 'ok') { out.status = 'error'; out.notes.push('입소일이 없습니다'); }
      const g = toGrade(get('care_grade')); if (g === null) out.notes.push('등급을 읽지 못해 비웠습니다'); v.care_grade = g || null;
      const cp = toCopay(get('copay_rate')); if (cp === null) out.notes.push('본인부담률을 읽지 못해 20%로 넣었습니다'); v.copay_rate = cp === '' || cp === null ? 20 : cp;
      if ([15, 6, 9].includes(v.copay_rate)) out.notes.push(`본인부담률 ${v.copay_rate}%는 재가 기준입니다. 확인해 주세요`);
      const gd = toGender(get('gender')); v.gender = gd || null;
      v.recognition_no = clean(get('recognition_no')).replace(/\s/g, '').slice(0, 20) || null;
      const at = clean(get('admission_type')); v.admission_type = ADMISSION_TYPES.includes(at) ? at : /치매/.test(at) ? '치매전담실' : /단기/.test(at) ? '단기' : '일반';
      v.room = clean(get('room')).slice(0, 20) || null;
      v.guardian_name = clean(get('guardian_name')).slice(0, 50) || null;
      v.guardian_relation = clean(get('guardian_relation')).slice(0, 20) || null;
      v.guardian_phone = clean(get('guardian_phone')).slice(0, 30) || null;
      if (v.discharge_date && v.admission_date && v.discharge_date < v.admission_date) { out.notes.push('퇴소일이 입소일보다 앞서 비웠습니다'); v.discharge_date = null; }
      if (v.recognition_start && v.recognition_end && v.recognition_end < v.recognition_start) { out.notes.push('인정유효기간이 거꾸로라 비웠습니다'); v.recognition_start = v.recognition_end = null; }
      v.status = v.discharge_date && v.discharge_date < (opt.today || '9999-12-31') ? '종료' : '이용중';
      if (v.status === '종료') v.discharge_reason = '퇴소';
      if (out.status === 'ok') {
        const k = keyOf(v);
        if (seen.has(k) || (v.recognition_no && seen.has('no:' + v.recognition_no))) { out.status = 'dup'; out.notes.push('이미 등록되어 있어 건너뜁니다'); }
        else { seen.add(k); if (v.recognition_no) seen.add('no:' + v.recognition_no); }
      }
      rows.push(out);
    }
    return { headerFound: true, rows, truncated: body.length > MAX_ROWS };
  }

  function toInsert(row, companyId) {
    return { ...row.value, company_id: companyId, care_setting: '시설' };
  }

  const GUIDE = [['항목', '쓰는 법', '필수'], ['이름', '입소자 이름', '필수'], ['입소일', '2026-01-05 또는 2026.01.05', '필수'], ['장기요양등급', '1~5 또는 1등급, 인지지원등급', ''], ['본인부담률', '20, 12, 8, 0 또는 일반·감경40%·감경60%·기초', ''], ['인정유효기간', '시작·끝 칸 또는 "2025.01.01~2026.12.31" 한 칸', ''], ['입소구분', '일반, 치매전담실, 치매전담형, 단기, 기타', ''], ['주민등록번호', '적지 마세요. 있으면 그 행은 등록되지 않습니다', '금지']];

  root.DHResidentImport = { COLUMNS, TEMPLATE_HEADER, GUIDE, MAX_ROWS, isRrn, toDate, toGrade, toCopay, toGender, findHeader, parseSheet, toInsert };
})(typeof globalThis !== 'undefined' ? globalThis : this);
