// 공단 RFID 전송내역(엑셀) ↔ 일정 대조 — 화면 없이 테스트 가능
(function (root) {
  'use strict';
  const FIELDS = [
    ['date', '제공일자', ['서비스일자', '급여제공일자', '제공일자', '급여제공일', '서비스일', '일자', '날짜']],
    ['name', '수급자명', ['수급자명', '수급자성명', '수급자', '성명']],
    ['recno', '인정번호', ['장기요양인정번호', '인정번호']],
    ['worker', '요양보호사', ['요양보호사명', '요양보호사', '종사자명', '종사자', '제공자', '직원명']],
    ['type', '급여종류', ['급여종류', '서비스종류', '급여유형', '서비스']],
    ['start', '시작시간', ['시작시간', '태그시작', '시작일시', '시작', '입실']],
    ['end', '종료시간', ['종료시간', '태그종료', '종료일시', '종료', '퇴실']],
    ['minutes', '제공시간(분)', ['총제공시간', '제공시간', '급여제공시간', '이용시간']],
    ['status', '전송상태', ['전송상태', '전송구분', '전송여부', '상태']],
    ['note', '비고', ['비고', '사유', '메모']]];
  const clean = s => String(s ?? '').replace(/[\s()·_\-]/g, '');
  function detect(rows) {
    let best = { row: -1, score: 0, map: {} };
    for (let r = 0; r < Math.min(rows.length, 20); r++) {
      const cells = (rows[r] || []).map(clean), map = {}, used = new Set();
      FIELDS.forEach(([k, , keys]) => { for (const key of keys) { const i = cells.findIndex((c, j) => !used.has(j) && c && c.includes(key)); if (i >= 0) { map[k] = i; used.add(i); break; } } });
      const score = Object.keys(map).length;
      if (score > best.score) best = { row: r, score, map };
    }
    return best.score >= 3 ? best : { row: -1, score: best.score, map: {} };
  }
  const pad = n => String(n).padStart(2, '0');
  function excelDate(n) { const d = new Date(Date.UTC(1899, 11, 30) + Math.round(Number(n) * 86400000)); return d; }
  function parseDate(v) {
    if (v == null || v === '') return '';
    if (typeof v === 'number' && v > 20000 && v < 80000) { const d = excelDate(v); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`; }
    const s = String(v).trim(); let m = s.match(/(\d{4})[.\-\/년\s]*(\d{1,2})[.\-\/월\s]*(\d{1,2})/);
    if (m) return `${m[1]}-${pad(m[2])}-${pad(m[3])}`;
    m = s.match(/^(\d{4})(\d{2})(\d{2})/); return m ? `${m[1]}-${m[2]}-${m[3]}` : '';
  }
  function parseTime(v) {
    if (v == null || v === '') return '';
    if (typeof v === 'number') { const frac = v % 1; if (v < 1 || frac) { const t = Math.round(frac * 1440); return `${pad(Math.floor(t / 60) % 24)}:${pad(t % 60)}`; } if (v >= 0 && v <= 2359) return `${pad(Math.floor(v / 100))}:${pad(v % 100)}`; }
    const s = String(v).trim(); let m = s.match(/(\d{1,2}):(\d{2})(?::\d{2})?\s*$/) || s.match(/\s(\d{1,2}):(\d{2})/);
    if (m) { let h = Number(m[1]); if (/오후|PM/i.test(s) && h < 12) h += 12; return `${pad(h)}:${m[2]}`; }
    m = s.match(/^(\d{2})(\d{2})$/); return m ? `${m[1]}:${m[2]}` : '';
  }
  const toMin = t => t ? Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5)) : null;
  function normalize(rows, det) {
    const out = [], g = (r, k) => det.map[k] != null ? r[det.map[k]] : '';
    for (let i = det.row + 1; i < rows.length; i++) {
      const r = rows[i] || []; let date = parseDate(g(r, 'date')); const st = g(r, 'start');
      if (!date && st) date = parseDate(st);
      const name = String(g(r, 'name') ?? '').trim(); if (!date || !name) continue;
      const start = parseTime(st), end = parseTime(g(r, 'end'));
      let minutes = Number(String(g(r, 'minutes') ?? '').replace(/[^\d.]/g, '')) || null;
      if (!minutes && start && end) { minutes = toMin(end) - toMin(start); if (minutes < 0) minutes += 1440; }
      out.push({ date, name, recno: String(g(r, 'recno') ?? '').replace(/\s/g, ''), worker: String(g(r, 'worker') ?? '').trim(), type: String(g(r, 'type') ?? '').trim(), start, end, minutes, status: String(g(r, 'status') ?? '').trim(), note: String(g(r, 'note') ?? '').trim() });
    }
    return out;
  }
  const manualRe = /수기|미전송|오류|실패/;
  // 일정과 태그 비교
  function compare(tags, schedules, recipients, employees, opt) {
    const tol = (opt && opt.tol) || 10, recById = new Map(recipients.map(r => [r.id, r])), emp = id => (employees || []).find(e => e.id === id)?.name || '';
    const recOf = t => recipients.find(r => t.recno && r.recognition_no && r.recognition_no.replace(/\s/g, '') === t.recno) || recipients.find(r => r.name === t.name) || null;
    const tagged = tags.map((t, i) => ({ ...t, i, rec: recOf(t), used: false }));
    const rows = [];
    schedules.slice().sort((a, b) => (a.service_date + a.start_time).localeCompare(b.service_date + b.start_time)).forEach(s => {
      const rec = recById.get(s.recipient_id); if (!rec) return;
      const ss = toMin(String(s.start_time).slice(0, 5)), se = toMin(String(s.end_time).slice(0, 5));
      const cands = tagged.filter(t => !t.used && t.rec && t.rec.id === rec.id && t.date === s.service_date);
      let best = null, bestGap = 1e9;
      cands.forEach(t => { const gap = Math.abs((toMin(t.start) ?? ss) - ss) + Math.abs((toMin(t.end) ?? se) - se); if (gap < bestGap) { bestGap = gap; best = t; } });
      const issues = [];
      if (!best) issues.push('notag');
      else {
        best.used = true;
        if (best.start && Math.abs(toMin(best.start) - ss) > tol || best.end && Math.abs(toMin(best.end) - se) > tol) issues.push('diff');
        if (best.minutes != null && best.minutes < se - ss) issues.push('short');
        if (manualRe.test(best.status)) issues.push('manual');
        const w = emp(s.caregiver_id); if (w && best.worker && !best.worker.includes(w) && !w.includes(best.worker)) issues.push('worker');
      }
      rows.push({ date: s.service_date, name: rec.name, sched: `${String(s.start_time).slice(0, 5)}~${String(s.end_time).slice(0, 5)}`, schedMin: se - ss, caregiver: emp(s.caregiver_id), type: s.service_type, tag: best ? `${best.start || '?'}~${best.end || '?'}` : '', tagMin: best ? best.minutes : null, tagWorker: best ? best.worker : '', status: best ? best.status : '', issues });
    });
    tagged.filter(t => !t.used).forEach(t => rows.push({ date: t.date, name: t.name, sched: '', schedMin: null, caregiver: '', type: t.type, tag: `${t.start || '?'}~${t.end || '?'}`, tagMin: t.minutes, tagWorker: t.worker, status: t.status, issues: [t.rec ? 'nosched' : 'norec'].concat(manualRe.test(t.status) ? ['manual'] : []) }));
    rows.sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name));
    const count = k => rows.filter(r => r.issues.includes(k)).length;
    return { rows, summary: { total: rows.length, ok: rows.filter(r => !r.issues.length).length, notag: count('notag'), nosched: count('nosched'), norec: count('norec'), diff: count('diff'), short: count('short'), manual: count('manual'), worker: count('worker') } };
  }
  const LABELS = { notag: '일정은 있는데 태그 없음', nosched: '태그는 있는데 일정 없음', norec: '수급자 목록에 없는 분', diff: '시간이 다름', short: '일정보다 짧게 제공', manual: '수기·미전송', worker: '요양보호사가 다름' };
  function csv(rows) { const c = v => { const s = String(v ?? ''); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }; return '\uFEFF' + [['제공일자', '수급자', '일정', '일정(분)', '담당', '태그', '태그(분)', '태그 요양보호사', '전송상태', '확인할 점']].concat(rows.map(r => [r.date, r.name, r.sched, r.schedMin ?? '', r.caregiver, r.tag, r.tagMin ?? '', r.tagWorker, r.status, r.issues.map(k => LABELS[k]).join(' / ')])).map(r => r.map(c).join(',')).join('\r\n'); }
  root.DHRfid = { FIELDS, LABELS, detect, parseDate, parseTime, normalize, compare, csv };
})(globalThis);
